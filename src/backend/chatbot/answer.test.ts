import { describe, expect, it } from "vitest";
import { SYSTEM_PROMPT, toPlainText } from "./answer";

describe("toPlainText", () => {
  it("removes bold and italic markers", () => {
    expect(toPlainText("Open the **/membership** page, __now__ or *soon*.")).toBe(
      "Open the /membership page, now or soon.",
    );
  });

  it("turns headings into plain lines and star bullets into dashes", () => {
    expect(toPlainText("## Plans\n* **Student** – ₹500\n* Ordinary")).toBe("Plans\n- Student – ₹500\n- Ordinary");
  });

  it("unwraps inline code and markdown links", () => {
    expect(toPlainText("See `/membership` or [the contact page](/contact).")).toBe(
      "See /membership or the contact page (/contact).",
    );
  });

  it("keeps plain text, dashes, prices and maths untouched", () => {
    const text = "Plans:\n- Student – ₹500/year\n- 2% + GST, 3*4 = 12";
    expect(toPlainText(text)).toBe(text);
  });
});

describe("SYSTEM_PROMPT", () => {
  it("asks for plain text without markdown", () => {
    expect(SYSTEM_PROMPT).toMatch(/plain text/i);
    expect(SYSTEM_PROMPT).toMatch(/no markdown/i);
  });
});
