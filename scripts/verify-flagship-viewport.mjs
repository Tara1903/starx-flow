import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const origin = process.env.STARX_FLAGSHIP_PREVIEW ?? "http://127.0.0.1:3100";
const baseline = process.argv.includes("--baseline");
const quick = process.argv.includes("--quick");
const publicRoutes = process.argv.includes("--public");
const resume = process.argv.includes("--resume");
const sizes = process.argv.filter(arg => arg.startsWith("--size=")).map(arg => arg.split("=")[1]);
if (sizes.some(size => !/^\d+x\d+(?:@\d+(?:\.\d+)?)?$/.test(size))) throw new Error("Expected --size=WIDTHxHEIGHT or --size=WIDTHxHEIGHT@ZOOM");
const folder = process.env.STARX_FLAGSHIP_EVIDENCE ??
  path.join("docs/flagship-experience/stabilization", baseline ? "before" : "after");
const dimensions = quick ? [[1440, 750], [1280, 720], [390, 844]] : [
  [1920, 1080], [1536, 864], [1440, 900], [1440, 750], [1366, 768],
  [1280, 720], [1280, 650], [1120, 540], [2560, 1080], [1024, 768],
  [768, 1024], [844, 390], [360, 800], [390, 844], [412, 915],
];
const scenes = [
  ["theatre", "#scene-industries", ["h2", ".bp-theatre-industries button", ".bp-theatre-business", ".bp-product-screen img", ".bp-theatre-step", ".bp-theatre-playback button:first-child"]],
  ["configurator", ".bp-config-vessel", ["h2", "#bp-config-search", "#bp-config-type", ".bp-config-objectives button:last-child", ".bp-product-screen img", "figcaption button", ".bp-config-context h3"]],
  ["knowledge", "#scene-ai-workforce", ["h2", ".bp-lgf-row:not(.bp-lgf-row-flip) h3", ".bp-knowledge-stack button", ".bp-knowledge-core", ".bp-lgf-row:not(.bp-lgf-row-flip) .bp-sample-result"]],
  ["takeover", ".bp-lgf-row-flip", ["h3", ".bp-takeover-architecture", ".bp-sample-thread button"]],
  ["lab", "#scene-product-lab", ["h2", "[role=tab]", ".bp-product-screen img", ".bp-lab-action h3", ".bp-lab-action button"]],
  ["ecosystem", "#scene-ecosystem", ["h2", ".bp-provider-architecture", ".bp-provider-architecture button", ".bp-flagship-panel h3", ".bp-flagship-panel a"]],
  ["security", "#scene-trust", ["h2", ".bp-security-stack", ".bp-trust-planes button", ".bp-flagship-panel h3", ".bp-flagship-panel a"]],
  ["android", "#scene-mobile", ["h2", ".bp-device-phone img", ".bp-device-stage button"]],
  ["plan", "#scene-plan", ["h2", ".bp-flagship-form select", ".bp-plan-result h3", ".bp-plan-result a"]],
];

await fs.mkdir(folder, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=d3d11"] });
const buildId = (await fs.readFile(".next/BUILD_ID", "utf8")).trim();
const report = { buildId, baseline, layouts: [], errors: [] };
const reportPath = path.join(folder, publicRoutes ? "public-viewport-report.json" : "viewport-report.json");
if (resume) {
  const saved = await fs.readFile(reportPath, "utf8").then(JSON.parse).catch(() => null);
  if (saved?.buildId === buildId) report.layouts = saved.layouts;
}

async function setup(context) {
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    return url.origin === origin && !url.pathname.startsWith("/api/") ? route.continue() : route.abort();
  });
  await context.addInitScript(() => localStorage.setItem("starx_consent", JSON.stringify({ essential: true, analytics: false, version: "1.0" })));
}

