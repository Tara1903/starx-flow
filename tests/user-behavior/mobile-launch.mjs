import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import path from "node:path";
const origin = "http://127.0.0.1:3243";
const output = path.resolve("test-results/mobile-launch");
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
try {
  for (const width of [390, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 900 }, reducedMotion: "reduce" });
    await context.route("**/*", r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(origin + "/app");
    await page.getByRole("heading", { name: /your workspace/i }).waitFor();
    for (const screenshot of ["/android-dashboard.webp", "/android-leads.webp", "/android-calendar.webp"]) {
      const image = page.locator(`img[src="${screenshot}"]`);
      await image.scrollIntoViewIfNeeded();
      assert.ok(await image.evaluate(async element => { await element.decode(); return element.naturalWidth > 0; }));
    }
    assert.ok(await page.getByText(/Version 1\.0\.0 · Build 6/).count() >= 1);
    assert.equal(await page.locator('a[href="/api/downloads/android"]').count(), 0);
    assert.equal(await page.locator('img[src="/assets/starx-flow-android-download.svg"]').count(), 0);
    assert.equal((await context.request.get(origin + "/api/downloads/android")).status(), 404);
    assert.ok(await page.getByText("Google Play - Coming soon").count() >= 1);
    assert.ok(await page.getByText("Apple App Store - Coming soon").count() >= 1);
    assert.equal(await page.locator('a[href$=".apk"]').count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(output, width + "-app.png"), fullPage: true });
    await page.getByRole("button", { name: "Discover the mobile app" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByText("Your workspace goes with you.").waitFor();
    await page.screenshot({ path: path.join(output, width + "-dialog.png") });
    await page.keyboard.press("Escape");
    assert.equal(await dialog.isVisible(), false);
    await page.getByRole("button", { name: "Discover the mobile app" }).click();
    await dialog.getByRole("link", { name: "Explore mobile app" }).click();
    assert.equal(await dialog.isVisible(), false);
    await page.goto(origin + "/login");
    assert.equal(await page.getByRole("button", { name: "Discover the mobile app" }).count(), 0);
    assert.deepEqual(errors, []);
    await context.close();
  }
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  await context.route("**/*", r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
  await context.addInitScript(() => {
    localStorage.setItem("starx_consent", JSON.stringify({ version: "1.0", essential: true, analytics: false, timestamp: new Date().toISOString() }));
    const original = window.setTimeout;
    window.setTimeout = (handler, delay, ...args) => original.call(window, handler, delay === 45000 ? 250 : delay, ...args);
  });
  const page = await context.newPage();
  await page.goto(origin);
  await page.waitForTimeout(2000);
  assert.equal(await page.getByRole("dialog").count(), 0);
  await page.evaluate(() => window.scrollTo(0, window.innerHeight + 200));
  await page.getByRole("dialog").getByText("Your workspace goes with you.").waitFor({ timeout: 10000 });
  await page.keyboard.press("Escape");
  await page.reload();
  await page.waitForTimeout(2000);
  await page.evaluate(() => window.scrollTo(0, window.innerHeight + 200));
  await page.waitForTimeout(500);
  assert.equal(await page.getByRole("dialog").count(), 0);
  await context.close();
} finally { await browser.close(); }
console.log("Mobile launch browser checks passed");
