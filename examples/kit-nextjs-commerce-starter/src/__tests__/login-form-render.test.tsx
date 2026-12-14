import { beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const shopper = vi.hoisted(() => ({
  login: vi.fn(),
  actions: { login: { status: "idle", isLoading: false, error: null } },
}));

vi.mock("@sitecore-content-sdk/nextjs/commerce", () => ({
  useShopper: () => shopper,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));

import { Default as LoginForm } from "../components/login-form/LoginForm";
import type { LoginFormProps } from "../components/login-form/login-form.props";

const render = (params: Record<string, string> = {}, mode: Record<string, boolean | undefined> = {}) =>
  renderToStaticMarkup(
    createElement(LoginForm, {
      params,
      page: { mode: { isNormal: true, ...mode } },
      rendering: { componentName: "LoginForm" },
    } as unknown as LoginFormProps),
  );

describe("LoginForm rendering", () => {
  beforeEach(() => {
    shopper.actions.login.isLoading = false;
  });

  it("renders username and password fields with defaults", () => {
    const html = render();
    expect(html).toContain('name="username"');
    expect(html).toContain('type="password"');
    expect(html).toContain(">Sign in</h1>");
    expect(html).not.toMatch(/\sdisabled=""/);
  });

  it("renders authored rendering parameters", () => {
    const html = render({
      Title: "Welcome back",
      Description: "Sign in to see your orders.",
      SubmitLabel: "Log in",
      RegisterPageUrl: '<link linktype="internal" url="/register" />',
      RecoveryPageUrl: "/account-recovery?mode=password",
    });
    expect(html).toContain("Welcome back");
    expect(html).toContain("Sign in to see your orders.");
    expect(html).toContain(">Log in</button>");
    expect(html).toContain('href="/register"');
    expect(html).toContain('href="/account-recovery?mode=password"');
  });

  it("drops off-site register and recovery links", () => {
    const html = render({
      RegisterPageUrl: "https://evil.example.com/register",
      RecoveryPageUrl: "javascript:alert(1)",
    });
    expect(html).not.toContain("evil.example.com");
    expect(html).not.toContain("javascript:");
  });

  it("disables the form while the login action is loading", () => {
    shopper.actions.login.isLoading = true;
    const html = render();
    expect(html).toContain("Signing in…");
    expect(html).toMatch(/<button[^>]*\sdisabled=""/);
  });

  it.each([{ isEditing: true }, { isPreview: true }, { isDesignLibrary: true }])(
    "disables sign-in in %o mode",
    (mode) => {
      const html = render({}, mode);
      expect(html).toContain("Sign-in is disabled while editing or previewing this page.");
      expect(html).toMatch(/<button[^>]*\sdisabled=""/);
      expect(shopper.login).not.toHaveBeenCalled();
    },
  );
});
