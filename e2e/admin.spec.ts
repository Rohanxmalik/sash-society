import { expect, test, type Page } from "@playwright/test";
import {
  ADMIN_EMAIL,
  latestLink,
  logIn,
  mailSentTo,
  openProfile,
  PASSWORD,
  signInAsAdmin,
  signUp,
  uniqueEmail,
  waitForMail,
} from "./helpers";

test.beforeEach(({ page }) => {
  page.on("dialog", (dialog) => dialog.accept());
});

async function joinAs(page: Page, email: string, planName: string) {
  await signUp(page, email, "/signup?next=/membership");
  await page
    .locator("div")
    .filter({ has: page.getByRole("heading", { name: planName, exact: true }) })
    .last()
    .getByRole("button", { name: "Join Now" })
    .click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /^Pay / }).click();
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await expect(page).toHaveURL("/");
}

test("a member cannot open the admin panel or its exports", async ({ page }) => {
  await signUp(page, uniqueEmail());

  await page.goto("/admin");
  await expect(page).toHaveURL("/");

  const response = await page.request.get("/api/admin/export/members", {
    maxRedirects: 0,
  });
  expect(response.status()).toBe(307);
});

test("a signed-out visitor is sent to login from the admin panel", async ({
  page,
}) => {
  await page.goto("/admin");

  await expect(page).toHaveURL(/\/login\?next=%2Fadmin$/);
});

test("the admin menu is not hidden behind the site header", async ({ page }) => {
  await signInAsAdmin(page);

  const header = await page.getByRole("banner").boundingBox();
  const menu = await page.getByRole("navigation", { name: "Admin" }).boundingBox();

  expect(menu?.y).toBeGreaterThanOrEqual(
    (header?.y ?? 0) + (header?.height ?? 0)
  );
});

test("the admin finds a member and exports the list", async ({ page, browser }) => {
  const email = uniqueEmail();
  const memberPage = await (await browser.newContext()).newPage();
  await joinAs(memberPage, email, "Student Membership");

  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Members", exact: true }).click();
  await page.getByLabel("Search").fill(email);
  await page.getByRole("button", { name: "Apply" }).click();

  await expect(page.getByRole("link", { name: email })).toBeVisible();

  const response = await page.request.get("/api/admin/export/members");
  expect(response.headers()["content-type"]).toContain("text/csv");
  expect(await response.text()).toContain(email);
});

test("the admin removes a member, who is signed out and cannot return", async ({
  page,
  browser,
}) => {
  const email = uniqueEmail();
  const memberPage = await (await browser.newContext()).newPage();
  await joinAs(memberPage, email, "Student Membership");

  await signInAsAdmin(page);
  await page.goto(`/admin/members?q=${encodeURIComponent(email)}`);
  await page.getByRole("link", { name: email }).click();
  await page.getByLabel("Reason").fill("Broke the code of conduct");
  await page.getByRole("button", { name: "Remove Member" }).click();
  await expect(page.getByText("Member removed.")).toBeVisible();

  await memberPage.goto("/profile");
  await expect(memberPage).toHaveURL(/\/login/);
  await logIn(memberPage, email, PASSWORD);
  await expect(memberPage.getByText("This account has been removed")).toBeVisible();

  await page.getByRole("button", { name: "Reinstate Member" }).click();
  await expect(page.getByText("Member reinstated.")).toBeVisible();
  await memberPage.reload();
  await logIn(memberPage, email, PASSWORD);
  await expect(memberPage).toHaveURL("/profile");
});

test("the admin approves an application and the member becomes active", async ({
  page,
  browser,
}) => {
  const email = uniqueEmail();
  const memberPage = await (await browser.newContext()).newPage();
  await joinAs(memberPage, email, "Ordinary Membership");

  await signInAsAdmin(page);
  await page.goto(`/admin/members?q=${encodeURIComponent(email)}`);
  await page.getByRole("link", { name: email }).click();
  await page.getByRole("button", { name: "Approve" }).click();

  await expect(page.getByText("Approved. Certificate emailed.")).toBeVisible();
  await memberPage.goto("/profile");
  await expect(memberPage.getByRole("link", { name: "Download Certificate" })).toBeVisible();
});

test("the admin rejects an application and it is refunded", async ({
  page,
  browser,
}) => {
  const email = uniqueEmail();
  const memberPage = await (await browser.newContext()).newPage();
  await joinAs(memberPage, email, "Ordinary Membership");

  await signInAsAdmin(page);
  await page.goto(`/admin/members?q=${encodeURIComponent(email)}`);
  await page.getByRole("link", { name: email }).click();
  await page.getByRole("button", { name: "Reject and Refund" }).click();

  await expect(page.getByText("Rejected and refunded.")).toBeVisible();
});

