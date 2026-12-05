import { describe, expect, it } from "vitest";
import { wibDate, wibDayBounds, wibWeekBounds } from "@/lib/time/wib";

describe("WIB helpers", () => {
  it("rolls the date at 17:00 UTC", () => {
    expect(wibDate(new Date("2026-12-06T16:59:00Z"))).toBe("2026-12-06");
    expect(wibDate(new Date("2026-12-06T17:00:00Z"))).toBe("2026-12-07");
  });
  it("day bounds start at 00:00 WIB", () => {
    const { start, end } = wibDayBounds(new Date("2026-12-07T01:00:00Z"));
    expect(start.toISOString()).toBe("2026-12-06T17:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-07T17:00:00.000Z");
  });
  it("week runs Monday to Sunday", () => {
    // 2026-12-07 is a Monday; Sunday 2026-12-06 23:00 WIB belongs to the previous week
    const mon = wibWeekBounds(new Date("2026-12-07T01:00:00Z"));
    expect(mon.start.toISOString()).toBe("2026-12-06T17:00:00.000Z");
    const sun = wibWeekBounds(new Date("2026-12-06T16:00:00Z"));
    expect(sun.start.toISOString()).toBe("2026-11-29T17:00:00.000Z");
    expect(sun.end.toISOString()).toBe("2026-12-06T17:00:00.000Z");
  });
});
