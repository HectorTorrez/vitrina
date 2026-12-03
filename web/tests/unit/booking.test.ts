import { describe, expect, it } from "vitest";
import { buildIcsContent, formatLocal, googleCalendarUrl, groupSlots, shopToday } from "../../src/booking";

const t = (key: string) => key.replace("booking.", "");

describe("groupSlots", () => {
  it("splits slots at noon and 18:00 and drops empty groups", () => {
    expect(groupSlots(["09:00", "11:45", "12:00", "17:45", "18:00"], t)).toEqual([
      { label: "morning", items: ["09:00", "11:45"] },
      { label: "afternoon", items: ["12:00", "17:45"] },
      { label: "evening", items: ["18:00"] },
    ]);
    expect(groupSlots(["14:00"], t)).toEqual([{ label: "afternoon", items: ["14:00"] }]);
    expect(groupSlots([], t)).toEqual([]);
  });
});

describe("calendar export", () => {
  const event = { title: "Manicura; gel, uñas", startsAt: "2027-02-18T10:00", endsAt: "2027-02-18T10:45", timeZone: "America/El_Salvador" };

  it("builds a Google Calendar link in the shop's zone", () => {
    const url = new URL(googleCalendarUrl(event));
    expect(url.searchParams.get("dates")).toBe("20270218T100000/20270218T104500");
    expect(url.searchParams.get("ctz")).toBe("America/El_Salvador");
  });

  it("escapes text in .ics files", () => {
    const ics = buildIcsContent({ ...event, details: "línea 1\nlínea 2" });
    expect(ics).toContain("DTSTART;TZID=America/El_Salvador:20270218T100000");
    expect(ics).toContain("SUMMARY:Manicura\\; gel\\, uñas");
    expect(ics).toContain("DESCRIPTION:línea 1\\nlínea 2");
  });
});

describe("dates", () => {
  it("formats shop-local times without shifting the day", () => {
    expect(formatLocal("2027-02-18T10:00", true, "en")).toBe("Thursday, February 18, 10:00");
    expect(formatLocal("2027-02-18T10:00", false, "es")).toBe("jueves, 18 de febrero");
  });

  it("returns today as YYYY-MM-DD and survives an unknown zone", () => {
    expect(shopToday(0, "America/El_Salvador")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(shopToday(0, "Not/AZone")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
