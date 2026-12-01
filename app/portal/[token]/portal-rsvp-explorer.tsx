"use client";

import { useMemo, useState } from "react";

import type { RsvpAttendanceStatus } from "../../../lib/domain";
import type { CustomerPortalRsvpGroup, CustomerPortalRsvpView } from "../../../lib/server/customer-portal/customer-portal-types";
import { ATTENDANCE_LABELS, RsvpRow } from "./portal-rsvp-list";

const GROUP_LABELS: Readonly<Record<CustomerPortalRsvpGroup["key"], string>> = {
  GROOM: "Nhà trai",
  BRIDE: "Nhà gái",
  ALL: "Tất cả",
};

const TILE_STYLES: Readonly<Record<RsvpAttendanceStatus, string>> = {
  ATTENDING: "bg-emerald-50 text-emerald-900",
  MAYBE: "bg-amber-50 text-amber-900",
  NOT_ATTENDING: "bg-stone-100 text-stone-700",
};

type Filter = "ALL" | RsvpAttendanceStatus;
const FILTERS: readonly Filter[] = ["ALL", "ATTENDING", "MAYBE", "NOT_ATTENDING"];
const FILTER_LABELS: Readonly<Record<Filter, string>> = {
  ALL: "Tất cả",
  ATTENDING: "Sẽ đến",
  MAYBE: "Có thể",
  NOT_ATTENDING: "Không đến",
};

/** Case- and accent-insensitive match, so "hieu" finds "Hiếu". */
function fold(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
}

/**
 * Customer Portal RSVP explorer: Nhà trai / Nhà gái / Tất cả switch (BY_SIDE
 * packages), big summary tiles, status filter and name search over the
 * server-scoped rows. Read-only: filtering happens in memory; nothing is
 * written, stored or sent anywhere.
 */
export function PortalRsvpExplorer({ view }: { view: CustomerPortalRsvpView }) {
  const [groupKey, setGroupKey] = useState<CustomerPortalRsvpGroup["key"]>(view.groups[0]?.key ?? "ALL");
  const [filter, setFilter] = useState<Filter>("ALL");
  const [query, setQuery] = useState("");
  const group = view.groups.find((candidate) => candidate.key === groupKey) ?? view.groups[0];

  const rows = useMemo(() => {
    if (group === undefined) return [];
    const needle = fold(query.trim());
    return group.rows.filter(
      (row) =>
        (filter === "ALL" || row.attendance === filter) &&
        (needle === "" || fold(row.guestName).includes(needle) || (row.respondedAs !== null && fold(row.respondedAs).includes(needle))),
    );
  }, [group, filter, query]);

  if (group === undefined) return null;
  const counts: Record<Filter, number> = {
    ALL: group.rows.length,
    ATTENDING: group.summary.responses.ATTENDING,
    MAYBE: group.summary.responses.MAYBE,
    NOT_ATTENDING: group.summary.responses.NOT_ATTENDING,
  };

  return (
    <section aria-label="Phản hồi tham dự" data-portal-rsvp-explorer={view.layout} className="space-y-4">
      {view.layout === "BY_SIDE" ? (
        <div role="radiogroup" aria-label="Xem phản hồi của" className="grid grid-cols-3 gap-1 rounded-xl bg-stone-200/70 p-1">
          {view.groups.map((candidate) => (
            <button
              key={candidate.key}
              type="button"
              role="radio"
              aria-checked={candidate.key === group.key}
              onClick={() => setGroupKey(candidate.key)}
              className={`rounded-lg px-2 py-2 text-sm font-medium ${
                candidate.key === group.key ? "bg-white text-stone-900 shadow-sm" : "text-stone-600"
              }`}
            >
              {GROUP_LABELS[candidate.key]}
              <span className="ml-1 text-xs text-stone-500">{candidate.rows.length}</span>
            </button>
          ))}
        </div>
      ) : null}

      <div className="grid grid-cols-3 gap-2">
        {(["ATTENDING", "MAYBE", "NOT_ATTENDING"] as const).map((status) => (
          <div key={status} className={`rounded-2xl px-3 py-3 ${TILE_STYLES[status]}`} data-portal-rsvp-tile={status}>
            <p className="text-xs">{ATTENDANCE_LABELS[status]}</p>
            {status === "NOT_ATTENDING" ? (
              <p className="mt-1 text-2xl font-semibold">{group.summary.responses[status]}</p>
            ) : (
              <>
                <p className="mt-1 text-2xl font-semibold">
                  {group.summary.people[status]}
                  <span className="ml-1 text-sm font-normal">người</span>
                </p>
                <p className="text-xs opacity-75">{group.summary.responses[status]} phản hồi</p>
              </>
            )}
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
        <label className="block">
          <span className="sr-only">Tìm theo tên khách</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm theo tên khách"
            className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-base text-stone-900 placeholder:text-stone-400 focus:border-stone-500 focus:outline-none sm:text-sm"
          />
        </label>
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1" role="radiogroup" aria-label="Lọc theo trạng thái">
          {FILTERS.map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={filter === value}
              onClick={() => setFilter(value)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${
                filter === value ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 text-stone-700"
              }`}
            >
              {FILTER_LABELS[value]} <span className="text-xs opacity-70">{counts[value]}</span>
            </button>
          ))}
        </div>

        {group.rows.length === 0 ? (
          <p className="mt-4 text-sm text-stone-600" data-portal-rsvp-empty={group.key}>
            Chưa có phản hồi tham dự.
          </p>
        ) : rows.length === 0 ? (
          <p className="mt-4 text-sm text-stone-600">Không có phản hồi phù hợp.</p>
        ) : (
          <ul className="mt-2 divide-y divide-stone-100">
            {rows.map((row, index) => (
              <RsvpRow key={`${row.respondedAt}-${String(index)}`} row={row} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
