import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const origin = process.env.STARX_FLAGSHIP_PREVIEW ?? "http://127.0.0.1:3100";
const output = process.env.STARX_FLAGSHIP_EVIDENCE ?? "docs/flagship-experience/performance-gate";
const diagnostic = process.argv.includes("--diagnostic");
const tracing = process.argv.includes("--trace");
const displayOnly = process.argv.includes("--display-only");
const contextCount = Number(process.argv.find(arg => arg.startsWith("--contexts="))?.split("=")[1] ?? 3);
const shortLaptop = process.argv.includes("--short-laptop");
const fast = process.argv.includes("--fast");
const viewport = { width: 1440, height: shortLaptop ? 750 : 900 };
const buildId = (await fs.readFile(".next/BUILD_ID", "utf8")).trim();
const args = ["--use-angle=d3d11", "--disable-gpu-shader-disk-cache"];
const selectedProbes = process.argv.find(arg => arg.startsWith("--probes="))?.split("=")[1];
const probes = selectedProbes?.split(",") ?? ["calls", "uncomposited-fibre", "no-fibre-draws", "no-webgl-draws"];
const probeRepeats = Number(process.argv.find(arg => arg.startsWith("--probe-repeats="))?.split("=")[1] ?? 1);
const report = { buildId, viewport, args, diagnostic, displayOnly, pace: fast ? "fast" : "normal", runs: [], errors: [] };
if (displayOnly && !tracing) throw new Error("Use --trace when measuring the compositor alone");
await fs.mkdir(output, { recursive: true });
const file = path.join(output, diagnostic ? "cold-isolation.json" : "frame-pacing.json");

function installProbe(mode) {
  const operations = [];
  const submissions = [];
  const gpuTimes = [];
  const timerState = new WeakMap();
  let nextSubmission = 0;
  let pacedDraw = true;
  const framebuffers = new WeakMap();
  const viewportElements = new WeakSet();
  const prototype = WebGL2RenderingContext.prototype;
  const isFibre = context => context.canvas.classList?.contains("bp-ambrel-canvas");
  if (mode === "no-fibre-dom") {
    const cleanup = new MutationObserver(() => {
      const band = document.querySelector(".bp-ambrel-band");
      if (!band || viewportElements.has(band)) return;
      viewportElements.add(band);
      band.querySelectorAll(":scope > :not(.bp-ambrel-sticky), .bp-ambrel-layer, .bp-ambrel-dash-wrap, .bp-fibres-hud")
        .forEach(element => element.style.setProperty("display", "none", "important"));
    });
    cleanup.observe(document, { childList: true, subtree: true });
  }
  const bind = prototype.bindFramebuffer;
  prototype.bindFramebuffer = function (target, buffer) {
    if (isFibre(this) && target !== this.READ_FRAMEBUFFER) framebuffers.set(this, buffer);
    return bind.call(this, target, buffer);
  };

  const drawNames = ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"];
  const measuredNames = ["compileShader", "linkProgram", "getProgramParameter", "checkFramebufferStatus",
    "bufferData", "bufferSubData", "texStorage2D", "texImage2D", "texSubImage2D", "clear", ...drawNames];
  for (const name of mode === "normal" ? drawNames : measuredNames) {
    const original = prototype[name];
    const isDraw = drawNames.includes(name);
    prototype[name] = function (...args) {
      const fibre = isFibre(this);
      if (isDraw && (mode === "no-webgl-draws" || (mode === "no-fibre-draws" && fibre))) return;
      if (isDraw && mode === "no-optical-draws" && this.canvas.closest?.(".sx-nav-scene")) return;
      if (!fibre) return original.apply(this, args);
      if (mode === "paced-fibre-draws") {
        if (name === "clear" && framebuffers.get(this)) {
          const now = performance.now();
          pacedDraw = now + 1 >= nextSubmission;
          if (pacedDraw) nextSubmission = Math.max(nextSubmission + 24, now + 12);
        }
        if (!pacedDraw && (isDraw || name === "clear")) return;
      }
      if (mode === "no-bloom-draws" && name === "drawElements" && args[1] === 6 && framebuffers.get(this)) return;
      const start = performance.now();
      let state = timerState.get(this);
      if (mode === "gpu-timer" && isDraw && !state && name === "drawElementsInstanced") {
        state = { ext: this.getExtension("EXT_disjoint_timer_query_webgl2"), query: null, pending: false, frames: 0 };
        timerState.set(this, state);
      }
      if (state?.ext && name === "drawElementsInstanced" && state.frames++ % 5 === 0) {
        if (state.pending && this.getQueryParameter(state.query, this.QUERY_RESULT_AVAILABLE)) {
          if (!this.getParameter(state.ext.GPU_DISJOINT_EXT)) gpuTimes.push({ start: state.timestamp, elapsed: this.getQueryParameter(state.query, this.QUERY_RESULT) / 1e6 });
          this.deleteQuery(state.query);
          state.query = null;
          state.pending = false;
        }
        if (!state.query) {
          state.timestamp = start;
          state.query = this.createQuery();
          this.beginQuery(state.ext.TIME_ELAPSED_EXT, state.query);
        }
      }
      const result = original.apply(this, args);
      if (isDraw && !framebuffers.get(this)) {
        submissions.push(start);
        if (state?.query && !state.pending) {
          this.endQuery(state.ext.TIME_ELAPSED_EXT);
          state.pending = true;
        }
      }
      if (mode !== "normal") operations.push({ name, start, elapsed: performance.now() - start,
        parameter: name === "getProgramParameter" ? args[1] : undefined });
      return result;
    };
  }
  window.fibrePerfProbe = { operations, submissions, gpuTimes };
}

