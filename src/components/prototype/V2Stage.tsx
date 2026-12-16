'use client';
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { SCENES, evaluateV2, ramp } from '@/lib/motionPrototype/timelineV2';
import type { V2Scene, V2Telemetry } from '@/lib/motionPrototype/sceneV2';
const MODULES = ['Conversations', 'AI assistance', 'Human control', 'Customer context', 'Organized operations'];
export function V2Stage() {
    const canvas = useRef<HTMLCanvasElement>(null), track = useRef<HTMLDivElement>(null), heading = useRef<HTMLDivElement>(null);
    const progress = useRef(0), ambient = useRef(0), pausedRef = useRef(false), gallery = useRef(1), pointer = useRef({ x: 0, y: 0 }), trigger = useRef<HTMLElement | null>(null), dialog = useRef<HTMLDialogElement>(null);
    const [isLight, setIsLight] = useState(false);
    const [mode, setMode] = useState<'loading' | 'live' | 'static'>('loading'), [chapter, setChapter] = useState(0), [paused, setPaused] = useState(false), [telemetry, setTelemetry] = useState<V2Telemetry | null>(null), [activeCard, setActiveCard] = useState(0), [inspect, setInspect] = useState(false), [diagnostics, setDiagnostics] = useState(false);
    const close = useCallback(() => { setInspect(false); dialog.current?.close(); trigger.current?.focus(); }, []);
    useEffect(() => { if (inspect)
        dialog.current?.showModal(); }, [inspect]);
    useEffect(() => { pausedRef.current = paused; }, [paused]);
    useEffect(() => {
        const media = matchMedia('(prefers-reduced-motion: reduce)');
        let scene: V2Scene | undefined;
        let cancelled = false, raf = 0, last = 0, smooth = 0, gal = 0, failed = false, nextUpdate = 0, generation = 0;
        const fail = () => { failed = true; cancelAnimationFrame(raf); scene?.dispose(); scene = undefined; setMode('static'); };
        const onScroll = () => { if (track.current)
            progress.current = Math.max(0, Math.min(1, scrollY / Math.max(1, track.current.offsetHeight - innerHeight))); };
        const onPointer = (e: PointerEvent) => { pointer.current = { x: (e.clientX / innerWidth - .5) * 2, y: -(e.clientY / innerHeight - .5) * 2 }; };
        const onLeave = () => { pointer.current = { x: 0, y: 0 }; };
        const onResize = () => { onScroll(); scene?.resize(); };
        const frame = (now: number) => {
            if (cancelled || failed)
                return;
            const dt = Math.min(.05, last ? (now - last) / 1000 : 0);
            last = now;
            if (!document.hidden) {
                smooth += (progress.current - smooth) * (1 - Math.exp(-dt / (innerWidth < 769 ? .075 : .11)));
                gal += (gallery.current - gal) * (1 - Math.exp(-dt / .14));
                if (!pausedRef.current)
                    ambient.current += dt;
                const data = scene?.render(smooth, ambient.current, pointer.current as Parameters<V2Scene['render']>[2], gal);
                const state = evaluateV2(smooth, innerWidth < 769 && innerHeight > innerWidth);
                const start = SCENES[state.idx].at, end = SCENES[state.idx + 1]?.at ?? 1.1;
                const enter = ramp(start, start + .025, smooth), exit = 1 - ramp(end - .02, end, smooth);
                if (heading.current) {
                    heading.current.style.opacity = String(state.idx === 0 ? exit : Math.max(.08, enter * exit));
                    heading.current.style.transform = `translateY(${(1 - enter) * 18}px)`;
                }
                if (canvas.current) {
                    canvas.current.dataset.progress = smooth.toFixed(5);
                    canvas.current.dataset.tier = data?.tier;
                    canvas.current.dataset.renderer = data?.renderer;
                    canvas.current.dataset.pose = JSON.stringify(state.camera);
                }
                if (now > nextUpdate) {
                    setChapter(state.idx);
                    setIsLight(state.lightStage > .15);
                    setActiveCard(((Math.round(gal) % 5) + 5) % 5);
                    if (data)
                        setTelemetry(data);
                    if (data && canvas.current) {
                        canvas.current.dataset.dpr = String(data.dpr);
                        canvas.current.dataset.qualityScale = String(data.qualityScale);
                        canvas.current.dataset.calls = String(data.calls);
                        canvas.current.dataset.triangles = String(data.triangles);
                    }
                    nextUpdate = now + 140;
                }
            }
            raf = requestAnimationFrame(frame);
        };
        async function start() {
            const ticket = ++generation;
            if (media.matches || (navigator as Navigator & {
                connection?: {
                    saveData?: boolean;
                };
            }).connection?.saveData) {
                setMode('static');
                return;
            }
            try {
                const { createV2Scene } = await import('@/lib/motionPrototype/sceneV2');
                if (cancelled || ticket !== generation || media.matches || !canvas.current)
                    return;
                scene = createV2Scene(canvas.current, () => { if (ticket === generation)
                    fail(); });
                setMode('live');
                onScroll();
                smooth = progress.current;
                last = 0;
                raf = requestAnimationFrame(frame);
            }
            catch {
                if (ticket === generation)
                    fail();
            }
        }
        const preference = () => { generation++; cancelAnimationFrame(raf); scene?.dispose(); scene = undefined; if (media.matches)
            setMode('static');
        else {
            failed = false;
            void start();
        } };
        void start();
        media.addEventListener('change', preference);
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onResize);
        window.addEventListener('pointermove', onPointer, { passive: true });
        document.addEventListener('pointerleave', onLeave);
        return () => { cancelled = true; cancelAnimationFrame(raf); scene?.dispose(); media.removeEventListener('change', preference); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onResize); window.removeEventListener('pointermove', onPointer); document.removeEventListener('pointerleave', onLeave); };
    }, []);
    const jump = (i: number) => { if (track.current)
        window.scrollTo({ top: SCENES[i].at * (track.current.offsetHeight - innerHeight) + 4, behavior: 'auto' }); };
    const drag = useRef<{
        x: number;
        g: number;
    } | null>(null);
    return <div ref={track} data-testid="motion-prototype-track" className={`mv2 ${isLight && mode !== 'static' ? 'mv2-light' : ''} ${mode === 'static' ? 'mv2-static' : ''}`}>
  <div className="mv2-stage"><canvas ref={canvas} aria-hidden="true" className="mv2-canvas" style={{ visibility: mode === 'live' ? 'visible' : 'hidden' }}/>
   <header className="mv2-header"><a href="#motion-origin" onClick={e => { e.preventDefault(); jump(0); }} aria-label="StarX Flow, return to origin"><img src="/logo.svg" width="34" height="34" alt=""/><span>StarX Flow<span className="mv2-edition">MOTION STUDY / 02</span></span></a><div className="mv2-top-actions"><span className="mv2-status">ISOLATED PROTOTYPE</span><button onClick={() => setPaused(v => !v)} aria-pressed={paused}>{paused ? 'Resume motion' : 'Pause motion'}</button><button aria-label="Toggle rendering information" aria-pressed={diagnostics} onClick={() => setDiagnostics(v => !v)}>ⓘ</button></div></header>
   {mode !== 'static' && <><div className="mv2-coordinate" aria-hidden="true"><span>INTELLIGENCE IN MOTION</span><span>EST. IN THE EVERYDAY</span></div>
    <div ref={heading} className={`mv2-copy mv2-copy-${chapter}`}><p className="mv2-eyebrow">{String(chapter + 1).padStart(2, '0')} / {SCENES[chapter].name}</p><h1>{SCENES[chapter].title.split('\n').map((line, i) => <React.Fragment key={line}>{i > 0 && <br />}<span className={i === 1 ? 'mv2-serif' : ''}>{line}</span></React.Fragment>)}</h1><p className="mv2-detail">{SCENES[chapter].detail}</p></div>
    {chapter === 0 && <div className="mv2-scroll-hint" aria-hidden="true"><span>SCROLL TO ENTER</span><span>↓</span></div>}
    {chapter === 7 && <div className="mv2-explorer" onPointerDown={e => { if ((e.target as HTMLElement).closest('button'))
            return; drag.current = { x: e.clientX, g: gallery.current }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={e => { if (drag.current)
            gallery.current = drag.current.g - (e.clientX - drag.current.x) / innerWidth * 3; }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onKeyDown={e => { if (e.key === 'ArrowRight') {
            e.preventDefault();
            gallery.current++;
        } if (e.key === 'ArrowLeft') {
            e.preventDefault();
            gallery.current--;
        } }}><div className="mv2-drag-zone" aria-hidden="true"/><div className="mv2-explorer-controls"><button aria-label="Previous optical card" onClick={() => { gallery.current--; }}>←</button><p aria-live="polite">{String(activeCard + 1).padStart(2, '0')} / {MODULES[activeCard]}</p><button aria-label="Next optical card" onClick={() => { gallery.current++; }}>→</button><button className="mv2-inspect" onClick={e => { trigger.current = e.currentTarget; setInspect(true); }}>Inspect interface ↗</button></div></div>}
    <nav className="mv2-chapters" aria-label="Motion sequence chapters">{SCENES.map((s, i) => <button key={s.name} aria-label={`${String(i + 1).padStart(2, '0')} ${s.name}`} aria-current={chapter === i ? 'step' : undefined} onClick={() => jump(i)}><span>{String(i + 1).padStart(2, '0')}</span><span className="mv2-chapter-name">{s.name}</span></button>)}</nav></>}
   {diagnostics && <output className="mv2-telemetry">{telemetry ? `${telemetry.tier} · DPR ${telemetry.dpr} × ${telemetry.qualityScale.toFixed(2)} · ${telemetry.renderer}` : mode}</output>}
   {mode === 'static' && <div className="mv2-fallback"><p className="mv2-eyebrow">REDUCED MOTION / GRAPHICS FALLBACK</p>{SCENES.map((s, i) => <section key={s.name}><span className="mv2-eyebrow">{String(i + 1).padStart(2, '0')} / {s.name}</span><img className="mv2-still" loading="lazy" src={i === 6 ? '/prototype-v2/inbox-desktop.png' : `/prototype-v2/scene-${i}.jpg`} alt={i === 6 ? 'Actual StarX Flow interface with synthetic messages' : `${s.name}: static composition of the StarX Flow optical motion study`} onError={e => { e.currentTarget.src = '/logo.svg'; }}/><h2>{s.title.replace('\n', ' ')}</h2><p>{s.detail}</p></section>)}</div>}
   <noscript><style>{`.mv2{height:auto!important}.mv2-stage{position:relative;overflow:visible}.mv2-copy,.mv2-coordinate,.mv2-chapters,.mv2-scroll-hint,.mv2-canvas{display:none}.mv2-noscript{padding:100px 6vw 30px}.mv2-noscript section{padding:25px 0}.mv2-noscript h2{font-size:30px}`}</style><div className="mv2-noscript">{SCENES.map(s => <section key={s.name}><h2>{s.title.replace('\n', ' ')}</h2><p>{s.detail}</p></section>)}<img src="/prototype-v2/inbox-desktop.png" alt="StarX Flow synthetic conversation demonstration"/></div></noscript>
  </div>
  <dialog ref={dialog} className="mv2-dialog" onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if (e.target === e.currentTarget)
        close(); }} aria-label="StarX Flow synthetic interface preview"><div><button className="mv2-close" onClick={close}>Close preview ×</button><p className="mv2-eyebrow">ACTUAL INTERFACE / SYNTHETIC DATA</p><h2>{MODULES[activeCard]}</h2><picture><source media="(max-width:768px)" srcSet="/prototype-v2/inbox-mobile.png"/><img src="/prototype-v2/inbox-desktop.png" alt="StarX Flow conversation components with synthetic consultation messages and staff reply"/></picture><p>Rendered from the existing conversation components. No live customer data or active messaging controls.</p></div></dialog>
 </div>;
}
