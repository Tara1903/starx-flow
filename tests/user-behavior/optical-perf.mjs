import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";

const origin = "http://127.0.0.1:3243";
const output = resolve(process.env.DESIGN_EVIDENCE_DIR || "test-results/optical-perf");
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ args: process.platform === "win32" ? ["--enable-gpu", "--use-angle=d3d11"] : [] });
const results = [];

// Only diagnostic runs intercept APIs. Timing runs use native APIs and no tracing.
function instrument() {
  window.calls = {};
  window.gpuTimes = [];
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, inject: () => 1, onCommitFiberUnmount() {},
    onCommitFiberRoot() { window.calls.reactCommits = (window.calls.reactCommits || 0) + 1; },
  };
  function count(prototype, key) {
    const original = prototype[key];
    prototype[key] = function (...args) {
      window.calls[key] = (window.calls[key] || 0) + 1;
      return original.apply(this, args);
    };
  }
  for (const key of ["getBoundingClientRect"]) count(Element.prototype, key);
  count(Range.prototype, "getClientRects");
  count(CanvasRenderingContext2D.prototype, "getImageData");
  const gl = WebGL2RenderingContext.prototype;
  for (const key of ["drawElementsInstanced", "drawElements", "texSubImage2D", "bindFramebuffer"]) count(gl, key);
  const query = gl.getQueryParameter;
  gl.getQueryParameter = function (q, param) {
    const value = query.call(this, q, param);
    if (param === this.QUERY_RESULT) window.gpuTimes.push(value / 1e6);
    return value;
  };
}

async function measure(page, diagnostic) {
  return page.evaluate(async (diag) => {
    const next = () => new Promise(requestAnimationFrame);
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    const section = document.querySelector("#business-os-sequence");
    const sequenceTop = section.getBoundingClientRect().top + scrollY;
    const samples = [];
    for (const [area, start, distance] of [["hero", 0, 1350], ["sequence", sequenceTop, Math.max(550, section.offsetHeight - innerHeight)]]) {
      scrollTo({ top: start, behavior: "instant" });
      await wait(700);
      if (diag) { window.calls = {}; window.gpuTimes = []; }
      const since = performance.now();
      const frames = [];
      let last = await next();
      for (let i = 1; i <= 120; i++) {
        scrollTo({ top: start + distance * (1 - Math.abs(60 - i) / 60), behavior: "instant" });
        const now = await next();
        frames.push(now - last);
        last = now;
      }
      const end = performance.now();
      await wait(100);
      const tasks = window.observed.filter(e => e.start >= since && e.start < end);
      const intervals = frames.slice().sort((a,b) => a-b);
      const percentile = p => +intervals[Math.ceil(p * intervals.length) - 1].toFixed(2);
      samples.push({ area, frames: frames.length, p50: percentile(.5), p95: percentile(.95), p99: percentile(.99),
        missedVsyncs: frames.reduce((n,v) => n + Math.max(0, Math.round(v / (1000 / 60)) - 1), 0),
        longFrames: frames.filter(v => v > 50).length, longTasks: tasks.filter(e => e.type === "longtask").length,
        forcedLayoutMs: +tasks.reduce((n,e) => n + e.forced, 0).toFixed(1),
        ...(diag && { calls: {...window.calls}, gpuMs: [...window.gpuTimes] }) });
    }
    return samples;
  }, diagnostic);
}

try {
  for (const width of [1440, 390]) {
    const viewport = { width, height: width === 390 ? 844 : 900 };
    for (const mode of ["normal", "recorded", "diagnostic"]) {
      const ctx = await browser.newContext({ viewport, hasTouch: width === 390,
        ...(mode === "recorded" && { recordVideo: { dir: output, size: viewport } }) });
      await ctx.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      if (mode === "diagnostic") await ctx.addInitScript(instrument);
      await ctx.addInitScript(() => {
        window.observed = [];
        for (const type of ["longtask", "long-animation-frame"]) {
          new PerformanceObserver(list => {
            for (const e of list.getEntries()) window.observed.push({ start: e.startTime, type,
              forced: (e.scripts || []).reduce((n,s) => n + s.forcedStyleAndLayoutDuration, 0) });
          }).observe({ type });
        }
      });
      const page = await ctx.newPage();
      await page.goto(origin);
      await page.locator(".sx-nav-scene [data-optical-drawn]").first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      const session = await ctx.newCDPSession(page);
      const trace = [];
      if (mode === "diagnostic") {
        session.on("Tracing.dataCollected", e => trace.push(...e.value));
        await session.send("Profiler.enable");
        await session.send("Profiler.start");
        await session.send("Tracing.start", {categories: "devtools.timeline,blink.user_timing,cc,gpu"});
      }
      const samples = await measure(page, mode === "diagnostic");
      if (mode === "diagnostic") {
        const done = new Promise(resolve => session.once("Tracing.tracingComplete", resolve));
        await session.send("Tracing.end");
        await done;
        const {profile} = await session.send("Profiler.stop");
        await writeFile(join(output, width+".cpuprofile"), JSON.stringify(profile));
        await writeFile(join(output, width+"-trace.json"), JSON.stringify({traceEvents:trace}));
      }
      const state = await page.evaluate(() => {
        const nav = document.querySelector(".sx-nav-scene");
        const gl = nav.querySelector("canvas").getContext("webgl2");
        const info = gl.getExtension("WEBGL_debug_renderer_info");
        return { renderer: info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL), timer: !!gl.getExtension("EXT_disjoint_timer_query_webgl2"),
          nav: nav.dataset.opticalStatus, canvasCount: document.querySelectorAll(".optical-canvas").length };
      });
      assert.equal(state.nav, "ready");
      const result = {width,mode,...state,samples};
      results.push(result);
      console.log(width,mode,samples.map(s=>[s.area,s.p50,s.p95,s.p99]));
      await writeFile(join(output,"metrics.json"), JSON.stringify(results,null,2));
      await ctx.close();
    }
  }
} finally { await browser.close(); }
