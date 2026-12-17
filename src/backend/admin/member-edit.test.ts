import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { memberships, profiles, user } from "@/backend/db/schema";
import { computeExpiry } from "@/backend/members/rules";
import { addLiveMembership, addMember, createHarness, NOW, type Harness } from "@/backend/test/harness";
import { clientConfig } from "@/shared/client-config";
import { placeholderEmail } from "@/shared/no-email";
import { findPlan } from "@/shared/plans";
import { saveMemberPhoto, saveMemberProfile, saveMembership, updateMemberDetails } from "./member-edit";

let harness: Harness;
const db = () => harness.testDb.db;

beforeEach(async () => {
  harness = await createHarness();
});

afterEach(async () => {
  await harness.testDb.close();
});

const accountOf = async (id: string) => (await db().select().from(user).where(eq(user.id, id)))[0];
const profileOf = async (id: string) =>
  (await db().select().from(profiles).where(eq(profiles.userId, id)))[0];
const membershipsOf = async (id: string) =>
  db().select().from(memberships).where(eq(memberships.userId, id));

const details = (overrides: Partial<{ name: string; email: string; phone: string }> = {}) => ({
  name: "Bibhuti Bhushan Malik",
  email: "bbmalik57@gmail.com",
  phone: "+91 94156 88058",
  ...overrides,
});

describe("updateMemberDetails", () => {
  beforeEach(async () => {
    await addMember(harness, "user-1", "bbmalik67@gmail.com");
    await addMember(harness, "user-2");
  });

  test("corrects the name, email and phone everywhere they are stored", async () => {
    const result = await updateMemberDetails(db(), "user-1", details({ email: "BBMalik57@Gmail.com" }));

    expect(result).toEqual({ ok: true, message: "Member details saved." });
    expect(await accountOf("user-1")).toMatchObject({
      name: "Bibhuti Bhushan Malik",
      email: "bbmalik57@gmail.com",
      emailVerified: true,
    });
    expect(await profileOf("user-1")).toMatchObject({
      fullName: "Bibhuti Bhushan Malik",
      phone: "+91 94156 88058",
    });
  });

  test("adds an email to a member who had none", async () => {
    await addMember(harness, "user-3", placeholderEmail("abc"));

    await updateMemberDetails(db(), "user-3", details({ email: "new@example.org" }));

    expect(await accountOf("user-3")).toMatchObject({ email: "new@example.org", emailVerified: true });
  });

  test("keeps a member without an email when the field is left blank", async () => {
    await addMember(harness, "user-3", placeholderEmail("abc"));

    const result = await updateMemberDetails(db(), "user-3", details({ email: "" }));

    expect(result.ok).toBe(true);
    expect((await accountOf("user-3")).email).toBe(placeholderEmail("abc"));
  });

  test("will not clear an email that is on file", async () => {
    const result = await updateMemberDetails(db(), "user-1", details({ email: "" }));

    expect(result.ok).toBe(false);
    expect((await accountOf("user-1")).email).toBe("bbmalik67@gmail.com");
  });

  test("allows a blank phone", async () => {
    const result = await updateMemberDetails(db(), "user-1", details({ phone: "" }));

    expect(result.ok).toBe(true);
    expect((await profileOf("user-1")).phone).toBe("");
  });

  test.each([
    ["an invalid email", { email: "not an email" }],
    ["an invalid phone", { phone: "call me" }],
    ["an empty name", { name: "  " }],
    ["a name that cannot be printed", { name: "बिभूति" }],
  ])("refuses %s and changes nothing", async (_, overrides) => {
    const result = await updateMemberDetails(db(), "user-1", details(overrides));

    expect(result.ok).toBe(false);
    expect((await accountOf("user-1")).name).toBe("Asha Rao");
  });

  test("refuses an email another member already uses", async () => {
    const result = await updateMemberDetails(db(), "user-1", details({ email: "user-2@example.org" }));

    expect(result).toEqual({ ok: false, message: "Another member already uses this email." });
  });

  test("creates the profile of a member who never had one", async () => {
    await db().insert(user).values({ id: "user-3", name: "No Profile", email: "np@example.org" });

    await updateMemberDetails(db(), "user-3", details({ email: "np@example.org" }));

    expect(await profileOf("user-3")).toMatchObject({
      fullName: "Bibhuti Bhushan Malik",
      phone: "+91 94156 88058",
    });
  });

  test("reports an unknown member", async () => {
    const result = await updateMemberDetails(db(), "nobody", details());

    expect(result).toEqual({ ok: false, message: "This member could not be found." });
  });
});

