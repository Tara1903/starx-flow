# StarX Optical Engine 2.0

Run the development server and open `/optical-studio`. The production route returns 404. See the [design integration guide](../design/README.md) for layered scenes, registered DOM capture and motion. The Studio uses the same Liquid Emerald primitives as the existing site and can export its material and lighting settings as JSON.

## Registering a surface

Put cooperating surfaces inside one `OpticalScene`. Use `OpticalSurface` for a semantic container, `GlassButton opticalMaterial="Crystal Glass"` for an existing magnetic button, or `useOpticalSurface(ref, options)` for another native control. Keep readable foreground content in HTML. Use a solid ink backing for small text over a bright background when the design calls for it.

Pass a preset name or an `OpticalMaterial` object. Surface options include CSS-pixel radius, geometry, morph target and amount, elevation, drawing layer, and pointer interaction. Change props to animate the material or lighting. The scene context exposes `invalidate()` for imperatively transformed elements. Use a higher explicit layer for overlapping material such as a dropdown. The layer controls the order of glass draws, while the DOM's stacking order continues to control foreground content.

The scene can render three procedural environments or a same-origin image. For custom optical geometry, supply `meshVolume` and register a surface with `shape: "mesh"`. The `bakeOpticalVolume` helper encodes a watertight static mesh with up to 512 triangles into a small signed-distance texture. Use the built-in shapes for live deformation and pre-bake custom assets outside the interactive render loop when possible.

## Rendering and limits

- A WebGL 2 context renders the owned scene into reusable linear colour and depth attachments. The display pass transforms linear light to sRGB. Three.js supplies resource lifecycle and the WebGL interface. [Three.js colour management](https://threejs.org/manual/en/color-management.html)
- One instanced batch draws each optical phase, with up to 64 visible surfaces per scene. Bounded signed-distance tracing locates front and back interfaces. The fragment shader applies Snell refraction, Beer–Lambert attenuation, Schlick Fresnel, and a GGX microfacet highlight. A spring drives a local deformation of the same field used to calculate optical normals.
- Rough transmission uses a limited screen-space sample kernel. Environment reflections, contact shadows, and the optional projected caustic are real-time approximations. Ultra supports one bounded total-internal-reflection bounce. Limited transmission rays that leave the owned buffer sample the environment instead. The Performance preset keeps the optical interfaces and disables dispersion and the extra bounce.
- Each phase can refract the owned scene, registered DOM capture and previously composited glass. Protected foreground and unregistered content stay outside the buffer. Clipping follows axis-aligned DOM and overflow bounds. Supply explicit drawing layers for glass overlap. CSS rotates and skews require a separate integration beyond the axis-aligned DOM mapping.
- Static scenes render when invalidated. Resolution adapts during continuous interaction and the renderer suspends offscreen and in hidden tabs. Reduced motion disables automatic deformation and benchmark animation. Forced colours, unavailable WebGL, and context loss use a solid-surface fallback.

## Local browser verification

Start the development server on port 3133, then run `npx tsx tests/test-optical-studio.ts`. Set `OPTICAL_URL` for another loopback port. Set `OPTICAL_SOFTWARE=1` for SwiftShader or `OPTICAL_EVIDENCE_DIR` to select the screenshot and metrics directory. Frame intervals are browser scheduling measurements and CPU submission includes scene updates and GL command submission. GPU timings are reported only when Chromium exposes the timer-query extension.
