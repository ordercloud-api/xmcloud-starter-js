import { describe, expect, it, vi } from "vitest";
import {
  RECOVERY_MESSAGES,
  describePasswordPolicy,
  getRecoveryErrorMessage,
  isNonDisclosingFailure,
  resolveRecoveryMode,
  resolveResetUrl,
  submitPasswordReset,
  submitPasswordResetRequest,
  submitUsernameRecovery,
  toSiteRelativeHref,
} from "../lib/commerce/account/recovery";

const ORIGIN = "https://shop.example.com";

const ocError = (status: number, errorCode?: string, data?: unknown) =>
  Object.assign(new Error("upstream detail that must not be shown"), {
    source: "ordercloud",
    status,
    code: errorCode,
    errors: errorCode ? [{ ErrorCode: errorCode, Message: "upstream", Data: data }] : undefined,
  });

const baseDeps = () => ({ isBlocked: false, lock: { current: false }, clearSecrets: vi.fn() });

describe("resolveRecoveryMode", () => {
  it.each(["username", "password", "reset", " RESET "])("accepts allow-listed mode %s", (raw) => {
    expect(resolveRecoveryMode(raw)).toEqual({ kind: "mode", mode: raw.trim().toLowerCase() });
  });

  it("falls back to username when the mode is missing", () => {
    expect(resolveRecoveryMode(null)).toEqual({ kind: "mode", mode: "username" });
    expect(resolveRecoveryMode("  ")).toEqual({ kind: "mode", mode: "username" });
  });

  it("uses an allow-listed authored default mode and ignores an invalid one", () => {
    expect(resolveRecoveryMode(undefined, "password")).toEqual({ kind: "mode", mode: "password" });
    expect(resolveRecoveryMode(undefined, "admin")).toEqual({ kind: "mode", mode: "username" });
  });

  it.each(["admin", "reset-password", "username,reset", "__proto__"])(
    "reports unknown mode %s instead of guessing",
    (raw) => {
      expect(resolveRecoveryMode(raw, "password")).toEqual({ kind: "unknown" });
    },
  );
});

describe("resolveResetUrl", () => {
  it("defaults to the current page in reset mode", () => {
    expect(resolveResetUrl({ origin: ORIGIN, currentPath: "/account-recovery" })).toEqual({
      status: "ok",
      url: `${ORIGIN}/account-recovery?mode=reset`,
    });
  });

  it("accepts an authored same-origin General Link", () => {
    expect(
      resolveResetUrl({
        configured: '<link linktype="internal" url="/reset" querystring="mode=reset" />',
        origin: ORIGIN,
      }),
    ).toEqual({ status: "ok", url: `${ORIGIN}/reset?mode=reset` });
  });

  it.each([
    "https://evil.example.com/reset",
    "//evil.example.com/reset",
    "javascript:alert(1)",
    "{11111111-2222-3333-4444-555555555555}",
  ])("rejects unsafe or unresolvable authored URL %s", (configured) => {
    expect(resolveResetUrl({ configured, origin: ORIGIN })).toEqual({ status: "invalid" });
  });
});

describe("toSiteRelativeHref", () => {
  it("keeps site-relative links and drops off-site ones", () => {
    expect(toSiteRelativeHref("/login")).toBe("/login");
    expect(toSiteRelativeHref("https://evil.example.com/login")).toBeUndefined();
  });
});

