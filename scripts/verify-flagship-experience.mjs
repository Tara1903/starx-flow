import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

// Capture the rendered viewport even when a webfont from an offscreen chapter is still pending.
process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY = "1";

const origin = process.env.STARX_FLAGSHIP_PREVIEW ?? "http://127.0.0.1:3100";
const folder = process.env.STARX_FLAGSHIP_EVIDENCE ?? "docs/flagship-experience/evidence";
const fast = process.argv.includes("--focused");
const onlyFallback = process.argv.includes("--fallback-only");
const mobileOnly = process.argv.includes("--mobile-only");
const routesOnly = process.argv.includes("--routes-only");
const noCaptures = process.argv.includes("--no-captures");
const resume = process.argv.includes("--resume");
let demoPosts = 0;
const buildId = (await fs.readFile(".next/BUILD_ID", "utf8").catch(() => "development")).trim();
const report = { origin, buildId, input: "Chromium desktop and touch emulation; synthetic browser profile", screenshots: [], viewports: [], routes: [], interactions: [] };
if (mobileOnly || onlyFallback || routesOnly || resume) {
  const prior = await fs.readFile(path.join(folder, "browser-report.json"), "utf8").then(JSON.parse).catch(() => null);
  if (prior?.buildId === buildId) {
    report.screenshots = prior.screenshots;
    report.viewports = routesOnly || resume ? prior.viewports : prior.viewports.filter(item => item.device === "desktop");
    report.interactions = resume ? prior.interactions : routesOnly ? prior.interactions.filter(item => !item.startsWith("Pricing cadence")) : prior.interactions.filter(item => item.startsWith("desktop:"));
    if (resume) report.routes = prior.routes;
  }
}
const browser = await chromium.launch({ args: ["--use-angle=d3d11"] });
await fs.mkdir(folder, { recursive: true });

async function context(options = {}, consent = true) {
  const ctx = await browser.newContext(options);
  await ctx.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/demo") {
      assert.equal(route.request().method(), "POST");
      demoPosts++;
      return route.fulfill({ json: { success: true, referenceId: "flagship-browser-fixture" } });
    }
    return url.pathname.startsWith("/api/") || url.pathname.startsWith("/_vercel/") ? route.abort() : route.continue();
  });
  if (consent) await ctx.addInitScript(() => {
    localStorage.setItem("starx_consent", JSON.stringify({ essential: true, analytics: false, version: "1.0" }));
  });
  return ctx;
}

async function pageFor(ctx) {
  const page = await ctx.newPage();
  const faults = [];
  page.on("pageerror", error => faults.push(error.message));
  page.on("console", message => {
    if (message.type() === "error" && /Shader Error|VALIDATE_STATUS|GL_INVALID|framebuffer/i.test(message.text())) faults.push(message.text());
  });
  page.on("response", response => {
    if (response.status() >= 400 && /\.(webp|png|jpe?g|svg|woff2?)($|\?)/i.test(response.url())) faults.push(`Asset ${response.status()} ${response.url()}`);
  });
  return { page, faults };
}

async function open(page, route = "/") {
  const response = await page.goto(origin + route, { waitUntil: "domcontentloaded", timeout: 90000 });
  assert.equal(response?.status(), 200, route);
  await page.locator("main h1").first().waitFor({ state: "visible", timeout: 20000 });
}
async function capture(page, name) {
  if (noCaptures) return;
  const file = path.join(folder, `${name}.jpg`);
  await page.screenshot({ path: file, type: "jpeg", quality: 86 });
  report.screenshots.push(file);
}
async function continuum(page, fraction) {
  await page.locator(".bp-continuum-band").evaluate((element, fraction) => window.scrollTo({
    top: window.scrollY + element.getBoundingClientRect().top + (element.offsetHeight - innerHeight) * fraction,
    behavior: "instant",
  }), fraction);
  await page.waitForTimeout(530);
}
async function section(page, id) {
  const element = page.locator(`#${id}`);
  await element.evaluate(el => el.scrollIntoView({ block: "start", behavior: "instant" }));
  await page.waitForTimeout(270);
  return element;
}
function interaction(name) { report.interactions.push(name); console.log(name); }

