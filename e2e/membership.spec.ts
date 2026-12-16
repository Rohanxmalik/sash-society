import { expect, test, type Page } from "@playwright/test";
import {
  enterCode,
  fillSignupDetails,
  latestCode,
  openProfile,
  signUp,
  uniqueEmail,
  waitForMail,
} from "./helpers";

const planCard = (page: Page, name: string) =>
  page.locator("div").filter({ has: page.getByRole("heading", { name, exact: true }) }).last();

async function payFor(page: Page, planName: string) {
  await planCard(page, planName).getByRole("button", { name: "Join Now" }).click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /^Pay / }).click();
}

test("a new visitor joins, pays, sees the welcome and finds the plan on their profile", async ({
  page,
}) => {
  const email = uniqueEmail();

  await page.goto("/");
  await page.goto("/membership");
  await planCard(page, "Life Membership (India)").getByRole("link", { name: "Join Now" }).click();
  await expect(page).toHaveURL(/\/signup\?next=/);

  await fillSignupDetails(page, email);
  await enterCode(page, await latestCode(email));

  await expect(page).toHaveURL("/membership?plan=life-india");
  await expect(page.getByText("Your Selection")).toBeVisible();

  await payFor(page, "Life Membership (India)");

  await expect(
    page.getByRole("heading", { name: "Welcome to SASS Society" })
  ).toBeVisible();
  await expect(page).toHaveURL("/");

  await page.goto("/profile");
  await expect(page.getByText("Life Membership (India)")).toBeVisible();
  await expect(page.getByText(/SASS\/LM\/\d{4}\/\d{4}/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Download Certificate" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Download Receipt" })).toBeVisible();

  const mail = await waitForMail(email, /Welcome/);
  expect(mail.files).toHaveLength(2);
});