describe("getRecoveryErrorMessage", () => {
  it("never echoes upstream messages", () => {
    const message = getRecoveryErrorMessage(ocError(400, "Whatever"), "reset");
    expect(message).not.toContain("upstream");
  });

  it("maps editing-mode, input, availability and network errors", () => {
    expect(getRecoveryErrorMessage({ code: "editing-mode" }, "reset")).toBe(RECOVERY_MESSAGES.blocked);
    expect(getRecoveryErrorMessage({ code: "invalid-input" }, "username")).toBe(RECOVERY_MESSAGES.invalidEmail);
    expect(getRecoveryErrorMessage({ code: "invalid-input" }, "password")).toBe(
      RECOVERY_MESSAGES.missingIdentifier,
    );
    expect(getRecoveryErrorMessage({ code: "unsupported-operation" }, "reset")).toBe(
      RECOVERY_MESSAGES.unavailable,
    );
    expect(getRecoveryErrorMessage({ source: "network" }, "reset")).toBe(RECOVERY_MESSAGES.network);
    expect(getRecoveryErrorMessage(ocError(503), "reset")).toBe(RECOVERY_MESSAGES.network);
  });

  it("maps password-policy failures with requirement hints", () => {
    const message = getRecoveryErrorMessage(
      ocError(400, "PasswordReset.InsecurePassword", {
        MinimumCharacterCount: 10,
        UpperCaseRequired: true,
        NumericRequired: true,
        SpecialCharacterRequired: false,
      }),
      "reset",
    );
    expect(message).toBe(
      `${RECOVERY_MESSAGES.insecurePassword} Use at least 10 characters, an uppercase letter, a number.`,
    );
  });

  it("maps other reset client errors to a verification-code message", () => {
    expect(getRecoveryErrorMessage(ocError(404, "NotFound"), "reset")).toBe(RECOVERY_MESSAGES.invalidCode);
    expect(getRecoveryErrorMessage(ocError(400), "reset")).toBe(RECOVERY_MESSAGES.invalidCode);
  });

  it("describes no policy for missing data", () => {
    expect(describePasswordPolicy(undefined)).toBeUndefined();
  });
});

describe("isNonDisclosingFailure", () => {
  it("treats missing-account and other upstream 4xx responses as non-disclosing except actionable 400s", () => {
    expect(isNonDisclosingFailure(ocError(404))).toBe(true);
    expect(isNonDisclosingFailure(ocError(400))).toBe(false);
    expect(isNonDisclosingFailure(ocError(401))).toBe(false);
    expect(isNonDisclosingFailure(ocError(429))).toBe(false);
    expect(isNonDisclosingFailure(ocError(500))).toBe(false);
    expect(isNonDisclosingFailure({ source: "network" })).toBe(false);
  });
});

describe("submitUsernameRecovery", () => {
  it("sends the trimmed email and shows the generic message", async () => {
    const retrieveUsername = vi.fn().mockResolvedValue(undefined);
    const outcome = await submitUsernameRecovery({ email: " jane@example.com " }, { ...baseDeps(), retrieveUsername });
    expect(retrieveUsername).toHaveBeenCalledWith({ email: "jane@example.com" });
    expect(outcome).toEqual({ status: "success", message: RECOVERY_MESSAGES.usernameSent });
  });

  it("shows the same generic message when the account is not found", async () => {
    const retrieveUsername = vi.fn().mockRejectedValue(ocError(404, "NotFound"));
    const outcome = await submitUsernameRecovery({ email: "nobody@example.com" }, { ...baseDeps(), retrieveUsername });
    expect(outcome).toEqual({ status: "success", message: RECOVERY_MESSAGES.usernameSent });
  });

  it("reports transient failures without disclosing account details", async () => {
    const retrieveUsername = vi.fn().mockRejectedValue(ocError(500));
    const outcome = await submitUsernameRecovery({ email: "jane@example.com" }, { ...baseDeps(), retrieveUsername });
    expect(outcome).toEqual({ status: "error", message: RECOVERY_MESSAGES.network });
  });

  it("rejects an invalid email without calling the SDK", async () => {
    const retrieveUsername = vi.fn();
    const outcome = await submitUsernameRecovery({ email: "not-an-email" }, { ...baseDeps(), retrieveUsername });
    expect(outcome).toEqual({ status: "invalid", message: RECOVERY_MESSAGES.invalidEmail });
    expect(retrieveUsername).not.toHaveBeenCalled();
  });

  it("does not call the SDK when blocked or locked", async () => {
    const retrieveUsername = vi.fn();
    const blocked = await submitUsernameRecovery(
      { email: "jane@example.com" },
      { ...baseDeps(), isBlocked: true, retrieveUsername },
    );
    const duplicate = await submitUsernameRecovery(
      { email: "jane@example.com" },
      { ...baseDeps(), lock: { current: true }, retrieveUsername },
    );
    expect(blocked).toEqual({ status: "blocked", message: RECOVERY_MESSAGES.blocked });
    expect(duplicate).toEqual({ status: "duplicate" });
    expect(retrieveUsername).not.toHaveBeenCalled();
  });
});

