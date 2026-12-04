import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";

const base = new URL(process.env.OPTICAL_URL ?? "http://127.0.0.1:3133");
assert.ok(["127.0.0.1", "localhost"].includes(base.hostname), "Run against a local development server.");
const output = process.env.OPTICAL_EVIDENCE_DIR ?? join(tmpdir(), "starx-optical-evidence");
const software = process.env.OPTICAL_SOFTWARE === "1";
const args = software
  ? ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"]
  : ["--enable-gpu", "--use-angle=d3d11"];
const url = new URL("/optical-studio", base).href;

async function open(page: Page) {
  await page.route("**/*", (route) => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort());
  const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 150_000 });
  assert.equal(response?.status(), 200);
  await page.getByRole("heading", { name: "StarX Optical Studio" }).waitFor();
}

async function hashCanvas(page: Page) {
  return createHash("sha256").update(await page.locator(".optical-canvas").screenshot()).digest("hex");
}

async function screenshot(page: Page, name: string) {
  await page.mouse.move(0, 0);
  await page.screenshot({ path: join(output, name + ".png"), animations: "disabled" });
}

async function measure(page: Page, quality: string) {
  await page.getByLabel("Render quality").selectOption(quality);
  const button = page.getByRole("button", { name: "Measure for 5 seconds" });
  await button.click();
  // Track browser cadence separately from the renderer's submission and timer data.
  const intervals = await page.evaluate<number[]>(`new Promise((resolve) => {
    const intervals = [];
    let previous = performance.now();
    const start = previous;
    function step(now) {
      intervals.push(now - previous);
      previous = now;
      if (now - start < 4200) requestAnimationFrame(step);
      else resolve(intervals);
    }
    requestAnimationFrame(step);
  })`);
  const stats = await page.locator("dl[aria-label='Rendering performance'] dd").allTextContents();
  await button.waitFor({ timeout: 20_000 });
  const samples = intervals.slice(1).sort((a, b) => a - b);
  const metric = (q: number) => samples.length ? +samples[Math.floor(q * (samples.length - 1))].toFixed(1) : null;
  return {
    quality, samples: samples.length, medianFrameMs: metric(0.50), p95FrameMs: metric(0.95),
    resolution: stats[0], surfacesAndDraws: stats[1], cpuSubmission: stats[2], gpuTime: stats[3],
  };
}

