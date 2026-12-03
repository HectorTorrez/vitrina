import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const shop = "/tienda/prueba-e2e";

const humanPause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("checkout creates an order with its own status page", async ({ page }) => {
  await page.goto(shop + "/taza");
  await expect(page.getByRole("heading", { level: 1, name: "Taza de prueba" })).toBeVisible();
  await page.getByRole("button", { name: /Agregar al pedido/ }).first().click();

  const drawer = page.getByRole("dialog");
  await expect(drawer.getByText("Taza de prueba")).toBeVisible();
  await humanPause(1600);
  await drawer.getByRole("button", { name: "Confirmar pedido" }).click();

  await expect(drawer.getByText(/Pedido #\d+ registrado/)).toBeVisible();
  const code = (await drawer.getByText(/Pedido #\d+ registrado/).textContent())!.match(/#\d+/)![0];
  await drawer.getByRole("link", { name: "Ver mi pedido" }).click();

  await expect(page).toHaveURL(/\/pedido\/[a-f0-9]{32}$/);
  await expect(page.getByRole("heading", { level: 1, name: code })).toBeVisible();
  await expect(page.getByText("La tienda recibió tu pedido.")).toBeVisible();
  await expect(page.getByText("1× Taza de prueba")).toBeVisible();
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  await page.goto(shop);
  await page.getByRole("button", { name: "Abrir carrito" }).click();
  await expect(page.getByRole("link", { name: new RegExp("Pedido " + code) })).toBeVisible();
});

test("booking a service confirms the appointment", async ({ page }) => {
  await page.goto(shop + "/corte");
  await expect(page.getByRole("heading", { name: "Reservar cita" })).toBeVisible();

  await page.getByRole("radiogroup", { name: "Date" }).getByRole("radio").nth(1).click();
  const firstSlot = page.getByRole("button", { pressed: false }).filter({ hasText: /^\d{2}:\d{2}$/ }).first();
  await expect(firstSlot).toBeVisible();
  const time = (await firstSlot.textContent())!.trim();
  await firstSlot.click();

  await page.getByLabel("Nombre").fill("Cliente E2E");
  await page.getByLabel("WhatsApp o teléfono").fill("+503 7" + String(Date.now()).slice(-7));
  await humanPause(2600);
  await page.getByRole("button", { name: new RegExp("Reservar a las " + time) }).click();

  await expect(page.getByText("¡Cita reservada!")).toBeVisible();
});

test("a sold-out item offers to notify the visitor", async ({ page }) => {
  await page.goto(shop + "/agotado");
  await expect(page.getByText("Este producto está agotado por el momento.")).toBeVisible();
  await page.getByLabel("¿Te avisamos cuando vuelva?").fill("cliente-e2e@example.com");
  await humanPause(900);
  await page.getByRole("button", { name: "Avisarme" }).click();
  await expect(page.getByRole("status")).toContainText("Te escribimos cuando Producto agotado vuelva");
});

test("the shop can be installed and shared", async ({ page, request }) => {
  await page.goto(shop);
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", shop + "/manifest.webmanifest");
  const manifest = await (await request.get(shop + "/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ name: "Prueba E2E", start_url: shop + "?utm_source=app", display: "standalone" });
  const card = await request.get(shop + "/compartir.png");
  expect(card.headers()["content-type"]).toBe("image/png");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/tienda\/prueba-e2e\/compartir\.png$/);
});