async function auditPublicPages() {
  const response = await fetch(origin + "/sitemap.xml");
  if (!response.ok) throw new Error("Local sitemap is unavailable");
  const routes = [...(await response.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map(([, url]) => new URL(url).pathname);
  const exemplars = new Set(["/about", "/product", "/pricing", "/industries", "/industries/beauty-salons", "/integrations", "/security", "/demo", "/contact"]);
  for (const viewport of [{ width: 1440, height: 750 }, { width: 390, height: 844 }]) {
    const phone = viewport.width < 768;
    const context = await browser.newContext({ viewport, isMobile: phone, hasTouch: phone });
    await setup(context);
    try {
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      let route = "/";
      page.on("pageerror", error => report.errors.push({ route, message: error.message }));
      let layout = report.layouts.find(entry => entry.viewport.width === viewport.width && entry.viewport.height === viewport.height);
      if (!layout) {
        layout = { viewport, routes: [] };
        report.layouts.push(layout);
      }
      for (const pathname of [...new Set(routes)]) {
        route = pathname;
        const prospect = `${viewport.width}-public-${route.slice(1).replaceAll("/", "-")}`;
        const savedCapture = !exemplars.has(route) || await fs.access(path.join(folder, prospect + ".jpg")).then(() => true, () => false);
        if (savedCapture && layout.routes.some(entry => entry.route === route && entry.status === 200 && entry.heading)) continue;
        layout.routes = layout.routes.filter(entry => entry.route !== route);
        const request = await page.goto(origin + route, { waitUntil: "commit", timeout: 60000 }).catch(error => {
          report.errors.push({ route, viewport, message: error.message });
          return null;
        });
        if (!request) continue;
        await page.locator("main h1").first().waitFor({ timeout: 15000 }).catch(() => {});
        const shell = await page.evaluate(() => {
          const title = document.querySelector("main h1");
          const nav = document.querySelector(".sx-nav-bar");
          const dock = document.querySelector(".sx-nav-mobile");
          const docked = Boolean(dock?.getBoundingClientRect().height);
          const top = docked ? 0 : nav?.getBoundingClientRect().bottom ?? 0;
          const bottom = docked ? dock.getBoundingClientRect().top : innerHeight;
          const bounds = title?.getBoundingClientRect();
          return {
            heading: title?.textContent?.trim(),
            headingBounds: bounds ? [bounds.top, bounds.bottom] : null,
            nav: [top, bottom],
            headingVisible: Boolean(bounds && bounds.height && bounds.top >= top - 2 && bounds.bottom <= bottom + 2),
            overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
          };
        });
        layout.routes.push({ route, status: request?.status(), ...shell });
        if (exemplars.has(route)) {
          await page.waitForFunction(() => Boolean(document.documentElement.dataset.bpProfile), null, { timeout: 12000 }).catch(() => {});
          await capture(cdp, prospect);
        }
        await fs.writeFile(reportPath, JSON.stringify(report, null, 2));
      }
      console.log(`${viewport.width}px public routes ${layout.routes.length}.`);
    } finally {
      await context.close();
      await fs.writeFile(reportPath, JSON.stringify(report, null, 2));
    }
  }
}

async function getBounds(page, root, selectors) {
  return page.evaluate(({ root, selectors }) => {
    const shown = el => {
      if (!el) return false;
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.visibility === "visible";
    };
    const box = el => {
      const r = el.getBoundingClientRect();
      return [r.x, r.y, r.width, r.height].map(value => Math.round(value));
    };
    const nav = document.querySelector(".sx-nav-bar");
    const dock = document.querySelector(".sx-nav-mobile");
    const docked = shown(dock);
    const top = !docked && shown(nav) ? Math.ceil(nav.getBoundingClientRect().bottom) : 0;
    const bottom = docked ? Math.floor(dock.getBoundingClientRect().top) : innerHeight;
    const section = document.querySelector(root);
    const elements = selectors.map(selector => {
      const el = Array.from(section?.querySelectorAll(selector) ?? []).find(shown);
      if (!el) return { selector, missing: true };
      const rect = el.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const hit = document.elementFromPoint(x, y);
      const actionable = el.matches("button, a, input, select");
      let unclipped = true;
      for (let ancestor = el.parentElement; ancestor; ancestor = ancestor.parentElement) {
        const style = getComputedStyle(ancestor);
        const clipsX = /hidden|clip|auto|scroll/.test(style.overflowX);
        const clipsY = /hidden|clip|auto|scroll/.test(style.overflowY);
        if (!clipsX && !clipsY) continue;
        const clip = ancestor.getBoundingClientRect();
        if ((clipsX && (rect.left < clip.left - 2 || rect.right > clip.right + 2)) ||
          (clipsY && (rect.top < clip.top - 2 || rect.bottom > clip.bottom + 2))) {
          unclipped = false;
          break;
        }
      }
      return {
        selector, bounds: box(el),
        unclipped,
        within: rect.top >= top - 2 && rect.bottom <= bottom + 2 &&
          rect.left >= -2 && rect.right <= innerWidth + 2,
        reachable: actionable ? el.contains(hit) : undefined,
        image: el instanceof HTMLImageElement ? [el.naturalWidth, el.naturalHeight, getComputedStyle(el).objectFit] : undefined,
      };
    });
    const bounds = elements.flatMap(el => el.bounds ? [el.bounds] : []);
    return {
      viewport: [innerWidth, innerHeight], nav: [top, bottom], usable: bottom - top,
      section: section ? box(section) : null,
      span: bounds.length ? Math.max(...bounds.map(b => b[1] + b[3])) - Math.min(...bounds.map(b => b[1])) : null,
      complete: elements.every(el => el.within && el.unclipped && el.reachable !== false && (!el.image || el.image[0] > 0)),
      elements,
    };
  }, { root, selectors });
}

async function capture(cdp, name) {
  let timer;
  try {
    const shot = await Promise.race([
      cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 82, captureBeyondViewport: false }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Composited browser frame timed out")), 20000); }),
    ]);
    await fs.writeFile(path.join(folder, name + ".jpg"), Buffer.from(shot.data, "base64"));
  } catch (error) {
    report.errors.push({ capture: name, message: error.message });
  } finally {
    clearTimeout(timer);
  }
}

async function park(page, selector, fraction) {
  await page.evaluate(({ selector, fraction }) => {
    const el = document.querySelector(selector);
    if (!el) throw new Error(`Missing viewport section ${selector}`);
    const top = scrollY + el.getBoundingClientRect().top;
    const measured = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--bp-nav-clear"));
    const clearance = measured || 8;
    scrollTo({ top: fraction === null ? top - clearance : top + (el.offsetHeight - innerHeight) * fraction, behavior: "instant" });
  }, { selector, fraction: fraction ?? null });
  await page.waitForTimeout(fraction === undefined ? 230 : 530);
}

try {
  if (publicRoutes) {
    await auditPublicPages();
  } else {
    const runs = sizes.length ? sizes.map(size => {
      const [width, height, zoom = 1] = size.split(/x|@/).map(Number);
      return { width, height, zoom };
    }) : dimensions.map(([width, height]) => ({ width, height, zoom: 1 }));
    if (!quick && !sizes.length) runs.push({ width: 1280, height: 720, zoom: 1.25 }, { width: 1280, height: 720, zoom: 2 });
    for (const { width, height, zoom } of runs) {
      const label = `${width}x${height}${zoom === 1 ? "" : "-zoom-" + zoom}`;
      if (resume && report.layouts.some(layout => layout.label === label && !layout.error && layout.entries?.plan)) continue;
      report.layouts = report.layouts.filter(layout => layout.label !== label);
      const layout = { label, zoom, entries: {} };
      report.layouts.push(layout);
      const phone = width < 600 || (height < 500 && width < 900);
      const context = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: width <= 1024 });
      await setup(context);
      try {
        const page = await context.newPage();
        page.on("pageerror", err => report.errors.push(err.message));
        const cdp = await context.newCDPSession(page);
        const response = await page.goto(origin, { waitUntil: "load" });
        if (response?.status() !== 200) throw new Error("Homepage unavailable");
        await page.locator(".bp-continuum-band").waitFor();
        if (zoom !== 1) {
          // Equivalent CSS viewport and device scale at desktop browser zoom.
          await cdp.send("Emulation.setDeviceMetricsOverride", {
            width: Math.round(width / zoom), height: Math.round(height / zoom),
            mobile: false, deviceScaleFactor: zoom, screenWidth: width, screenHeight: height,
          });
        }
        const evidence = quick || sizes.length > 0 || height <= 750 || zoom !== 1 || width === 390 || width === 1920 || width === 2560;
        await page.waitForFunction(() => {
          const root = document.documentElement;
          return Boolean(root.dataset.bpProfile) && Number.parseFloat(root.style.getPropertyValue("--bp-vw")) === innerWidth;
        });
        const expectsNaturalFlow = await page.evaluate(() => matchMedia("(max-height: 550px) and (orientation: landscape), (max-height: 500px)").matches);
        if (expectsNaturalFlow) await page.locator('.bp-continuum-band[data-fallback="true"]').waitFor();
        const live = await page.locator('.bp-continuum-band[data-fallback="false"] .bp-brain-canvas').count() > 0;
        layout.live = live;
        layout.naturalFlow = expectsNaturalFlow;
        if (live) {
          for (const [name, fraction, root, selectors] of [
            ["hero", 0, "#scene-intelligence", ["h1", ".bp-brain-cta-wrap a"]],
            ["dive", .14, "#scene-intelligence", [".bp-dive-annotation", ".bp-dive-step-btn[data-active=true]"]],
            ["network", .33, "#scene-intelligence", [".bp-explorer-h2", ".bp-explorer-index-btn:first-child", ".bp-explorer-index-btn:last-child"]],
            ["workspace", .993, "#scene-workspace", ["h2", "[role=tab]", ".bp-product-screen img", "figcaption button", ".bp-ambrel-sample-panel button"]],
          ]) {
            await park(page, ".bp-continuum-band", fraction);
            if (name === "workspace") {
              layout.workspaceSettled = await page.waitForFunction(() => {
                const workspace = document.querySelector('#scene-workspace[data-materialized="true"]');
                const tab = workspace?.querySelector('[role="tab"]');
                const rect = tab?.getBoundingClientRect();
                return Boolean(rect && tab.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)));
              }, null, { timeout: 4000 }).then(() => true, () => false);
            }
            layout.entries[name] = await getBounds(page, root, selectors);
            if ((evidence || name === "hero" || name === "network") && (!quick || name !== "hero")) await capture(cdp, `${label}-${name}`);
            if (name === "network") {
              const last = page.locator(".bp-explorer-index-btn").last();
              if (await last.isVisible() && !layout.entries.network.complete) {
                layout.networkInternalScroll = await last.evaluate(el => {
                  const drawer = el.closest(".bp-explorer-stage");
                  if (!drawer || drawer.scrollHeight <= drawer.clientHeight) return false;
                  drawer.scrollTop = drawer.scrollHeight;
                  const rect = el.getBoundingClientRect();
                  const reached = el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
                  drawer.scrollTop = 0;
                  return reached;
                });
              }
              const first = page.locator(".bp-explorer-index-btn").first();
              if (await first.isVisible()) {
                await first.click({ timeout: 2400 }).catch(() => {});
                if (await page.locator(".bp-detail-topbar").isVisible()) {
                  layout.entries.detail = await getBounds(page, "#scene-intelligence", [".bp-detail-back-btn", ".bp-detail-close-btn", ".bp-detail-title"]);
                  if (evidence) await capture(cdp, `${label}-detail`);
                  await page.keyboard.press("Escape");
                }
              }
            }
          }
        } else {
          const roots = [
            ["hero", "#scene-intelligence", ["h1", ".bp-brain-cta-wrap a"]],
            ["workspace", "#scene-workspace", ["h2", "[role=tab]", ".bp-product-screen img", ".bp-ambrel-sample-panel button"]],
          ];
          for (const [name, root, selectors] of roots) {
            await park(page, root);
            layout.entries[name] = await getBounds(page, root, selectors);
            if (evidence) await capture(cdp, `${label}-natural-${name}`);
          }
        }
        for (const [name, root, selectors] of scenes) {
          await park(page, root);
          if (name === "theatre") {
            await page.locator(root).getByRole("button", { name: "Real estate", exact: true }).click({ timeout: 4000 }).catch(() => {});
            await page.locator(root).getByRole("button", { name: "Next workflow stage" }).click({ timeout: 4000 }).catch(() => {});
            await park(page, root);
          }
          const asset = page.locator(root + " .bp-product-screen img").first();
          if (await asset.count()) await asset.evaluate(img => Promise.race([img.decode().catch(() => {}), new Promise(resolve => setTimeout(resolve, 800))]));
          layout.entries[name] = await getBounds(page, root, selectors);
          if ((evidence || name === "theatre") && (!quick || ["theatre", "configurator", "lab"].includes(name))) await capture(cdp, `${label}-${name}`);
        }
        console.log(label, Object.entries(layout.entries).filter(([, e]) => !e.complete).map(([key]) => key).join(", "));
      } catch (error) {
        layout.error = error.message;
        report.errors.push({ layout: label, message: error.message });
      } finally {
        await context.close();
        await fs.writeFile(reportPath, JSON.stringify(report, null, 2));
      }
    }
  }
} finally {
  await browser.close();
}
