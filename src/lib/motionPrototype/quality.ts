export interface V2Quality {
    tier: 'high' | 'medium' | 'low';
    dpr: number;
    strands: number;
    segments: number;
}
export function qualityForViewport(width: number, dpr: number, cores: number): V2Quality {
    if (width < 769 || cores <= 4)
        return { tier: 'low', dpr: Math.min(dpr, 1.15), strands: 140, segments: 32 };
    if (width < 1180 || cores <= 6)
        return { tier: 'medium', dpr: Math.min(dpr, 1.25), strands: 240, segments: 48 };
    return { tier: 'high', dpr: Math.min(dpr, 1.5), strands: 320, segments: 64 };
}
