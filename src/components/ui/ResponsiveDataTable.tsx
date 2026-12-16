"use client";

import React from "react";
import { cn } from "../../lib/utils";

export interface DataColumn<T> {
  key: string;
  header: string;
  align?: "left" | "right";
  className?: string;
  render: (row: T) => React.ReactNode;
}

export interface ResponsiveDataTableProps<T> {
  data: T[];
  columns: DataColumn<T>[];
  getRowKey: (row: T) => string;
  renderMobileCard: (row: T) => React.ReactNode;
  emptyState?: React.ReactNode;
  tableLabel: string;
  className?: string;
}

/**
 * Renders a semantic full-width glass table on tablet/desktop (`md+`)
 * and tactile stacked glass summary cards on mobile (`< md`) with zero horizontal overflow.
 */
export function ResponsiveDataTable<T>({
  data,
  columns,
  getRowKey,
  renderMobileCard,
  emptyState,
  tableLabel,
  className,
}: ResponsiveDataTableProps<T>) {
  if (data.length === 0 && emptyState) {
    return <>{emptyState}</>;
  }

  return (
    <div className={cn("w-full", className)}>
      {/* Desktop & Tablet Table */}
      <div className="hidden md:block bg-surface border border-divider rounded-xl overflow-hidden shadow-[var(--sx-surface-shadow)]">
        <div className="overflow-x-auto console-scroll">
          <table aria-label={tableLabel} className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-divider bg-canvas-alt">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    className={cn(
                      "px-4 py-2.5 text-xs font-medium text-ink-muted whitespace-nowrap",
                      col.align === "right" && "text-right",
                      col.className
                    )}
                  >
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-divider text-[13px] tabular-nums">
              {data.map((row) => (
                <tr
                  key={getRowKey(row)}
                  className="hover:bg-raised/70 transition-colors duration-150"
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        "px-4 py-3 align-middle",
                        col.align === "right" && "text-right",
                        col.className
                      )}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Stacked Cards */}
      <div className="md:hidden space-y-2.5" role="list" aria-label={tableLabel}>
        {data.map((row) => (
          <div
            key={getRowKey(row)}
            role="listitem"
            className="bg-surface border border-divider rounded-xl p-4 space-y-2.5 tabular-nums shadow-[var(--sx-surface-shadow)]"
          >
            {renderMobileCard(row)}
          </div>
        ))}
      </div>
    </div>
  );
}