test("the member sees the payment charge before paying", async ({ page }) => {
  await signUp(page, uniqueEmail(), "/signup?next=/membership");
  await expect(planCard(page, "Student Membership").getByText("+ ₹12.10 payment charges")).toBeVisible();

  await planCard(page, "Student Membership").getByRole("button", { name: "Join Now" }).click();
  const dialog = page.getByRole("dialog", { name: "Student Membership" });

  await expect(dialog.getByText("Membership fee", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Payment charges", { exact: true })).toBeVisible();
  await expect(dialog.getByText("₹12.10", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Pay ₹512.10" })).toBeVisible();
});

test("the certificate and receipt download as PDFs for the member", async ({
  page,
}) => {
  await signUp(page, uniqueEmail(), "/signup?next=/membership");
  await payFor(page, "Student Membership");
  await expect(page.getByRole("heading", { name: "Welcome to SASS Society" })).toBeVisible();

  await page.goto("/profile");
  const href = await page
    .getByRole("link", { name: "Download Certificate" })
    .getAttribute("href");
  const response = await page.request.get(href as string);

  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("application/pdf");
});

test("someone else cannot download a member's certificate", async ({
  page,
  browser,
}) => {
  await signUp(page, uniqueEmail(), "/signup?next=/membership");
  await payFor(page, "Student Membership");
  await expect(page.getByRole("heading", { name: "Welcome to SASS Society" })).toBeVisible();
  await page.goto("/profile");
  const href = await page
    .getByRole("link", { name: "Download Certificate" })
    .getAttribute("href");

  const stranger = await (await browser.newContext()).newPage();
  await signUp(stranger, uniqueEmail());
  const response = await stranger.request.get(href as string);

  expect(response.status()).toBe(404);
});

test("an approval plan waits for the committee after payment", async ({ page }) => {
  const email = uniqueEmail();
  await signUp(page, email, "/signup?next=/membership");

  await payFor(page, "Ordinary Membership");

  await expect(
    page.getByRole("heading", { name: "Application Received" })
  ).toBeVisible();
  await page.goto("/profile");
  await expect(page.getByText("Waiting for approval")).toBeVisible();
  await expect(page.getByRole("link", { name: "Download Certificate" })).toHaveCount(0);
  await waitForMail(email, /received/i);
});

test("a member cannot buy a second plan", async ({ page }) => {
  await signUp(page, uniqueEmail(), "/signup?next=/membership");
  await payFor(page, "Student Membership");
  await expect(page.getByRole("heading", { name: "Welcome to SASS Society" })).toBeVisible();

  await page.goto("/membership");

  await expect(page.getByRole("button", { name: "Your Plan" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Join Now" })).toHaveCount(0);
});

test("a member can update their profile", async ({ page }) => {
  await signUp(page, uniqueEmail());
  await openProfile(page);

  await page.getByLabel("Education").fill("St Xavier's College, Mumbai");
  await page.getByLabel("Experience").fill("Ten years of teaching");
  await page.getByLabel("Publications").fill("Caste and the City (2021)");
  await page.getByLabel("Website").fill("asha.example.org");
  await page.getByRole("button", { name: "Save Profile" }).click();
  await expect(page.getByText("Your profile has been saved")).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Education")).toHaveValue("St Xavier's College, Mumbai");
  await expect(page.getByLabel("Publications")).toHaveValue("Caste and the City (2021)");
  await expect(page.getByLabel("Website")).toHaveValue("https://asha.example.org");
});

test("a profile refuses a website that is not a web address", async ({ page }) => {
  await signUp(page, uniqueEmail());
  await openProfile(page);

  await page.getByLabel("Website").fill("javascript:alert(1)");
  await page.getByRole("button", { name: "Save Profile" }).click();

  await expect(page.getByText("Enter a valid website address")).toBeVisible();
});

test("a member can upload a profile photo", async ({ page }) => {
  await signUp(page, uniqueEmail());
  await openProfile(page);

  await page.getByLabel("Upload Photo").setInputFiles("public/images/logo.png");

  await expect(page.getByRole("img", { name: "Your profile photo" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("img", { name: "Your profile photo" })).toBeVisible();
});

test("active members appear in the directory with a profile page, unless they opt out", async ({
  page,
  browser,
}) => {
  const suffix = Date.now().toString(36).replace(/\d/g, "x");
  const name = `Meera Directory ${suffix}`;
  await signUp(page, uniqueEmail(), "/signup?next=/membership");
  await payFor(page, "Student Membership");
  await expect(page.getByRole("heading", { name: "Welcome to SASS Society" })).toBeVisible();

  await openProfile(page);
  await page.getByLabel("Full Name").fill(name);
  await page.getByLabel("Short Bio").fill("I study migration in South Asia.");
  await page.getByLabel("Research Interests").fill("Migration, Gender studies");
  await page.getByRole("textbox", { name: "LinkedIn" }).fill("linkedin.com/in/meera");
  await page.getByRole("textbox", { name: "X (Twitter)" }).fill("@meera_s");
  await page.getByLabel("Show my email address").check();
  await page.getByRole("button", { name: "Save Profile" }).click();
  await expect(page.getByText("Your profile has been saved")).toBeVisible();

  await page.goto("/membership/members");
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(page.getByText("I study migration in South Asia.")).toBeVisible();
  await expect(page.getByText("Gender studies")).toBeVisible();
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: "LinkedIn" })).toHaveAttribute(
    "href",
    "https://linkedin.com/in/meera"
  );
  await expect(main.getByRole("link", { name: "X", exact: true })).toHaveAttribute(
    "href",
    "https://x.com/meera_s"
  );
  await expect(main.getByRole("link", { name: /@example\.org/ })).toBeVisible();
  await expect(page.getByText("This is how other people see your profile.")).toBeVisible();

  // A visitor who is not logged in sees the profile, but not the email.
  const profileUrl = page.url();
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(profileUrl);
  await expect(visitor.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(visitor.getByRole("link", { name: "Log in to see email" })).toBeVisible();
  await expect(visitor.getByText(/@example\.org/)).toHaveCount(0);
  await expect(visitor.getByText("98765")).toHaveCount(0);

  await openProfile(page);
  await page.getByLabel("Show me in the public Members Directory").uncheck();
  await page.getByRole("button", { name: "Save Profile" }).click();
  await expect(page.getByText("Your profile has been saved")).toBeVisible();

  await page.goto("/membership/members");
  await expect(page.getByText(name)).toHaveCount(0);
  await page.goto(profileUrl);
  await expect(page.getByText("This page could not be found")).toBeVisible();
});
