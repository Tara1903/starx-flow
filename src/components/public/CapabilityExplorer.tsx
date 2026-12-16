'use client';

import Link from 'next/link';
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { capabilities } from '@/lib/motionPrototype/commercialContent';

export function CapabilityExplorer() {
  const [position, setPosition] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const inspect = useRef<HTMLButtonElement>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const selected = (position % capabilities.length + capabilities.length) % capabilities.length;
  const active = capabilities[selected];

  function select(next: number, focus = false) {
    setPosition(next);
    root.current?.dispatchEvent(new CustomEvent('starx-capability', { bubbles: true, detail: next }));
    const index = (next % capabilities.length + capabilities.length) % capabilities.length;
    const button = tabs.current?.querySelectorAll('button')[index];
    if (focus) button?.focus({ preventScroll: true });
    if (button && tabs.current) {
      const rail = tabs.current.getBoundingClientRect();
      const tab = button.getBoundingClientRect();
      if (tab.left < rail.left) tabs.current.scrollLeft += tab.left - rail.left;
      else if (tab.right > rail.right) tabs.current.scrollLeft += tab.right - rail.right;
    }
  }

  const key = (event: KeyboardEvent) => {
    const keys: Record<string, number> = { ArrowRight: position + 1, ArrowLeft: position - 1, Home: 0, End: capabilities.length - 1 };
    if (!(event.key in keys)) return;
    event.preventDefault();
    select(keys[event.key], true);
  };
  const startDrag = (event: PointerEvent) => {
    if (event.button !== 0) return;
    pointer.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const endDrag = (event: PointerEvent) => {
    const start = pointer.current;
    pointer.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(event.clientY - start.y)) select(position + (dx < 0 ? 1 : -1));
  };

  return <div ref={root} className="cm-explorer">
    <div className="cm-explorer-preview" onPointerDown={startDrag} onPointerUp={endDrag} onPointerCancel={() => { pointer.current = null; }}>
      <img src={active.image} width="1200" height="750" loading="lazy" alt={active.alt} draggable={false} />
    </div>
    <div className="cm-explorer-tools">
      <button type="button" aria-label="Previous capability" onClick={() => select(position - 1)}>←</button>
      <div role="tablist" aria-label="Product capabilities" className="cm-explorer-tabs" ref={tabs} onKeyDown={key}>
        {capabilities.map((item, i) => <button type="button" role="tab" id={`cm-tab-${item.id}`} aria-controls={`cm-panel-${item.id}`} aria-selected={i === selected} tabIndex={i === selected ? 0 : -1} key={item.id} onClick={() => select(i)}>{item.title}</button>)}
      </div>
      <button type="button" aria-label="Next capability" onClick={() => select(position + 1)}>→</button>
    </div>
    {capabilities.map((item, i) => <div key={item.id} className="cm-explorer-detail" role="tabpanel" id={`cm-panel-${item.id}`} aria-labelledby={`cm-tab-${item.id}`} hidden={i !== selected}>
      <p>{item.detail}</p><Link prefetch={false} className="cm-text-link" href={item.href}>Explore {item.title} <span aria-hidden="true">↗</span></Link>
    </div>)}
    <button className="cm-secondary" type="button" ref={inspect} onClick={() => dialog.current?.showModal()}>Inspect interface <span aria-hidden="true">↗</span></button>
    <noscript><ul>{capabilities.map(item => <li key={item.id}><a href={item.href}>{item.title}</a></li>)}</ul></noscript>
    <dialog className="cm-interface-dialog" ref={dialog} aria-labelledby="cm-dialog-title" onClose={() => inspect.current?.focus()}>
      <form method="dialog"><button type="submit" aria-label="Close interface preview">Close ×</button></form>
      <h2 id="cm-dialog-title">{active.title}</h2>
      <p>{'note' in active ? active.note : 'StarX Flow interface with synthetic demonstration data.'}</p>
      <img src={active.image} width="1200" height="750" loading="lazy" alt={active.alt} />
    </dialog>
  </div>;
}
