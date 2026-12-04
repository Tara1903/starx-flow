import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import { paletteTokens } from "../src/lib/optical/materials";
import { semanticColours, signatureGradients } from "../src/lib/design/foundation";

const base = new URL(process.env.DESIGN_STUDIO_URL ?? "http://127.0.0.1:3135");
assert.ok(["127.0.0.1", "localhost"].includes(base.hostname));
const output = process.env.DESIGN_EVIDENCE_DIR ?? join(tmpdir(), "starx-design-evidence");
await mkdir(output, { recursive: true });

const css = await readFile("src/styles/liquid-emerald.css", "utf8");
const native = await readFile("mobile/composeApp/src/commonMain/kotlin/com/starxflow/mobile/ui/theme/Color.kt", "utf8");
for (const token of [...paletteTokens, ...semanticColours.filter((colour) => colour !== "success")]) {
  const kotlin = token.split("-").map((word) => word[0].toUpperCase() + word.slice(1)).join("");
  const webHex = css.match(new RegExp(`--${token}: #([a-f0-9]{6})`, "i"))?.[1];
  const nativeHex = native.match(new RegExp(`val ${kotlin} = Color\\(0xFF([a-f0-9]{6})\\)`, "i"))?.[1];
  assert.ok(webHex && nativeHex && webHex.toLowerCase() === nativeHex.toLowerCase(), token);
}
for (const gradient of signatureGradients) assert.match(css, new RegExp(`--gradient-${gradient}:`));

const args = process.platform === "win32" ? ["--enable-gpu", "--use-angle=d3d11"] : ["--enable-unsafe-swiftshader"];
const browser = await chromium.launch({ args });
const url = (section: string) => new URL(`/optical-studio?section=${section}`, base).href;
const cards = (page: Page) => page.getByRole("region", { name: "Scrollable product preview" });
const scene = (page: Page) => page.getByTestId("composition-scene");
const uploadCount = async (page: Page) => Number(await page.getByTestId("capture-uploads").textContent());

async function open(page: Page, section: string) {
  await page.route("**/*", (route) => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort());
  assert.equal((await page.goto(url(section), { waitUntil: "domcontentloaded", timeout: 150_000 }))?.status(), 200);
  await page.getByRole("heading", { name: "StarX Design Studio" }).waitFor();
}

async function scroll(page: Page, to: number) {
  await cards(page).evaluate((node, top) => { node.scrollTop = top; }, to);
  await page.waitForTimeout(350);
}

async function photo(page: Page, name: string) {
  await page.screenshot({ path: join(output, name + ".png") });
}

async function pixels(page: Page, selector: string) {
  return createHash("sha256").update(await page.locator(selector).screenshot()).digest("hex");
}

async function film(page: Page, name: string, action: () => Promise<void>) {
  if (process.env.DESIGN_SKIP_VIDEO === "1") {
    await action();
    return;
  }
  await page.screencast.start({ path: join(output, name + ".webm"), size: { width: 1280, height: 960 } });
  try {
    await page.waitForTimeout(280);
    await action();
    await page.waitForTimeout(480);
  } finally {
    await page.screencast.stop();
  }
}

async function measure(page: Page, quality: string) {
  await page.getByRole("combobox", { name: "Composition quality" }).selectOption(quality);
  await page.evaluate("window.scrollTo(0, 0)");
  const intervals = await page.evaluate<number[]>(`new Promise(resolve => {
    const el = document.querySelector(".optical-backdrop");
    const values = [];
    const start = performance.now();
    let last = start;
    function frame(now) {
      const elapsed = now - start;
      el.scrollTop = 185 + 172 * Math.sin(elapsed / 550);
      values.push(now - last);
      last = now;
      if (elapsed < 4600) requestAnimationFrame(frame);
      else resolve(values);
    }
    requestAnimationFrame(frame);
  })`);
  const sorted = intervals.slice(1).sort((a, b) => a - b);
  const percentile = (p: number) => sorted.length ? Math.round(sorted[(sorted.length - 1) * p | 0] * 10) / 10 : null;
  return {
    quality, frames: sorted.length, p50Ms: percentile(0.50), p95Ms: percentile(0.95), p99Ms: percentile(0.99),
    resolution: await page.getByTestId("composition-resolution").textContent(),
    surfacesAndLayers: await page.getByTestId("composition-layers").textContent(),
    drawCalls: Number(await page.getByTestId("composition-draws").textContent()),
    gpu: await page.getByTestId("composition-gpu").textContent(),
  };
}

