import { it, expect, vi, beforeEach, afterEach } from "vitest";
const mocks = vi.hoisted(() => ({
  session: {
    accessToken: "access",
    refreshToken: "refresh",
    user: { id: "owner", email: "before@example.test" },
  } as any,
  set: vi.fn(),
}));
vi.mock("@/shared/api/auth-session", () => ({
  getAuthSession: () => mocks.session,
  getValidAccessToken: async () => "access",
  setAuthSession: mocks.set,
}));
vi.mock("@/shared/api/baseUrl", () => ({
  getApiBaseUrl: () => "https://feel-api.test",
}));
import { changeCredentials } from "./credentials";
beforeEach(() => {
  mocks.set.mockClear();
  mocks.session = {
    accessToken: "access",
    refreshToken: "refresh",
    user: { id: "owner", email: "before@example.test" },
  };
});
afterEach(() => vi.unstubAllGlobals());
it("adopts the updated user while preserving session tokens", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        Response.json({ user: { id: "owner", email: "after@example.test" } }),
      ),
  );
  await changeCredentials({
    currentPassword: "fixture-password",
    email: "after@example.test",
  });
  expect(mocks.set).toHaveBeenCalledWith(
    expect.objectContaining({
      accessToken: "access",
      refreshToken: "refresh",
      user: { id: "owner", email: "after@example.test" },
    }),
  );
});
it("leaves the current session untouched after failed reauthentication", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { message: "Current password is incorrect." },
          { status: 403 },
        ),
      ),
  );
  await expect(
    changeCredentials({
      currentPassword: "wrong",
      newPassword: "fixture-new-password",
    }),
  ).rejects.toThrow("Current password");
  expect(mocks.set).not.toHaveBeenCalled();
});
it("never adopts an update if the signed-in account changes in flight", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async () => {
      mocks.session = { ...mocks.session, user: { id: "different" } };
      return Response.json({
        user: { id: "owner", email: "after@example.test" },
      });
    }),
  );
  await expect(
    changeCredentials({
      currentPassword: "fixture-password",
      email: "after@example.test",
    }),
  ).rejects.toThrow("account changed");
  expect(mocks.set).not.toHaveBeenCalled();
});
