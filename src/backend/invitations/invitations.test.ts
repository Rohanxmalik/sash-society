import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { account, memberInvitations, profiles, user } from "@/backend/db/schema";
import {
  addLiveMembership,
  addMember,
  createHarness,
  type Harness,
} from "@/backend/test/harness";
import { placeholderEmail } from "@/shared/no-email";
import {
  invitationSummary,
  listInvitees,
  previewInvitation,
  sendInvitations,
  sendTestInvitation,
} from "./invitations";

let harness: Harness;
const db = () => harness.testDb.db;
const noPause = async () => {};

async function importedMember(id: string, fullName: string, email = `${id}@example.org`) {
  await addMember(harness, id, email);
  await db().update(profiles).set({ fullName }).where(eq(profiles.userId, id));
  await addLiveMembership(harness, id, {
    planSlug: "life-india",
    memberNumber: `SASS/L/${id}`,
    expiresAt: null,
  });
}

const givePassword = (userId: string) =>
  db().insert(account).values({
    id: `account-${userId}`,
    accountId: userId,
    providerId: "credential",
    userId,
    password: "hash",
    updatedAt: new Date(),
  });

beforeEach(async () => {
  harness = await createHarness();
  await importedMember("user-b", "Bina Shah");
  await importedMember("user-a", "Asha Rao");
});

afterEach(async () => {
  await harness.testDb.close();
  vi.restoreAllMocks();
});

describe("listInvitees", () => {
  test("lists active members who have never set a password, by name", async () => {
    expect(await listInvitees(db())).toEqual([
      {
        userId: "user-a",
        email: "user-a@example.org",
        name: "Asha Rao",
        planSlug: "life-india",
        memberNumber: "SASS/L/user-a",
        expiresAt: null,
      },
      expect.objectContaining({ userId: "user-b", name: "Bina Shah" }),
    ]);
  });

  test("leaves out members who already have a password", async () => {
    await givePassword("user-a");

    expect((await listInvitees(db())).map(({ userId }) => userId)).toEqual(["user-b"]);
  });

  test("leaves out removed members, members without an address and anyone already emailed", async () => {
    await db().update(user).set({ banned: true }).where(eq(user.id, "user-a"));
    await importedMember("user-c", "Chetan Rao", placeholderEmail("abc"));
    await db().insert(memberInvitations).values({ userId: "user-b" });

    expect(await listInvitees(db())).toEqual([]);
  });

  test("leaves out people with no active membership", async () => {
    await addMember(harness, "user-d");

    expect((await listInvitees(db())).map(({ userId }) => userId)).not.toContain("user-d");
  });
});

describe("invitationSummary", () => {
  test("counts who is waiting and who was emailed, and names those without an address", async () => {
    await importedMember("user-c", "Chetan Rao", placeholderEmail("abc"));
    await db().insert(memberInvitations).values({ userId: "user-b" });

    expect(await invitationSummary(db())).toEqual({
      waiting: 1,
      sent: 1,
      withoutEmail: ["Chetan Rao"],
    });
  });
});

describe("sendInvitations", () => {
  test("emails each member once and records it", async () => {
    expect(await sendInvitations(harness.deps, { limit: 50, pause: noPause })).toEqual({
      sent: 2,
      failed: [],
    });
    expect(harness.mail.map(({ to }) => to)).toEqual([
      "user-a@example.org",
      "user-b@example.org",
    ]);
    expect(harness.mail[0].text).toContain(
      "https://sass.example.org/forgot-password?email=user-a%40example.org"
    );

    await sendInvitations(harness.deps, { limit: 50, pause: noPause });
    expect(harness.mail).toHaveLength(2);
  });

  test("sends no more than the limit at a time", async () => {
    expect(await sendInvitations(harness.deps, { limit: 1, pause: noPause })).toEqual({
      sent: 1,
      failed: [],
    });
    expect((await invitationSummary(db())).waiting).toBe(1);
  });

  test("carries on past a failed email and leaves that member waiting", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const deps = {
      ...harness.deps,
      sendEmail: async (email: { to: string }) => {
        if (email.to === "user-a@example.org") throw new Error("Resend rejected email");
      },
    };

    expect(await sendInvitations(deps, { limit: 50, pause: noPause })).toEqual({
      sent: 1,
      failed: ["Asha Rao"],
    });
    expect((await listInvitees(db())).map(({ userId }) => userId)).toEqual(["user-a"]);
  });

  test("waits between emails, to stay inside the email service's rate limit", async () => {
    const pause = vi.fn(async () => {});

    await sendInvitations(harness.deps, { limit: 50, pause });

    expect(pause).toHaveBeenCalledTimes(1);
  });
});

describe("sendTestInvitation", () => {
  test("sends a marked copy to the admin without recording anyone as emailed", async () => {
    expect(await sendTestInvitation(harness.deps, "admin@example.org")).toEqual({
      ok: true,
      message: "Test email sent to admin@example.org.",
    });

    expect(harness.mail).toHaveLength(1);
    expect(harness.mail[0].to).toBe("admin@example.org");
    expect(harness.mail[0].subject).toBe("[Test] Your SASS membership is now online");
    expect((await invitationSummary(db())).sent).toBe(0);
  });
});

describe("previewInvitation", () => {
  test("shows the email as the first waiting member will get it", async () => {
    const preview = await previewInvitation(db(), "https://sass.example.org");

    expect(preview.to).toBe("user-a@example.org");
    expect(preview.text).toContain("Dear Asha Rao,");
  });

  test("uses a sample member when nobody is waiting", async () => {
    await db().insert(memberInvitations).values([{ userId: "user-a" }, { userId: "user-b" }]);

    expect((await previewInvitation(db(), "https://sass.example.org")).text).toContain(
      "Dear Sample Member,"
    );
  });
});
