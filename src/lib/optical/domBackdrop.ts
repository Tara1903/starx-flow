import { CanvasTexture, LinearFilter, SRGBColorSpace, Vector4 } from "three";

export interface OpticalBackdropSource {
  /** The stable, normally laid out content element. Mark descendants with data-optical-capture. */
  content: HTMLElement;
  /** A clipping scroll region. Omit for document scrolling. */
  viewport?: HTMLElement;
}

const selector = "[data-optical-capture]";
const maxSide = 2048;

function paintText(context: CanvasRenderingContext2D, node: HTMLElement, area: DOMRect) {
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const parent = text.parentElement;
    if (!parent || parent.closest(selector) !== node) continue;
    const style = getComputedStyle(parent);
    context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    context.fillStyle = style.color;
    context.textAlign = style.direction === "rtl" ? "right" : "left";
    context.direction = style.direction === "rtl" ? "rtl" : "ltr";
    context.textBaseline = "middle";
    if ("letterSpacing" in context) context.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
    const value = text.textContent ?? "";
    const runs = value.matchAll(/\S+/gu);
    for (const run of runs) {
      const start = run.index;
      range.setStart(text, start);
      range.setEnd(text, start + run[0].length);
      const boxes = range.getClientRects();
      if (boxes.length !== 1) continue;
      const box = boxes[0];
      if (box.width > 0) context.fillText(run[0], (style.direction === "rtl" ? box.right : box.left) - area.left, box.top - area.top + box.height / 2);
    }
  }
}

// Text ranges require layout and are expensive to measure on every tile upload.
// Keep each label raster at its intrinsic layout size and transform it with its box.
type TextCache = WeakMap<HTMLElement, { canvas: HTMLCanvasElement; width: number; height: number }>;
function drawLabel(context: CanvasRenderingContext2D, node: HTMLElement, box: DOMRect, x: number, y: number, cache: TextCache) {
  const width = node.offsetWidth || Math.ceil(box.width);
  const height = node.offsetHeight || Math.ceil(box.height);
  let entry = cache.get(node);
  if (!entry || entry.width !== width || entry.height !== height) {
    const canvas = document.createElement("canvas");
    const scale = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(1, Math.ceil(width * scale));
    canvas.height = Math.max(1, Math.ceil(height * scale));
    const brush = canvas.getContext("2d");
    if (!brush) return;
    brush.scale(canvas.width / box.width, canvas.height / box.height);
    paintText(brush, node, box);
    entry = { canvas, width, height };
    cache.set(node, entry);
  }
  context.drawImage(entry.canvas, x, y, box.width, box.height);
}

function paintNode(context: CanvasRenderingContext2D, node: HTMLElement, area: DOMRect, box: DOMRect, labels: TextCache, image?: HTMLImageElement) {
  const style = getComputedStyle(node);
  if (style.display === "none" || style.visibility !== "visible") return;
  const x = box.left - area.left;
  const y = box.top - area.top;
  if (!box.width || !box.height) return;
  const mode = node.dataset.opticalCapture;
  context.save();
  context.globalAlpha = Number(style.opacity);
  if (mode === "box" || mode === "image") {
    const corner = Math.min(box.width / 2, box.height / 2, Number.parseFloat(style.borderTopLeftRadius) || 0);
    context.beginPath();
    context.roundRect(x, y, box.width, box.height, corner);
    context.clip();
    context.fillStyle = style.backgroundColor;
    context.fillRect(x, y, box.width, box.height);
    const border = Number.parseFloat(style.borderTopWidth);
    if (border > 0 && style.borderTopStyle === "solid") {
      context.strokeStyle = style.borderTopColor;
      context.lineWidth = border * 2;
      context.stroke();
    }
  }
  if (mode === "text") drawLabel(context, node, box, x, y, labels);
  if (image) {
    const contain = Math.min(box.width / image.naturalWidth, box.height / image.naturalHeight);
    const cover = Math.max(box.width / image.naturalWidth, box.height / image.naturalHeight);
    const scale = style.objectFit === "cover" ? cover : style.objectFit === "contain" ? contain : null;
    const width = scale === null ? box.width : image.naturalWidth * scale;
    const height = scale === null ? box.height : image.naturalHeight * scale;
    context.drawImage(image, x + (box.width - width) / 2, y + (box.height - height) / 2, width, height);
  }
  context.restore();
}

