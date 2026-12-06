import { afterEach, describe, expect, it, vi } from "vitest";
import { clientAddress } from "./client-ip";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("clientAddress", () => {
  it("reads the address set by the edge", () => {
    const headers = new Headers({ "cf-connecting-ip": "203.0.113.7" });

    expect(clientAddress(headers)).toBe("203.0.113.7");
  });

  it("ignores headers a visitor can set themselves", () => {
    const headers = new Headers({
      "x-real-ip": "198.51.100.1",
      "x-forwarded-for": "198.51.100.2",
    });

    expect(clientAddress(headers)).toBe("unknown");
  });

  it("reads X-Real-IP instead when the host's edge is set up to provide it", () => {
    vi.stubEnv("CLIENT_IP_HEADER", "x-real-ip");
    const headers = new Headers({
      "x-real-ip": "198.51.100.1",
      "cf-connecting-ip": "203.0.113.7",
    });

    expect(clientAddress(headers)).toBe("198.51.100.1");
  });

  it("never reads a header outside the allowed ones", () => {
    vi.stubEnv("CLIENT_IP_HEADER", "x-forwarded-for");
    const headers = new Headers({
      "x-forwarded-for": "198.51.100.2",
      "cf-connecting-ip": "203.0.113.7",
    });

    expect(clientAddress(headers)).toBe("203.0.113.7");
  });
});
