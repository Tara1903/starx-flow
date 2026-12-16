"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Search } from "lucide-react";

export interface IndustryDirectoryEntry {
  id: string;
  name: string;
  heroSubtitle: string;
}

type FamilyKey =
  | "All"
  | "Personal Care"
  | "Clinical & Wellness"
  | "Fitness & Coaching"
  | "Hospitality & Dining"
  | "Property & Field Services";

const FAMILY_ASSIGNMENTS: Record<string, Exclude<FamilyKey, "All">> = {
  "beauty-salons": "Personal Care",
  barber: "Personal Care",
  "med-spa": "Personal Care",
  "dental-clinics": "Clinical & Wellness",
  dentist: "Clinical & Wellness",
  "wellness-therapy": "Clinical & Wellness",
  "gyms-fitness": "Fitness & Coaching",
  "personal-trainer": "Fitness & Coaching",
  hospitality: "Hospitality & Dining",
  restaurants: "Hospitality & Dining",
  "real-estate": "Property & Field Services",
  education: "Property & Field Services",
  plumber: "Property & Field Services",
};

const FAMILY_ORDER: readonly FamilyKey[] = [
  "All",
  "Personal Care",
  "Clinical & Wellness",
  "Fitness & Coaching",
  "Hospitality & Dining",
  "Property & Field Services",
];

const FAMILY_ACCENTS: Record<Exclude<FamilyKey, "All">, string> = {
  "Personal Care": "#6D28D9",
  "Clinical & Wellness": "#0369A1",
  "Fitness & Coaching": "#176B50",
  "Hospitality & Dining": "#0F766E",
  "Property & Field Services": "#B45309",
};

export function IndustriesDirectory({ entries }: { entries: readonly IndustryDirectoryEntry[] }) {
  const [family, setFamily] = useState<FamilyKey>("All");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((item) => {
      const itemFamily = FAMILY_ASSIGNMENTS[item.id] ?? "Property & Field Services";
      if (family !== "All" && itemFamily !== family) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.heroSubtitle.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [entries, family, query]);

  return (
    <div className="space-y-8">
      <div
        className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b pb-6"
        style={{ borderColor: "rgba(17, 24, 39, 0.12)" }}
      >
        <div className="space-y-2">
          <p
            style={{
              margin: 0,
              fontFamily: "var(--font-sx-mono), monospace",
              fontSize: "11px",
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: "#176B50",
            }}
          >
            All Industry Workflows ({entries.length})
          </p>
          <h2 className="text-2xl sm:text-3xl font-medium tracking-tight" style={{ color: "#111827" }}>
            Browse configurations by business type
          </h2>
        </div>

        <div className="relative w-full sm:w-72">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2" color="#6B7280" aria-hidden="true" />
          <input
            type="search"
            aria-label="Filter industries"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter salons, clinics, fitness..."
            className="w-full min-h-[42px] pl-9 pr-4 rounded-full text-xs border bg-white text-[#111827] placeholder:text-[#6B7280] outline-none focus:border-[#176B50]"
            style={{ borderColor: "rgba(17, 24, 39, 0.14)" }}
          />
        </div>
      </div>

      {/* Business family tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter industries by category">
        {FAMILY_ORDER.map((key) => {
          const active = family === key;
          const count =
            key === "All"
              ? entries.length
              : entries.filter((item) => (FAMILY_ASSIGNMENTS[item.id] ?? "Property & Field Services") === key).length;
          const pillAccent = key === "All" ? "#176B50" : FAMILY_ACCENTS[key];
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFamily(key)}
              className="px-3.5 py-2 min-h-[40px] rounded-full text-xs font-medium border transition-colors cursor-pointer"
              style={
                active
                  ? { background: pillAccent, color: "#F8FAFC", borderColor: pillAccent }
                  : { background: "#FFFFFF", color: "#374151", borderColor: "rgba(17, 24, 39, 0.14)" }
              }
            >
              {key} ({count})
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div
          className="rounded-2xl border p-8 text-center space-y-3 bg-white"
          style={{ borderColor: "rgba(17, 24, 39, 0.12)" }}
        >
          <p className="text-sm" style={{ color: "#111827" }}>
            No industry solutions match &ldquo;{query}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setFamily("All");
            }}
            className="text-xs underline cursor-pointer"
            style={{ color: "#176B50" }}
          >
            Show all {entries.length} solutions
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((item) => {
            const group = FAMILY_ASSIGNMENTS[item.id] ?? "Property & Field Services";
            const accent = FAMILY_ACCENTS[group] ?? "#176B50";
            return (
              <Link
                key={item.id}
                href={`/industries/${item.id}`}
                className="rounded-2xl border p-6 flex flex-col justify-between gap-5 transition-all hover:-translate-y-0.5 hover:shadow-sm bg-white"
                style={{
                  borderColor: "rgba(17, 24, 39, 0.12)",
                  textDecoration: "none",
                }}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      style={{
                        fontFamily: "var(--font-sx-mono), monospace",
                        fontSize: "10.5px",
                        letterSpacing: "0.1em",
                        textTransform: "uppercase",
                        color: accent,
                      }}
                    >
                      {group}
                    </span>
                    <ArrowUpRight size={14} color={accent} aria-hidden="true" />
                  </div>
                  <h3 className="text-lg font-medium tracking-tight" style={{ color: "#111827" }}>
                    {item.name}
                  </h3>
                  <p className="text-sm leading-relaxed" style={{ color: "#4B5563" }}>
                    {item.heroSubtitle}
                  </p>
                </div>

                <span
                  className="inline-flex items-center justify-between text-xs font-medium pt-3.5 border-t"
                  style={{ borderColor: "rgba(17, 24, 39, 0.1)", color: accent }}
                >
                  <span>Explore solution</span>
                  <ArrowUpRight size={13} aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
