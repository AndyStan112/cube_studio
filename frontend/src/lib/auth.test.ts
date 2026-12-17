import { afterEach, expect, it, vi } from "vitest";
import { authProvider } from "./auth";

afterEach(() => vi.unstubAllGlobals());

it("allows guest requests without a session", async () => {
  vi.stubGlobal("Clerk", undefined);
  expect(await authProvider.getAccessToken()).toBeNull();
});

it("asks the active Clerk session for a token on every request", async () => {
  const getToken = vi.fn().mockResolvedValueOnce("first").mockResolvedValueOnce("second");
  vi.stubGlobal("Clerk", { session: { getToken } });
  expect(await authProvider.getAccessToken()).toBe("first");
  expect(await authProvider.getAccessToken()).toBe("second");
});
