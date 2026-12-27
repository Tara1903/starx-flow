"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Search, X } from "lucide-react";

import { ProviderArchitecture } from "@/components/flagship/ProviderArchitecture";
import { integrationItems, type IntegrationCategory as Category, type IntegrationItem } from "@/lib/flagship/integrationsCatalog";

const categories: readonly Category[] = ["All", "Channels", "Calendars", "AI & Billing"];

export function IntegrationsClient() {
  const [selected, setSelected] = useState<Category>("All");
  const [query, setQuery] = useState("");
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const drawerCloseRef = useRef<HTMLButtonElement | null>(null);
  const inspectorRef = useRef<HTMLDivElement | null>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return integrationItems.filter((item) => {
      if (selected !== "All" && item.category !== selected) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.summary.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [selected, query]);

  const inspected = useMemo(
    () => integrationItems.find((item) => item.id === inspectedId) ?? null,
    [inspectedId],
  );

  const focusedId = hoveredId ?? inspectedId;

  useEffect(() => {
    if (!inspected) return;
    drawerCloseRef.current?.focus({ preventScroll: true });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        const prev = triggerRefs.current[inspected.id];
        setInspectedId(null);
        prev?.focus({ preventScroll: true });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [inspected]);

  const handleDiagramSelect = (item: IntegrationItem) => {
    setSelected("All");
    setQuery("");
    setInspectedId(item.id);
    inspectorRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  return (
    <div className="bp-page">
      {/* 08A — Glean White Canvas Connected Ecosystem Topology & Filter Controls */}
      <section
        data-surface="light"
        className="bp-int-glean pt-28 pb-14 sm:pt-36 sm:pb-18 px-5 sm:px-8 border-b border-black/10"
      >
        <div className="max-w-[1200px] mx-auto space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-4">
              <span
                style={{
                  display: "inline-flex",
                  padding: "4px 12px",
                  borderRadius: "999px",
                  border: "1px solid rgba(52, 60, 237, 0.24)",
                  background: "rgba(52, 60, 237, 0.08)",
                  color: "#343CED",
                  fontFamily: "var(--font-sx-mono), monospace",
                  fontSize: "11px",
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                }}
              >
                Integrations directory
              </span>
              <h1
                style={{
                  margin: 0,
                  fontSize: "clamp(38px, 4.6vw, 60px)",
                  fontWeight: 500,
                  lineHeight: 1.04,
                  letterSpacing: "-0.03em",
                  color: "#111827",
                }}
              >
                Connected to the tools{" "}
                <span style={{ color: "#176B50" }}>you already run.</span>
              </h1>
              <p style={{ margin: 0, fontSize: "16.5px", lineHeight: 1.6, color: "#4B5563", maxWidth: "52ch" }}>
                Explore live channels—including Web Chat, verified Email, and Meta-approved WhatsApp, Instagram, and Messenger—alongside two-way calendar sync, AI model orchestration, and subscription infrastructure. Each workspace connects its own authorized accounts.
              </p>
            </div>

            {/* Interactive Connected Workspace Hub SVG Diagram */}
            <div
              className="lg:col-span-6 relative rounded-2xl p-4 sm:p-5 border border-black/10"
              style={{
                background: "radial-gradient(circle at 50% 48%, rgba(52, 60, 237, 0.07), #F8FAFC 76%)",
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2 px-1">
                <span className="text-[10.5px] font-mono uppercase tracking-wider text-[#343CED]">
                  Interactive Workspace Hub Topology
                </span>
                <div className="flex items-center gap-3 text-[10.5px] font-mono text-[#4B5563]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#176B50]" aria-hidden="true" />
                    Live / Configurable
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#176B50]" aria-hidden="true" />
                    Meta approved (connect account)
                  </span>
                </div>
              </div>

              <div className="hidden sm:block">
                <ProviderArchitecture activeId={focusedId} inFilter={visible} onSelect={handleDiagramSelect} />
              </div>

              {/* Mobile Enlarged Portrait Ecosystem Diagram */}
              <svg
                viewBox="0 0 340 436"
                className="block sm:hidden w-full h-auto select-none"
                role="img"
                aria-label="Mobile ecosystem topology linking Web Chat, Email, and Meta-approved messaging channels above StarX Flow Hub to Google Calendar, Outlook, AI, and Billing below"
              >
                <defs>
                  <radialGradient id="glean-mob-glow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="rgba(52, 60, 237, 0.16)" />
                    <stop offset="100%" stopColor="rgba(52, 60, 237, 0)" />
                  </radialGradient>
                </defs>

                <text x="8" y="18" fill="#343CED" fontSize="11" fontFamily="monospace" fontWeight="600">
                  CHANNELS (TOP)
                </text>
                <text x="8" y="424" fill="#176B50" fontSize="11" fontFamily="monospace" fontWeight="600">
                  CALENDARS, AI &amp; BILLING (BOTTOM)
                </text>

                <circle cx="170" cy="218" r="64" fill="url(#glean-mob-glow)" />

                {integrationItems.map((item, idx) => {
                  const isTop = idx < 4;
                  const col = idx % 2;
                  const row = Math.floor(idx / 2) % 2;
                  const nx = col === 0 ? 12 : 176;
                  const ny = isTop ? 30 + row * 62 : 284 + row * 62;
                  const cx = nx + 76;
                  const edgeY = isTop ? ny + 50 : ny;
                  const hubY = isTop ? 186 : 250;
                  const d = `M ${cx} ${edgeY} C ${cx} ${(edgeY + hubY) / 2}, 170 ${(edgeY + hubY) / 2}, 170 ${hubY}`;
                  const inFilter = visible.some((v) => v.id === item.id);
                  const isEmphasized = focusedId === item.id;

                  return (
                    <g key={item.id} style={{ opacity: inFilter ? 1 : 0.28 }}>
                      <path
                        d={d}
                        fill="none"
                        stroke={item.live ? (isEmphasized ? "#343CED" : "rgba(52, 60, 237, 0.34)") : "rgba(217, 119, 6, 0.56)"}
                        strokeWidth={isEmphasized ? 2.5 : 1.7}
                        strokeDasharray={item.live ? undefined : "4 4"}
                      />
                      <g onClick={() => handleDiagramSelect(item)} style={{ cursor: "pointer" }}>
                        <rect
                          x={nx}
                          y={ny}
                          width="152"
                          height="50"
                          rx="11"
                          fill="#FFFFFF"
                          stroke={item.live ? (isEmphasized ? "#343CED" : "rgba(17, 24, 39, 0.14)") : "rgba(217, 119, 6, 0.54)"}
                          strokeWidth={isEmphasized ? 2 : 1.1}
                          strokeDasharray={item.live ? undefined : "3 3"}
                        />
                        <text x={nx + 12} y={ny + 22} fill="#111827" fontSize="13" fontWeight="600">
                          {item.shortName}
                        </text>
                        <text
                          x={nx + 12}
                          y={ny + 39}
                          fill={item.live ? "#176B50" : "#B45309"}
                          fontSize="11"
                          fontFamily="monospace"
                        >
                          {item.live ? "• Ready" : "• Setup required"}
                        </text>
                      </g>
                    </g>
                  );
                })}

                <g transform="translate(106, 186)">
                  <rect width="128" height="64" rx="16" fill="#176B50" stroke="rgba(165, 232, 207, 0.55)" strokeWidth="1" />
                  <text x="64" y="25" textAnchor="middle" fill="#A5E8CF" fontSize="10.5" fontFamily="monospace">
                    WORKSPACE HUB
                  </text>
                  <text x="64" y="46" textAnchor="middle" fill="#F8FAFC" fontSize="15" fontWeight="700">
                    StarX Flow
                  </text>
                </g>
              </svg>
            </div>
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-2">
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter integrations">
              {categories.map((cat) => {
                const isSelected = selected === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setSelected(cat)}
                    className="px-4 py-2 min-h-[42px] rounded-full text-xs font-medium transition-colors cursor-pointer"
                    style={
                      isSelected
                        ? { background: "#176B50", color: "#F8FAFC", border: "1px solid #176B50" }
                        : { background: "#F8FAFC", color: "#374151", border: "1px solid rgba(17, 24, 39, 0.14)" }
                    }
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" color="#6B7280" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search integrations"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter by provider or feature..."
                  className="min-h-[40px] pl-8 pr-3 rounded-full text-xs border border-black/15 bg-white text-[#111827] placeholder:text-[#6B7280] outline-none focus:border-[#176B50]"
                />
              </div>
              <p
                style={{
                  margin: 0,
                  fontFamily: "var(--font-sx-mono), monospace",
                  fontSize: "12px",
                  color: "#4B5563",
                }}
              >
                Showing {visible.length} of {integrationItems.length}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 08B — Raycast Void Interactive Connector Vault (#07080A / #12141E) */}
      <section data-surface="dark" className="bp-int-raycast py-16 sm:py-24 pb-32 sm:pb-24 px-5 sm:px-8">
        <div className="max-w-[1200px] mx-auto space-y-10">
          {visible.length === 0 ? (
            <div className="bp-int-raycast-card rounded-2xl p-8 text-center space-y-3">
              <p className="text-sm text-[#F8FAFC]">No integrations match &ldquo;{query}&rdquo;.</p>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setSelected("All");
                }}
                className="text-xs underline text-[#34D399] cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {visible.map((item) => {
                const isOpen = inspected?.id === item.id;
                const isHovered = hoveredId === item.id;
                const catAccent =
                  item.category === "Channels"
                    ? item.live
                      ? "#67E8F9"
                      : "#FBBF24"
                    : item.category === "Calendars"
                      ? "#818CF8"
                      : "#C084FC";
                return (
                  <button
                    key={item.id}
                    ref={(el) => {
                      triggerRefs.current[item.id] = el;
                    }}
                    type="button"
                    onClick={() => setInspectedId(isOpen ? null : item.id)}
                    onMouseEnter={() => setHoveredId(item.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    aria-expanded={isOpen}
                    className="bp-int-raycast-card rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-5 text-left transition-colors hover:border-[#34D399]/40 cursor-pointer"
                    style={
                      isOpen || isHovered
                        ? { borderColor: item.live ? "rgba(52, 211, 153, 0.58)" : "rgba(245, 158, 11, 0.52)" }
                        : undefined
                    }
                  >
                    <div className="space-y-3 w-full">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          style={{
                            fontFamily: "var(--font-sx-mono), monospace",
                            fontSize: "11px",
                            letterSpacing: "0.1em",
                            textTransform: "uppercase",
                            color: catAccent,
                          }}
                        >
                          {item.category}
                        </span>
                        <span
                          className="px-2.5 py-1 rounded-full text-[11px] border"
                          style={
                            item.live
                              ? {
                                  fontFamily: "var(--font-sx-mono), monospace",
                                  borderColor: "rgba(52, 211, 153, 0.40)",
                                  background: "rgba(23, 107, 80, 0.16)",
                                  color: "#34D399",
                                }
                              : {
                                  fontFamily: "var(--font-sx-mono), monospace",
                                  borderColor: "rgba(251, 191, 36, 0.35)",
                                  background: "rgba(251, 191, 36, 0.10)",
                                  color: "#fcd34d",
                                }
                          }
                        >
                          {item.status}
                        </span>
                      </div>
                      <h2 className="text-xl font-medium text-[#F8FAFC] tracking-tight">{item.name}</h2>
                      <p className="text-sm leading-relaxed" style={{ color: "#CBD5E1" }}>
                        {item.summary}
                      </p>
                    </div>

                    <div className="w-full pt-4 border-t border-white/10 flex items-center justify-between gap-3">
                      <span className="text-xs" style={{ color: "#94A3B8" }}>
                        {item.details}
                      </span>
                      <span className="text-[11px] font-mono text-[#67E8F9] shrink-0">
                        {isOpen ? "Hide specs ↑" : "Inspect specs →"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Accessible Chromatic Raycast Glass Specification Inspector */}
          <div ref={inspectorRef}>
            {inspected && (
              <div
                className="rounded-2xl p-6 sm:p-7 border space-y-4"
                style={{
                  borderColor: "rgba(103, 232, 249, 0.42)",
                  background: "linear-gradient(180deg, rgba(16, 18, 28, 0.96), rgba(9, 11, 18, 0.99))",
                }}
                role="region"
                aria-label={`${inspected.name} specifications`}
                aria-live="polite"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#34D399]">
                      {inspected.category} · {inspected.status}
                    </span>
                    <h3 className="text-xl font-medium text-[#F8FAFC] mt-1">{inspected.name}</h3>
                  </div>
                  <button
                    ref={drawerCloseRef}
                    type="button"
                    onClick={() => {
                      const prev = triggerRefs.current[inspected.id];
                      setInspectedId(null);
                      prev?.focus({ preventScroll: true });
                    }}
                    className="p-2 rounded-lg border border-white/15 text-[#F8FAFC] hover:border-[#34D399] cursor-pointer"
                    aria-label="Close connector inspection panel"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
                <p className="text-sm text-[#CBD5E1] leading-relaxed">{inspected.summary}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-white/10 text-xs">
                  <div>
                    <div className="font-mono uppercase text-[#94A3B8] mb-1">Authentication &amp; Isolation</div>
                    <div className="text-[#F8FAFC]">{inspected.authModel}</div>
                  </div>
                  <div>
                    <div className="font-mono uppercase text-[#94A3B8] mb-1">Availability Scope</div>
                    <div className="text-[#F8FAFC]">{inspected.details}</div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="bp-int-raycast-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm" style={{ color: "#CBD5E1" }}>
              Deferred capabilities such as direct Twilio SMS and live PSTN voice telephony remain disabled in production and are not offered on active plans.
            </p>
            <div className="flex items-center gap-5 shrink-0">
              <Link href="/security" className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A5E8CF] hover:text-[#34D399] hover:underline">
                <span>Review data policies</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
              <Link href="/demo" className="inline-flex items-center gap-1.5 text-xs font-medium text-[#67E8F9] hover:text-[#34D399] hover:underline">
                <span>Request walkthrough</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
