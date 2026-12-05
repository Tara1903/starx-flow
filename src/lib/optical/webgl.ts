import { WebGLRenderer, type WebGLRendererParameters } from "three";

/** Request the one context Three will use. A detached capability probe can allocate another GPU context. */
export function createSpatialRenderer(
  canvas: HTMLCanvasElement,
  attributes: WebGLContextAttributes,
  options: Pick<WebGLRendererParameters, "alpha" | "antialias"> = {},
) {
  const context = canvas.getContext("webgl2", attributes);
  return context ? { renderer: new WebGLRenderer({ ...options, canvas, context }), context } : null;
}
