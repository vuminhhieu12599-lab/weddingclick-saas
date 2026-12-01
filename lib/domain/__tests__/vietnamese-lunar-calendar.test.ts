import { describe, expect, it } from "vitest";

import { lunarDateDisplayFor, lunarYearName, solarToLunar } from "../vietnamese-lunar-calendar";

describe("Vietnamese lunar calendar", () => {
  it.each([
    ["2026-12-23", "15 tháng 11 năm Bính Ngọ"],
    ["2026-12-24", "16 tháng 11 năm Bính Ngọ"],
    ["2026-02-17", "1 tháng 1 năm Bính Ngọ"],
    ["2026-02-16", "29 tháng 12 năm Ất Tỵ"],
    ["2025-01-29", "1 tháng 1 năm Ất Tỵ"],
    ["2024-02-10", "1 tháng 1 năm Giáp Thìn"],
    ["2027-02-06", "1 tháng 1 năm Đinh Mùi"],
  ])("%s → %s", (civil, expected) => {
    expect(lunarDateDisplayFor(civil)).toBe(expected);
  });

  it("marks leap months (2020 tháng 4 nhuận, 2023 tháng 2 nhuận, 2033 tháng 11 nhuận)", () => {
    expect(lunarDateDisplayFor("2020-05-23")).toBe("1 tháng 4 nhuận năm Canh Tý");
    expect(lunarDateDisplayFor("2023-03-22")).toBe("1 tháng 2 nhuận năm Quý Mão");
    expect(lunarDateDisplayFor("2023-04-20")).toBe("1 tháng 3 năm Quý Mão");
    expect(solarToLunar(2033, 12, 22)).toStrictEqual({ day: 1, month: 11, year: 2033, leap: true });
  });

  it("names years by Can Chi", () => {
    expect([2024, 2025, 2026, 2027].map(lunarYearName)).toStrictEqual(["Giáp Thìn", "Ất Tỵ", "Bính Ngọ", "Đinh Mùi"]);
  });

  it("rejects malformed or impossible dates", () => {
    expect(lunarDateDisplayFor("")).toBeNull();
    expect(lunarDateDisplayFor("2026-02-30")).toBeNull();
    expect(lunarDateDisplayFor("26-12-24")).toBeNull();
  });
});