export function createDomBackdrop({ content, viewport }: OpticalBackdropSource, invalidate: () => void) {
  const bitmap = document.createElement("canvas");
  const context = bitmap.getContext("2d");
  if (!context) return null;
  const brush = context;
  const texture = new CanvasTexture(bitmap);
  texture.colorSpace = SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = LinearFilter;
  const rect = new Vector4();
  const clip = new Vector4();
  let labels: TextCache = new WeakMap();
  let dirty = true;
  let uploads = 0;
  let tileY = -1;
  const invalidateTexture = () => {
    dirty = true;
    invalidate();
  };
  const invalidateLayout = () => {
    labels = new WeakMap();
    invalidateTexture();
  };
  const resize = new ResizeObserver(invalidateLayout);
  resize.observe(content);
  if (viewport) resize.observe(viewport);
  // Keep tile coordinates live on every frame. Refresh animated content within
  // that tile at a bounded cadence, with a trailing refresh after motion stops.
  let contributors = new Set<Element>();
  let lastPaint = 0;
  let refreshTimer = 0;
  let disposed = false;
  const images = new WeakMap<HTMLImageElement, HTMLImageElement>();
  const safeImage = (node: HTMLElement) => {
    if (!(node instanceof HTMLImageElement) || node.dataset.opticalCapture !== "image" || !node.currentSrc) return;
    const src = new URL(node.currentSrc);
    if (src.origin !== location.origin) return;
    let image = images.get(node);
    if (image?.src !== src.href) {
      image = new Image();
      // CORS also enforces origin cleanliness across redirects, before drawing.
      image.crossOrigin = "anonymous";
      image.onload = () => { if (!disposed) invalidateTexture(); };
      image.src = src.href;
      images.set(node, image);
    }
    return image.complete && image.naturalWidth ? image : undefined;
  };
  const changes = new MutationObserver(records => {
    let affected = false;
    let immediate = false;
    for (const change of records) {
      const node = change.target instanceof Element ? change.target : change.target.parentElement;
      if (!node) continue;
      const label = node.closest<HTMLElement>('[data-optical-capture="text"]');
      if (label) labels.delete(label);
      if (change.attributeName === "class" || (change.attributeName === "style" &&
          /(?:color|font|spacing|line-height|direction)/.test(node.getAttribute("style") || ""))) {
        for (const child of node.querySelectorAll<HTMLElement>('[data-optical-capture="text"]')) labels.delete(child);
      }
      if (change.type === "attributes" && !contributors.has(node) && !label && change.attributeName !== "data-optical-capture") continue;
      affected = true;
      immediate ||= change.attributeName !== "style";
    }
    if (!affected) return;
    const delay = immediate ? 0 : Math.max(0, lastPaint + 100 - performance.now());
    if (!delay) invalidateTexture();
    else if (!refreshTimer) refreshTimer = window.setTimeout(() => {
      refreshTimer = 0;
      invalidateTexture();
    }, delay);
  });
  changes.observe(content, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "style", "src", "hidden", "data-optical-capture"], characterData: true });
  content.addEventListener("load", invalidateTexture, true);
  document.fonts.addEventListener("loadingdone", invalidateLayout);
  window.addEventListener("resize", invalidateLayout);

  return {
    texture, rect, clip,
    get uploads() { return uploads; },
    sync(root: DOMRect) {
      const box = content.getBoundingClientRect();
      const viewportBox = viewport?.getBoundingClientRect() ?? root;
      if (!box.width || !box.height) return false;
      const width = Math.min(box.width, maxSide);
      const height = Math.min(box.height, maxSide, root.height + 768);
      // Keep the registered texture near the lens on long documents. Small
      // scrolls translate its coordinates without repainting the page.
      const offset = Math.max(0, Math.min(box.height - height, Math.floor((root.top - box.top) / 512) * 512 - 128));
      if (tileY !== offset) { tileY = offset; dirty = true; }
      const area = new DOMRect(box.left, box.top + offset, width, height);
      if (dirty) {
        const scale = Math.min(window.devicePixelRatio, viewport ? 1.5 : 1, (viewport ? maxSide : 1024) / Math.max(width, height));
        const nodes = content.querySelectorAll<HTMLElement>(selector);
        const w = Math.ceil(width * scale);
        const h = Math.ceil(height * scale);
        if (bitmap.width !== w) bitmap.width = w;
        if (bitmap.height !== h) bitmap.height = h;
        brush.setTransform(scale, 0, 0, scale, 0, 0);
        brush.clearRect(0, 0, width, height);
        paintNode(brush, content, area, box, labels);
        contributors = new Set([content]);
        for (const node of nodes) {
          const bounds = node.getBoundingClientRect();
          if (bounds.bottom < area.top || bounds.top > area.bottom || !bounds.width || !bounds.height) continue;
          paintNode(brush, node, area, bounds, labels, safeImage(node));
          for (let ancestor: Element | null = node; ancestor && !contributors.has(ancestor); ancestor = ancestor.parentElement) {
            contributors.add(ancestor);
          }
        }
        lastPaint = performance.now();
        texture.needsUpdate = true;
        uploads++;
        dirty = false;
      }
      const x = box.left - root.left;
      const y = area.top - root.top;
      const changed = rect.x !== x || rect.y !== y || rect.z !== width || rect.w !== height;
      rect.set(x, y, width, height);
      clip.set(viewportBox.left - root.left, viewportBox.top - root.top,
        viewportBox.left - root.left + (viewport?.clientWidth ?? root.width),
        viewportBox.top - root.top + (viewport?.clientHeight ?? root.height));
      return changed;
    },
    dispose() {
      disposed = true;
      clearTimeout(refreshTimer);
      resize.disconnect();
      changes.disconnect();
      content.removeEventListener("load", invalidateTexture, true);
      document.fonts.removeEventListener("loadingdone", invalidateLayout);
      window.removeEventListener("resize", invalidateLayout);
      texture.dispose();
    },
  };
}
