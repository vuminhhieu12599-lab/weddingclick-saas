"use client";

import { useState, type ReactNode } from "react";

export interface PortalTab {
  key: string;
  label: string;
  /** Small count shown beside the label (e.g. responses), optional. */
  badge?: number;
  content: ReactNode;
}

/**
 * Presentation-only tabs for the Customer Portal. Every panel is rendered
 * (server HTML keeps all content); only visibility changes. No writes, no
 * storage, no URL state.
 */
export function PortalTabs({ tabs }: { tabs: readonly PortalTab[] }) {
  const [active, setActive] = useState(tabs[0]?.key ?? "");
  return (
    <div>
      <div
        role="tablist"
        aria-label="Mục trong cổng khách hàng"
        className="sticky top-0 z-10 -mx-4 flex gap-1 overflow-x-auto border-b border-stone-200 bg-stone-50/95 px-4 py-2 backdrop-blur"
      >
        {tabs.map((tab) => {
          const selected = tab.key === active;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              id={`portal-tab-${tab.key}`}
              aria-selected={selected}
              aria-controls={`portal-panel-${tab.key}`}
              onClick={() => setActive(tab.key)}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                selected ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-200/70"
              }`}
            >
              {tab.label}
              {tab.badge !== undefined && tab.badge > 0 ? (
                <span className={`ml-1.5 rounded-full px-1.5 text-xs ${selected ? "bg-white/20" : "bg-stone-200"}`}>{tab.badge}</span>
              ) : null}
            </button>
          );
        })}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.key}
          role="tabpanel"
          id={`portal-panel-${tab.key}`}
          aria-labelledby={`portal-tab-${tab.key}`}
          hidden={tab.key !== active}
          className="pt-4"
        >
          {tab.content}
        </div>
      ))}
    </div>
  );
}
