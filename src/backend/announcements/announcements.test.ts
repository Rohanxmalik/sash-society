import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { announcementDeliveries, profiles, user } from "@/backend/db/schema";
import {
  addLiveMembership,
  addMember,
  createHarness,
  NOW,
  type Harness,
} from "@/backend/test/harness";
import { placeholderEmail } from "@/shared/no-email";
import {
  audienceCounts,
  createAnnouncement,
  listAnnouncements,
  sendAnnouncement,
  sendTestAnnouncement,
} from "./announcements";

let harness: Harness;
const db = () => harness.testDb.db;
const noPause = async () => {};
const MESSAGE = {
  subject: "Call for papers",
  body: "Dear colleagues,\n\nPapers are due on 1 March.\nDetails: https://sass-socio.org/conferences",
};

async function member(id: string, fullName: string, membership?: "active" | "expired" | "pending") {
  await addMember(harness, id);
  await db().update(profiles).set({ fullName }).where(eq(profiles.userId, id));
  if (membership === "active") await addLiveMembership(harness, id, { expiresAt: null });
  if (membership === "expired") {
    await addLiveMembership(harness, id, { expiresAt: new Date("2026-01-31T00:00:00Z") });
  }
  if (membership === "pending") await addLiveMembership(harness, id, { status: "pending_approval" });
}

async function create(audience: "active" | "all") {
  const result = await createAnnouncement(db(), { ...MESSAGE, audience }, "admin@example.org");
  if (!result.ok) throw new Error(result.message);
  return result.id;
}

const send = (id: string, limit = 50) =>
  sendAnnouncement(harness.deps, id, { limit, now: NOW, pause: noPause });

beforeEach(async () => {
  harness = await createHarness();
  await member("user-b", "Bina Shah", "active");
  await member("user-a", "Asha Rao", "active");
  await member("user-c", "Chitra Iyer", "expired");
  await member("user-d", "Dev Patel", "pending");
  await member("user-e", "Esha Nair");
});

afterEach(async () => {
  await harness.testDb.close();
});

describe("createAnnouncement", () => {
  test("refuses an empty subject or message", async () => {
    const result = await createAnnouncement(
      db(),
      { subject: " ", body: "", audience: "active" },
      "admin@example.org"
    );
    expect(result.ok).toBe(false);
  });

  test("refuses an unknown audience", async () => {
    const result = await createAnnouncement(
      db(),
      { ...MESSAGE, audience: "everyone-ever" },
      "admin@example.org"
    );
    expect(result.ok).toBe(false);
  });
});

describe("audienceCounts", () => {
  test("counts active members and every account with an email", async () => {
    await member("user-f", "Farah Khan", "active");
    await db()
      .update(user)
      .set({ email: placeholderEmail("user-f") })
      .where(eq(user.id, "user-f"));

    expect(await audienceCounts(db(), NOW)).toEqual({ active: 2, all: 5, withoutEmail: 1 });
  });
});

describe("sendAnnouncement", () => {
  test("emails only active members when the audience is active", async () => {
    const id = await create("active");

    expect(await send(id)).toEqual({ sent: 2, failed: [], waiting: 0 });
    expect(harness.mail.map((mail) => mail.to)).toEqual([
      "user-a@example.org",
      "user-b@example.org",
    ]);
  });

  test("emails every account when the audience is all", async () => {
    const id = await create("all");

    expect((await send(id)).sent).toBe(5);
  });

  test("greets each member and keeps the admin's words", async () => {
    const id = await create("active");
    await send(id);

    const [mail] = harness.mail;
    expect(mail.subject).toBe("Call for papers");
    expect(mail.text).toContain("Dear Asha Rao,");
    expect(mail.text).toContain("Papers are due on 1 March.\nDetails:");
    expect(mail.html).toContain(
      '<a href="https://sass-socio.org/conferences">https://sass-socio.org/conferences</a>'
    );
  });

  test("never lets the message add its own HTML", async () => {
    const result = await createAnnouncement(
      db(),
      { subject: "Hi", body: '<script>alert(1)</script> "quoted"', audience: "active" },
      "admin@example.org"
    );
    if (!result.ok) throw new Error(result.message);
    await send(result.id);

    expect(harness.mail[0].html).not.toContain("<script>");
    expect(harness.mail[0].html).toContain("&lt;script&gt;");
  });

  test("sends in batches and never twice to the same member", async () => {
    const id = await create("all");

    expect(await send(id, 2)).toEqual({ sent: 2, failed: [], waiting: 3 });
    expect(await send(id, 2)).toEqual({ sent: 2, failed: [], waiting: 1 });
    expect(await send(id, 2)).toEqual({ sent: 1, failed: [], waiting: 0 });
    expect(await send(id, 2)).toEqual({ sent: 0, failed: [], waiting: 0 });

    const recipients = harness.mail.map((mail) => mail.to);
    expect(new Set(recipients).size).toBe(5);
  });

  test("skips members without a real email and banned members", async () => {
    await db()
      .update(user)
      .set({ email: placeholderEmail("user-a") })
      .where(eq(user.id, "user-a"));
    await db().update(user).set({ banned: true }).where(eq(user.id, "user-b"));
    const id = await create("all");

    await send(id);

    expect(harness.mail.map((mail) => mail.to).sort()).toEqual([
      "user-c@example.org",
      "user-d@example.org",
      "user-e@example.org",
    ]);
  });

  test("keeps a member waiting when their email fails, for the next batch", async () => {
    const id = await create("active");
    const sendEmail = harness.deps.sendEmail;
    harness.deps.sendEmail = async (email) => {
      if (email.to === "user-a@example.org") throw new Error("bounced");
      await sendEmail(email);
    };

    expect(await send(id)).toEqual({ sent: 1, failed: ["Asha Rao"], waiting: 1 });

    harness.deps.sendEmail = sendEmail;
    expect(await send(id)).toEqual({ sent: 1, failed: [], waiting: 0 });
  });

  test("does nothing for an unknown announcement", async () => {
    expect(await send("missing")).toEqual({ sent: 0, failed: [], waiting: 0 });
    expect(harness.mail).toEqual([]);
  });
});

describe("sendTestAnnouncement", () => {
  test("sends one copy to the admin and records nobody", async () => {
    const result = await sendTestAnnouncement(harness.deps, MESSAGE, "admin@example.org");

    expect(result.ok).toBe(true);
    expect(harness.mail.map((mail) => [mail.to, mail.subject])).toEqual([
      ["admin@example.org", "[Test] Call for papers"],
    ]);
    expect(await db().select().from(announcementDeliveries)).toEqual([]);
  });

  test("refuses an empty message", async () => {
    const result = await sendTestAnnouncement(
      harness.deps,
      { subject: "", body: "" },
      "admin@example.org"
    );
    expect(result.ok).toBe(false);
    expect(harness.mail).toEqual([]);
  });
});

describe("listAnnouncements", () => {
  test("shows each email with how many were sent and are waiting, newest first", async () => {
    const first = await create("active");
    await send(first, 1);
    await create("all");

    const list = await listAnnouncements(db(), NOW);

    expect(list.map((entry) => [entry.subject, entry.audience, entry.sent, entry.waiting])).toEqual([
      ["Call for papers", "all", 0, 5],
      ["Call for papers", "active", 1, 1],
    ]);
  });
});
