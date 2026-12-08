"use client";

import React from "react";
import type { IntegrationHealthStatus } from "@/lib/integrations/healthService";
import {
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_INFO,
  CONSOLE_BADGE_WARN,
  CONSOLE_BADGE_MUTED,
  CONSOLE_BADGE_DANGER,
} from "@/lib/consoleSurface";
import { cn } from "@/lib/utils";

export function getHealthBadgeClass(status: IntegrationHealthStatus): string {
  switch (status) {
    case "verified":
      return CONSOLE_BADGE_LIVE;
    case "configured_unverified":
      return CONSOLE_BADGE_INFO;
    case "pending_external_approval":
    case "cooldown":
    case "incomplete":
      return CONSOLE_BADGE_WARN;
    case "expired":
    case "unavailable":
      return CONSOLE_BADGE_DANGER;
    case "disconnected":
    default:
      return CONSOLE_BADGE_MUTED;
  }
}

export function getHealthDotClass(status: IntegrationHealthStatus): string {
  switch (status) {
    case "verified":
      return "bg-selected";
    case "configured_unverified":
      return "bg-action-hover";
    case "pending_external_approval":
    case "cooldown":
    case "incomplete":
      return "bg-state-warning";
    case "expired":
    case "unavailable":
      return "bg-state-error";
    case "disconnected":
    default:
      return "bg-ink-muted";
  }
}

export function IntegrationHealthStatusBadge({
  status,
  label,
  title,
  className,
}: {
  status: IntegrationHealthStatus;
  label?: string;
  title?: string;
  className?: string;
}) {
  const defaultLabel =
    status === "verified"
      ? "Verified"
      : status === "configured_unverified"
        ? "Configured"
        : status === "incomplete"
          ? "Incomplete"
          : status === "expired"
            ? "Expired"
            : status === "pending_external_approval"
              ? "Pending approval"
              : status === "cooldown"
                ? "Cooldown"
                : status === "unavailable"
                  ? "Unavailable"
                  : "Disconnected";

  return (
    <span title={title} className={cn(getHealthBadgeClass(status), className)}>
      {label || defaultLabel}
    </span>
  );
}
