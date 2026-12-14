import { describe, expect, it, vi } from "vitest";
import type { LoginResult } from "@sitecore-content-sdk/commerce";
import {
  LOGIN_MESSAGES,
  attemptLogin,
  getLoginErrorMessage,
  isAccountActionBlocked,
  parseLinkParam,
  readLoginParam,
  resolveLoginRedirect,
  submitLoginForm,
  toSafeRedirectPath,
  type LoginFormSubmitDeps,
} from "../lib/commerce/account/login";

const ORIGIN = "https://shop.example.com";

const loginResult: LoginResult = {
  authenticated: true,
  userType: "registered",
  cartMerge: { strategy: "none", status: "skipped", added: 0, updated: 0, removed: 0, failures: [] },
} as unknown as LoginResult;

const createDeps = (overrides: Partial<LoginFormSubmitDeps> = {}) => {
  const deps = {
    login: vi.fn().mockResolvedValue(loginResult),
    isBlocked: false,
    lock: { current: false },
    location: { origin: ORIGIN, pathname: "/login", search: "" },
    navigate: vi.fn(),
    clearPassword: vi.fn(),
    setError: vi.fn(),
    setSubmitting: vi.fn(),
    setRedirecting: vi.fn(),
    ...overrides,
  };
  return deps as typeof deps & LoginFormSubmitDeps;
};

const credentials = { username: " jane ", password: "s3cret" };

describe("readLoginParam", () => {
  it("reads rendering parameters case-insensitively and ignores blanks", () => {
    expect(readLoginParam({ title: "  Welcome back " }, "Title")).toBe("Welcome back");
    expect(readLoginParam({ SubmitLabel: "   " }, "SubmitLabel")).toBeUndefined();
    expect(readLoginParam(undefined, "Title")).toBeUndefined();
  });
});

describe("parseLinkParam", () => {
  it("returns plain paths unchanged", () => {
    expect(parseLinkParam("/register")).toBe("/register");
  });

  it("extracts url, querystring and anchor from General Link XML", () => {
    expect(
      parseLinkParam('<link linktype="internal" url="/account-recovery" querystring="mode=password&amp;x=1" anchor="top" />'),
    ).toBe("/account-recovery?mode=password&x=1#top");
  });

  it("ignores item IDs and links without a url", () => {
    expect(parseLinkParam("{11111111-2222-3333-4444-555555555555}")).toBeUndefined();
    expect(parseLinkParam('<link linktype="internal" id="{1}" />')).toBeUndefined();
  });
});

describe("toSafeRedirectPath", () => {
  it.each([
    ["/account-profile", "/account-profile"],
    ["account-profile?tab=1", "/account-profile?tab=1"],
    [`${ORIGIN}/orders#latest`, "/orders#latest"],
  ])("accepts same-origin target %s", (input, expected) => {
    expect(toSafeRedirectPath(input, ORIGIN)).toBe(expected);
  });

  it.each([
    "https://evil.example.com/account",
    "//evil.example.com",
    "/\\evil.example.com",
    "javascript:alert(1)",
    "data:text/html,hi",
    "http://shop.example.com/account",
    "/account\nprofile",
    "",
    undefined,
  ])("rejects unsafe target %s", (input) => {
    expect(toSafeRedirectPath(input, ORIGIN)).toBeUndefined();
  });
});

describe("resolveLoginRedirect", () => {
  it("prefers a valid originating protected route", () => {
    expect(
      resolveLoginRedirect({ returnUrl: "/checkout", configuredRedirect: "/welcome", origin: ORIGIN }),
    ).toBe("/checkout");
  });

  it("falls back to the configured success redirect when returnUrl is unsafe", () => {
    expect(
      resolveLoginRedirect({
        returnUrl: "https://evil.example.com",
        configuredRedirect: '<link url="/welcome" />',
        origin: ORIGIN,
      }),
    ).toBe("/welcome");
  });

  it("falls back to the account profile route", () => {
    expect(
      resolveLoginRedirect({ configuredRedirect: "//evil.example.com", origin: ORIGIN }),
    ).toBe("/account-profile");
  });

  it("never redirects back to the login page", () => {
    expect(
      resolveLoginRedirect({ returnUrl: "/Login/", origin: ORIGIN, currentPath: "/login" }),
    ).toBe("/account-profile");
  });
});

describe("getLoginErrorMessage", () => {
  it.each([
    [{ code: "invalid_grant", status: 400, source: "ordercloud" }, LOGIN_MESSAGES.invalidCredentials],
    [{ code: "invalid_grant", status: 401, source: "sdk" }, LOGIN_MESSAGES.invalidCredentials],
    [{ code: "editing-mode", source: "sdk" }, LOGIN_MESSAGES.blocked],
    [{ code: "invalid-input", source: "sdk" }, LOGIN_MESSAGES.missingCredentials],
    [{ code: "unsupported-operation", source: "sdk" }, LOGIN_MESSAGES.unavailable],
    [{ source: "network" }, LOGIN_MESSAGES.network],
    [{ status: 503, source: "proxy" }, LOGIN_MESSAGES.network],
    [new Error("Invalid username jane"), LOGIN_MESSAGES.generic],
  ])("maps %o to a UI message", (error, expected) => {
    expect(getLoginErrorMessage(error)).toBe(expected);
  });
});