describe("submitPasswordResetRequest", () => {
  const resetUrl = { status: "ok" as const, url: `${ORIGIN}/account-recovery?mode=reset` };

  it("sends identifiers and the reset URL, then shows the generic message", async () => {
    const requestPasswordReset = vi.fn().mockResolvedValue(undefined);
    const outcome = await submitPasswordResetRequest(
      { username: " jane ", email: "jane@example.com" },
      { ...baseDeps(), requestPasswordReset, resetUrl },
    );
    expect(requestPasswordReset).toHaveBeenCalledWith({
      username: "jane",
      email: "jane@example.com",
      url: resetUrl.url,
    });
    expect(outcome).toEqual({ status: "success", message: RECOVERY_MESSAGES.resetRequested });
  });

  it("omits blank identifiers", async () => {
    const requestPasswordReset = vi.fn().mockResolvedValue(undefined);
    await submitPasswordResetRequest({ username: "jane", email: " " }, { ...baseDeps(), requestPasswordReset, resetUrl });
    expect(requestPasswordReset).toHaveBeenCalledWith({ username: "jane", url: resetUrl.url });
  });

  it("allows an email-only reset request", async () => {
    const requestPasswordReset = vi.fn().mockResolvedValue(undefined);
    await submitPasswordResetRequest(
      { username: " ", email: "jane@example.com" },
      { ...baseDeps(), requestPasswordReset, resetUrl },
    );
    expect(requestPasswordReset).toHaveBeenCalledWith({
      email: "jane@example.com",
      url: resetUrl.url,
    });
  });

  it("surfaces an upstream 400 instead of reporting success", async () => {
    const requestPasswordReset = vi.fn().mockRejectedValue(ocError(400, "BadRequest"));
    const outcome = await submitPasswordResetRequest(
      { username: "", email: "jane@example.com" },
      { ...baseDeps(), requestPasswordReset, resetUrl },
    );
    expect(outcome).toEqual({ status: "error", message: RECOVERY_MESSAGES.generic });
  });

  it("does not disclose a missing account", async () => {
    const requestPasswordReset = vi.fn().mockRejectedValue(ocError(404, "NotFound"));
    const outcome = await submitPasswordResetRequest(
      { username: "ghost", email: "" },
      { ...baseDeps(), requestPasswordReset, resetUrl },
    );
    expect(outcome).toEqual({ status: "success", message: RECOVERY_MESSAGES.resetRequested });
  });

  it("requires a username or email", async () => {
    const requestPasswordReset = vi.fn();
    const outcome = await submitPasswordResetRequest(
      { username: " ", email: "" },
      { ...baseDeps(), requestPasswordReset, resetUrl },
    );
    expect(outcome).toEqual({ status: "invalid", message: RECOVERY_MESSAGES.missingIdentifier });
    expect(requestPasswordReset).not.toHaveBeenCalled();
  });

  it("refuses to send when the reset URL is misconfigured", async () => {
    const requestPasswordReset = vi.fn();
    const outcome = await submitPasswordResetRequest(
      { username: "jane", email: "" },
      { ...baseDeps(), requestPasswordReset, resetUrl: { status: "invalid" } },
    );
    expect(outcome).toEqual({ status: "invalid", message: RECOVERY_MESSAGES.resetUrlMisconfigured });
    expect(requestPasswordReset).not.toHaveBeenCalled();
  });
});

