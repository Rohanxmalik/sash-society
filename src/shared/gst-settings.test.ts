import { describe, expect, test } from "vitest";
import { clientConfig } from "./client-config";
import { isValidGstin } from "./gst";
import { gstSettings } from "./gst-settings";

describe("gstSettings", () => {
  test("is off until the society's GSTIN is set", () => {
    expect(gstSettings() === null).toBe(clientConfig.society.gstin === null);
  });

  test("the society's GSTIN, once set, is a valid one", () => {
    const { gstin } = clientConfig.society;
    if (gstin) expect(isValidGstin(gstin)).toBe(true);
  });
});