try {
  const measurements = [];
  for (const profile of [
    { name: "desktop", viewport: { width: 1440, height: 1040 } },
    { name: "mobile-emulated", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
  ]) {
    const page = await browser.newPage(profile);
    await open(page, "composition");
    await page.locator('[data-testid="composition-scene"][data-optical-status="ready"]').waitFor({ timeout: 120_000 });
    await page.evaluate("document.fonts.ready");
    await page.addStyleTag({ content: ".starx-cursor-layer { display: none !important; }" });
    if (profile.isMobile) {
      await page.getByRole("combobox", { name: "Navigation placement" }).selectOption("bottom");
      await page.evaluate("window.scrollTo(0, 0)");
    }
    assert.equal(await scene(page).locator("canvas").count(), 1);
    const renderer = await scene(page).locator("canvas").evaluate((node: HTMLCanvasElement) => {
      const gl = node.getContext("webgl2");
      const info = gl?.getExtension("WEBGL_debug_renderer_info");
      return info ? gl?.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.VERSION);
    });
    assert.ok(renderer);
    await scroll(page, 110);
    if (profile.isMobile) await scroll(page, 265);
    const before = await pixels(page, ".refractive-nav");
    const uploads = await uploadCount(page);
    assert.ok(uploads > 0);
    await scroll(page, 220);
    assert.notEqual(await pixels(page, ".refractive-nav"), before, "Fixed lens pixels change as the native DOM scrolls.");
    assert.equal(await uploadCount(page), uploads, "Scrolling reuses the existing capture.");
    assert.match(await page.getByTestId("composition-layers").textContent() ?? "", /\/ [3-5]$/);
    await scroll(page, profile.isMobile ? 270 : 110);
    await photo(page, profile.isMobile ? "mobile-bottom-lens" : "desktop-navigation");

    if (!profile.isMobile) {
      const diag = page.getByRole("combobox", { name: "Composition diagnostic" });
      await film(page, "scrolling-refraction", async () => {
        await cards(page).evaluate("node => node.scrollTo({top: 20, behavior: 'smooth'})");
        await page.waitForTimeout(420);
        for (const to of [125, 275, 470, 610, 0]) {
          await cards(page).evaluate((node, top) => node.scrollTo({ top, behavior: "smooth" }), to);
          await page.waitForTimeout(620);
        }
      });

      await scroll(page, 100);
      await diag.selectOption("scene-colour");
      await page.waitForTimeout(300);
      await photo(page, "registered-scene-colour");
      await diag.selectOption("material");
      await page.waitForTimeout(300);
      const layers = page.getByRole("slider", { name: "Layer limit" });
      const multi = await pixels(page, '[data-testid="composition-scene"]');
      // Switching to one batch keeps surface draw order while removing inter-layer transmission.
      await layers.focus();
      await layers.press("Home");
      await page.waitForTimeout(280);
      assert.notEqual(await pixels(page, '[data-testid="composition-scene"]'), multi);
      await layers.press("End");
      await page.waitForTimeout(280);
      await photo(page, "multilayer-material");

      await film(page, "multilayer-compositing", async () => {
        await diag.selectOption("layers");
        await page.waitForTimeout(850);
        await diag.selectOption("scene-depth");
        await page.waitForTimeout(850);
        await diag.selectOption("material");
        await page.getByRole("button", { name: "Workspace menu", exact: true }).click();
        await page.waitForTimeout(800);
        await page.getByRole("button", { name: "Open optical dialog" }).click();
        await page.getByRole("dialog", { name: "Optical dialog" }).waitFor();
        await page.waitForTimeout(750);
        await page.keyboard.press("Escape");
      });
      await page.getByRole("dialog").waitFor({ state: "hidden" });
      await page.getByRole("button", { name: "Open optical dialog" }).waitFor();
      await page.getByRole("button", { name: "Close workspace menu" }).click();
      await film(page, "dynamic-optical-motion", async () => {
        const button = page.getByRole("button", { name: "Morph crystal" });
        for (let i = 0; i < 4; i++) {
          await button.click();
          await page.waitForTimeout(850);
        }
      });
    }

    const results = [];
    for (const quality of ["Balanced", "Performance", "Ultra"]) results.push(await measure(page, quality));
    measurements.push({ ...profile, renderer, results });
    console.log(profile.name, JSON.stringify(results));

    await page.getByLabel("Solid surfaces", { exact: true }).check();
    await scene(page).locator("canvas").waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "Inbox", exact: true }).click();
    assert.equal(await page.getByRole("button", { name: "Inbox", exact: true }).getAttribute("aria-current"), "page");
    await page.getByLabel("Solid surfaces", { exact: true }).uncheck();
    await scene(page).locator("canvas").waitFor({ state: "visible" });

    if (!profile.isMobile) {
      await page.getByRole("button", { name: "Colour, type and layout" }).click();
      await page.getByRole("heading", { name: "Signature gradients" }).waitFor();
      await page.getByRole("button", { name: "UI components" }).click();
      await page.getByRole("button", { name: "Open dialog", exact: true }).click();
      await page.getByRole("dialog", { name: "Workspace preview" }).waitFor();
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "hidden" });
      assert.equal(await page.locator("fieldset input").count(), 8);
    }
    await page.close();
  }
  await writeFile(join(output, "performance.json"), JSON.stringify(measurements, null, 2));
} finally {
  await browser.close();
}
console.log("Design Studio checks passed.");
