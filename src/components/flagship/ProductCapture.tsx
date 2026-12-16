"use client";

import { useRef, useState, type CSSProperties } from "react";
import { Maximize2, Minus, Plus, X } from "lucide-react";

interface ProductCaptureProps {
  capture: { label: string; image: string; alt: string; width?: number; height?: number };
  loading?: "eager" | "lazy";
}

export function ProductCapture({ capture, loading = "lazy" }: ProductCaptureProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [scale, setScale] = useState(1);
  const { width = 1250, height = 760 } = capture;

  return (
    <figure className="bp-product-capture">
      <div className="bp-product-screen" style={{ "--bp-capture-ratio": width / height } as CSSProperties}>
        <img key={capture.image} src={capture.image} alt={capture.alt} loading={loading} width={width} height={height} />
      </div>
      <figcaption>
        <span>StarX Flow · Sample data</span>
        <button ref={trigger} type="button" onClick={() => {
          setScale(1);
          dialog.current?.showModal();
        }}><Maximize2 size={15} aria-hidden="true" /> Expand product view</button>
      </figcaption>
      <dialog ref={dialog} className="bp-product-dialog" aria-label={`Inspect ${capture.label}`} onClose={() => trigger.current?.focus()}>
        <div className="bp-product-dialog-tools">
          <strong>{capture.label}</strong>
          <button type="button" aria-label="Zoom out" disabled={scale <= 1} onClick={() => setScale(current => current - .5)}><Minus size={17} /></button>
          <button type="button" aria-label="Zoom in" disabled={scale >= 2.5} onClick={() => setScale(current => current + .5)}><Plus size={17} /></button>
          <button type="button" aria-label="Close product view" autoFocus onClick={() => dialog.current?.close()}><X size={19} /></button>
        </div>
        <div className="bp-product-pan" tabIndex={0} aria-label="Product capture. Scroll or pan to inspect.">
          <img src={capture.image} alt={capture.alt} loading="lazy" width={width} height={height} style={{ "--capture-zoom": scale } as CSSProperties} />
        </div>
      </dialog>
    </figure>
  );
}
