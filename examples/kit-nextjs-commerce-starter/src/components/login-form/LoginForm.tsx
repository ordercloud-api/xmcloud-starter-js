'use client';

import type React from "react";
import { useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useShopper } from "@sitecore-content-sdk/nextjs/commerce";
import {
  LOGIN_FORM_DEFAULTS,
  LOGIN_MESSAGES,
  isAccountActionBlocked,
  parseLinkParam,
  readLoginParam,
  submitLoginForm,
  toSafeRedirectPath,
} from "@/lib/commerce/account/login";
import type { LoginFormProps } from "./login-form.props";

const inputClassName =
  "w-full rounded-md border px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60";

// Fixed origin keeps server and client output identical; authored links must be site-relative.
const LINK_BASE_ORIGIN = "https://site.invalid";

const toSafeLinkHref = (raw: string | undefined): string | undefined =>
  toSafeRedirectPath(parseLinkParam(raw), LINK_BASE_ORIGIN);

export const Default: React.FC<LoginFormProps> = ({ params, page }) => {
  const router = useRouter();
  const { login, actions } = useShopper();
  const formId = useId();
  const lockRef = useRef(false);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);

  const isBlocked = isAccountActionBlocked(page?.mode);
  const isBusy = isSubmitting || isRedirecting || Boolean(actions?.login?.isLoading);

  const title = readLoginParam(params, "Title") ?? LOGIN_FORM_DEFAULTS.title;
  const description = readLoginParam(params, "Description");
  const submitLabel = readLoginParam(params, "Submit Label") ?? LOGIN_FORM_DEFAULTS.submitLabel;
  const registerHref = toSafeLinkHref(readLoginParam(params, "Register Page Url"));
  const recoveryHref = toSafeLinkHref(readLoginParam(params, "Recovery Page Url"));

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitLoginForm(
      { username, password },
      {
        login,
        isBlocked,
        lock: lockRef,
        configuredRedirect: readLoginParam(params, "Success Redirect Url"),
        location: window.location,
        navigate: (href) => router.replace(href),
        clearPassword: () => setPassword(""),
        setError,
        setSubmitting: setIsSubmitting,
        setRedirecting: setIsRedirecting,
      },
    );
  };

  const errorId = `${formId}-error`;

  return (
    <section
      className={`component login-form mx-auto w-full max-w-md px-4 py-10 ${params.styles ?? ""}`}
      id={params.RenderingIdentifier}
      data-component="LoginForm"
      data-class-change
      suppressHydrationWarning
    >
      <h1 className="text-2xl font-semibold">{title}</h1>
      {description ? <p className="text-muted-foreground mt-2 text-sm">{description}</p> : null}

      {isBlocked ? (
        <p className="text-muted-foreground mt-4 rounded-md border border-dashed p-3 text-xs">
          {LOGIN_MESSAGES.blocked}
        </p>
      ) : null}

      <form
        className="mt-6 space-y-4"
        onSubmit={handleSubmit}
        noValidate
        aria-describedby={error ? errorId : undefined}
      >
        <div className="space-y-1">
          <label htmlFor={`${formId}-username`} className="block text-sm font-medium">
            Username
          </label>
          <input
            id={`${formId}-username`}
            name="username"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            className={inputClassName}
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            disabled={isBlocked || isBusy}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${formId}-password`} className="block text-sm font-medium">
            Password
          </label>
          <input
            id={`${formId}-password`}
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className={inputClassName}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={isBlocked || isBusy}
          />
        </div>

        {error ? (
          <p id={errorId} role="alert" className="text-sm text-red-700">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isBlocked || isBusy}
          aria-busy={isBusy}
        >
          {isBusy ? "Signing in…" : submitLabel}
        </button>
      </form>

      {registerHref || recoveryHref ? (
        <div className="mt-6 flex flex-col gap-2 text-sm">
          {recoveryHref ? (
            <Link href={recoveryHref} className="underline">
              {LOGIN_FORM_DEFAULTS.recoveryLabel}
            </Link>
          ) : null}
          {registerHref ? (
            <Link href={registerHref} className="underline">
              {LOGIN_FORM_DEFAULTS.registerLabel}
            </Link>
          ) : null}
        </div>
      ) : null}
    </section>
  );
};
