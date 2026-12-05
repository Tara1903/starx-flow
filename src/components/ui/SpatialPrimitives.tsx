import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function SolidSurface({ density = "comfortable", tone = "standard", className, ...props }: HTMLAttributes<HTMLElement> & {
  density?: "compact" | "comfortable";
  tone?: "standard" | "recessed" | "raised";
}) {
  return <section {...props} data-density={density} data-tone={tone} className={cn("sx-surface", className)} />;
}

export function StatusIndicator({ state, children }: { state: "success" | "warning" | "error" | "information"; children: ReactNode }) {
  return <span className="sx-status sx-type-label" data-status={state}>{children}</span>;
}

export function Timeline({ entries }: { entries: { id: string; time: string; dateTime?: string; label: ReactNode }[] }) {
  return <ol className="sx-timeline">{entries.map(({ id, time, dateTime, label }) => (
    <li key={id}><time dateTime={dateTime} className="sx-type-technical">{time}</time><span>{label}</span></li>
  ))}</ol>;
}

export function ConversationBubble({ outbound = false, children }: { outbound?: boolean; children: ReactNode }) {
  return <p className="sx-message" data-author={outbound ? "outbound" : "inbound"}>{children}</p>;
}

export function DeviceFrame({ device = "desktop", children, label }: { device?: "desktop" | "phone"; children: ReactNode; label: string }) {
  return <section className="sx-device-frame" data-device={device} aria-label={label}>{children}</section>;
}

export function Breadcrumbs({ items }: { items: { href?: string; label: string }[] }) {
  return <nav aria-label="Breadcrumb"><ol className="sx-choice-row sx-type-navigation">{items.map(({ href, label }, index) => (
    <li key={label} className="sx-choice-row">
      {index > 0 && <span aria-hidden="true">/</span>}
      {href && index < items.length - 1 ? <a href={href}>{label}</a> : <span aria-current="page">{label}</span>}
    </li>
  ))}</ol></nav>;
}
export function Pagination({ page, count, onPage }: { page: number; count: number; onPage: (page: number) => void }) {
  const last = Math.max(1, count);
  return (
    <nav aria-label="Pagination" className="sx-choice-row">
      <button className="sx-control" type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
      <span aria-live="polite" className="sx-type-technical">Page {page} of {last}</span>
      <button className="sx-control" type="button" disabled={page >= last} onClick={() => onPage(page + 1)}>Next</button>
    </nav>
  );
}
