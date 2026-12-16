import fs from "node:fs/promises";
import assert from "node:assert/strict";
import path from "node:path";
import { chromium } from "playwright";
import sharp from "sharp";

const origin = process.env.STARX_FLAGSHIP_PREVIEW ?? "http://127.0.0.1:3100";
const root = "docs/flagship-experience/cinematic-viewport";
const baseline = process.argv.includes("--baseline");
const settledCopy = process.argv.includes("--settled-copy");
const evidence = process.env.STARX_FLAGSHIP_EVIDENCE ?? path.join(root, baseline ? "before" : "after");
const buildId = (await fs.readFile(".next/BUILD_ID", "utf8")).trim();
await fs.mkdir(evidence, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=d3d11"] });
const report = { buildId, baseline, samples: [], actions: [], errors: [] };
const all = [
  ["brain", 0], ["dive-entry", .078], ["dive", .145], ["dive-to-explorer", .245], ["explorer", .33],
  ["scatter", .475], ["handoff", .553], ["fan", .5817, "01"], ["wall-entry", .5906], ["wall", .6151, "02"],
  ["wall-exit", .6282], ["convergence", .6418, "03"], ["brush", .6796, "04"], ["brush-to-beam", .7152],
  ["beam", .7397, "05"], ["hourglass", .802, "06"], ["braid-entry", .829], ["braided-tube", .8598, "07"],
  ["iris", .9097, "08"], ["workspace-mid", .935], ["workspace", .982], ["workspace-exit", .997],
  ["liquid-glass-entry", [".bp-lgc-section", -.18]], ["liquid-glass-cta", ".bp-lgc-section"],
  ["footer-upper", ".bp-footer"], ["footer-mid", [".bp-footer", .22]], ["footer-end", "end"],
];
const checks = [
  ["hero", ".bp-brain-hero", "a, button"],
  ["dive", ".bp-brain-dive", "button"],
  ["explorer", ".bp-explorer-stage", ".bp-explorer-index-btn, .bp-detail-topbar button"],
  ["inquiry", ".bp-ambrel-copy:not(.bp-ambrel-copy-b,.bp-ambrel-copy-c)", "a, .bp-ambrel-scenario-pill"],
  ["knowledge", ".bp-ambrel-copy-b", ""], ["calendar", ".bp-ambrel-copy-c", ""],
  ["inspector", ".bp-fibres-hud", "button"],
  ["workspace", ".bp-ambrel-dash", "button"],
  ["cta", ".bp-lgc-content", "a, button"], ["footer", ".bp-footer", "a,button"],
];

async function capture(page, cdp, viewport, name) {
  const data = await page.evaluate(({ checks }) => {
    const box = (node) => {
      const { x, y, width, height } = node.getBoundingClientRect();
      return [x, y, width, height].map(v => Math.round(v * 10) / 10);
    };
    const details = node => {
      const style = getComputedStyle(node);
      let effectiveOpacity = 1;
      for (let current = node; current; current = current.parentElement) effectiveOpacity *= Number(getComputedStyle(current).opacity);
      const bounds = box(node);
      const [x, y, w, h] = bounds;
      const hit = document.elementFromPoint(x + w / 2, y + h / 2);
      return { bounds, effectiveOpacity, color: style.color, background: style.backgroundColor, fontSize: style.fontSize,
        visibility: style.visibility, z: style.zIndex, inViewport: x >= -1 && y >= -1 && x + w <= innerWidth + 1 && y + h <= innerHeight + 1,
        hit: node.contains(hit), inert: Boolean(node.closest("[inert]")) };
    };
    const layers = [
      ["continuum", ".bp-continuum-band", "::after"], ["fibres", ".bp-ambrel-band", "::after"],
      ["inquiryScrim", ".bp-ambrel-copy", "::before"], ["fieldBottomFade", ".bp-ambrel-sticky", "::after"],
      ["brainCanvas", ".bp-brain-canvas"], ["fieldCanvas", ".bp-ambrel-canvas"], ["foreground", ".bp-ambrel-layer"],
    ].flatMap(([name, selector, pseudo]) => {
      const node = document.querySelector(selector);
      if (!node) return [];
      const style = getComputedStyle(node, pseudo);
      return [{ name, host: box(node), height: style.height, width: style.width, image: style.backgroundImage,
        backgroundColor: style.backgroundColor, opacity: style.opacity, z: style.zIndex, bottom: style.bottom, display: style.display }];
    });
    const nav = document.querySelector(".sx-nav-bar");
    const dock = document.querySelector(".sx-nav-mobile");
    const sections = checks.flatMap(([key, selector, action]) => {
      const node = document.querySelector(selector);
      if (!node) return [];
      const rect = node.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= innerHeight || !rect.width || !rect.height) return [];
      const controls = action ? [...node.querySelectorAll(action)].filter(el => el.getBoundingClientRect().width > 0)
        .map(el => ({ label: el.getAttribute("aria-label") || el.textContent?.trim(), ...details(el) })) : [];
      const heading = node.querySelector("h1,h2,h3");
      return [{ key, ...details(node), controls, heading: heading ? { text: heading.textContent?.trim(), ...details(heading) } : undefined }];
    });
    const root = getComputedStyle(document.documentElement);
    const clearance = parseFloat(root.getPropertyValue("--bp-nav-clear")) || 0;
    const bottom = (parseFloat(root.getPropertyValue("--bp-lower-clear")) || 0) + (parseFloat(root.getPropertyValue("--bp-consent-height")) || 0);
    return { cssViewport: [innerWidth, innerHeight], clientWidth: document.documentElement.clientWidth,
      dpr: devicePixelRatio, nav: nav ? box(nav) : null, dock: dock?.offsetHeight ? box(dock) : null,
      usable: [clearance, innerHeight - bottom],
      hud: document.querySelector(".bp-fibres-hud-stage p")?.textContent, sections, layers };
  }, { checks });
  const shot = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 89, captureBeyondViewport: false });
  const image = `${viewport}-${name}.jpg`;
  const pixels = Buffer.from(shot.data, "base64");
  await fs.writeFile(path.join(evidence, image), pixels);
  if (["fan", "convergence"].includes(name) || name.startsWith("wall")) {
    const ctl = data.sections.find(section => section.key === "inquiry")?.controls.find(control => /Explore StarX Flow/.test(control.label));
    if (ctl?.inViewport) {
      // Sample the bright button fill near its upper right flat edge, away from the text and rounded corners.
      const [x, y, width, height] = ctl.bounds;
      const image = sharp(pixels);
      const meta = await image.metadata();
      const scale = meta.width / data.cssViewport[0];
      const point = await image.extract({ left: Math.floor((x + width - 35) * scale), top: Math.floor((y + height * .24) * scale), width: 3, height: 3 })
        .removeAlpha().raw().toBuffer();
      data.primaryFillRgb = [0, 1, 2].map(channel => Math.round(Array.from({ length: 9 }, (_, i) => point[i * 3 + channel]).reduce((a, b) => a + b) / 9));
    }
  }
  report.samples.push({ viewport, name, image, ...data });
  await fs.writeFile(path.join(evidence, "composition.json"), JSON.stringify(report, null, 2));
  console.log(viewport, name, data.hud ?? "");
  if (baseline || !["fan", "wall", "wall-inspector", "convergence"].includes(name)) return;
  try {
    const inquiry = data.sections.find(section => section.key === "inquiry");
    const inspector = data.sections.find(section => section.key === "inspector");
    assert(inquiry && inspector, `${name} inquiry and inspector rendered`);
    assert(inquiry.effectiveOpacity >= .98, `${name} inquiry is fully visible`);
    assert.equal(inquiry.controls.length, 9, `${name} renders both CTAs and all seven industries`);
    const [x, y, w, h] = inquiry.bounds;
    const [ix, iy, iw, ih] = inspector.bounds;
    assert(y >= data.usable[0] - 1 && y + h <= data.usable[1] + 1, `${name} inquiry copy clears the navigation`);
    assert(x + w <= ix + 1 || ix + iw <= x + 1 || y + h <= iy + 1 || iy + ih <= y + 1,
      `${name} inquiry and inspector must not overlap`);
    assert(inquiry.controls.every(control => control.hit && !control.inert && control.bounds[1] >= data.usable[0] - 1 &&
      control.bounds[1] + control.bounds[3] <= data.usable[1] + 1), `${name} inquiry controls clear both navigation and inspector`);
    assert(inspector.controls.some(control => control.hit && !control.inert && control.label.includes("step")), `${name} inspector control receives input`);
    assert(data.primaryFillRgb?.every(channel => channel >= 190), `${name} primary CTA fill stays clear of dark foreground overlays`);
    if (name === "fan") assert(Number(data.layers.find(layer => layer.name === "brainCanvas")?.opacity) <= .01,
      "Fan hold is clear of outgoing particle scattering");
  } catch (error) {
    report.errors.push({ label: viewport, sample: name, message: error.message });
    console.log(viewport, error.message);
  }
}

