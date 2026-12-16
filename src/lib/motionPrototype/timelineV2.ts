import { sampleTrack, smoothstep, clamp01 } from './math';
export const SCENES = [
    { at: 0, name: 'Origin', title: 'Intelligence,\nin motion.', detail: 'One signal. A world of possibility.', color: '#071c19' },
    { at: .12, name: 'Fragment', title: 'A thousand\nloose ends.', detail: 'Follow the signal through the noise.', color: '#08141f' },
    { at: .24, name: 'Route', title: 'Find a\ncommon thread.', detail: 'Separate streams. Shared context.', color: '#111b28' },
    { at: .36, name: 'Unify', title: 'Everything\nfalls into place.', detail: 'The moment fragments become a system.', color: '#092d25' },
    { at: .48, name: 'Control', title: 'Intelligence.\nWith a human touch.', detail: 'A deliberate change in control.', color: '#30271f' },
    { at: .61, name: 'Travel', title: 'From thought\nto momentum.', detail: 'Move through the system, not past it.', color: '#111d2d' },
    { at: .75, name: 'Resolve', title: 'Clarity,\nmade tangible.', detail: 'Actual StarX Flow interface · synthetic demonstration.', color: '#c9d6ce' },
    { at: .90, name: 'Explore', title: 'One connected\nworkspace.', detail: 'Drag to explore. Select to look closer.', color: '#0a211e' },
] as const;
export const ramp = smoothstep;
export const pulse = (a: number, b: number, c: number, d: number, p: number) => ramp(a, b, p) * (1 - ramp(c, d, p));
const track = (pairs: readonly (readonly [
    number,
    number
])[], p: number) => sampleTrack(pairs.map(([t, v]) => ({ t, v })), p);
/** Canonical story state contains no elapsed time, input history or accumulated transforms. */
export function evaluateV2(pInput: number, portrait = false) {
    const p = clamp01(pInput);
    const idx = SCENES.reduce((n, s, i) => p >= s.at ? i : n, 0);
    const cameraX = track([[0, 0], [.12, .15], [.23, -1.1], [.35, -1.7], [.47, .65], [.60, 1.4], [.66, -.9], [.71, -1.5], [.78, 0], [1, 0]], p);
    const cameraY = track([[0, .25], [.12, .15], [.23, .55], [.35, 1.15], [.47, .2], [.60, .8], [.67, 1.1], [.72, -.45], [.82, .25], [1, .25]], p);
    const cameraZ = track([[0, 6.6], [.12, 5.8], [.23, 3.6], [.35, 5.3], [.47, 5], [.60, 4.5], [.66, 2.9], [.71, 2.15], [.79, 7.4], [1, 7.4]], p);
    return {
        p, idx,
        camera: [cameraX * (portrait ? .32 : 1), cameraY + (portrait ? .55 : 0), cameraZ * (portrait ? 1.15 : 1)] as const,
        target: [portrait ? 0 : track([[0, -.25], [.12, -.1], [.23, 0], [.35, -.45], [.47, 0], [.60, .2], [.70, -.3], [.80, 0], [1, 0]], p), portrait ? .5 : .15, 0] as const,
        bank: track([[0, 0], [.20, -.08], [.35, .1], [.47, 0], [.57, -.38], [.65, -.18], [.70, .45], [.78, 0], [1, 0]], p) * (portrait ? .28 : 1),
        explode: pulse(.13, .225, .29, .405, p),
        logo: 1 - ramp(.51, .615, p),
        logoX: track([[0, 1.3], [.12, 1.1], [.25, 0], [.36, -.2], [.47, 0], [.61, 0]], p),
        logoY: portrait ? .7 : track([[0, .12], [.3, .25], [.47, .1], [.6, .45]], p),
        logoYaw: track([[0, -.26], [.12, .05], [.24, .85], [.36, -.4], [.44, .08], [.6, .65]], p),
        fan: 1 - ramp(.21, .285, p), brush: pulse(.21, .285, .31, .385, p),
        beam: pulse(.31, .385, .455, .52, p), hourglass: pulse(.455, .52, .59, .645, p),
        tube: pulse(.59, .645, .73, .785, p), iris: ramp(.73, .785, p) * (1 - ramp(.88, .94, p)),
        champagne: pulse(.47, .53, .61, .7, p),
        workstation: ramp(.755, .825, p) * (1 - ramp(.90, .945, p)),
        gallery: ramp(.90, .95, p),
        lightStage: ramp(.735, .81, p) * (1 - ramp(.89, .94, p)),
    };
}
