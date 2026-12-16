import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { profiles, user } from "@/backend/db/schema";
import { addLiveMembership, addMember, createHarness, NOW, type Harness } from "@/backend/test/harness";
import { placeholderEmail } from "@/shared/no-email";
import {
  countActiveMembers,
  findPublicProfile,
  listDirectory,
  loadPublicPhoto,
} from "./public";

let harness: Harness;
const db = () => harness.testDb.db;
const PHOTO = "data:image/jpeg;base64,AAAA";

const setProfile = (userId: string, values: Partial<typeof profiles.$inferInsert>) =>
  db().update(profiles).set(values).where(eq(profiles.userId, userId));

beforeEach(async () => {
  harness = await createHarness();
  await addMember(harness, "user-a");
  await addLiveMembership(harness, "user-a", { planSlug: "life-india", expiresAt: null });
});

afterEach(async () => {
  await harness.testDb.close();
});

describe("findPublicProfile", () => {
  test("shows an active member who is in the directory", async () => {
    await setProfile("user-a", {
      bio: "I study migration.",
      linkedin: "https://linkedin.com/in/asha",
      photo: PHOTO,
    });

    const profile = await findPublicProfile(db(), "user-a", NOW);

    expect(profile).toMatchObject({
      userId: "user-a",
      fullName: "Asha Rao",
      designation: "Assistant Professor",
      bio: "I study migration.",
      linkedin: "https://linkedin.com/in/asha",
      planSlug: "life-india",
      email: null,
    });
    expect(profile?.photoVersion).toEqual(expect.any(Number));
    expect(profile).not.toHaveProperty("phone");
    expect(profile).not.toHaveProperty("photo");
  });

  test("gives the email only when the member chose to show it", async () => {
    await setProfile("user-a", { showEmail: true });
    expect((await findPublicProfile(db(), "user-a", NOW))?.email).toBe("user-a@example.org");
  });

  test("never gives a placeholder email", async () => {
    await setProfile("user-a", { showEmail: true });
    await db().update(user).set({ email: placeholderEmail("user-a") }).where(eq(user.id, "user-a"));
    expect((await findPublicProfile(db(), "user-a", NOW))?.email).toBeNull();
  });

  test("hides a member who left the directory", async () => {
    await setProfile("user-a", { showInDirectory: false });
    expect(await findPublicProfile(db(), "user-a", NOW)).toBeNull();
  });

  test("hides a member whose membership has lapsed or is not active", async () => {
    await addMember(harness, "user-b");
    await addLiveMembership(harness, "user-b", { expiresAt: new Date("2026-01-31T00:00:00Z") });
    await addMember(harness, "user-c");
    await addLiveMembership(harness, "user-c", { status: "pending_approval" });

    expect(await findPublicProfile(db(), "user-b", NOW)).toBeNull();
    expect(await findPublicProfile(db(), "user-c", NOW)).toBeNull();
    expect(await findPublicProfile(db(), "nobody", NOW)).toBeNull();
  });

  test("hides a banned member", async () => {
    await db().update(user).set({ banned: true }).where(eq(user.id, "user-a"));
    expect(await findPublicProfile(db(), "user-a", NOW)).toBeNull();
  });
});

describe("loadPublicPhoto", () => {
  test("serves the photo of a member whose profile is public", async () => {
    await setProfile("user-a", { photo: PHOTO });
    expect(await loadPublicPhoto(db(), "user-a", NOW)).toEqual({
      contentType: "image/jpeg",
      base64: "AAAA",
    });
  });

  test("serves nothing for a hidden member or one without a photo", async () => {
    expect(await loadPublicPhoto(db(), "user-a", NOW)).toBeNull();
    await setProfile("user-a", { photo: PHOTO, showInDirectory: false });
    expect(await loadPublicPhoto(db(), "user-a", NOW)).toBeNull();
  });
});

describe("listDirectory", () => {
  test("lists public members with their id and photo version, never the photo", async () => {
    await setProfile("user-a", { photo: PHOTO, country: "India" });
    await addMember(harness, "user-b");
    await setProfile("user-b", { fullName: "Bina Shah" });
    await addLiveMembership(harness, "user-b");

    const rows = await listDirectory(db(), NOW);

    expect(rows.map((row) => row.userId)).toEqual(["user-a", "user-b"]);
    expect(rows[0]).toMatchObject({ fullName: "Asha Rao", country: "India" });
    expect(rows[0].photoVersion).toEqual(expect.any(Number));
    expect(rows[1].photoVersion).toBeNull();
    expect(rows[0]).not.toHaveProperty("photo");
  });
});

describe("countActiveMembers", () => {
  test("counts every active member, listed in the directory or not", async () => {
    await addMember(harness, "user-b");
    await addLiveMembership(harness, "user-b");
    await setProfile("user-b", { showInDirectory: false });
    await addMember(harness, "user-c");
    await addLiveMembership(harness, "user-c", { expiresAt: new Date("2026-01-31T00:00:00Z") });
    await addMember(harness, "user-d");
    await addLiveMembership(harness, "user-d", { status: "pending_approval" });

    expect(await countActiveMembers(db(), NOW)).toBe(2);
  });
});
