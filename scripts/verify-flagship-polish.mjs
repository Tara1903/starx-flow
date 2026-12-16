import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { chromium } from "playwright";

// Capture the rendered viewport even when a webfont from an offscreen chapter is still pending.
process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY = "1";

const origin = process.env.STARX_FLAGSHIP_PREVIEW ?? "http://127.0.0.1:3100";
const directory = process.env.STARX_FLAGSHIP_EVIDENCE ?? "docs/flagship-experience/final-polish/evidence";
const baseline = process.argv.includes("--baseline");
const quick = process.argv.includes("--quick");
const configOnly = process.argv.includes("--config-only");
const densityOnly = process.argv.includes("--density-only");
const skipConfig = process.argv.includes("--skip-config");
const artOnly = process.argv.includes("--art-only");
const layoutsOnly = process.argv.includes("--layouts-only");
const resume = process.argv.includes("--resume");
const output = path.join(directory, baseline ? "before" : "after");
const reportPath = path.join(output, densityOnly ? "scroll-density.json" : configOnly ? "configurator-browser.json" : "polish-browser.json");
await fs.mkdir(output, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=d3d11"] });
const sessions = new WeakMap();
const buildId = (await fs.readFile(".next/BUILD_ID", "utf8").catch(() => "development")).trim();
const report = { origin, buildId, baseline, configOnly, viewports: [], formations: [], scrollDensity: [], interactions: [], errors: [] };
if (resume) {
  const prior = await fs.readFile(reportPath, "utf8").then(JSON.parse).catch(() => null);
  if (prior?.buildId === buildId) report.formations = prior.formations ?? [];
}
const formations = [
  ["fan", .585], ["wall", .609], ["convergence", .642], ["brush", .676],
  ["beam", .746], ["hourglass", .801], ["braided-tube", .860], ["iris", .910],
];

async function continuum(page, progress, wait = 360) {
  await page.evaluate(progress => {
    const track = document.querySelector(".bp-continuum-band");
    if (!track) throw new Error("Missing homepage continuum");
    scrollTo({
      top: scrollY + track.getBoundingClientRect().top + (track.offsetHeight - innerHeight) * progress,
      behavior: "instant",
    });
  }, progress);
  await page.waitForTimeout(wait);
}
async function section(page, id) {
  const target = page.locator(`#${id}`);
  await target.evaluate(el => el.scrollIntoView({ block: "start", behavior: "instant" }));
  await page.waitForTimeout(220);
  return target;
}
async function capture(page, name) {
  const file = path.join(output, `${name}.jpg`);
  await fs.writeFile(file, await viewportScreenshot(page, 87));
  return file;
}
async function viewportScreenshot(page, quality) {
  let session = sessions.get(page);
  if (!session) {
    session = await page.context().newCDPSession(page);
    sessions.set(page, session);
  }
  let timer;
  try {
    const result = await Promise.race([
      session.send("Page.captureScreenshot", { format: "jpeg", quality, captureBeyondViewport: false }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Composited browser frame timed out")), 35000); }),
    ]);
    return Buffer.from(result.data, "base64");
  } finally {
    clearTimeout(timer);
  }
}
async function verifyConfigurator(page, device) {
  const config = await section(page, "scene-configurator");
  const vessel = config.locator(".bp-config-vessel");
  const business = config.getByLabel("Business type", { exact: true });
  const screen = vessel.locator(".bp-product-screen img");
  const controls = vessel.locator(".bp-config-controls");
  const paletteStates = [
    ["beauty-salons", "beauty", "appointments"], ["dental-clinics", "healthcare", "calendar"],
    ["gyms-fitness", "fitness", "automation"], ["real-estate", "property", "crm"],
  ];
  const search = config.locator("#bp-config-search");
  assert.equal(await config.getByLabel("Search business types").count(), 1);
  await search.fill("healthcare");
  await config.getByRole("status").waitFor();
  assert(await business.locator('option[value="dental-clinic"]').count());
  assert.equal(await business.locator('option[value="gym"]').count(), 0);
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("zz no industry zz");
  await page.waitForFunction(() => document.querySelector(".bp-config-search-status")?.textContent === "0 matches");
  assert.equal(await config.getByRole("status").innerText(), "0 matches");
  assert.equal(await business.inputValue(), "beauty-salons");
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Backspace");
  assert.equal(await search.inputValue(), "");
  await page.evaluate(() => document.activeElement?.blur());
  for (const [industry, palette, asset] of paletteStates) {
    await business.selectOption(industry);
    assert.equal(await vessel.getAttribute("data-light"), palette);
    assert.match(await screen.getAttribute("src"), new RegExp(`/${asset}\\.webp$`));
    await screen.scrollIntoViewIfNeeded();
    await screen.evaluate(img => img.decode());
    await page.waitForFunction(
      palette => Number(getComputedStyle(document.querySelector(`.bp-config-spectrum[data-palette="${palette}"]`)).opacity) >= .99,
      palette,
    );
    await vessel.screenshot({ path: path.join(output, `${device}-glass-${palette}.jpg`), type: "jpeg", quality: 88 });
  }
  const geometry = await vessel.evaluate(el => {
    const box = el.getBoundingClientRect();
    const controls = el.querySelector(".bp-config-controls").getBoundingClientRect();
    const screen = el.querySelector(".bp-product-screen").getBoundingClientRect();
    const image = el.querySelector(".bp-product-screen img");
    const filters = getComputedStyle(image).filter;
    return {
      width: box.width, height: box.height, radius: parseFloat(getComputedStyle(el).borderRadius),
      controlsWidth: controls.width, screenWidth: screen.width, controlsBottom: controls.bottom,
      screenTop: screen.top, screenOffset: screen.top - box.top, filters,
      minChoiceTarget: Math.min(...[...el.querySelectorAll(".bp-config-choices button")].map(button => button.getBoundingClientRect().height)),
    };
  });
  assert.equal(geometry.filters, "none");
  assert(geometry.radius >= 28 && geometry.radius <= 36);
  assert(geometry.minChoiceTarget >= 44, JSON.stringify(geometry));
  let pointer = null;
  if (device === "desktop") {
    assert(geometry.width >= 1240 && geometry.width <= 1360, JSON.stringify(geometry));
    assert(geometry.height >= 580 && geometry.height <= 680, JSON.stringify(geometry));
    const stable = await controls.boundingBox();
    const box = await vessel.boundingBox();
    await page.mouse.move(box.x + box.width - 25, box.y + 50);
    await page.waitForFunction(() => parseFloat(document.querySelector(".bp-config-vessel").style.getPropertyValue("--glass-x")) > 8);
    assert.deepEqual(await controls.boundingBox(), stable);
    pointer = await vessel.evaluate(el => ({
      lightX: parseFloat(el.style.getPropertyValue("--glass-x")),
      yaw: parseFloat(el.style.getPropertyValue("--glass-ry")),
      transition: getComputedStyle(el.querySelector(".bp-config-spectrum")).transitionDuration,
    }));
    assert(pointer.lightX <= 12 && pointer.yaw <= 2.4);
    await capture(page, "desktop-glass-pointer");
    await page.mouse.move(3, 3);
    await page.waitForFunction(() => parseFloat(document.querySelector(".bp-config-vessel").style.getPropertyValue("--glass-x")) === 0);
  } else {
    assert(geometry.controlsBottom <= geometry.screenTop, JSON.stringify(geometry));
    assert(geometry.screenOffset < 700, JSON.stringify(geometry));
  }
  await business.selectOption("dental-clinics");
  await config.getByRole("button", { name: /WhatsApp/ }).click();
  await config.getByRole("button", { name: "Organize customers and leads" }).click();
  assert.match(await screen.getAttribute("src"), /\/crm\.webp$/);
  assert.match(await config.locator(".bp-config-context").innerText(), /Interest only/);
  const expand = config.getByRole("button", { name: "Expand product view" });
  await expand.click();
  await config.getByRole("dialog", { name: "Inspect CRM" }).waitFor();
  await page.keyboard.press("Escape");
  await config.getByRole("dialog").waitFor({ state: "hidden" });
  assert(await expand.evaluate(el => document.activeElement === el));
  await capture(page, `${device}-configurator-reactive`);
  report.interactions.push({ device, configurator: { paletteStates, geometry, pointer, search: true, objective: true, pendingChannel: true, inspection: true } });
  console.log(device, "glass configurator", { width: Math.round(geometry.width), height: Math.round(geometry.height), imageOffset: Math.round(geometry.screenOffset), pointer });
}
async function colours(bytes) {
  const { data } = await sharp(bytes).trim({ background: "#06070b", threshold: 8 }).resize({ width: 480, withoutEnlargement: true }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const counts = { green: 0, blue: 0, violet: 0, pink: 0, amber: 0, brightNeutral: 0, visible: 0 };
  for (let i = 0; i < data.length; i += 3) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    const hi = Math.max(r, g, b), lo = Math.min(r, g, b);
    if (hi < 52) continue;
    counts.visible++;
    if (hi > 183 && (hi - lo) < 29) counts.brightNeutral++;
    if ((hi - lo) < 17) continue;
    const h = (hi === r ? (g - b) / (hi - lo) : hi === g ? 2 + (b - r) / (hi - lo) : 4 + (r - g) / (hi - lo)) * 60;
    const hue = (h + 360) % 360;
    const family = hue < 25 || hue > 290 ? "pink" : hue < 72 ? "amber" : hue < 167 ? "green" : hue < 244 ? "blue" : "violet";
    counts[family]++;
  }
  return counts;
}
async function measureScrollDensity(page, device) {
  const { height, max } = await page.evaluate(() => ({
    height: innerHeight,
    max: document.documentElement.scrollHeight - innerHeight,
  }));
  let previous;
  let longestLowChange = 0;
  let lowChange = 0;
  const samples = [];
  for (let y = 0; ; y = Math.min(max, y + Math.round(height / 2))) {
    await page.evaluate(y => scrollTo({ top: y, behavior: "instant" }), y);
    await page.waitForTimeout(210);
    const bytes = await viewportScreenshot(page, 58);
    const pixels = await sharp(bytes).resize(40, 36, { fit: "fill" }).removeAlpha().raw().toBuffer();
    const shift = previous ? pixels.reduce((sum, value, index) => sum + Math.abs(value - previous[index]), 0) / pixels.length : null;
    const litShare = pixels.filter(value => value >= 45).length / pixels.length;
    const scene = await page.evaluate(() => {
      const node = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
      return node?.closest("section[id]")?.id ?? node?.closest("footer")?.className ?? node?.closest(".bp-continuum-band")?.className ?? "transition";
    });
    const low = shift !== null && shift < 2.5 && litShare < .17;
    lowChange = low ? lowChange + 1 : 0;
    longestLowChange = Math.max(longestLowChange, lowChange);
    samples.push({ y, scene, pixelDelta: shift === null ? null : +shift.toFixed(2), litShare: +litShare.toFixed(3), low });
    previous = pixels;
    if (y === max) break;
  }
  report.scrollDensity.push({ device, height, scrollableViewports: +(max / height).toFixed(2), longestLowChangeViewports: longestLowChange / 2, samples });
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
}
async function verifyDesktop(page, device) {
  await continuum(page, .13);
  await capture(page, `${device}-dive`);
  await continuum(page, .33);
  const nodes = page.locator(".bp-explorer-index-btn");
  assert.equal(await nodes.count(), 11);
  await capture(page, `${device}-neural-index`);
  const selected = nodes.first();
  await selected.click();
  await page.getByRole("button", { name: "Back to Network" }).waitFor();
  await page.getByRole("button", { name: /Policy question/ }).click();
  await capture(page, `${device}-neural-detail`);
  await page.keyboard.press("Escape");
  await selected.waitFor();
  await continuum(page, .978);
  const workspace = page.locator("#scene-workspace");
  await workspace.getByRole("tab", { name: "Overview" }).waitFor();
  await capture(page, `${device}-command-centre`);
  if (baseline) return;
  const expand = workspace.getByRole("button", { name: "Expand product view" });
  await expand.click();
  const modal = page.getByRole("dialog", { name: "Inspect Overview" });
  await modal.getByRole("button", { name: "Zoom in" }).click();
  await capture(page, `${device}-command-inspect`);
  await page.keyboard.press("Escape");
  await modal.waitFor({ state: "hidden" });
  assert(await expand.evaluate(el => el === document.activeElement));
  report.interactions.push(`${device}: capture expansion, zoom and Escape focus return`);
  if (!skipConfig) await verifyConfigurator(page, device);
  const workforce = await section(page, "scene-ai-workforce");
  await workforce.getByRole("button", { name: /Services and policies/ }).click();
  assert.equal(await workforce.locator(".bp-lgf-shot-sapphire").getAttribute("data-source"), "1");
  await capture(page, `${device}-knowledge-layer`);
  await workforce.getByRole("button", { name: "Take over conversation" }).click();
  assert.equal(await workforce.locator(".bp-lgf-shot-amethyst").getAttribute("data-staff"), "true");
  await capture(page, `${device}-staff-takeover`);
  const lab = await section(page, "scene-product-lab");
  await lab.getByRole("tab", { name: "Automation" }).click();
  await lab.getByRole("button", { name: "Run sample rule" }).click();
  await lab.getByRole("status").waitFor();
  await capture(page, `${device}-product-lab`);
  const industry = await section(page, "scene-industries");
  await industry.getByRole("button", { name: "Real estate", exact: true }).click();
  await industry.getByRole("button", { name: "Next workflow stage" }).click();
  assert.match(await industry.locator(".bp-theatre-signal").innerText(), /Knowledge Base/);
  await capture(page, `${device}-industry-progression`);
  const phone = await section(page, "scene-mobile");
  await phone.getByRole("button", { name: "Calendar", exact: true }).click();
  await capture(page, `${device}-android-inspect`);
  const ecosystem = await section(page, "scene-ecosystem");
  await ecosystem.getByRole("button", { name: /WhatsApp/ }).click();
  assert.match(await ecosystem.locator(".bp-flagship-panel").innerText(), /subject to meta approval/i);
  assert.equal(await page.locator(".bp-exp-nav:visible,.bp-exp-mobile-wrap:visible").count(), 0);
  await capture(page, `${device}-provider-path`);
  const trust = await section(page, "scene-trust");
  for (const name of ["Database access boundaries", "Credential protection", "Human oversight", "Audit & Data Portability"]) {
    await trust.getByRole("button", { name }).click();
    assert.equal(await trust.getByRole("button", { name }).getAttribute("aria-pressed"), "true");
  }
  await trust.getByRole("button", { name: "Credential protection" }).click();
  await capture(page, `${device}-security-planes`);
  const plan = await section(page, "scene-plan");
  await plan.getByLabel("Billing period").selectOption("annual");
  assert.match(await plan.locator(".bp-flagship-price").innerText(), /year/);
  await capture(page, `${device}-plan-annual`);
  await page.getByRole("heading", { name: "Let your business flow." }).scrollIntoViewIfNeeded();
  await capture(page, `${device}-cta`);
  await page.locator(".bp-footer").evaluate(el => el.scrollIntoView({ block: "start" }));
  await capture(page, `${device}-footer`);
  assert.equal(await page.locator(".bp-exp-nav:visible,.bp-exp-mobile-wrap:visible").count(), 0);
  report.interactions.push(`${device}: fixture business/channel/objective, knowledge layer, staff route, rule, workflow stage, Android screen, provider, five control planes and canonical annual estimate`);
}

try {
  const mainSizes = [[1440, 900], [390, 844]];
  const otherSizes = [[360, 800], [412, 915], [320, 700], [768, 1024], [1024, 768], [1920, 1080]];
  const dimensions = layoutsOnly ? otherSizes : quick || baseline || configOnly || densityOnly || artOnly ? mainSizes : [...mainSizes, ...otherSizes];
  for (const [width, height] of dimensions) {
    const primary = width === 1440 || width === 390;
    const device = width === 1440 ? "desktop" : width === 390 ? "mobile" : `${width}x${height}`;
    const touch = width <= 1024;
    const ctx = await browser.newContext({ viewport: { width, height }, isMobile: width < 768, hasTouch: touch });
    await ctx.route("**/*", route => {
      const url = new URL(route.request().url());
      return url.origin === origin && !url.pathname.startsWith("/api/") && !url.pathname.startsWith("/_vercel/") ? route.continue() : route.abort();
    });
    await ctx.addInitScript(() => localStorage.setItem("starx_consent", JSON.stringify({ essential: true, analytics: false, version: "1.0" })));
    if (configOnly) await ctx.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...args) {
        return type === "webgl" || type === "webgl2" ? null : getContext.call(this, type, ...args);
      };
    });
    const page = await ctx.newPage();
    page.on("pageerror", error => report.errors.push({ device, message: error.message }));
    page.on("console", message => {
      if (/shader error|validate_status|framebuffer.*incomplete/i.test(message.text())) report.errors.push({ device, message: message.text().slice(0,1900) });
    });
    assert.equal((await page.goto(origin, { waitUntil: "load", timeout: 90000 })).status(), 200);
    if (configOnly) await page.locator(".bp-continuum-band[data-fallback=true]").waitFor();
    else await page.locator(".bp-brain-canvas").waitFor();
    if (densityOnly) {
      await page.waitForTimeout(950);
      await measureScrollDensity(page, device);
    } else if (configOnly) {
      await verifyConfigurator(page, device);
    } else if (primary) {
      await page.waitForTimeout(900);
      await capture(page, `${device}-hero`);
      for (const [formation, progress] of formations) {
        if (report.formations.some(sample => sample.device === device && sample.formation === formation)) continue;
        await continuum(page, progress);
        await capture(page, `${device}-fibres-${formation}`);
        const conceal = await page.addStyleTag({ content: ".bp-brain-band,.bp-ambrel-layer,.bp-ambrel-dash-wrap,.bp-exp-nav,.bp-exp-mobile-wrap,.sx-nav,.sx-nav-root,.sx-nav-mobile {visibility:hidden!important}" });
        const box = await page.locator(".bp-ambrel-canvas").boundingBox();
        assert(box);
        const viewportBytes = await viewportScreenshot(page, 88);
        const bytes = await sharp(viewportBytes).extract({
          left: Math.round(Math.max(0, box.x)) + 4, top: Math.round(Math.max(0, box.y)) + 80,
          width: Math.round(Math.min(box.width, width)) - 8, height: Math.round(Math.min(box.height, height)) - 150,
        }).jpeg({ quality: 90 }).toBuffer();
        await conceal.evaluate(el => el.remove());
        await sharp(bytes).jpeg({ quality: 88 }).toFile(path.join(output,`${device}-fibre-art-${formation}.jpg`));
        report.formations.push({ device, formation, progress, ...await colours(bytes) });
        await fs.writeFile(reportPath, JSON.stringify(report, null, 2));
      }
      if (!artOnly) await verifyDesktop(page,device);
    } else {
      await continuum(page,.133);
      await page.locator(".bp-dive-step-btn[data-active=true]").click();
      await continuum(page,.33);
      await page.locator(".bp-explorer-index-btn").first().click();
      await page.getByRole("button", { name: "Back to Network" }).click();
      await continuum(page,.66);
      await page.getByRole("button", { name: "Inspect step" }).click();
      const inspector = page.getByRole("region", { name: "Energy Fibres stage inspector" });
      await inspector.waitFor();
      const dock = page.locator(".sx-nav-mobile:visible");
      if (await dock.count() === 1) {
        const inspectorBox = await inspector.boundingBox();
        const dockBox = await dock.boundingBox();
        assert(inspectorBox && dockBox);
        const clearance = dockBox.y - (inspectorBox.y + inspectorBox.height);
        assert(clearance >= 0, `${device}: the interaction inspector overlaps the navigation dock`);
        report.interactions.push({ device, inspectorDockClearance: clearance });
      }
      assert.equal(await page.locator(".bp-exp-mobile-wrap:visible").count(), 0);
      await capture(page,`${device}-live-inspector`);
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    report.viewports.push({ device, width, height, overflow, live: true });
    assert.equal(overflow,0,device);
    await ctx.close();
    await fs.writeFile(reportPath, JSON.stringify(report,null,2));
  }
  assert.deepEqual(report.errors, []);
} catch (error) {
  report.failure = error.message;
  throw error;
} finally {
  await fs.writeFile(reportPath, JSON.stringify(report,null,2));
  await browser.close();
}
