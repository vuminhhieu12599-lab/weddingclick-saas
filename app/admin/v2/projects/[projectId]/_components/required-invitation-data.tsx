"use client";

import Link from "next/link";
import { useState } from "react";

import {
  createProjectEvent,
  fetchWeddingDetails,
  saveProjectEventSettings,
  saveWeddingDetails,
  updateProjectEvent,
} from "../../../../../../lib/admin/admin-api-client";
import {
  buildCeremonyEventBody,
  buildWeddingDetailsSaveBody,
  CEREMONY_SLOTS,
  ceremonyFormFrom,
  coupleNamesFormFrom,
  EMPTY_CEREMONY_FORM,
  findCeremonySlotEvent,
  RECEPTION_SLOTS,
  receptionFormFromCeremony,
  withComputedLunar,
  type CeremonyEventForm,
  type CeremonySlot,
  type CoupleNamesForm,
} from "../../../../../../lib/admin/required-invitation-data";
import { adminQueries } from "../../../../../../lib/admin/admin-queries";
import { useAdminQuery } from "../../../../../../lib/admin/use-admin-query";
import type { ProjectEventSettingsRecord } from "../../../../../../lib/server/project-event-settings/project-event-settings-types";
import type { ProjectEventRecord } from "../../../../../../lib/server/project-events/project-events-types";
import type { WeddingDetailsRecord } from "../../../../../../lib/server/wedding-details/wedding-details-types";
import { ErrorState, LoadingState } from "../../../_components/page-states";

export type CardStatus = { kind: "IDLE" } | { kind: "SAVING" } | { kind: "SAVED" } | { kind: "ERROR"; message: string };

const IDLE: CardStatus = { kind: "IDLE" };

const INPUT_CLASS =
  "mt-1 block w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2.5 text-base text-slate-900 focus:border-slate-500 focus:outline-none sm:py-2 sm:text-sm";

