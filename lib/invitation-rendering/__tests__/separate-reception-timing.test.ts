import { describe, expect, it } from "vitest";

import { buildInvitationViewModel } from "../build-invitation-view-model";
import { extractSnapshotMediaRefs } from "../extract-snapshot-media-refs";
import type { SnapshotEvent, SnapshotPayloadV1 } from "../snapshot-payload-types";
import { resolved, snapshot } from "./invitation-view-model-fixtures";

/**
 * Owner ruling 2026-12-01: separate ceremony / reception timing. Everything
 * new hangs off the additive `timing` key, so a payload without it (every
 * already published invitation) produces exactly the old view model.
 */
function vm(payload: SnapshotPayloadV1) {
  return buildInvitationViewModel({
    snapshot: payload,
    mediaResolutions: extractSnapshotMediaRefs(payload).map((id) => resolved(id)),
  });
}

function reception(side: "GROOM" | "BRIDE", startsAt: string): SnapshotEvent {
  return {
    id: `${side.toLowerCase()}-reception`,
    occasionType: "RECEPTION",
    side,
    title: "Tiệc mừng",
    startsAt,
    timezone: "Asia/Ho_Chi_Minh",
    venueName: "Tư gia",
    address: "Phú Thọ",
    mapUrl: "https://maps.example/tiec",
    description: null,
    sortOrder: 0,
    isPrimary: false,
    lunarDateDisplay: null,
  };
}

// Groom rite in the fixture: 2026-10-18 09:00 local. Reception the day before at 16:00.
const GROOM_RECEPTION = reception("GROOM", "2026-10-17T09:00:00.000Z");

describe("separate reception timing", () => {
  it("without `timing` a side reception changes nothing: same cards, no kind, no timing", () => {
    const base = snapshot({ variant: "GROOM" });
    const withReception: SnapshotPayloadV1 = { ...base, events: [...base.events, GROOM_RECEPTION] };
    const before = vm(base);
    const after = vm(withReception);
    expect(after.ceremonyCards).toStrictEqual(before.ceremonyCards);
    expect(after.ceremonyCards[0]).not.toHaveProperty("kind");
    expect(after).not.toHaveProperty("timing");
  });

  it("with `timing`: the card shows the reception, the hero/countdown default stays on the rite, both days are marked", () => {
    const base = snapshot({ variant: "GROOM" });
    const model = vm({ ...base, events: [...base.events, GROOM_RECEPTION], timing: { countdownTarget: "CEREMONY" } });
    expect(model.ceremonyCards.map((card) => [card.side, card.title, card.event.id, card.kind])).toStrictEqual([
      ["GROOM", "Lễ Thành Hôn", "groom-reception", "RECEPTION"],
    ]);
    expect(model.ceremony.startsAt).toBe("2026-10-18T02:00:00.000Z");
    expect(model.timing?.countdown.startsAt).toBe("2026-10-18T02:00:00.000Z");
    expect(model.timing?.markedDays.map((day) => day.startsAt)).toStrictEqual(["2026-10-17T09:00:00.000Z", "2026-10-18T02:00:00.000Z"]);
  });

  it("countdown follows Staff's RECEPTION choice only when a card holds a reception", () => {
    const base = snapshot({ variant: "GROOM" });
    const toReception = vm({ ...base, events: [...base.events, GROOM_RECEPTION], timing: { countdownTarget: "RECEPTION" } });
    expect(toReception.timing?.countdown.startsAt).toBe("2026-10-17T09:00:00.000Z");
    const noReception = vm({ ...base, timing: { countdownTarget: "RECEPTION" } });
    expect(noReception.timing?.countdown.startsAt).toBe("2026-10-18T02:00:00.000Z");
    expect(noReception.ceremonyCards[0]?.kind).toBe("CEREMONY");
    expect(noReception.timing?.markedDays).toHaveLength(1);
  });

  it("a COMMON reception never becomes a card or a marked day", () => {
    const base = snapshot({ variant: "COMMON" });
    const model = vm({ ...base, timing: { countdownTarget: "RECEPTION" } });
    expect(model.ceremonyCards.every((card) => card.kind === "CEREMONY")).toBe(true);
    expect(model.timing?.markedDays.map((day) => day.startsAt)).toStrictEqual([base.ceremony.startsAt]);
  });
});

describe("separate reception: shared calendar and countdown helpers", () => {
  it("month grid: without timing only the ceremony day is marked; with timing the in-month reception day too", async () => {
    const { deriveCeremonyMonthGridV1 } = await import("../ceremony-month-grid");
    const ceremony = { title: "Lễ Thành Hôn" as const, startsAt: "2026-12-24T03:00:00.000Z", timezone: "Asia/Ho_Chi_Minh", lunarDateDisplay: null, eventId: "e", occasionType: "THANH_HON" as const };
    const plain = deriveCeremonyMonthGridV1({ ceremony });
    expect(plain.cells.filter((cell) => cell.isMarkedDay).map((cell) => cell.day)).toStrictEqual([24]);
    expect(plain.cells.every((cell) => cell.isMarkedDay === cell.isCeremonyDay)).toBe(true);
    const timed = deriveCeremonyMonthGridV1({
      ceremony,
      timing: {
        countdown: { startsAt: ceremony.startsAt, timezone: ceremony.timezone },
        markedDays: [
          { startsAt: "2026-12-23T09:00:00.000Z", timezone: "Asia/Ho_Chi_Minh" },
          { startsAt: ceremony.startsAt, timezone: ceremony.timezone },
          { startsAt: "2027-01-02T09:00:00.000Z", timezone: "Asia/Ho_Chi_Minh" },
        ],
      },
    });
    expect(timed.cells.filter((cell) => cell.isMarkedDay).map((cell) => cell.day)).toStrictEqual([23, 24]);
    expect(timed.cells.filter((cell) => cell.isCeremonyDay).map((cell) => cell.day)).toStrictEqual([24]);
  });

  it("countdown target: the ceremony object itself without timing; the chosen instant with it", async () => {
    const { countdownCeremonyV1 } = await import("../ceremony-countdown");
    const ceremony = { title: "Lễ Thành Hôn" as const, startsAt: "2026-12-24T03:00:00.000Z", timezone: "Asia/Ho_Chi_Minh", lunarDateDisplay: "16 tháng 11 năm Bính Ngọ", eventId: "e", occasionType: "THANH_HON" as const };
    expect(countdownCeremonyV1({ ceremony })).toBe(ceremony);
    const target = countdownCeremonyV1({
      ceremony,
      timing: { countdown: { startsAt: "2026-12-23T09:00:00.000Z", timezone: "Asia/Ho_Chi_Minh" }, markedDays: [] },
    });
    expect(target).toStrictEqual({ ...ceremony, startsAt: "2026-12-23T09:00:00.000Z" });
  });
});
