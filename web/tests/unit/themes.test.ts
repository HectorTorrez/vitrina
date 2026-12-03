import { describe, expect, it } from "vitest";
import { contrastRatio, MIN_TEXT_CONTRAST, storePalette, themes } from "../../src/themes";

function expectReadable(p: ReturnType<typeof storePalette>, label: string) {
  for (const [name, fg, bg] of [
    ["ink/bg", p.ink, p.bg], ["ink/surface", p.ink, p.surface], ["ink/soft", p.ink, p.soft],
    ["muted/bg", p.muted, p.bg], ["muted/surface", p.muted, p.surface], ["muted/soft", p.muted, p.soft],
    ["accent text", p.accentInk, p.accent],
  ] as const) {
    expect(contrastRatio(fg, bg), `${label} ${name} ${fg} on ${bg}`).toBeGreaterThanOrEqual(name === "accent text" ? 4.5 : MIN_TEXT_CONTRAST);
  }
}

describe("storefront palette", () => {
  it("keeps every built-in theme readable", () => {
    for (const theme of themes) expectReadable(storePalette(theme.value), theme.value);
  });

  it("fixes seller colors that would hide the text", () => {
    const p = storePalette("noche", undefined, { bgColor: "#ffffff" });
    expect(p.ink).toBe("#000000");
    expectReadable(p, "noche on white");
    expectReadable(storePalette("costa", "#ffd400", { bgColor: "#fafafa", inkColor: "#eeeeee" }), "pale ink");
  });

  it("keeps readable seller colors as chosen", () => {
    const p = storePalette("lienzo", "#0055aa", { bgColor: "#fff8f0", inkColor: "#222222" });
    expect(p.bg).toBe("#fff8f0");
    expect(p.ink).toBe("#222222");
    expect(p.accentInk).toBe("#ffffff");
  });

  it("stays readable for many random seller colors", () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const hex = () => "#" + Math.floor(rand() * 0xffffff).toString(16).padStart(6, "0");
    for (let i = 0; i < 300; i++) {
      const theme = themes[i % themes.length].value;
      expectReadable(storePalette(theme, hex(), { bgColor: hex(), inkColor: rand() > 0.5 ? hex() : undefined, surfaceColor: rand() > 0.7 ? hex() : undefined }), "random " + i);
    }
  });
});