async function sweep(page, count) {
  return page.evaluate(async ({ count, fast }) => {
    const canvas = document.querySelector(".bp-ambrel-canvas");
    const track = document.querySelector(".bp-continuum-band");
    const travel = track.offsetHeight - innerHeight;
    const trackTop = scrollY + track.getBoundingClientRect().top;
    const yAt = fraction => trackTop + travel * fraction;
    const { operations, submissions, gpuTimes } = window.fibrePerfProbe;
    const aim = fraction => scrollTo({ top: yAt(fraction), behavior: "instant" });
    const percentile = (sorted, q) => sorted[Math.max(0, Math.ceil(sorted.length * q) - 1)];
    const stats = (intervals, duration) => {
      if (!intervals.length) return null;
      const sorted = [...intervals].sort((a, b) => a - b);
      return {
        fps: intervals.length * 1000 / duration,
        medianMs: percentile(sorted, .5), p95Ms: percentile(sorted, .95), p99Ms: percentile(sorted, .99),
        maxMs: sorted.at(-1), over100Ms: sorted.filter(gap => gap >= 100).length,
      };
    };
    const results = [];
    const handoffMs = fast ? 900 : 1450;
    const sceneMs = fast ? 2300 : 4000;
    for (let pass = 1; pass <= count; pass++) {
      aim(.32);
      await new Promise(resolve => setTimeout(resolve, 330));
      const frameEntries = [];
      const observer = PerformanceObserver.supportedEntryTypes.includes("long-animation-frame")
        ? new PerformanceObserver(list => frameEntries.push(...list.getEntries())) : null;
      observer?.observe({ type: "long-animation-frame" });
      const frames = [];
      const tiers = new Set();
      const start = await new Promise(resolve => {
        let start;
        function advance(now) {
          if (start === undefined) {
            start = now;
            performance.mark(`starx-fibre-pass-${pass}-start`, { startTime: now });
          }
          const elapsed = now - start;
          if (elapsed < handoffMs) aim(.32 + .218 * elapsed / handoffMs);
          else aim(.538 + .407 * Math.min(1, (elapsed - handoffMs) / sceneMs));
          frames.push(now);
          tiers.add(canvas.dataset.renderTier);
          if (elapsed < handoffMs + sceneMs) requestAnimationFrame(advance);
          else {
            performance.mark(`starx-fibre-pass-${pass}-end`, { startTime: now });
            resolve(start);
          }
        }
        requestAnimationFrame(advance);
      });
      frameEntries.push(...(observer?.takeRecords() ?? []));
      observer?.disconnect();
      const entry = start + handoffMs;
      const end = frames.at(-1);
      const fibreDraws = submissions.filter(at => at >= entry && at <= end + 16);
      const frameGaps = frames.slice(1).map((at, i) => ({ at, gap: at - frames[i] }));
      const fibreGaps = frameGaps.filter(row => row.at >= entry);
      const prepGaps = frameGaps.filter(row => row.at < entry);
      const calls = operations.filter(row => row.start >= start && row.start <= end);
      const aggregate = {};
      for (const call of calls) {
        const value = aggregate[call.name] ??= { count: 0, totalMs: 0, maxMs: 0 };
        value.count++;
        value.totalMs += call.elapsed;
        value.maxMs = Math.max(value.maxMs, call.elapsed);
      }
      results.push({
        pass, tiers: [...tiers],
        mainFrames: stats(fibreGaps.map(row => row.gap), end - entry),
        fibreSubmissions: stats(fibreDraws.slice(1).map((at, i) => at - fibreDraws[i]), end - entry),
        firstFibreSubmissionMs: fibreDraws.length ? fibreDraws[0] - entry : null,
        prepMaxMs: Math.max(0, ...prepGaps.map(row => row.gap)),
        gpuSamples: gpuTimes.filter(row => row.start >= start && row.start <= end)
          .map(row => ({ afterEntryMs: row.start - entry, elapsed: row.elapsed })),
        worstGaps: [...fibreGaps].sort((a, b) => b.gap - a.gap).slice(0, 5).map(row => ({ afterEntryMs: row.at - entry, gap: row.gap })),
        longFrames: frameEntries.filter(row => row.startTime >= start && row.startTime <= end)
          .sort((a, b) => b.duration - a.duration).slice(0, 8).map(row => ({
            afterEntryMs: row.startTime - entry, duration: row.duration, blocking: row.blockingDuration,
            renderStart: row.renderStart ? row.renderStart - row.startTime : null,
            styleStart: row.styleAndLayoutStart ? row.styleAndLayoutStart - row.startTime : null,
            scripts: Array.from(row.scripts ?? [], script => ({ duration: script.duration, forcedStyle: script.forcedStyleAndLayoutDuration,
              function: script.sourceFunctionName, position: script.sourceCharPosition,
              source: script.sourceURL?.startsWith(location.origin + "/") ? new URL(script.sourceURL).pathname : undefined,
            })),
          })),
        calls: aggregate,
        slowCalls: calls.filter(call => call.elapsed >= 2).sort((a, b) => b.elapsed - a.elapsed).slice(0, 12)
          .map(({ name, start, elapsed, parameter }) => ({ name, afterEntryMs: start - entry, elapsed, parameter })),
      });
    }
    return results;
  }, { count, fast });
}