describe("isAccountActionBlocked", () => {
  it.each([
    [{ isEditing: true }, true],
    [{ isPreview: true }, true],
    [{ isDesignLibrary: true }, true],
    [{ isNormal: true }, false],
    [undefined, false],
  ])("returns %s -> %s", (mode, expected) => {
    expect(isAccountActionBlocked(mode as never)).toBe(expected);
  });
});

describe("attemptLogin", () => {
  it("passes trimmed credentials to the SDK", async () => {
    const deps = createDeps();
    await expect(attemptLogin(credentials, deps)).resolves.toEqual({
      status: "success",
      result: loginResult,
    });
    expect(deps.login).toHaveBeenCalledWith(
      { username: "jane", password: "s3cret" },
      { mergeAnonymousCart: "merge" },
    );
  });

  it("validates missing credentials without calling the SDK", async () => {
    const deps = createDeps();
    await expect(attemptLogin({ username: " ", password: "" }, deps)).resolves.toEqual({
      status: "invalid",
      message: LOGIN_MESSAGES.missingCredentials,
    });
    expect(deps.login).not.toHaveBeenCalled();
  });

  it("does not call the SDK in editing, preview or Design Library modes", async () => {
    const deps = createDeps({ isBlocked: true });
    await expect(attemptLogin(credentials, deps)).resolves.toMatchObject({ status: "blocked" });
    expect(deps.login).not.toHaveBeenCalled();
  });

  it("releases the lock after a failure so the shopper can retry", async () => {
    const deps = createDeps({ login: vi.fn().mockRejectedValue({ code: "invalid_grant" }) });
    await attemptLogin(credentials, deps);
    expect(deps.lock.current).toBe(false);
  });
});

describe("submitLoginForm", () => {
  it("logs in, clears the password and redirects on success", async () => {
    const deps = createDeps({
      location: { origin: ORIGIN, pathname: "/login", search: "?returnUrl=%2Fcheckout" },
    });
    await submitLoginForm(credentials, deps);

    expect(deps.login).toHaveBeenCalledTimes(1);
    expect(deps.clearPassword).toHaveBeenCalledTimes(1);
    expect(deps.setRedirecting).toHaveBeenCalledWith(true);
    expect(deps.navigate).toHaveBeenCalledWith("/checkout");
    expect(deps.setError).toHaveBeenLastCalledWith(null);
  });

  it("uses the configured redirect and rejects an off-site returnUrl", async () => {
    const deps = createDeps({
      configuredRedirect: "/welcome",
      location: { origin: ORIGIN, pathname: "/login", search: "?returnUrl=https://evil.example.com" },
    });
    await submitLoginForm(credentials, deps);
    expect(deps.navigate).toHaveBeenCalledWith("/welcome");
  });

  it("shows a normalized error, clears the password and does not redirect on failure", async () => {
    const deps = createDeps({
      login: vi.fn().mockRejectedValue({ code: "invalid_grant", status: 400, source: "ordercloud" }),
    });
    await submitLoginForm(credentials, deps);

    expect(deps.clearPassword).toHaveBeenCalledTimes(1);
    expect(deps.setError).toHaveBeenLastCalledWith(LOGIN_MESSAGES.invalidCredentials);
    expect(deps.navigate).not.toHaveBeenCalled();
  });

  it("toggles the loading state around the SDK call", async () => {
    const order: string[] = [];
    const deps = createDeps({
      login: vi.fn().mockImplementation(async () => {
        order.push("login");
        return loginResult;
      }),
      setSubmitting: vi.fn((value: boolean) => order.push(`submitting:${value}`)),
    });
    await submitLoginForm(credentials, deps);
    expect(order).toEqual(["submitting:true", "login", "submitting:false"]);
  });

  it("ignores duplicate submissions while a login is in flight", async () => {
    let resolveLogin: (value: LoginResult) => void = () => undefined;
    const deps = createDeps({
      login: vi.fn(() => new Promise<LoginResult>((resolve) => (resolveLogin = resolve))),
    });

    const first = submitLoginForm(credentials, deps);
    const second = await submitLoginForm(credentials, deps);
    resolveLogin(loginResult);
    await first;

    expect(second).toEqual({ status: "duplicate" });
    expect(deps.login).toHaveBeenCalledTimes(1);
    expect(deps.navigate).toHaveBeenCalledTimes(1);
  });

  it("stays locked after success so a redirecting form cannot log in twice", async () => {
    const deps = createDeps();
    await submitLoginForm(credentials, deps);
    await expect(submitLoginForm(credentials, deps)).resolves.toEqual({ status: "duplicate" });
    expect(deps.login).toHaveBeenCalledTimes(1);
  });

  it("reports the mode guard without calling login", async () => {
    const deps = createDeps({ isBlocked: true });
    await submitLoginForm(credentials, deps);
    expect(deps.login).not.toHaveBeenCalled();
    expect(deps.setError).toHaveBeenLastCalledWith(LOGIN_MESSAGES.blocked);
    expect(deps.navigate).not.toHaveBeenCalled();
  });
});