function Field({
  label,
  value,
  onChange,
  type = "text",
  required = false,
  placeholder,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "date" | "time" | "url";
  required?: boolean;
  placeholder?: string;
  hint?: string;
}) {
  return (
    <label className="block text-sm">
      <span className="font-medium text-slate-700">
        {label}
        {required && <span className="text-red-600"> *</span>}
      </span>
      <input
        type={type}
        value={value}
        required={required}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className={INPUT_CLASS}
      />
      {hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
    </label>
  );
}

function CardFooter({ status, onSave }: { status: CardStatus; onSave: () => void }) {
  return (
    <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
      <button
        type="button"
        onClick={onSave}
        disabled={status.kind === "SAVING"}
        className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40 sm:py-2"
      >
        {status.kind === "SAVING" ? "Đang lưu..." : "Lưu"}
      </button>
      {status.kind === "SAVED" && <span className="text-sm text-emerald-700">Đã lưu.</span>}
      {status.kind === "ERROR" && <span className="break-words text-sm text-red-600">{status.message}</span>}
    </div>
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? `Không thể lưu: ${error.message}` : "Không thể lưu.";
}

export interface RequiredInvitationDataEditorProps {
  projectId: string;
  initialDetails: WeddingDetailsRecord | null;
  initialEvents: readonly ProjectEventRecord[];
  initialEventSettings?: ProjectEventSettingsRecord;
}

/** Form-state key of one slot: rite and reception of a side are edited separately. */
function slotKey(slot: CeremonySlot): string {
  return `${slot.occasionType}:${slot.side}`;
}

/** Only the data the frozen Snapshot builder requires: couple names + the GROOM/BRIDE ceremony events. */
export function RequiredInvitationDataEditor({
  projectId,
  initialDetails,
  initialEvents,
  initialEventSettings,
}: RequiredInvitationDataEditorProps) {
  const [details, setDetails] = useState(initialDetails);
  const [events, setEvents] = useState<readonly ProjectEventRecord[]>(initialEvents);
  const [names, setNames] = useState<CoupleNamesForm>(() => coupleNamesFormFrom(initialDetails));
  const [namesStatus, setNamesStatus] = useState<CardStatus>(IDLE);
  const [slotForms, setSlotForms] = useState<Record<string, CeremonyEventForm>>(() => {
    const forms: Record<string, CeremonyEventForm> = {};
    for (const slot of CEREMONY_SLOTS) {
      const state = findCeremonySlotEvent(initialEvents, slot);
      forms[slotKey(slot)] = state.kind === "EXISTING" ? ceremonyFormFrom(state.event) : EMPTY_CEREMONY_FORM;
    }
    for (const slot of RECEPTION_SLOTS) {
      const state = findCeremonySlotEvent(initialEvents, slot);
      const ceremony = forms[`${CEREMONY_SLOTS.find((rite) => rite.side === slot.side)?.occasionType}:${slot.side}`] ?? EMPTY_CEREMONY_FORM;
      forms[slotKey(slot)] = state.kind === "EXISTING" ? ceremonyFormFrom(state.event) : receptionFormFromCeremony(slot.side, ceremony);
    }
    return forms;
  });
  const [settings, setSettings] = useState({
    separateReception: initialEventSettings?.separateReception ?? false,
    countdownTarget: initialEventSettings?.countdownTarget ?? ("CEREMONY" as const),
  });
  const [settingsStatus, setSettingsStatus] = useState<CardStatus>(IDLE);
  const [slotStatus, setSlotStatus] = useState<Record<string, CardStatus>>({});
  const [savedAny, setSavedAny] = useState(false);

  async function saveNames() {
    const validated = buildWeddingDetailsSaveBody(details, names);
    if (!validated.ok) {
      setNamesStatus({ kind: "ERROR", message: validated.error });
      return;
    }
    setNamesStatus({ kind: "SAVING" });
    try {
      // The PUT is a full replace: rebuild from the latest saved row so fields
      // edited elsewhere on this page (Gift / Love Story) are never reverted.
      const built = buildWeddingDetailsSaveBody(await fetchWeddingDetails(projectId), names);
      if (!built.ok) {
        setNamesStatus({ kind: "ERROR", message: built.error });
        return;
      }
      const result = await saveWeddingDetails(projectId, built.body);
      setDetails(result.weddingDetails);
      setNames(coupleNamesFormFrom(result.weddingDetails));
      setNamesStatus({ kind: "SAVED" });
      setSavedAny(true);
    } catch (error) {
      setNamesStatus({ kind: "ERROR", message: errorMessage(error) });
    }
  }

  async function saveSlot(slot: CeremonySlot) {
    const state = findCeremonySlotEvent(events, slot);
    if (state.kind === "AMBIGUOUS") {
      return;
    }
    const existing = state.kind === "EXISTING" ? state.event : null;
    const key = slotKey(slot);
    const built = buildCeremonyEventBody(slot, slotForms[key], existing);
    const setStatus = (status: CardStatus) => setSlotStatus((current) => ({ ...current, [key]: status }));
    if (!built.ok) {
      setStatus({ kind: "ERROR", message: built.error });
      return;
    }
    setStatus({ kind: "SAVING" });
    try {
      const saved = existing
        ? (await updateProjectEvent(projectId, existing.id, built.body)).event
        : (await createProjectEvent(projectId, built.body)).event;
      setEvents((current) => [...current.filter((event) => event.id !== saved.id), saved]);
      setSlotForms((current) => ({ ...current, [key]: ceremonyFormFrom(saved) }));
      setStatus({ kind: "SAVED" });
      setSavedAny(true);
    } catch (error) {
      setStatus({ kind: "ERROR", message: errorMessage(error) });
    }
  }

  async function saveSettings() {
    setSettingsStatus({ kind: "SAVING" });
    try {
      const saved = await saveProjectEventSettings(projectId, settings);
      setSettings({ separateReception: saved.separateReception, countdownTarget: saved.countdownTarget });
      setSettingsStatus({ kind: "SAVED" });
      setSavedAny(true);
    } catch (error) {
      setSettingsStatus({ kind: "ERROR", message: errorMessage(error) });
    }
  }

  function renderSlot(slot: CeremonySlot) {
    const state = findCeremonySlotEvent(events, slot);
    const key = slotKey(slot);
    const form = slotForms[key];
    const isReception = slot.occasionType === "RECEPTION";
    const update = (patch: Partial<CeremonyEventForm>) =>
      setSlotForms((current) => ({ ...current, [key]: { ...current[key], ...patch } }));
    return (
      <div key={key} className="mt-4 rounded-lg border border-slate-200 p-3 sm:p-4" data-slot={slot.side} data-kind={isReception ? "reception" : "ceremony"}>
        <h4 className="text-sm font-medium text-slate-800">{slot.label}</h4>
        {state.kind === "AMBIGUOUS" ? (
          <p className="mt-2 text-sm text-amber-700">
            Dự án có {state.count} sự kiện cùng loại cho bên này và chưa có sự kiện chính — cần trình chỉnh sửa sự kiện đầy
            đủ để chọn.
          </p>
        ) : (
          <>
            <p className="mt-1 text-xs text-slate-400">
              {state.kind === "EXISTING"
                ? `Đang sửa sự kiện đã có (múi giờ ${state.event.timezone}).`
                : isReception
                  ? "Chưa có — sẽ tạo mới (đã điền sẵn theo phần lễ, sửa lại cho đúng)."
                  : "Chưa có — sẽ tạo mới."}
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label={isReception ? "Tên tiệc" : "Tên lễ"} required value={form.title} onChange={(title) => update({ title })} />
              <Field label="Địa điểm" value={form.venueName} onChange={(venueName) => update({ venueName })} />
              <Field
                label="Ngày"
                type="date"
                required
                value={form.date}
                onChange={(date) => setSlotForms((current) => ({ ...current, [key]: withComputedLunar(current[key], date) }))}
              />
              <Field label="Giờ" type="time" required value={form.time} onChange={(time) => update({ time })} />
              <Field label="Địa chỉ" value={form.address} onChange={(address) => update({ address })} />
              <Field
                label="Ngày âm lịch"
                value={form.lunarDateDisplay}
                onChange={(lunarDateDisplay) => update({ lunarDateDisplay })}
                hint="Tự tính khi chọn ngày. Chỉ sửa tay nếu thật sự cần."
              />
              <div className="sm:col-span-2">
                <Field
                  label="Link Google Maps"
                  type="url"
                  value={form.mapUrl}
                  onChange={(mapUrl) => update({ mapUrl })}
                  placeholder="https://maps.app.goo.gl/..."
                  hint="Không bắt buộc. Dán link chia sẻ từ Google Maps (https://). Thiệp hiển thị nút Chỉ đường cho sự kiện này; để trống để xóa. Thiệp đã xuất bản chỉ đổi sau khi xuất bản lại."
                />
              </div>
            </div>
            <CardFooter status={slotStatus[key] ?? IDLE} onSave={() => void saveSlot(slot)} />
          </>
        )}
      </div>
    );
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-700">Thông tin bắt buộc cho thiệp</h3>
          <p className="mt-1 text-xs text-slate-500">
            Thiệp chung và thiệp nhà trai cần Lễ Thành Hôn; thiệp nhà gái cần Lễ Vu Quy. Đây là bản nháp — chưa xuất bản.
          </p>
        </div>
        {savedAny && (
          <Link
            href={`/admin/v2/projects/${encodeURIComponent(projectId)}/preview`}
            className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-center text-sm font-medium text-white hover:bg-emerald-700 sm:w-auto sm:py-2"
          >
            Xem trước thiệp
          </Link>
        )}
      </div>

      <div className="mt-4 rounded-lg border border-slate-200 p-3 sm:p-4">
        <h4 className="text-sm font-medium text-slate-800">Cô dâu & chú rể</h4>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field
            label="Tên chú rể"
            required
            value={names.groomName}
            onChange={(groomName) => setNames((current) => ({ ...current, groomName }))}
          />
          <Field
            label="Tên cô dâu"
            required
            value={names.brideName}
            onChange={(brideName) => setNames((current) => ({ ...current, brideName }))}
          />
        </div>
        <CardFooter status={namesStatus} onSave={() => void saveNames()} />
      </div>

      {CEREMONY_SLOTS.map(renderSlot)}

      <div className="mt-4 rounded-lg border border-slate-200 p-3 sm:p-4" data-section="event-settings">
        <h4 className="text-sm font-medium text-slate-800">Tiệc mừng riêng & đếm ngược</h4>
        <label className="mt-3 flex items-start gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4"
            checked={settings.separateReception}
            onChange={(event) => setSettings((current) => ({ ...current, separateReception: event.target.checked }))}
          />
          <span>
            Tiệc mừng khác ngày giờ với lễ
            <span className="block text-xs text-slate-400">
              Bật khi tiệc tổ chức ngày khác (ví dụ tiệc chiều hôm trước, lễ sáng hôm sau). Thẻ &quot;Tiệc mừng&quot; sẽ dùng giờ và địa
              chỉ của tiệc; lịch có 2 trái tim. Tắt thì thiệp như cũ.
            </span>
          </span>
        </label>
        <label className="mt-3 block text-sm">
          <span className="font-medium text-slate-700">Đếm ngược tới</span>
          <select
            value={settings.countdownTarget}
            disabled={!settings.separateReception}
            onChange={(event) =>
              setSettings((current) => ({ ...current, countdownTarget: event.target.value === "RECEPTION" ? "RECEPTION" : "CEREMONY" }))
            }
            className={INPUT_CLASS}
          >
            <option value="CEREMONY">Ngày lễ</option>
            <option value="RECEPTION">Ngày tiệc</option>
          </select>
          <span className="mt-1 block text-xs text-slate-400">Chỉ áp dụng khi bật tiệc riêng.</span>
        </label>
        <CardFooter status={settingsStatus} onSave={() => void saveSettings()} />
      </div>

      {settings.separateReception && RECEPTION_SLOTS.map(renderSlot)}
    </section>
  );
}

export function RequiredInvitationData({ projectId }: { projectId: string }) {
  const query = adminQueries.requiredInvitationData(projectId);
  const { data, loading, error, reload } = useAdminQuery(query.fetch, [projectId], { cacheKey: query.key });

  if (loading) {
    return <LoadingState label="Đang tải thông tin cưới..." />;
  }
  if (error || !data) {
    return <ErrorState message={error ?? "Không thể tải thông tin cưới"} onRetry={reload} />;
  }
  return (
    <RequiredInvitationDataEditor
      projectId={projectId}
      initialDetails={data.details}
      initialEvents={data.events}
      initialEventSettings={data.eventSettings}
    />
  );
}