describe("submitPasswordReset", () => {
  const input = {
    username: " jane ",
    verificationCode: " 123456 ",
    newPassword: "N3w-password!",
    confirmPassword: "N3w-password!",
  };

  it("resets with the manually entered code, clears secrets and stays locked", async () => {
    const resetPassword = vi.fn().mockResolvedValue(undefined);
    const deps = { ...baseDeps(), resetPassword };
    const outcome = await submitPasswordReset(input, deps);
    expect(resetPassword).toHaveBeenCalledWith({
      username: "jane",
      verificationCode: "123456",
      newPassword: "N3w-password!",
    });
    expect(outcome).toEqual({ status: "success", message: RECOVERY_MESSAGES.resetComplete });
    expect(deps.clearSecrets).toHaveBeenCalledTimes(1);
    expect(deps.lock.current).toBe(true);
  });

  it("surfaces verification-code failures, clears secrets and unlocks", async () => {
    const resetPassword = vi.fn().mockRejectedValue(ocError(404, "NotFound"));
    const deps = { ...baseDeps(), resetPassword };
    const outcome = await submitPasswordReset(input, deps);
    expect(outcome).toEqual({ status: "error", message: RECOVERY_MESSAGES.invalidCode });
    expect(deps.clearSecrets).toHaveBeenCalledTimes(1);
    expect(deps.lock.current).toBe(false);
  });

  it("surfaces password-policy failures", async () => {
    const resetPassword = vi.fn().mockRejectedValue(ocError(400, "PasswordReset.InsecurePassword"));
    const outcome = await submitPasswordReset(input, { ...baseDeps(), resetPassword });
    expect(outcome).toEqual({ status: "error", message: RECOVERY_MESSAGES.insecurePassword });
  });

  it("rejects mismatched confirmation without calling the SDK and clears secrets", async () => {
    const resetPassword = vi.fn();
    const deps = { ...baseDeps(), resetPassword };
    const outcome = await submitPasswordReset({ ...input, confirmPassword: "different" }, deps);
    expect(outcome).toEqual({ status: "invalid", message: RECOVERY_MESSAGES.passwordMismatch });
    expect(resetPassword).not.toHaveBeenCalled();
    expect(deps.clearSecrets).toHaveBeenCalledTimes(1);
  });

  it("requires username, code and password", async () => {
    const resetPassword = vi.fn();
    const outcome = await submitPasswordReset({ ...input, verificationCode: " " }, { ...baseDeps(), resetPassword });
    expect(outcome).toEqual({ status: "invalid", message: RECOVERY_MESSAGES.missingResetFields });
  });

  it("clears secrets when blocked and ignores duplicate submits", async () => {
    const resetPassword = vi.fn();
    const blockedDeps = { ...baseDeps(), isBlocked: true, resetPassword };
    expect(await submitPasswordReset(input, blockedDeps)).toEqual({
      status: "blocked",
      message: RECOVERY_MESSAGES.blocked,
    });
    expect(blockedDeps.clearSecrets).toHaveBeenCalledTimes(1);

    const lockedDeps = { ...baseDeps(), lock: { current: true }, resetPassword };
    expect(await submitPasswordReset(input, lockedDeps)).toEqual({ status: "duplicate" });
    expect(resetPassword).not.toHaveBeenCalled();
  });

  it("never logs secrets", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => undefined),
    );
    await submitPasswordReset(input, { ...baseDeps(), resetPassword: vi.fn().mockRejectedValue(ocError(400)) });
    await submitPasswordReset(input, { ...baseDeps(), resetPassword: vi.fn().mockResolvedValue(undefined) });
    for (const spy of spies) {
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    }
  });
});
