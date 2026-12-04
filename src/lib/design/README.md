# StarX design infrastructure

Run the development server and open `/optical-studio`. The original materials workflow is the default. Open `/optical-studio?section=composition` to test layers, scrolling navigation, the optical dialog, geometry animation, and rendering diagnostics. The production route returns 404.

## Building a scene

Use one `OpticalScene` for cooperating surfaces. Use `OpticalSurface` for a semantic container, `GlassButton opticalMaterial="Crystal Glass"` for a magnetic control, and `GlassModal optics={...}` for a dialog scoped to the scene. The modal's existing portal remains the default for unrelated callers. Choose solid components for dense tables, forms and long reads.

Register glass layers from back to front with the surface's numeric `layer`. Separate optical phases provide inter-layer transmission. Equal layer values batch together and read the same preceding scene. `layerLimit` opts into up to five phases, further capped by quality. Surfaces above the limit still draw in order in the last batch. Geometry and thickness come from the bounded shader field. Screen-space colour and depth come from the immediately preceding phase. A pair of framebuffer targets alternates read/write roles, so a surface never reads its own draw. Output conversion runs at presentation after linear compositing.

Use `OpticalBackdrop` in the scene's `backdrop` slot for an ordinary scroll container. Give it a useful accessible label. Mark descendants with:

- `data-optical-capture="text"` for in-flow text. The capture uses DOM range boxes and computed font styles.
- `data-optical-capture="box"` for a solid rounded fill and a uniform solid border.
- `data-optical-capture="image"` for a same-origin `img` with centered cover, contain or fill sizing.

The source DOM stays visible and interactive underneath the transparent output canvas. Scroll updates move texture coordinates. DOM edits, font loads, image loads and resize invalidate the bounded capture. The compositor samples only the registered region, using a texture no larger than 2048 pixels on either side. Large interactive sections can be split into deliberately scoped captures. Preserve sharp navigation labels and other foreground controls in the scene foreground. `RefractiveNavigation` supplies top and bottom placement and shared-element selection transitions. Its buttons stay semantic and the resting lens keeps a clearer centre.

## Motion, layout and components

- Use `src/lib/motion/MotionConfig.ts` and `SpatialChoreography.ts` for springs, timing, drag inertia and responsive scroll progress. Pass Motion values through `OpticalSurfaceOptions.motion` to update thickness, curvature, roughness, reflection, transmission, refraction, density, deformation, elevation or morph. The renderer subscribes to changes and reads values at draw time.
- Use `src/styles/spatial-foundations.css` for opt-in typography, editorial splits, asymmetric columns, bento, sticky positioning, media ratios, safe areas and density. The roles use the existing locally served font setup and fallbacks. The Compose palette can share the approved colour primitives without sharing WebGL rendering code.
- The `src/components/ui` barrel exposes existing glass controls, dialogs, sheets, tooltips, dropdowns, tabs, eight-digit numeric OTP, feedback and responsive tables alongside the new solid surfaces, status pills, timelines, conversation bubbles, breadcrumbs and device frames. Optical surfaces and controls are opt-in. Import `src/lib/design/foundation.ts` for lighting presets, the elevation map and palette display roles.

## Scope and approximations

This is a registered-content compositor. CSS transforms, sticky descendants inside a capture, iframes, video, animated SVG, pseudo-elements, advanced typography shaping, arbitrary CSS paint effects and native control chrome are outside its capture model. Images must be same-origin and explicitly registered. The canvas is decorative and cannot intercept pointer input or replace the native source content.

The light path is bounded screen-space optics. Same-phase glass cannot refract its neighbours, visibility outside the retained buffers falls back to the environment, and the copied depth attachment is an approximation of the preceding visible surface. Environment highlights, contact shadows and projected caustics use real-time approximations. Keep essential labels and form text over a solid backing. Context loss, forced colours, reduced transparency and unavailable WebGL retain solid, usable controls.

## Verification

Run `npx tsx tests/test-design-studio.ts` against a local development server on port 3135. Set `DESIGN_STUDIO_URL` to use another loopback port and `DESIGN_EVIDENCE_DIR` to choose an artifact folder. The test records viewports, capture upload counts, browser frame intervals at p50/p95/p99, draw calls, and GPU timer samples where available. Phone-sized captures are browser emulation unless separately measured on a physical device.
