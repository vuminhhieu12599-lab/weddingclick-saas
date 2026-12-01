import type { CustomerPortalRsvpView } from "../../../lib/server/customer-portal/customer-portal-types";

const SOURCE_BADGES = { GROOM: "Nhà trai", BRIDE: "Nhà gái", COMMON: "Link chung", UNKNOWN: null } as const;

/** Every guest message as a card, newest first (rows arrive ordered by the server). Read-only. */
export function PortalWishes({ view }: { view: CustomerPortalRsvpView }) {
  const all = view.groups.find((group) => group.key === "ALL") ?? view.groups[0];
  const wishes = (all?.rows ?? []).filter((row) => row.message !== null && row.message.trim() !== "");
  if (wishes.length === 0) {
    return (
      <p className="rounded-2xl border border-stone-200 bg-white p-5 text-sm text-stone-600 shadow-sm" data-portal-wishes-empty="true">
        Chưa có lời chúc nào. Lời nhắn khách gửi kèm xác nhận tham dự sẽ hiện ở đây.
      </p>
    );
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2" aria-label="Lời chúc" data-portal-wishes={wishes.length}>
      {wishes.map((row, index) => {
        const badge = SOURCE_BADGES[row.source];
        return (
          <li key={`${row.respondedAt}-${String(index)}`} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <p className="whitespace-pre-line break-words font-serif text-[15px] leading-relaxed text-stone-800">“{row.message}”</p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
              <span className="font-medium text-stone-700">{row.guestName}</span>
              <span>
                {badge === null ? "" : `${badge} · `}
                {row.respondedAt}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