test("the admin sees event registrations and exports them", async ({ page }) => {
  // New registrations come through the society's Google Form now, so this
  // checks the records and export of the ones already taken on the website.
  await signInAsAdmin(page);
  await page
    .getByRole("navigation", { name: "Admin" })
    .getByRole("link", { name: "Events" })
    .click();
  await page.getByRole("link", { name: /Mauritius/ }).click();

  await expect(page.getByRole("heading", { name: /Mauritius 2027/ })).toBeVisible();
  const response = await page.request.get(
    "/api/admin/export/registrations?event=mauritius-2027"
  );
  expect(response.ok()).toBe(true);
  expect(await response.text()).toContain("Email");
});

test("a member with no email is imported, listed, and can be given one", async ({
  page,
}) => {
  const name = `Asha Noemail ${Date.now()}`;
  const email = uniqueEmail();
  const csv = [
    "name,email,phone,designation,institution,plan,member_number,joined_on,expires_on",
    `${name},,,,,life-india,,2026-11-03,`,
  ].join("\n");

  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Import", exact: true }).click();
  await page.getByLabel("CSV File").setInputFiles({
    name: "members.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await page.getByRole("button", { name: "Import Members" }).click();
  await expect(page.getByText("1 member imported")).toBeVisible();

  await page.goto("/membership/members");
  await page.getByLabel("Search members").fill(name);
  const card = page.getByRole("listitem").filter({ hasText: name });
  await expect(card).toContainText("Life Member");

  await page.getByRole("button", { name: "Student Member", exact: true }).click();
  await expect(card).toHaveCount(0);

  await page.goto(`/admin/members?q=${encodeURIComponent(name)}`);
  await page.getByRole("link", { name: "No email on file" }).click();
  await page.getByLabel("Email Address").fill(email);
  await page.getByRole("button", { name: "Save Details" }).click();

  await expect(page.getByText("Member details saved.")).toBeVisible();
  await expect(page.getByText(email).first()).toBeVisible();
});

test("the admin imports existing members from a CSV", async ({ page }) => {
  const email = uniqueEmail();
  const csv = [
    "name,email,phone,designation,institution,plan,member_number,joined_on,expires_on",
    `Ravi Kumar,${email},+919876543210,Professor,University of Pune,life-india,SASS/LM/2025/9${Date.now() % 1000},2025-03-01,`,
  ].join("\n");

  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Import", exact: true }).click();
  await page.getByLabel("CSV File").setInputFiles({
    name: "members.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await page.getByRole("button", { name: "Import Members" }).click();

  await expect(page.getByText("1 member imported")).toBeVisible();
  await page.goto(`/admin/members?q=${encodeURIComponent(email)}`);
  await expect(page.getByRole("link", { name: email })).toBeVisible();
});

test("a committee card follows the linked member's own profile", async ({ page, browser }) => {
  const email = uniqueEmail();
  const memberPage = await (await browser.newContext()).newPage();
  await signUp(memberPage, email);

  await signInAsAdmin(page);
  await page.goto("/admin/committees");
  const row = page.getByRole("row").filter({ hasText: "Prof. R. N. Tripathi" });
  await row
    .getByLabel("Member account for Prof. R. N. Tripathi")
    .selectOption({ label: `Asha Rao (${email})` });
  // "Change" when a run that failed part-way left this person linked.
  await row.getByRole("button", { name: /^(Link|Change)$/ }).click();
  await expect(page.getByText("Linked.", { exact: true })).toBeVisible();

  await openProfile(memberPage);
  await expect(memberPage.getByText("You are on a SASS committee")).toBeVisible();
  await memberPage.getByLabel("Institution").fill("JRD State University, Chitrakoot");
  await memberPage.getByRole("button", { name: "Save Profile" }).click();
  await expect(memberPage.getByText("Your profile has been saved")).toBeVisible();
  await memberPage
    .getByLabel("Upload Photo")
    .setInputFiles("public/images/committees/advisory/prof-kl-sharma.jpg");
  await expect(memberPage.getByRole("button", { name: "Remove photo" })).toBeVisible();

  await memberPage.goto("/committees/managing");
  await expect(memberPage.getByText("Prof. Asha Rao")).toBeVisible();
  await expect(
    memberPage.getByText("Assistant Professor, JRD State University, Chitrakoot")
  ).toBeVisible();
  const photo = memberPage.getByRole("img", { name: "Prof. Asha Rao", exact: true });
  await expect(photo).toHaveAttribute("src", /^\/api\/committees\/photo\/r-n-tripathi\?v=\d+$/);
  // Fetched directly: the card's image loads lazily, which is slow to wait on.
  const served = await memberPage.request.get((await photo.getAttribute("src")) as string);
  expect(served.status()).toBe(200);
  expect(served.headers()["content-type"]).toMatch(/^image\//);

  await page
    .getByRole("row")
    .filter({ hasText: "Prof. R. N. Tripathi" })
    .getByRole("button", { name: "Unlink", exact: true })
    .click();
  await expect(page.getByText("Unlinked.", { exact: true })).toBeVisible();
  await memberPage.goto("/committees/managing");
  await expect(memberPage.getByText("Prof. R. N. Tripathi")).toBeVisible();
});

test("an imported member chooses a password from the welcome email and signs in", async ({
  page,
  browser,
}) => {
  const email = uniqueEmail();
  const csv = [
    "name,email,phone,designation,institution,plan,member_number,joined_on,expires_on",
    `Meera Joshi,${email},,,,life-india,,2026-11-03,`,
  ].join("\n");

  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Import", exact: true }).click();
  await page.getByLabel("CSV File").setInputFiles({
    name: "members.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await page.getByRole("button", { name: "Import Members" }).click();
  await expect(page.getByText("1 member imported")).toBeVisible();

  await page.getByRole("link", { name: "Welcome Emails" }).click();
  await expect(
    page.getByRole("button", { name: "Send to Waiting Members (up to 50)" })
  ).toBeDisabled();
  await expect(page.getByText("Sending is switched off")).toBeVisible();
  await page.getByRole("button", { name: /^Send a Test to / }).click();
  await expect(page.getByText(`Test email sent to ${ADMIN_EMAIL}.`)).toBeVisible();
  await waitForMail(ADMIN_EMAIL, /^\[Test\] Your SASS membership is now online$/);
  expect(mailSentTo(email)).toEqual([]);

  const member = await (await browser.newContext()).newPage();
  await member.goto(`/forgot-password?email=${encodeURIComponent(email)}`);
  await expect(member.getByLabel("Email")).toHaveValue(email);
  await member.getByRole("button", { name: "Send Reset Link" }).click();
  await expect(member.getByText("Reset link sent")).toBeVisible();

  await member.goto(await latestLink(email, /reset/i));
  await member.getByLabel("New Password").fill(PASSWORD);
  await member.getByLabel("Confirm Password").fill(PASSWORD);
  await member.getByRole("button", { name: "Change Password" }).click();
  await member.getByRole("main").getByRole("link", { name: "Log In" }).click();
  await logIn(member, email, PASSWORD);

  await expect(member).toHaveURL("/profile");
  await expect(member.getByText("Life Membership (India)")).toBeVisible();
});

test("an admin can email all active members, after a test to themselves", async ({ page }) => {
  const email = uniqueEmail();
  await joinAs(page, email, "Life Membership (India)");
  const subject = `Call for papers ${Date.now()}`;

  await signInAsAdmin(page);
  await page.getByRole("link", { name: "Email Members" }).click();
  await page.getByLabel("Subject").fill(subject);
  await page
    .getByLabel("Message")
    .fill("Papers are due on 1 March.\n\nDetails: https://sass-socio.org/conferences");

  await page.getByRole("button", { name: /^Send a Test to / }).click();
  await expect(page.getByText(`Test email sent to ${ADMIN_EMAIL}.`)).toBeVisible();
  await waitForMail(ADMIN_EMAIL, new RegExp(`^\\[Test\\] ${subject}$`));
  expect(mailSentTo(email).filter((mail) => mail.subject === subject)).toEqual([]);

  await page.getByLabel(/^Active members/).check();
  await page.getByRole("button", { name: /^Send to \d+ (People|Person)$/ }).click();
  await expect(page.getByText(/^Sent \d+\./)).toBeVisible({ timeout: 120_000 });

  const sentEmails = page.getByRole("region", { name: "Sent emails" });
  await expect(sentEmails.getByText(subject)).toBeVisible();
  // The new member is among the first batch only if fewer than 50 came before;
  // either way, nobody gets it twice.
  const copies = mailSentTo(email).filter((mail) => mail.subject === subject);
  expect(copies.length).toBeLessThanOrEqual(1);
});
