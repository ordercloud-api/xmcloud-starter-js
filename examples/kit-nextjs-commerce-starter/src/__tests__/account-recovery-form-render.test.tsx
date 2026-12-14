import { beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const idle = () => ({ status: "idle", isLoading: false, error: null });

const shopper = vi.hoisted(() => ({
  retrieveUsername: vi.fn(),
  requestPasswordReset: vi.fn(),
  resetPassword: vi.fn(),
  actions: {} as Record<string, { status: string; isLoading: boolean; error: null }>,
}));

const navigation = vi.hoisted(() => ({ search: "", pathname: "/account-recovery" }));

vi.mock("@sitecore-content-sdk/nextjs/commerce", () => ({
  useShopper: () => shopper,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

import { Default as AccountRecoveryForm } from "../components/account-recovery-form/AccountRecoveryForm";
import type { AccountRecoveryFormProps } from "../components/account-recovery-form/account-recovery-form.props";
import { RECOVERY_MESSAGES } from "../lib/commerce/account/recovery";

const render = (
  search: string,
  params: Record<string, string> = {},
  mode: Record<string, boolean | undefined> = {},
) => {
  navigation.search = search;
  return renderToStaticMarkup(
    createElement(AccountRecoveryForm, {
      params,
      page: { mode: { isNormal: true, ...mode } },
      rendering: { componentName: "AccountRecoveryForm" },
    } as unknown as AccountRecoveryFormProps),
  );
};

const escape = (text: string) => text.replace(/'/g, "&#x27;");

describe("AccountRecoveryForm rendering", () => {
  beforeEach(() => {
    shopper.actions = {
      retrieveUsername: idle(),
      requestPasswordReset: idle(),
      resetPassword: idle(),
    };
  });

  it("renders username mode by default", () => {
    const html = render("");
    expect(html).toContain("Recover your username");
    expect(html).toContain('name="email"');
    expect(html).not.toContain('type="password"');
    expect(html).toContain('href="?mode=password"');
    expect(html).toContain('href="/login"');
    expect(html).not.toMatch(/\sdisabled=""/);
  });

  it("renders password mode with username and email", () => {
    const html = render("?mode=password");
    expect(html).toContain("Reset your password");
    expect(html).toContain('name="username"');
    expect(html).toContain('name="email"');
    expect(html).toContain("Send verification code");
    expect(html).toContain('href="?mode=reset"');
  });

  it("renders reset mode with code and password fields, without reading the code from the URL", () => {
    const html = render("?mode=reset&code=123456&verificationCode=654321");
    expect(html).toContain('name="verificationCode"');
    expect(html).toContain('name="newPassword"');
    expect(html).toContain('name="confirmPassword"');
    expect(html).toContain('name="username"');
    expect(html).not.toContain("123456");
    expect(html).not.toContain("654321");
  });

  it("uses an authored default mode when the URL has none", () => {
    expect(render("", { DefaultMode: "reset" })).toContain('name="verificationCode"');
  });

  it("ignores the Pages editor mode=edit query and renders the authored default mode", () => {
    const html = render("?mode=edit&sc_itemid=abc", { DefaultMode: "password" }, { isEditing: true });
    expect(html).not.toContain(escape(RECOVERY_MESSAGES.unknownMode));
    expect(html).toContain("Reset your password");
  });

  it("renders mode links without the pathname so server and client markup match", () => {
    navigation.pathname = "/api/editing/render";
    const html = render("");
    navigation.pathname = "/account-recovery";
    expect(html).not.toContain("/api/editing/render");
    expect(html).toContain('href="?mode=password"');
  });

  it("shows a safe configuration error for unknown modes", () => {
    const html = render("?mode=admin");
    expect(html).toContain(escape(RECOVERY_MESSAGES.unknownMode));
    expect(html).not.toContain("<form");
    expect(html).not.toContain("admin");
    expect(html).toContain('href="?mode=username"');
    expect(html).toContain('href="?mode=password"');
    expect(html).toContain('href="?mode=reset"');
  });

  it("disables password mode when the authored reset URL is off-site", () => {
    const html = render("?mode=password", { ResetPageUrl: "https://evil.example.com/reset" });
    expect(html).toContain(escape(RECOVERY_MESSAGES.resetUrlMisconfigured));
    expect(html).toMatch(/<button[^>]*\sdisabled=""/);
    expect(html).not.toContain("evil.example.com");
  });

  it("renders authored titles, description and login link", () => {
    const html = render("?mode=reset", {
      ResetTitle: "Choose a new password",
      Description: "Use the code we emailed you.",
      LoginPageUrl: '<link linktype="internal" url="/sign-in" />',
    });
    expect(html).toContain("Choose a new password");
    expect(html).toContain("Use the code we emailed you.");
    expect(html).toContain('href="/sign-in"');
  });

  it("drops an off-site login link", () => {
    const html = render("", { LoginPageUrl: "javascript:alert(1)" });
    expect(html).not.toContain("javascript:");
    expect(html).toContain('href="/login"');
  });

  it("disables the form while the reset action is loading", () => {
    shopper.actions.resetPassword.isLoading = true;
    const html = render("?mode=reset");
    expect(html).toContain("Resetting…");
    expect(html).toMatch(/<button[^>]*\sdisabled=""/);
  });

  it.each([{ isEditing: true }, { isPreview: true }, { isDesignLibrary: true }])(
    "disables recovery in %o mode",
    (mode) => {
      for (const search of ["?mode=username", "?mode=password", "?mode=reset"]) {
        const html = render(search, {}, mode);
        expect(html).toContain(RECOVERY_MESSAGES.blocked);
        expect(html).toMatch(/<button[^>]*\sdisabled=""/);
      }
      expect(shopper.retrieveUsername).not.toHaveBeenCalled();
      expect(shopper.requestPasswordReset).not.toHaveBeenCalled();
      expect(shopper.resetPassword).not.toHaveBeenCalled();
    },
  );
});
