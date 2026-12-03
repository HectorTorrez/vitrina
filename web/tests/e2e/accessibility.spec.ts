import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const pages = [
  ["catalog", "/tienda/prueba-e2e"],
  ["product", "/tienda/prueba-e2e/taza"],
  ["service with booking", "/tienda/prueba-e2e/corte"],
  ["sold out with waitlist", "/tienda/prueba-e2e/agotado"],
  ["sign up", "/registrarse"],
  ["sign in", "/ingresar"],
] as const;

for (const [name, path] of pages) {
  test(`${name} has no accessibility violations`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    const summary = results.violations.map((v) => `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join("\n  ")}`);
    expect(summary, summary.join("\n")).toEqual([]);
  });
}

test("the catalog can be used with the keyboard", async ({ page }) => {
  await page.goto("/tienda/prueba-e2e");
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press("Tab");
    if (await page.evaluate(() => document.activeElement?.getAttribute("href")?.startsWith("/tienda/prueba-e2e/"))) break;
  }
  const focused = page.locator(":focus");
  await expect(focused).toHaveAttribute("href", /\/tienda\/prueba-e2e\/.+/);
  const outline = await focused.evaluate((el) => getComputedStyle(el).outlineStyle + "|" + getComputedStyle(el).textDecorationLine);
  expect(outline, "focused links must show a focus indicator").not.toBe("none|none");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/tienda\/prueba-e2e\/.+/);
});
