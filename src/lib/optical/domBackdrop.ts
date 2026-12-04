import { CanvasTexture, SRGBColorSpace, Vector4 } from "three";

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

function paintNode(context: CanvasRenderingContext2D, node: HTMLElement, area: DOMRect, includeImages: boolean) {
  const style = getComputedStyle(node);
  if (style.display === "none" || style.visibility !== "visible" || !node.getClientRects().length) return;
  const box = node.getBoundingClientRect();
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
  if (mode === "text") paintText(context, node, area);
  if (includeImages && mode === "image" && node instanceof HTMLImageElement && node.complete && node.naturalWidth > 0) {
    const source = new URL(node.currentSrc || node.src, location.href);
    if (source.origin === location.origin && !node.srcset) {
      const contain = Math.min(box.width / node.naturalWidth, box.height / node.naturalHeight);
      const cover = Math.max(box.width / node.naturalWidth, box.height / node.naturalHeight);
      const scale = style.objectFit === "cover" ? cover : style.objectFit === "contain" ? contain : null;
      const width = scale === null ? box.width : node.naturalWidth * scale;
      const height = scale === null ? box.height : node.naturalHeight * scale;
      context.drawImage(node, x + (box.width - width) / 2, y + (box.height - height) / 2, width, height);
    }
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
  const rect = new Vector4();
  const clip = new Vector4();
  let dirty = true;
  let uploads = 0;
  let tileY = -1;
  const invalidateTexture = () => {
    dirty = true;
    invalidate();
  };
  const resize = new ResizeObserver(invalidateTexture);
  resize.observe(content);
  if (viewport) resize.observe(viewport);
  const changes = new MutationObserver(invalidateTexture);
  changes.observe(content, { subtree: true, childList: true, attributes: true, characterData: true });
  content.addEventListener("load", invalidateTexture, true);
  document.fonts.addEventListener("loadingdone", invalidateTexture);
  window.addEventListener("resize", invalidateTexture);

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
        const scale = Math.min(window.devicePixelRatio, 1.5, maxSide / Math.max(width, height));
        const nodes = content.querySelectorAll<HTMLElement>(selector);
        const paint = (includeImages: boolean) => {
          bitmap.width = Math.ceil(width * scale);
          bitmap.height = Math.ceil(height * scale);
          brush.setTransform(scale, 0, 0, scale, 0, 0);
          paintNode(brush, content, area, includeImages);
          for (const node of nodes) {
            const bounds = node.getBoundingClientRect();
            if (bounds.bottom >= area.top && bounds.top <= area.bottom) paintNode(brush, node, area, includeImages);
          }
        };
        paint(true);
        // A same-origin image URL can redirect. Keep a tainted capture away from WebGL.
        try {
          brush.getImageData(0, 0, 1, 1);
        } catch {
          paint(false);
        }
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
      resize.disconnect();
      changes.disconnect();
      content.removeEventListener("load", invalidateTexture, true);
      document.fonts.removeEventListener("loadingdone", invalidateTexture);
      window.removeEventListener("resize", invalidateTexture);
      texture.dispose();
    },
  };
}
