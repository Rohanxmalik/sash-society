import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { profiles, user } from "@/backend/db/schema";
import { addLiveMembership, addMember, createHarness, NOW, type Harness } from "@/backend/test/harness";
import { placeholderEmail } from "@/shared/no-email";
import {
  isOnCommittee,
  linkCommitteePerson,
  listCommitteeLinks,
  listLinkableMembers,
  loadCommitteePhoto,
  loadLinkedProfiles,
  photoResponse,
  unlinkCommitteePerson,
} from "./links";

// The first bytes of a PNG file.
const PNG = "data:image/png;base64,iVBORw0KGgo=";

let harness: Harness;
const db = () => harness.testDb.db;

beforeEach(async () => {
  harness = await createHarness();
  await addMember(harness, "user-1");
  await addMember(harness, "user-2");
});

afterEach(async () => {
  await harness.testDb.close();
});

const setProfile = (userId: string, values: Partial<typeof profiles.$inferInsert>) =>
  db().update(profiles).set(values).where(eq(profiles.userId, userId));

describe("linking committee people to members", () => {
  test("links a committee person to a member", async () => {
    expect(await linkCommitteePerson(db(), "kais", "user-1")).toEqual({
      ok: true,
      message: "Linked.",
    });

    expect(await listCommitteeLinks(db())).toEqual([
      { personId: "kais", userId: "user-1", fullName: "Asha Rao", email: "user-1@example.org" },
    ]);
  });

  test("moves a link to another member", async () => {
    await linkCommitteePerson(db(), "kais", "user-1");
    await linkCommitteePerson(db(), "kais", "user-2");

    expect((await listCommitteeLinks(db())).map(({ userId }) => userId)).toEqual(["user-2"]);
  });

  test("refuses an unknown committee person or member", async () => {
    expect(await linkCommitteePerson(db(), "nobody", "user-1")).toEqual({
      ok: false,
      message: "This committee member could not be found.",
    });
    expect(await linkCommitteePerson(db(), "kais", "nobody")).toEqual({
      ok: false,
      message: "This member could not be found.",
    });
    expect(await listCommitteeLinks(db())).toEqual([]);
  });

  test("unlinks a committee person", async () => {
    await linkCommitteePerson(db(), "kais", "user-1");

    expect(await unlinkCommitteePerson(db(), "kais")).toEqual({ ok: true, message: "Unlinked." });
    expect(await listCommitteeLinks(db())).toEqual([]);
  });

  test("removing a member's account removes their link", async () => {
    await linkCommitteePerson(db(), "kais", "user-1");

    await db().delete(user).where(eq(user.id, "user-1"));

    expect(await listCommitteeLinks(db())).toEqual([]);
  });

  test("tells whether a member is on a committee", async () => {
    await linkCommitteePerson(db(), "kais", "user-1");

    expect(await isOnCommittee(db(), "user-1")).toBe(true);
    expect(await isOnCommittee(db(), "user-2")).toBe(false);
  });
});

describe("loadLinkedProfiles", () => {
  test("gives each linked person their member's profile", async () => {
    await setProfile("user-1", { institution: "University of Rajshahi" });
    await linkCommitteePerson(db(), "kais", "user-1");

    expect(await loadLinkedProfiles(db(), NOW)).toEqual([
      [
        "kais",
        {
          fullName: "Asha Rao",
          designation: "Assistant Professor",
          institution: "University of Rajshahi",
          photoVersion: null,
          profileHref: null,
        },
      ],
    ]);
  });

  test("links to the member's profile page while it is public", async () => {
    await addLiveMembership(harness, "user-1", { expiresAt: null });
    await linkCommitteePerson(db(), "kais", "user-1");

    const [[, linked]] = await loadLinkedProfiles(db(), NOW);
    expect(linked.profileHref).toBe("/membership/members/user-1");

    await setProfile("user-1", { showInDirectory: false });
    const [[, hidden]] = await loadLinkedProfiles(db(), NOW);
    expect(hidden.profileHref).toBeNull();
  });

  test("dates the photo by the profile's last change", async () => {
    const updatedAt = new Date("2026-12-01T10:00:00Z");
    await setProfile("user-1", { photo: PNG });
    await db().update(profiles).set({ updatedAt }).where(eq(profiles.userId, "user-1"));
    await linkCommitteePerson(db(), "kais", "user-1");

    const [[, profile]] = await loadLinkedProfiles(db(), NOW);

    expect(profile.photoVersion).toBe(updatedAt.getTime());
  });
});

describe("listLinkableMembers", () => {
  test("lists members by name, leaving out placeholder addresses", async () => {
    await addMember(harness, "user-3", placeholderEmail("abc"));
    await setProfile("user-3", { fullName: "Bina Shah" });
    await setProfile("user-2", { fullName: "Chetan Rao" });

    expect(await listLinkableMembers(db())).toEqual([
      { id: "user-1", fullName: "Asha Rao", email: "user-1@example.org" },
      { id: "user-3", fullName: "Bina Shah", email: null },
      { id: "user-2", fullName: "Chetan Rao", email: "user-2@example.org" },
    ]);
  });
});

describe("committee photos", () => {
  test("serves a linked member's photo", async () => {
    await setProfile("user-1", { photo: PNG });
    await linkCommitteePerson(db(), "kais", "user-1");

    const response = photoResponse(await loadCommitteePhoto(db(), "kais"));

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toContain("immutable");
    expect([...new Uint8Array(await response.arrayBuffer())].slice(0, 4)).toEqual([
      0x89, 0x50, 0x4e, 0x47,
    ]);
  });

  test("has nothing for a person who is unknown, unlinked or without a photo", async () => {
    await linkCommitteePerson(db(), "kais", "user-1");

    expect(await loadCommitteePhoto(db(), "kais")).toBeNull();
    expect(await loadCommitteePhoto(db(), "bb-malik")).toBeNull();
    expect(await loadCommitteePhoto(db(), "../etc")).toBeNull();
    expect(photoResponse(null).status).toBe(404);
  });
});
