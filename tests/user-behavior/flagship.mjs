import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";

// Run against the loopback-only production build started by the fixture suite.
const origin = "http://127.0.0.1:3243";
const out = resolve(process.env.DESIGN_EVIDENCE_DIR || "test-results/flagship");
await mkdir(out, { recursive: true });
const args =
  process.platform === "win32"
    ? ["--enable-gpu", "--use-angle=d3d11"]
    : ["--enable-unsafe-swiftshader"];
const browser = await chromium.launch({ args });
const metrics = [];

async function elementHash(page, selector) {
  const buf = await page.locator(selector).first().screenshot();
  return createHash("sha256").update(buf).digest("hex");
}

try {
  for (const width of [320, 390, 430, 768, 1024, 1280, 1440, 1920]) {
    const record = width === 1440 || width === 390;
    const viewport = { width, height: width < 768 ? 844 : 900 };
    const context = await browser.newContext({
      viewport,
      hasTouch: width < 768,
      ...(record ? { recordVideo: { dir: out, size: viewport } } : {}),
    });
    await context.route("**/*", (r) =>
      new URL(r.request().url()).origin === origin ? r.continue() : r.abort(),
    );
    const page = await context.newPage();
    await page.addInitScript(() => {
      localStorage.setItem(
        "starx_consent",
        JSON.stringify({
          version: "1.0",
          essential: true,
          analytics: false,
          timestamp: new Date().toISOString(),
        }),
      );
      window.flowMetrics = { lcp: 0, cls: 0, interactionMs: 0, clsSources: [] };
      for (const type of [
        "largest-contentful-paint",
        "layout-shift",
        "event",
      ]) {
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) {
            if (type === "layout-shift" && !e.hadRecentInput) {
              window.flowMetrics.cls += e.value;
              const src = (e.sources || []).map((s) => s.node ? s.node.tagName + "." + (s.node.className || "").toString().slice(0, 40) : "unknown");
              window.flowMetrics.clsSources.push({ value: e.value, startTime: Math.round(e.startTime), src });
            }
            if (type === "largest-contentful-paint")
              window.flowMetrics.lcp = e.startTime;
            if (type === "event" && e.interactionId)
              window.flowMetrics.interactionMs = Math.max(
                window.flowMetrics.interactionMs,
                e.duration,
              );
          }
        }).observe({ type, buffered: true, durationThreshold: 16 });
      }
    });
    await page.goto(origin, { waitUntil: "load" });
    const scene = page.locator(".sx-nav-scene");
    await scene
      .locator("[data-optical-drawn]")
      .first()
      .waitFor({ timeout: 25000 });
    await page.evaluate(() => document.fonts.ready);
    const consent = page.locator("#consent-essential-only");
    if (await consent.isVisible()) await consent.click();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
      `Horizontal overflow detected at width ${width}`,
    );

    if (record) {
      await page.screenshot({ path: join(out, width + "-homepage.png") });
    }

    // Verify WebGL optical navbar bends scrolling content underneath
    const navHashTop = await elementHash(page, ".sx-nav-bar");
    await page.evaluate(() => window.scrollTo({ top: 360, behavior: "instant" }));
    await page.waitForTimeout(250);
    const navHashScrolled = await elementHash(page, ".sx-nav-bar");
    assert.notEqual(
      navHashScrolled,
      navHashTop,
      `Navbar optical glass pixels must refract scrolling content at width ${width}`,
    );
    if (record) {
      await page.screenshot({ path: join(out, width + "-scrolled-refraction.png") });
    }

    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page
      .getByRole("button", { name: "Next sample workflow step" })
      .click();

    if (record) {
      await page.evaluate(() =>
        window.scrollTo({ top: 0, behavior: "instant" }),
      );
      const menu = scene.getByRole("button", {
        name: width < 768 ? "Menu" : "Product",
      });
      await menu.click();
      await page.locator("#site-links [data-optical-drawn]").waitFor();
      await page.waitForTimeout(250);
      await page.screenshot({
        path: join(out, width + "-layered-navigation.png"),
      });
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);
      await page.evaluate(async () => {
        for (let i = 0; i < 180; i++) {
          window.scrollBy({ top: 9, behavior: "instant" });
          await new Promise((r) => requestAnimationFrame(r));
        }
      });
    }

    metrics.push({ width, ...(await page.evaluate(() => window.flowMetrics)) });

    if (record) {
      for (const route of [
        "/product",
        "/pricing",
        "/integrations",
        "/login",
        "/demo",
        "/industries/beauty-salons",
      ]) {
        await page.goto(origin + route, { waitUntil: "load" });
        await page.waitForTimeout(250);
        await page.screenshot({
          path: join(out, width + route.replaceAll("/", "-") + ".png"),
        });
      }
    }

    const video = page.video();
    await context.close();
    if (video) {
      await video.saveAs(join(out, width + "-navigation.webm"));
      await video.delete();
    }
  }

  // Verify internal dashboard remains visually intact & functional
  const { startFixture, email, password } = await import("./fixture.mjs");
  const fixture = await startFixture();
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    await context.route("**/*", (r) =>
      [origin, "http://127.0.0.1:3242"].includes(
        new URL(r.request().url()).origin,
      )
        ? r.continue()
        : r.abort(),
    );
    const page = await context.newPage();
    await page.goto(origin + "/login");
    await page.getByLabel("Email or Username").first().fill(email);
    await page.getByLabel("Password", { exact: true }).first().fill(password);
    await page.getByTestId("login-submit-btn").click();
    await page.waitForURL("**/dashboard");
    const region = page.getByRole("region", { name: "Dashboard workspace" });
    await region.getByRole("heading").first().waitFor();
    for (const name of [
      "Home",
      "Inbox",
      "Customers",
      "AI Receptionist",
      "Calendar",
      "Settings",
    ]) {
      await page
        .locator("button[data-nav-item]")
        .filter({ has: page.getByText(name, { exact: true }) })
        .first()
        .click();
      await page.waitForTimeout(350);
      await page.screenshot({
        path: join(out, "workspace-" + name.replaceAll(" ", "-") + ".png"),
      });
    }
    await context.close();
  } finally {
    fixture.closeAllConnections();
    await new Promise((done) => fixture.close(done));
  }

  await writeFile(
    join(out, "browser-metrics.json"),
    JSON.stringify(metrics, null, 2),
  );
  console.log(metrics);
} finally {
  await browser.close();
}
