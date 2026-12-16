import { expect, test } from "@playwright/test";

// Mauritius 2027 registration moved to the society's Google Form on 15 Dec
// 2026. Payments for it are covered by the unit tests of createEventOrder.
const REGISTER_PATH = "/events/mauritius-2027/register";
const REGISTER_LINKS = 'a[href^="/events/"][href$="/register"]';

test("the old registration link opens the conference page", async ({ page }) => {
  await page.goto(REGISTER_PATH);

  await expect(page).toHaveURL("/conferences/mauritius-2027");
  await expect(page.getByRole("button", { name: /^Pay / })).toHaveCount(0);
});

test("no page links to a registration form", async ({ page }) => {
  for (const path of ["/", "/events/upcoming", "/conferences", "/conferences/mauritius-2027"]) {
    await page.goto(path);
    await expect(page.locator(REGISTER_LINKS), path).toHaveCount(0);
    await expect(page.getByRole("link", { name: /^Register/ }), path).toHaveCount(0);
  }
});

test("an unknown event has no registration page", async ({ page }) => {
  const response = await page.goto("/events/no-such-event/register");

  expect(response?.status()).toBe(404);
});