try {
  const devices = [["desktop", 1440, 900], ["mobile", 390, 844]];
  for (const [device, width, height] of onlyFallback || routesOnly ? [] : mobileOnly ? devices.slice(1) : devices) {
    const mobile = device === "mobile";
    const browserContext = await context({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile });
    const { page, faults } = await pageFor(browserContext);
    await open(page);
    await page.locator(".bp-brain-canvas").waitFor();
    await page.waitForTimeout(2800);
    assert.equal(await page.locator("main h1").count(), 1);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    await capture(page, `${device}-01-hero`);
    if (mobile) {
      const toggle = page.getByRole("button", { name: "Open homepage chapters menu" });
      await toggle.click();
      await page.getByRole("navigation", { name: "Chapter quick navigation" }).waitFor();
      await page.keyboard.press("Escape");
      assert.equal(await toggle.getAttribute("aria-expanded"), "false");
      const dock = page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Menu" });
      await dock.click();
      await page.locator('#site-links a[href="/industries/beauty-salons"]').waitFor();
      await page.keyboard.press("Escape");
      assert.equal(await dock.getAttribute("aria-expanded"), "false");
      interaction("Touch viewport chapter navigation and Liquid Glass dock open and dismiss");
    } else {
      const product = page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Product", exact: true });
      await product.focus();
      await page.keyboard.press("Enter");
      const menu = page.locator("#site-links");
      await menu.getByRole("link", { name: /Product overview/ }).waitFor();
      await menu.getByRole("link", { name: /Calendar/ }).first().focus();
      await page.waitForTimeout(150);
      await capture(page, "desktop-product-mega-menu");
      await page.keyboard.press("Escape");
      assert.equal(await product.getAttribute("aria-expanded"), "false");
      await product.evaluate(el => el.blur());
      await page.mouse.move(width * .73, height * .42);
      await page.waitForTimeout(450);
      await capture(page, "desktop-01-pointer");
    }

    await continuum(page, .137);
    await page.locator(".bp-dive-step-btn").first().waitFor();
    await capture(page, `${device}-02-dive`);
    await continuum(page, .33);
    const regions = page.locator(".bp-explorer-index-btn");
    await regions.first().waitFor();
    assert.equal(await regions.count(), 11);
    await capture(page, `${device}-03-network`);
    const names = [];
    for (let i = 0; i < (mobile || fast ? 1 : 11); i++) {
      if (i) await continuum(page, .33);
      const region = regions.nth(i);
      names.push(await region.locator(".bp-explorer-index-title").textContent());
      await region.click();
      await page.getByRole("button", { name: "Back to Network" }).waitFor();
      if (i === 0 || i === 3 || i === 7) await capture(page, `${device}-03-detail-${i + 1}`);
      if (i % 2 === 0) await page.keyboard.press("Escape");
      else await page.getByRole("button", { name: "Back to Network" }).click();
      await regions.first().waitFor();
    }
    interaction(`${device}: neural details opened and returned (${names.join(", ")})`);
    await continuum(page, .52);
    await capture(page, `${device}-04-scattering`);
    await continuum(page, .614);
    const hud = page.locator(".bp-fibres-hud");
    await hud.waitFor();
    await hud.getByRole("button", { name: "Inspect step" }).click();
    await page.getByRole("region", { name: "Energy Fibres stage inspector" }).waitFor();
    await capture(page, `${device}-04-wall`);
    for (const [label, position] of [["brush", .681], ["beam", .742], ["hourglass", .802], ["loop", .86], ["iris", .91]]) {
      await continuum(page, position);
      await capture(page, `${device}-04-${label}`);
    }
    await continuum(page, .976);
    const workspace = page.locator("#scene-workspace");
    await workspace.getByRole("tab", { name: "Overview" }).waitFor();
    await capture(page, `${device}-05-workspace`);
    await workspace.getByRole("tab", { name: "Calendar" }).click();
    await workspace.getByRole("button", { name: /11:30/ }).click();
    assert.equal(await workspace.getByRole("tab", { name: "Calendar" }).getAttribute("aria-selected"), "true");
    interaction(`${device}: fibres inspector and Command Centre calendar`);

    const config = await section(page, "scene-configurator");
    await config.getByLabel("Business type", { exact: true }).selectOption("dental-clinics");
    await config.getByRole("button", { name: /WhatsApp/ }).click();
    await config.getByText(/Interest only/).waitFor();
    await config.getByRole("button", { name: "Organize customers and leads" }).click();
    await config.getByRole("link", { name: "CRM" }).waitFor();
    await capture(page, `${device}-06-configurator`);
    const workforce = await section(page, "scene-ai-workforce");
    await workforce.getByRole("button", { name: "Services and policies", exact: true }).click();
    await workforce.getByRole("button", { name: "Operating policy", exact: true }).click();
    await workforce.getByText("Selected sample source").waitFor();
    await workforce.getByRole("button", { name: "Take over conversation" }).click();
    await workforce.getByText("Staff reply · AI paused").waitFor();
    await workforce.getByText("Staff reply · AI paused").scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await capture(page, `${device}-07-workforce`);
    const lab = await section(page, "scene-product-lab");
    await lab.getByRole("tab", { name: "Unified Inbox" }).click();
    await lab.getByText("Staff reply · AI paused").waitFor();
    await lab.getByRole("tab", { name: "Automation" }).click();
    await lab.getByRole("button", { name: "Condition" }).click();
    await capture(page, `${device}-08-lab`);
    await lab.getByRole("tab", { name: "Orders and tasks" }).click();
    await lab.getByRole("button", { name: "Complete sample task" }).click();
    await lab.getByText("Example task completed.").waitFor();
    interaction(`${device}: shared business, pending channel, knowledge, takeover, automation and task`);

    const theatre = await section(page, "scene-industries");
    await theatre.getByRole("button", { name: "Real estate", exact: true }).click();
    await theatre.getByRole("button", { name: "Run workflow" }).click();
    await theatre.getByRole("button", { name: "Pause", exact: true }).click();
    await theatre.getByRole("button", { name: "Review with a teammate" }).click();
    await theatre.getByRole("button", { name: "Resume AI" }).waitFor();
    await capture(page, `${device}-09-theatre`);
    await theatre.getByRole("button", { name: "Reset workflow" }).click();
    const phone = await section(page, "scene-mobile");
    await phone.getByRole("button", { name: "Leads", exact: true }).click();
    await phone.getByAltText(/Android application, Leads/).waitFor();
    await capture(page, `${device}-10-android`);
    const ecosystem = await section(page, "scene-ecosystem");
    await ecosystem.getByRole("button", { name: /WhatsApp/ }).click();
    await ecosystem.getByText(/Channels · Subject to Meta approval/).waitFor();
    await capture(page, `${device}-11-ecosystem`);
    const trust = await section(page, "scene-trust");
    await trust.getByRole("button", { name: "Credential protection" }).click();
    await capture(page, `${device}-12-security`);
    const plan = await section(page, "scene-plan");
    await plan.getByLabel("Team members").fill("999");
    await plan.getByText("Compare options with our team.").waitFor();
    await plan.getByLabel("Team members").fill("1");
    await plan.getByLabel("Preferred platform").selectOption("web_chat");
    await plan.getByRole("heading", { name: "Single Platform" }).waitFor();
    await capture(page, `${device}-13-plan`);
    interaction(`${device}: industry playback, Android inspection, provider, security and plan controls`);
    await page.getByRole("heading", { name: "Let your business flow." }).scrollIntoViewIfNeeded();
    await capture(page, `${device}-14-cta`);
    await page.locator(".bp-footer").evaluate(el => el.scrollIntoView());
    await capture(page, `${device}-15-footer`);
    assert.deepEqual(faults, [], `${device} JavaScript and asset errors`);
    report.viewports.push({ device, width, height, mode: "interactive", errors: faults });
    await browserContext.close();
  }

  const layouts = fast ? [[360,800],[768,1024]] : [[1920,1080],[1600,900],[1280,720],[768,1024],[360,800],[412,915]];
  for (const [width, height] of routesOnly ? [] : layouts) {
    const ctx = await context({ viewport: { width, height }, reducedMotion: "reduce", isMobile: width < 768, hasTouch: width <= 768 });
    const { page, faults } = await pageFor(ctx);
    await open(page);
    await page.waitForFunction(() => document.querySelector(".bp-continuum-band")?.dataset.fallback === "true", {}, { timeout: 22000 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    assert.equal(await page.locator(".bp-brain-canvas, .bp-ambrel-canvas").count(), 0);
    const config = await section(page, "scene-configurator");
    await config.getByLabel("Business type", { exact: true }).selectOption("gyms-fitness");
    await config.getByRole("heading", { name: /Ironwood/ }).waitFor();
    assert.equal(await config.locator(".bp-config-vessel").getAttribute("data-light"), "fitness");
    assert.equal(await config.locator(".bp-config-capture img").first().evaluate(img => getComputedStyle(img).animationName), "none");
    if (width === 768 || width === 360) await capture(page, `fallback-${width}-configurator`);
    report.viewports.push({ width, height, mode: "reduced motion", errors: faults });
    assert.deepEqual(faults, []);
    await ctx.close();
  }

  if (!fast) {
    const ctx = await context({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const { page, faults } = await pageFor(ctx);
    for (const route of ["/about", "/pricing", "/integrations", "/industries", "/security", "/contact", "/demo", "/product", "/features", "/how-it-works", "/ai-agents", "/app", "/resources", "/terms", "/privacy", "/industries/beauty-salons", "/industries/dental-clinics", "/ai-automation", "/ai-customer-support", "/business-workflow-automation", "/whatsapp-ai-chatbot", "/instagram-ai-automation", "/use-cases/whatsapp-automation", "/login", "/signup"]) {
      await open(page, route);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1440);
      report.routes.push({ route, status: 200 });
      if (report.routes.length <= 7) await capture(page, `route-${route.slice(1)}`);
      if (route === "/pricing") {
        const period = page.getByRole("button", { name: "Annual (2 months free)", exact: true });
        await period.click();
        await page.locator("#pricing-plans").getByText("190", { exact: false }).first().waitFor();
        await page.getByRole("button", { name: "Monthly", exact: true }).click();
        interaction("Pricing cadence switches between canonical annual and monthly amounts");
      }
      if (route === "/demo") {
        assert.equal(await page.locator("#demo-consent").isChecked(), false);
        await page.locator("#demo-fullName").fill("Morgan Fixture");
        await page.locator("#demo-workEmail").fill("morgan@example.test");
        await page.locator("#demo-businessName").fill("Demo Studio");
        await page.locator("main form button[type=submit]").click();
        await page.getByText("You must agree to be contacted regarding your demo request.").waitFor();
        assert.equal(demoPosts, 0);
        await page.locator("#demo-consent").check();
        await page.locator("main form button[type=submit]").click();
        await page.getByRole("heading", { name: "Demonstration Request Received" }).waitFor();
        assert.equal(demoPosts, 1);
        interaction("Demo form verifies explicit consent and confirms only an intercepted sample request");
      }
      if (route === "/contact") {
        await page.locator("main form").waitFor();
        await page.getByRole("button", { name: "Prepare email draft" }).click();
        await page.getByText("Please review the highlighted fields before continuing.").waitFor();
        const form = page.locator("main form");
        await form.locator("input[type=text]").fill("Morgan Fixture");
        await form.locator("input[type=email]").fill("morgan@example.test");
        await form.locator("textarea").fill("I would like to ask about the StarX Flow workspace.");
        await form.getByRole("button", { name: "Prepare email draft" }).click();
        await page.getByText("Draft ready · Not sent").waitFor();
        assert(await page.locator('a[href^="mailto:"]').count());
        interaction("Contact form validates and prepares an unsent email draft");
      }
    }
    assert.deepEqual(faults, []);
    await ctx.close();
    const noGL = await context({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, false);
    await noGL.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...args) {
        return type === "webgl" || type === "webgl2" ? null : getContext.call(this, type, ...args);
      };
    });
    const { page: fallback, faults: fallbackFaults } = await pageFor(noGL);
    await open(fallback);
    await fallback.locator(".bp-continuum-band[data-fallback=true]").waitFor();
    const consent = fallback.getByRole("region", { name: "Cookie consent" });
    await consent.getByRole("button", { name: "Essential Only" }).click();
    await consent.waitFor({ state: "hidden" });
    await fallback.locator(".bp-explorer-index-btn").first().click();
    await fallback.getByRole("button", { name: "Back to Network" }).waitFor();
    await capture(fallback, "mobile-no-webgl-neural-details");
    await fallback.getByRole("button", { name: "Back to Network" }).click();
    const fallbackGlass = await section(fallback, "scene-configurator");
    await fallbackGlass.getByLabel("Business type", { exact: true }).selectOption("real-estate");
    assert.equal(await fallbackGlass.locator(".bp-config-vessel").getAttribute("data-light"), "property");
    assert.match(await fallbackGlass.locator(".bp-product-screen img").getAttribute("src"), /\/crm\.webp$/);
    await capture(fallback, "mobile-no-webgl-configurator");
    assert.deepEqual(fallbackFaults, []);
    interaction("No WebGL: neural details work and consent is dismissible in the touch viewport");
    await noGL.close();
  }
} catch (error) {
  report.failure = error.message;
  throw error;
} finally {
  report.screenshots = [...new Set(report.screenshots)];
  await fs.writeFile(path.join(folder, "browser-report.json"), JSON.stringify(report, null, 2));
  await browser.close();
}
