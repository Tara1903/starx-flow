import assert from 'node:assert/strict';
import { evaluateV2, SCENES } from '../src/lib/motionPrototype/timelineV2';
import { qualityForViewport } from '../src/lib/motionPrototype/quality';
for (const portrait of [false, true]) {
    const forward = new Map<number, ReturnType<typeof evaluateV2>>();
    for (let i = 0; i <= 1000; i++) {
        const p = i / 1000, state = evaluateV2(p, portrait);
        forward.set(i, state);
        assert([...state.camera, ...state.target, state.bank, state.explode, state.workstation, state.gallery].every(Number.isFinite));
        if (i) {
            const prior = forward.get(i - 1)!;
            assert(Math.max(...state.camera.map((v, j) => Math.abs(v - prior.camera[j]))) < .15, 'No camera discontinuity');
        }
    }
    for (let i = 1000; i >= 0; i--)
        assert.deepEqual(evaluateV2(i / 1000, portrait), forward.get(i), 'Reversal does not depend on traversal history');
    assert(Math.abs(evaluateV2(.70, portrait).camera[2] - evaluateV2(0, portrait).camera[2]) > 3, 'Travel has meaningful depth');
    assert(evaluateV2(.84, portrait).workstation > .99, 'Product has readable settled hold');
    assert(evaluateV2(.98, portrait).gallery > .99, 'Gallery reaches full reveal');
}
assert.equal(SCENES.length, 8);
assert.equal(qualityForViewport(390, 3, 12).tier, 'low');
assert(qualityForViewport(1440, 3, 12).dpr <= 1.5);
console.log('Motion V2: deterministic forward/reverse, bounded continuous camera, depth travel, reveal holds and quality caps passed.');
