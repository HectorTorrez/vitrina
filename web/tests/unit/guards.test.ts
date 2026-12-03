import { beforeEach, describe, expect, it } from "vitest";
import { checkGuard, clientAddress, guardRules, resetGuard } from "../../src/botGuard";
import { isResizable, mediaVariant, responsiveImage } from "../../src/media";

const request = (ip = "203.0.113.7") => new Request("http://x/", { headers: { "X-Forwarded-For": "10.0.0.1, " + ip } });

describe("bot guard", () => {
  beforeEach(resetGuard);

  it("uses the address the proxy appended", () => {
    expect(clientAddress(request())).toBe("203.0.113.7");
    expect(clientAddress(new Request("http://x/"))).toBe("local");
  });

  it("rejects a filled honeypot and forms sent too fast", () => {
    expect(checkGuard(request(), "booking", { hp: "http://spam", ms: 9000 })).toBe("bot");
    expect(checkGuard(request(), "booking", { ms: 400 })).toBe("bot");
    expect(checkGuard(request(), "booking", undefined)).toBe("bot");
    expect(checkGuard(request(), "booking", { ms: 4000 })).toBe("ok");
  });

  it("limits attempts per address and per form", () => {
    const { perHour } = guardRules.signup;
    for (let i = 0; i < perHour; i++) expect(checkGuard(request(), "signup", { ms: 5000 }, 1000 + i)).toBe("ok");
    expect(checkGuard(request(), "signup", { ms: 5000 }, 2000)).toBe("limited");
    expect(checkGuard(request("198.51.100.9"), "signup", { ms: 5000 }, 2000)).toBe("ok");
    expect(checkGuard(request(), "order", { ms: 5000 }, 2000)).toBe("ok");
    expect(checkGuard(request(), "signup", { ms: 5000 }, 2000 + 60 * 60 * 1000 + 1)).toBe("ok");
  });
});

describe("media variants", () => {
  const photo = "/media/abcdefghijklmnopqrstuvwxyz.jpg";

  it("only resizes uploaded, non-animated photos", () => {
    expect(isResizable(photo)).toBe(true);
    expect(isResizable("/media/abcdefghijklmnopqrstuvwxyz.gif")).toBe(false);
    expect(isResizable("https://example.com/a.jpg")).toBe(false);
    expect(mediaVariant(photo, 640)).toBe(photo + "?w=640");
    expect(mediaVariant("https://example.com/a.jpg", 640)).toBe("https://example.com/a.jpg");
    expect(mediaVariant(undefined, 640)).toBeUndefined();
  });

  it("builds a srcset up to the requested width", () => {
    const img = responsiveImage(photo, "50vw", 640);
    expect(img.src).toBe(photo + "?w=640");
    expect(img.srcSet).toBe(`${photo}?w=320 320w, ${photo}?w=480 480w, ${photo}?w=640 640w`);
    expect(responsiveImage("/obras/a.svg", "50vw")).toEqual({ src: "/obras/a.svg" });
  });
});