await mkdir(output, { recursive: true });
const browser = await chromium.launch({ args });
try {
  const metrics = [];
  const issues: string[] = [];
  const viewports = [
    { name: "desktop", viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1 },
    { name: "mobile", viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  ];
  for (const { name, ...device } of viewports) {
    const page = await browser.newPage(device);
    page.on("pageerror", (error) => issues.push(String(error)));
    await open(page);
    await page.getByText("WebGL 2 · Live optics", { exact: true }).waitFor({ timeout: 90_000 });
    assert.equal(await page.locator(".optical-canvas").count(), 1);
    await page.locator(".optical-canvas").scrollIntoViewIfNeeded();
    const info = await page.locator("canvas.optical-canvas").evaluate((canvas: HTMLCanvasElement) => {
      const gl = canvas.getContext("webgl2");
      if (!gl) return null;
      const debug = gl.getExtension("WEBGL_debug_renderer_info");
      return {
        version: gl.getParameter(gl.VERSION),
        renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null,
        timerQuery: gl.getSupportedExtensions()?.includes("EXT_disjoint_timer_query_webgl2") ?? false,
        pointerEvents: getComputedStyle(canvas).pointerEvents,
        maxWidth: document.documentElement.scrollWidth,
        viewport: window.innerWidth,
      };
    });
    assert.ok(info?.version.includes("WebGL 2.0"));
    assert.equal(info.pointerEvents, "none");
    assert.ok(info.maxWidth <= info.viewport);
    assert.ok(await page.locator("[data-optical-drawn]").count() >= 8);

    await page.addStyleTag({ content: ".starx-cursor-layer { display: none !important; }" });
    await screenshot(page, name + "-material");
    const material = await hashCanvas(page);
    await page.getByLabel("Diagnostic view").selectOption("normals");
    await page.waitForTimeout(300);
    assert.notEqual(await hashCanvas(page), material);
    await screenshot(page, name + "-normals");
    await page.getByLabel("Diagnostic view").selectOption("refraction");
    await page.getByLabel("Environment", { exact: true }).selectOption("grid");
    await page.waitForTimeout(300);
    assert.notEqual(await hashCanvas(page), material);
    if (name === "desktop") await screenshot(page, "desktop-refraction");
    await page.getByRole("button", { name: "Restore defaults" }).click();

    if (name === "desktop") {
      const sample = await page.getByRole("article").boundingBox();
      assert.ok(sample);
      await page.mouse.move(0, 0);
      const still = await hashCanvas(page);
      await page.mouse.move(sample.x + sample.width * 0.75, sample.y + sample.height * 0.42);
      await page.mouse.down();
      await page.waitForTimeout(480);
      assert.notEqual(await hashCanvas(page), still, "Pressure must change the GPU surface.");
      await page.mouse.up();

      const control = page.getByRole("button", { name: "Try the glass button" });
      await control.focus();
      await control.press("Space");
      await page.getByRole("button", { name: "Active", exact: true }).waitFor();
      const menu = page.getByRole("button", { name: "Preview", exact: true });
      await menu.click();
      await page.getByRole("button", { name: "Close preview" }).waitFor();
      await page.getByRole("button", { name: "Close preview" }).click();
      const downloadEvent = page.waitForEvent("download");
      await page.getByRole("button", { name: "Export preset" }).click();
      const download = await downloadEvent;
      assert.equal(download.suggestedFilename(), "starx-optical-material.json");
      await download.saveAs(join(output, download.suggestedFilename()));

      await page.getByLabel("Geometry").selectOption("mesh");
      await page.waitForTimeout(1000);
      assert.notEqual(await hashCanvas(page), material);
      await screenshot(page, "desktop-mesh");
      await page.getByRole("button", { name: "Restore defaults" }).click();
    }

    const results = [];
    for (const quality of ["Ultra", "Balanced", "Performance"]) results.push(await measure(page, quality));
    metrics.push({ name, ...device, info, results });
    console.log(JSON.stringify(metrics.at(-1)));

    if (name === "desktop") {
      const canLose = await page.locator("canvas.optical-canvas").evaluate((canvas: HTMLCanvasElement) => {
        const extension = canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context");
        if (!extension) return false;
        extension.loseContext();
        setTimeout(() => extension.restoreContext(), 1500);
        return true;
      });
      assert.ok(canLose, "Context loss extension is available in Chromium.");
      await page.getByText("Solid surfaces · Restoring WebGL 2", { exact: true }).waitFor();
      await page.getByText("WebGL 2 · Live optics", { exact: true }).waitFor({ timeout: 60_000 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.getByText("WebGL 2 · Live optics", { exact: true }).waitFor();
    }
    await page.close();
  }
  assert.deepEqual(issues, [], "Unexpected browser runtime errors.");
  await writeFile(join(output, "performance.json"), JSON.stringify(metrics, null, 2));
} finally {
  await browser.close();
}

const fallback = await chromium.launch({ args: ["--disable-webgl"] });
try {
  const page = await fallback.newPage({ viewport: { width: 1440, height: 960 } });
  await open(page);
  await page.getByText("Solid surfaces · WebGL 2 unavailable", { exact: true }).waitFor({ timeout: 45_000 });
  await page.getByRole("button", { name: "Try the glass button" }).click();
  await page.getByRole("button", { name: "Active", exact: true }).waitFor();
  await screenshot(page, "desktop-solid-fallback");
} finally {
  await fallback.close();
}
console.log(`Optical browser checks passed. Evidence saved in ${output}`);
