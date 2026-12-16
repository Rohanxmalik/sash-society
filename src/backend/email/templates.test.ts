import { describe, expect, test } from "vitest";
import {
  contactMessageEmail,
  eventConfirmationEmail,
  memberInvitationEmail,
  membershipRejectedEmail,
  passwordResetEmail,
  signupCodeEmail,
  welcomeMemberEmail,
} from "./templates";

const URL_WITH_QUERY = "http://localhost:3000/api/auth/reset?token=abc&next=/profile";

describe("password reset email", () => {
  test("is addressed to the member", () => {
    expect(passwordResetEmail("member@example.org", URL_WITH_QUERY).to).toBe(
      "member@example.org"
    );
  });

  test("carries the exact link in the text version", () => {
    expect(passwordResetEmail("m@example.org", URL_WITH_QUERY).text).toContain(
      URL_WITH_QUERY
    );
  });

  test("encodes the link for use in an HTML attribute", () => {
    expect(passwordResetEmail("m@example.org", URL_WITH_QUERY).html).toContain(
      'href="http://localhost:3000/api/auth/reset?token=abc&amp;next=/profile"'
    );
  });

  test("cannot be broken out of by quotes in the link", () => {
    const { html } = passwordResetEmail(
      "m@example.org",
      'http://localhost:3000/?x="><script>alert(1)</script>'
    );

    expect(html).not.toContain("<script>");
    expect(html).toContain("&quot;&gt;&lt;script&gt;");
  });
});

describe("sign-up code email", () => {
  test("shows the code in both versions", () => {
    const email = signupCodeEmail("m@example.org", "482913");

    expect(email.text).toContain("482913");
    expect(email.html).toContain("482913");
  });
});

describe("welcome email", () => {
  const welcome = (name: string, expiresAt: Date | null) =>
    welcomeMemberEmail({
      to: "m@example.org",
      name,
      planName: "Student Membership",
      memberNumber: "SASS/ST/2026/0001",
      expiresAt,
      profileUrl: "https://sass.example.org/profile",
      attachments: [],
    });

  test("gives the member number and validity", () => {
    const { text } = welcome("Asha", new Date("2027-11-09T23:59:59Z"));

    expect(text).toContain("SASS/ST/2026/0001");
    expect(text).toContain("10 November 2027");
  });

  test("does not mention an expiry on life plans", () => {
    expect(welcome("Asha", null).text).not.toContain("Valid until");
  });

  test("escapes a member's name in the HTML version", () => {
    const { html } = welcome("<img src=x onerror=alert(1)>", null);

    expect(html).not.toContain("<img");
  });
});

describe("event confirmation email", () => {
  test("includes the number, mode and key dates", () => {
    const { text, attachments } = eventConfirmationEmail({
      to: "m@example.org",
      name: "Asha",
      eventTitle: "4th International Conference",
      eventDate: "January 29 - February 2, 2027",
      eventLocation: "Curepipe, Mauritius",
      optionLabel: "Online",
      registrationNumber: "SASS/MU27/0001",
      keyDates: [{ label: "Abstract Submission", date: "January 6, 2027" }],
      attachments: [{ filename: "r.pdf", content: new Uint8Array([1]) }],
    });

    expect(text).toContain("SASS/MU27/0001");
    expect(text).toContain("Online");
    expect(text).toContain("Abstract Submission: January 6, 2027");
    expect(attachments).toHaveLength(1);
  });
});

describe("rejection email", () => {
  const REFUND = {
    amountMinor: 100000,
    chargeMinor: 2500,
    currency: "INR" as const,
    withGst: false,
  };
  const rejected = (refund: typeof REFUND | null) =>
    membershipRejectedEmail({
      to: "m@example.org",
      name: "Asha",
      planName: "Ordinary Membership",
      refund,
    }).text;

  test("says the refund happened when it did", () => {
    expect(rejected(REFUND)).toContain("₹1,000 has been refunded");
  });

  test("says the payment charge is kept", () => {
    expect(rejected(REFUND)).toContain("The ₹25 payment charge");
  });

  test("says nothing about a charge on payments made before there was one", () => {
    expect(rejected({ ...REFUND, chargeMinor: 0 })).not.toContain("payment charge");
  });

  test("does not claim a refund that failed", () => {
    expect(rejected(null)).not.toContain("has been refunded");
  });
});

describe("contact message email", () => {
  test("replies go to the visitor", () => {
    const email = contactMessageEmail({
      to: "society@example.org",
      firstName: "Asha",
      lastName: "Rao",
      email: "asha@example.org",
      subject: "Question",
      message: "Hello",
    });

    expect(email.to).toBe("society@example.org");
    expect(email.replyTo).toBe("asha@example.org");
  });
});

describe("membership invitation email", () => {
  const invitation = (expiresAt: Date | null = null) =>
    memberInvitationEmail({
      to: "rajen@example.org",
      name: "Rajen Suntoo",
      planName: "Life Membership (Abroad)",
      memberNumber: "SASS/L/0012",
      expiresAt,
      siteUrl: "https://sass-socio.org",
    });

  test("tells the member their membership is already online", () => {
    const { subject, text } = invitation();

    expect(subject).toBe("Your SASS membership is now online");
    expect(text).toContain("Dear Rajen Suntoo,");
    expect(text).toContain("Life Membership (Abroad)");
    expect(text).toContain("SASS/L/0012");
    expect(text).toContain("nothing to pay");
  });

  test("says when a membership ends, and nothing for a life membership", () => {
    expect(invitation(new Date("2027-11-02T00:00:00Z")).text).toContain("Valid until");
    expect(invitation().text).not.toContain("Valid until");
  });

  test("links to choosing a password with the member's email filled in", () => {
    const { text, html } = invitation();

    expect(text).toContain(
      "https://sass-socio.org/forgot-password?email=rajen%40example.org"
    );
    expect(html).toContain('href="https://sass-socio.org/forgot-password?email=rajen%40example.org"');
    expect(text).toContain("rajen@example.org");
  });

  test("tells members where to click to update their profile", () => {
    const { text } = invitation();

    expect(text).toContain("My Profile");
    expect(text).toContain("Save Profile");
    expect(text).toContain("Upload Photo");
  });

  test("says what members can and cannot change themselves", () => {
    const { text } = invitation();

    expect(text).toMatch(/photo/i);
    expect(text).toMatch(/designation/i);
    expect(text).toMatch(/membership type and date of joining cannot be changed/i);
    expect(text).toContain("info@sass-socio.org");
  });

  test("warns against signing up again with another address", () => {
    expect(invitation().text).toMatch(/different (email )?address/i);
  });
});