const membershipInput = (
  overrides: Partial<{ planSlug: string; memberNumber: string; startsOn: string; expiresOn: string }> = {}
) => ({
  planSlug: "ordinary",
  memberNumber: "",
  startsOn: "2026-11-03",
  expiresOn: "2027-11-02",
  ...overrides,
});

describe("saveMembership", () => {
  beforeEach(async () => {
    await addMember(harness, "user-1");
  });

  test("changes the plan and swaps the plan code in an unchanged number", async () => {
    await addLiveMembership(harness, "user-1", { memberNumber: "SASS/ST/2026/0064" });

    const result = await saveMembership(
      db(),
      "user-1",
      membershipInput({ memberNumber: "SASS/ST/2026/0064" }),
      NOW
    );

    expect(result).toEqual({ ok: true, message: "Membership saved." });
    const [saved] = await membershipsOf("user-1");
    expect(saved).toMatchObject({
      planSlug: "ordinary",
      memberNumber: "SASS/OM/2026/0064",
      status: "active",
      startsAt: new Date("2026-11-03T00:00:00Z"),
      expiresAt: new Date("2027-11-02T23:59:59+05:30"),
    });
  });

  test("uses a number the admin typed", async () => {
    await addLiveMembership(harness, "user-1", { memberNumber: "SASS/ST/2026/0064" });

    await saveMembership(db(), "user-1", membershipInput({ memberNumber: "SASS/OM/2025/0007" }), NOW);

    expect((await membershipsOf("user-1"))[0].memberNumber).toBe("SASS/OM/2025/0007");
  });

  test("refuses a number another membership already uses", async () => {
    await addMember(harness, "user-2");
    await addLiveMembership(harness, "user-2", { memberNumber: "SASS/OM/2026/0001" });
    await addLiveMembership(harness, "user-1", { memberNumber: "SASS/ST/2026/0064" });

    const result = await saveMembership(
      db(),
      "user-1",
      membershipInput({ memberNumber: "SASS/OM/2026/0001" }),
      NOW
    );

    expect(result).toEqual({
      ok: false,
      message: "Another membership already uses number SASS/OM/2026/0001.",
    });
  });

  test("works out the expiry from the plan when it is left blank", async () => {
    await addLiveMembership(harness, "user-1", { memberNumber: "SASS/ST/2026/0064" });

    await saveMembership(db(), "user-1", membershipInput({ expiresOn: "" }), NOW);

    const plan = findPlan("ordinary")!;
    const start = new Date("2026-11-03T00:00:00Z");
    expect((await membershipsOf("user-1"))[0].expiresAt).toEqual(
      computeExpiry(plan, start, clientConfig.membership.term)
    );
  });

  test("a life plan never expires", async () => {
    await addLiveMembership(harness, "user-1", { memberNumber: "SASS/ST/2026/0064" });

    await saveMembership(db(), "user-1", membershipInput({ planSlug: "life-india" }), NOW);

    expect((await membershipsOf("user-1"))[0]).toMatchObject({
      memberNumber: "SASS/LM/2026/0064",
      expiresAt: null,
    });
  });

  test("renewing an expired membership makes it active and re-arms the reminder", async () => {
    await addLiveMembership(harness, "user-1", {
      status: "expired",
      memberNumber: "SASS/OM/2025/0003",
      reminderSentAt: new Date("2026-10-01T00:00:00Z"),
    });

    await saveMembership(db(), "user-1", membershipInput({ memberNumber: "SASS/OM/2025/0003" }), NOW);

    expect((await membershipsOf("user-1"))[0]).toMatchObject({ status: "active", reminderSentAt: null });
  });

  test("gives a member without a membership one, with the next number", async () => {
    const result = await saveMembership(db(), "user-1", membershipInput({ planSlug: "student" }), NOW);

    expect(result.ok).toBe(true);
    const rows = await membershipsOf("user-1");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      planSlug: "student",
      status: "active",
      memberNumber: "SASS/ST/2026/0001",
    });
  });

  test("keeps the joining date on file when the field is left blank", async () => {
    await addLiveMembership(harness, "user-1", {
      memberNumber: "SASS/ST/2026/0064",
      startsAt: new Date("2025-06-01T00:00:00Z"),
    });

    await saveMembership(db(), "user-1", membershipInput({ startsOn: "", expiresOn: "2027-05-31" }), NOW);

    expect((await membershipsOf("user-1"))[0].startsAt).toEqual(new Date("2025-06-01T00:00:00Z"));
  });

  test("starts a new membership today when no joining date is given", async () => {
    await saveMembership(db(), "user-1", membershipInput({ startsOn: "", expiresOn: "" }), NOW);

    expect((await membershipsOf("user-1"))[0].startsAt).toEqual(NOW);
  });

  test.each([
    ["an unknown plan", { planSlug: "gold" }, "Choose a plan."],
    ["a bad date", { startsOn: "03/11/2026" }, "Use dates in the format YYYY-MM-DD."],
    ["an expiry before the joining date", { expiresOn: "2026-01-01" }, "The expiry date must be after the joining date."],
  ])("refuses %s", async (_, overrides, message) => {
    const result = await saveMembership(db(), "user-1", membershipInput(overrides), NOW);

    expect(result).toEqual({ ok: false, message });
    expect(await membershipsOf("user-1")).toHaveLength(0);
  });

  test("leaves an application waiting for approval alone", async () => {
    await addLiveMembership(harness, "user-1", { status: "pending_approval" });

    const result = await saveMembership(db(), "user-1", membershipInput(), NOW);

    expect(result).toEqual({ ok: false, message: "Approve or reject the application first." });
  });

  test("leaves a removed member alone", async () => {
    await addLiveMembership(harness, "user-1", { status: "removed", memberNumber: "SASS/ST/2026/0064" });

    const result = await saveMembership(db(), "user-1", membershipInput(), NOW);

    expect(result).toEqual({ ok: false, message: "Reinstate the member first." });
  });

  test("reports an unknown member", async () => {
    const result = await saveMembership(db(), "nobody", membershipInput(), NOW);

    expect(result).toEqual({ ok: false, message: "This member could not be found." });
  });
});

