import { describe, expect, it } from "vitest";
import { CHURCH_ADDRESS, DIRECTIONS_URL, SOCIAL_LINKS, SUNDAY_SERVICES } from "@/lib/church-info";

describe("permanent church information", () => {
  it("lists the two Sunday services with the official times", () => {
    expect(SUNDAY_SERVICES.map((s) => [s.label, s.name, s.day, s.startTime, s.endTime])).toEqual([
      ["First Service", "Business & Career Service", "Every Sunday", "8:30 AM", "9:30 AM"],
      ["Second Service", null, "Every Sunday", "9:30 AM", "12:00 PM"],
    ]);
  });

  it("links to a map search for the written address, without coordinates", () => {
    const url = new URL(DIRECTIONS_URL);
    expect(url.origin + url.pathname).toBe("https://www.google.com/maps/search/");
    expect(url.searchParams.get("query")).toBe(
      "Golden Heart Place, Dominion Event Centre, No. 15 Addo Road, By GB Supermarket, Ajah, Lagos, Nigeria",
    );
    expect(CHURCH_ADDRESS.venue).toBe("Golden Heart Place");
  });

  it("uses the church's exact social links and no others", () => {
    expect(SOCIAL_LINKS.map((l) => l.href)).toEqual([
      "https://www.youtube.com/live/CckuAhTDQu8?si=6oVfJ9bZ2PbfBS4R",
      "https://www.tiktok.com/@dominioncityaddo?_r=1&_t=ZS-9Caf3UTlrxU",
      "https://www.instagram.com/dominioncityaddo_?bqrl=aWhqdzF5MjM5d3lq",
      "https://www.facebook.com/dominioncityaddo",
    ]);
  });
});
