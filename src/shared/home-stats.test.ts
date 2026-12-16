import { describe, expect, test } from "vitest";
import { homeStats } from "./home-stats";

describe("homeStats", () => {
  test("shows the real number of active members", () => {
    expect(homeStats(64)).toContainEqual({ value: "64", label: "Active Members" });
    expect(homeStats(64).map((stat) => stat.value)).not.toContain("100+");
  });

  test("leaves the member count out when it could not be read", () => {
    const labels = homeStats(null).map((stat) => stat.label);
    expect(labels).not.toContain("Active Members");
    expect(labels).toContain("International Conferences");
  });
});