async function park(page, fraction, beat) {
  await page.evaluate(fraction => {
    const continuum = document.querySelector(".bp-continuum-band");
    let y;
    if (typeof fraction === "number") {
      y = continuum.getBoundingClientRect().top + scrollY + (continuum.offsetHeight - innerHeight) * fraction;
    } else if (fraction === "end") {
      y = document.documentElement.scrollHeight - innerHeight;
    } else {
      const [selector, offset] = Array.isArray(fraction) ? fraction : [fraction, 0];
      const section = document.querySelector(selector).getBoundingClientRect();
      y = section.top + scrollY - 72 + offset * section.height;
    }
    scrollTo({ top: y, behavior: "instant" });
  }, fraction);
  if (beat) await page.waitForFunction(beat => document.querySelector(".bp-fibres-hud-stage p")?.textContent.startsWith(beat + "/"), beat, { timeout: 9000 });
  await page.waitForTimeout(550);
}

const sizes = settledCopy ? [[1280, 665, 1.5]] : baseline ? [[1280, 665, 1.5], [1440, 750, 1], [1280, 720, 1]] : [
  [1280, 665, 1.5], [1280, 600, 1], [1440, 750, 1], [1920, 1080, 1], [768, 1024, 1], [390, 844, 1], [390, 650, 1],
];
try {
  for (const [width, height, deviceScaleFactor] of sizes) {
    const label = `${width}x${height}${deviceScaleFactor > 1 ? "-founder" : ""}`;
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor, isMobile: width < 600, hasTouch: width < 800 });
    try {
      await context.route("**/*", route => {
        const url = new URL(route.request().url());
        return url.origin === origin && !url.pathname.startsWith("/api/") ? route.continue() : route.abort();
      });
      await context.addInitScript(() => localStorage.setItem("starx_consent", JSON.stringify({ essential: true, analytics: false, version: "1.0" })));
      const page = await context.newPage();
      page.on("pageerror", error => report.errors.push({ label, message: error.message }));
      const cdp = await context.newCDPSession(page);
      const response = await page.goto(origin, { waitUntil: "load", timeout: 60000 });
      if (!response?.ok()) throw new Error("Production preview unavailable");
      await page.waitForFunction(() => document.querySelector(".bp-ambrel-canvas")?.dataset.renderTier);
      const scenes = settledCopy ? all.filter(([name]) => ["brush", "hourglass"].includes(name)) : !baseline && deviceScaleFactor > 1 ? all : all.filter(([name]) =>
        ["wall-entry", "wall", "wall-exit", ...(baseline ? [] : ["brain", "dive", "explorer", "workspace", "liquid-glass-cta", "footer-end"])].includes(name));
      for (const [name, fraction, beat] of scenes) {
        await park(page, fraction, beat);
        if (name === "brush" || name === "hourglass") {
          const copy = name === "brush" ? ".bp-ambrel-copy-b" : ".bp-ambrel-copy-c";
          const text = name === "brush" ? "Shaped by 19 categories and 153 business types." : "From first message to booking options and a CRM record.";
          await page.waitForFunction(({ copy, text }) => document.querySelector(`${copy} h2`)?.textContent.trim() === text,
            { copy, text }, { timeout: 6000 });
        }
        await capture(page, cdp, label, name);
        if (name === "wall") {
          await page.getByRole("button", { name: "Inspect step", exact: true }).click();
          await page.getByRole("region", { name: "Energy Fibres stage inspector" }).waitFor();
          await capture(page, cdp, label, "wall-inspector");
          if (!baseline) {
            const group = page.locator(".bp-ambrel-copy-a");
            const primary = group.getByRole("link", { name: "Explore StarX Flow" });
            const secondary = group.getByRole("link", { name: "Book a demo" });
            await primary.click({ trial: true, timeout: 5000 });
            await secondary.click({ trial: true, timeout: 5000 });
            const chooser = group.getByRole("button", { name: "Real estate", exact: true });
            await chooser.click({ timeout: 5000 });
            const selected = await chooser.getAttribute("aria-pressed");
            if (selected !== "true") throw new Error("Wall selector did not update the operational example");
            const inspector = page.getByRole("region", { name: "Energy Fibres stage inspector" });
            const lastStage = inspector.getByRole("button", { name: "08 · Iris", exact: true });
            await lastStage.click({ trial: true, timeout: 5000 });
            const drawerScroll = await inspector.evaluate(el => el.scrollTop);
            if (height <= 650 && width < 600) await capture(page, cdp, label, "wall-inspector-scrolled");
            await inspector.evaluate(el => { el.scrollTop = 0; });
            report.actions.push({ viewport: label, primary: await primary.getAttribute("href"), secondary: await secondary.getAttribute("href"), selected, inspectorFinalStepReachable: true, drawerScroll });
            await group.getByRole("button", { name: "Beauty and salons", exact: true }).click();
          }
          await page.keyboard.press("Escape");
          const hide = page.getByRole("button", { name: "Hide step", exact: true });
          if (await hide.isVisible()) await hide.click();
        }
      }
      if (!baseline && !settledCopy && deviceScaleFactor > 1) {
        await park(page, .6151, "02");
        await page.setViewportSize({ width: 1120, height: 620 });
        await park(page, .6151, "02");
        await capture(page, cdp, "1120x620", "wall-live-resize");
        for (const zoom of [1.1, 1.25, 2]) {
          await cdp.send("Emulation.setDeviceMetricsOverride", { width: Math.round(width / zoom), height: Math.round(height / zoom),
            screenWidth: width, screenHeight: height, deviceScaleFactor: zoom, mobile: false });
          const live = await page.evaluate(() => !matchMedia("(max-height: 550px) and (orientation: landscape), (max-height: 500px)").matches);
          if (live) await park(page, .6151, "02");
          else {
            await page.locator('.bp-continuum-band[data-fallback="true"]').waitFor();
            await park(page, "#scene-flow .bp-ambrel-copy");
          }
          await capture(page, cdp, label, `zoom-${zoom}-${live ? "wall" : "fallback"}`);
          if (!live && zoom === 2) {
            const primary = page.locator(".bp-ambrel-copy-a").getByRole("link", { name: "Explore StarX Flow" });
            await primary.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
            await primary.click({ trial: true, timeout: 5000 });
            await capture(page, cdp, label, "zoom-2-fallback-actions");
          }
        }
      }
    } catch (error) {
      report.errors.push({ label, message: error.message });
      console.log(label, error.message);
    } finally {
      await context.close();
      await fs.writeFile(path.join(evidence, "composition.json"), JSON.stringify(report, null, 2));
    }
  }
} finally {
  await browser.close();
}
if (report.errors.length) process.exitCode = 1;