const PHOTO = "data:image/png;base64,iVBORw0KGgo=";

describe("saveMemberProfile", () => {
  beforeEach(async () => {
    await addMember(harness, "user-1");
  });

  test("fills in the public profile, keeping the name and phone on file", async () => {
    const result = await saveMemberProfile(db(), "user-1", {
      designation: "Professor of Sociology",
      institution: "Dr. Babasaheb Ambedkar Marathwada University",
      bio: "Works on rural sociology.",
      researchInterests: "Rural sociology, Migration",
      linkedin: "https://www.linkedin.com/in/someone",
      showInDirectory: true,
      showEmail: true,
      fullName: "Somebody Else",
      phone: "+91 11111 11111",
    });

    expect(result).toEqual({ ok: true, message: "Profile saved." });
    expect(await profileOf("user-1")).toMatchObject({
      fullName: "Asha Rao",
      phone: "+91 98765 43210",
      designation: "Professor of Sociology",
      institution: "Dr. Babasaheb Ambedkar Marathwada University",
      bio: "Works on rural sociology.",
      researchInterests: "Rural sociology, Migration",
      showEmail: true,
    });
  });

  test("clears a field the admin empties", async () => {
    await saveMemberProfile(db(), "user-1", { designation: "Professor", bio: "Old bio" });

    await saveMemberProfile(db(), "user-1", { designation: "Professor", bio: "" });

    expect((await profileOf("user-1")).bio).toBeNull();
  });

  test("refuses a profile without a designation", async () => {
    const result = await saveMemberProfile(db(), "user-1", { designation: "" });

    expect(result).toEqual({ ok: false, message: "Designation is required" });
  });

  test("reports an unknown member", async () => {
    const result = await saveMemberProfile(db(), "nobody", { designation: "Professor" });

    expect(result).toEqual({ ok: false, message: "This member could not be found." });
  });
});

describe("saveMemberPhoto", () => {
  beforeEach(async () => {
    await addMember(harness, "user-1");
  });

  test("sets and removes the member's photo", async () => {
    expect(await saveMemberPhoto(db(), "user-1", PHOTO)).toEqual({ ok: true, message: "Photo saved." });
    expect((await profileOf("user-1")).photo).toBe(PHOTO);

    await saveMemberPhoto(db(), "user-1", null);
    expect((await profileOf("user-1")).photo).toBeNull();
  });

  test("refuses something that is not a photo", async () => {
    const result = await saveMemberPhoto(db(), "user-1", "data:text/html;base64,PHNjcmlwdD4=");

    expect(result.ok).toBe(false);
    expect((await profileOf("user-1")).photo).toBeNull();
  });

  test("needs the member's details saved first when there is no profile", async () => {
    await db().insert(user).values({ id: "user-3", name: "No Profile", email: "np@example.org" });

    const result = await saveMemberPhoto(db(), "user-3", PHOTO);

    expect(result).toEqual({ ok: false, message: "Save the member's details first." });
  });
});