async function run(mode, id) {
  const browser = await chromium.launch({ args });
  try {
    const context = await browser.newContext({ viewport });
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      return url.origin === origin && !url.pathname.startsWith("/api/") ? route.continue() : route.abort();
    });
    await context.addInitScript(() => localStorage.setItem("starx_consent", JSON.stringify({ essential: true, analytics: false, version: "1.0" })));
    if (displayOnly) await context.addInitScript(() => {
      window.fibrePerfProbe = { operations: [], submissions: [], gpuTimes: [] };
    });
    else await context.addInitScript(installProbe, mode);
    const page = await context.newPage();
    page.on("pageerror", error => report.errors.push({ mode, context: id, message: error.message }));
    page.on("console", message => {
      if (/Shader Error|VALIDATE_STATUS|GL_INVALID|framebuffer.*incomplete/i.test(message.text())) {
        report.errors.push({ mode, context: id, message: message.text() });
      }
    });
    const cdp = tracing ? await context.newCDPSession(page) : null;
    const trace = [];
    const traceComplete = cdp && new Promise(resolve => cdp.once("Tracing.tracingComplete", resolve));
    if (cdp) {
      cdp.on("Tracing.dataCollected", event => trace.push(...event.value));
      const categories = displayOnly ? "blink.user_timing,viz" : "devtools.timeline,blink.user_timing,cc,viz,gpu,v8,benchmark";
      await cdp.send("Tracing.start", { categories });
    }
    assert.equal((await page.goto(origin, { waitUntil: "load", timeout: 60000 }))?.status(), 200);
    await page.waitForFunction(() => document.querySelector(".bp-ambrel-canvas")?.dataset.renderTier);
    const isolationStyle = {
      "uncomposited-fibre": ".bp-ambrel-canvas { visibility: hidden !important; }",
      "no-fibre-backdrop-filter": ".bp-fibres-hud, .bp-fibres-drawer { backdrop-filter:none !important; -webkit-backdrop-filter:none !important; }",
      "isolated-fibre-layers": ".bp-ambrel-copy, .bp-ambrel-dash-wrap { will-change: opacity; }",
      "no-hero-grain": ".bp-brain-grain { visibility: hidden !important; }",
      "static-workspace-sheen": ".bp-ambrel-dash::after { background:linear-gradient(112deg,transparent 22%,rgba(165,232,207,.08) 40%,transparent 58%) !important; }",
    }[mode];
    if (isolationStyle) await page.addStyleTag({ content: isolationStyle });
    const gpu = await page.evaluate(() => {
      const gl = document.querySelector(".bp-ambrel-canvas").getContext("webgl2");
      const info = gl?.getExtension("WEBGL_debug_renderer_info");
      return { renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : null,
        parallelCompile: Boolean(gl?.getExtension("KHR_parallel_shader_compile")),
        gpuTimer: Boolean(gl?.getExtension("EXT_disjoint_timer_query_webgl2")) };
    });
    await page.waitForTimeout(500);
    const passes = await sweep(page, diagnostic ? 1 : 3);
    const startup = await page.evaluate(() => ({
      contentfulPaintMs: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null,
      loadEndMs: performance.getEntriesByType("navigation")[0]?.loadEventEnd ?? null,
    }));
    if (cdp) {
      await cdp.send("Tracing.end");
      await traceComplete;
      const threads = new Map(trace.filter(event => event.name === "thread_name")
        .map(event => [`${event.pid}:${event.tid}`, event.args?.name]));
      const totals = new Map();
      const display = new Map();
      const marks = new Map(trace.filter(event => /^starx-fibre-pass-\d+-(start|end)$/.test(event.name)).map(event => [event.name, event.ts]));
      const presented = trace.filter(event => event.name === "Display::FrameDisplayed").map(event => event.ts).sort((a, b) => a - b);
      const measuredRanges = [];
      for (const pass of passes) {
        const mark = marks.get(`starx-fibre-pass-${pass.pass}-start`);
        const end = marks.get(`starx-fibre-pass-${pass.pass}-end`);
        if (mark === undefined || end === undefined) continue;
        const start = mark + (fast ? 900_000 : 1_450_000);
        measuredRanges.push([mark, end]);
        const visible = presented.filter(timestamp => timestamp >= start && timestamp <= end);
        const gaps = visible.slice(1).map((timestamp, i) => (timestamp - visible[i]) / 1000).sort((a, b) => a - b);
        if (!gaps.length) continue;
        const percentile = q => gaps[Math.max(0, Math.ceil(gaps.length * q) - 1)];
        pass.compositorFrames = {
          fps: visible.length * 1e6 / (end - start), medianMs: percentile(.5), p95Ms: percentile(.95),
          p99Ms: percentile(.99), maxMs: gaps.at(-1), over100Ms: gaps.filter(gap => gap >= 100).length,
        };
      }
      for (const event of trace) {
        const thread = threads.get(`${event.pid}:${event.tid}`) ?? "unmapped";
        if (/FrameDisplayed|PresentationFeedback|DrawAndSwap|SwapBuffers|PipelineReporter/.test(event.name)) {
          const bucket = `${thread} ${event.name} ${event.ph}`;
          display.set(bucket, (display.get(bucket) ?? 0) + 1);
        }
        if (event.ph !== "X" || !Number.isFinite(event.dur) || event.dur < 100 ||
          !measuredRanges.some(([start, end]) => event.ts >= start && event.ts <= end) ||
          !/Task|FunctionCall|Layout|Paint|Raster|Compile|Commit|Draw|Swap|Composite|GPU/.test(event.name)) continue;
        const key = `${thread} ${event.name}`;
        const value = totals.get(key) ?? { thread, name: event.name, count: 0, totalMs: 0, maxMs: 0 };
        value.count++;
        value.totalMs += event.dur / 1000;
        value.maxMs = Math.max(value.maxMs, event.dur / 1000);
        totals.set(key, value);
      }
      await fs.writeFile(path.join(output, `cold-trace-${mode}-${id}.json`), JSON.stringify({ buildId, gpu, eventCount: trace.length,
        durations: [...totals.values()].sort((a, b) => b.maxMs - a.maxMs), displayEvents: Object.fromEntries(display) }, null, 2));
    }
    report.runs.push({ mode, context: id, browser: browser.version(), gpu, startup, passes });
    for (const pass of passes) console.log(mode, id, pass.pass, JSON.stringify({ main: pass.mainFrames, fibre: pass.fibreSubmissions, displayed: pass.compositorFrames, prepMaxMs: pass.prepMaxMs, tiers: pass.tiers }));
  } finally {
    await browser.close();
    await fs.writeFile(file, JSON.stringify(report, null, 2));
  }
}

if (diagnostic) {
  for (let repetition = 0; repetition < probeRepeats; repetition++) {
    for (const [i, mode] of probes.entries()) await run(mode, repetition * probes.length + i + 1);
  }
} else {
  for (let id = 1; id <= contextCount; id++) await run("normal", id);
}
assert.deepEqual(report.errors, []);
