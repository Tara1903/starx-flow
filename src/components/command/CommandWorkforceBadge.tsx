"use client";

import React from "react";
import Link from "next/link";
import { Bot, ArrowUpRight } from "lucide-react";

export function CommandWorkforceBadge({ label = "Workforce Control" }: { label?: string }) {
  return (
    <Link
      href="/command/workforce"
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-selected-surface border border-selected/25 text-selected text-[11px] font-medium hover:bg-raised transition-colors whitespace-nowrap shrink-0"
    >
      <Bot className="w-3.5 h-3.5" />
      <span>{label}</span>
      <ArrowUpRight className="w-3 h-3" />
    </Link>
  );
}
