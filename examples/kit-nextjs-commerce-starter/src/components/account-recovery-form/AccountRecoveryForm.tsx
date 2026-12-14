'use client';

import type React from "react";
import { Suspense, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useShopper } from "@sitecore-content-sdk/nextjs/commerce";
import { isAccountActionBlocked } from "@/lib/commerce/account/login";
import {
  LOGIN_HREF_DEFAULT,
  RECOVERY_FORM_DEFAULTS,
  RECOVERY_MESSAGES,
  RECOVERY_MODES,
  RECOVERY_MODE_QUERY_KEY,
  SITE_LINK_BASE_ORIGIN,
  buildRecoveryModeQueryHref,
  readRecoveryParam,
  resolveRecoveryMode,
  resolveResetUrl,
  submitPasswordReset,
  submitPasswordResetRequest,
  submitUsernameRecovery,
  toSiteRelativeHref,
  type RecoveryMode,
  type RecoveryOutcome,
} from "@/lib/commerce/account/recovery";
import type { AccountRecoveryFormProps } from "./account-recovery-form.props";

const inputClassName =
  "w-full rounded-md border px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60";
const buttonClassName =
  "inline-flex min-h-11 w-full items-center justify-center rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60";

type Params = AccountRecoveryFormProps["params"];

const TITLE_PARAM: Record<RecoveryMode, "Username Title" | "Password Title" | "Reset Title"> = {
  username: "Username Title",
  password: "Password Title",
  reset: "Reset Title",
};

type FeedbackState = { kind: "error" | "success"; message: string } | null;

const toFeedback = (outcome: RecoveryOutcome): FeedbackState | undefined => {
  if (outcome.status === "duplicate") return undefined;
  return { kind: outcome.status === "success" ? "success" : "error", message: outcome.message };
};

type TextFieldProps = {
  id: string;
  name: string;
  label: string;
  type?: "text" | "email" | "password";
  autoComplete: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  required?: boolean;
  hint?: string;
};

const TextField: React.FC<TextFieldProps> = ({
  id,
  name,
  label,
  type = "text",
  autoComplete,
  value,
  onChange,
  disabled,
  required = false,
  hint,
}) => (
  <div className="space-y-1">
    <label htmlFor={id} className="block text-sm font-medium">
      {label}
    </label>
    <input
      id={id}
      name={name}
      type={type}
      autoComplete={autoComplete}
      autoCapitalize="none"
      spellCheck={false}
      required={required}
      className={inputClassName}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
      aria-describedby={hint ? `${id}-hint` : undefined}
    />
    {hint ? (
      <p id={`${id}-hint`} className="text-muted-foreground text-xs">
        {hint}
      </p>
    ) : null}
  </div>
);

type RecoveryFormShellProps = {
  formId: string;
  mode: RecoveryMode;
  feedback: FeedbackState;
  isBusy: boolean;
  isDisabled: boolean;
  onSubmit: () => void;
  children: React.ReactNode;
};

const RecoveryFormShell: React.FC<RecoveryFormShellProps> = ({
  formId,
  mode,
  feedback,
  isBusy,
  isDisabled,
  onSubmit,
  children,
}) => {
  const feedbackId = `${formId}-feedback`;
  return (
    <form
      className="mt-6 space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      noValidate
      aria-describedby={feedback ? feedbackId : undefined}
    >
      {children}

      {feedback ? (
        <p
          id={feedbackId}
          role={feedback.kind === "error" ? "alert" : "status"}
          className={feedback.kind === "error" ? "text-sm text-red-700" : "text-sm text-green-800"}
        >
          {feedback.message}
        </p>
      ) : null}

      <button type="submit" className={buttonClassName} disabled={isDisabled || isBusy} aria-busy={isBusy}>
        {isBusy ? RECOVERY_FORM_DEFAULTS.busyLabels[mode] : RECOVERY_FORM_DEFAULTS.submitLabels[mode]}
      </button>
    </form>
  );
};

type ModeFormProps = { isBlocked: boolean };

const UsernameRecoveryForm: React.FC<ModeFormProps> = ({ isBlocked }) => {
  const { retrieveUsername, actions } = useShopper();
  const formId = useId();
  const lockRef = useRef(false);
  const [email, setEmail] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isBusy = isSubmitting || Boolean(actions?.retrieveUsername?.isLoading);

  const handleSubmit = async () => {
    if (lockRef.current) return;
    setFeedback(null);
    setIsSubmitting(true);
    const outcome = await submitUsernameRecovery({ email }, { retrieveUsername, isBlocked, lock: lockRef });
    setIsSubmitting(false);
    const next = toFeedback(outcome);
    if (next !== undefined) setFeedback(next);
  };

  return (
    <RecoveryFormShell
      formId={formId}
      mode="username"
      feedback={feedback}
      isBusy={isBusy}
      isDisabled={isBlocked}
      onSubmit={() => void handleSubmit()}
    >
      <TextField
        id={`${formId}-email`}
        name="email"
        label="Email address"
        type="email"
        autoComplete="email"
        value={email}
        onChange={setEmail}
        disabled={isBlocked || isBusy}
        required
      />
    </RecoveryFormShell>
  );
};

type PasswordResetRequestFormProps = ModeFormProps & {
  configuredResetUrl?: string;
  resetModeHref: string;
};

const PasswordResetRequestForm: React.FC<PasswordResetRequestFormProps> = ({
  isBlocked,
  configuredResetUrl,
  resetModeHref,
}) => {
  const { requestPasswordReset, actions } = useShopper();
  const formId = useId();
  const lockRef = useRef(false);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isBusy = isSubmitting || Boolean(actions?.requestPasswordReset?.isLoading);

  const isMisconfigured =
    resolveResetUrl({ configured: configuredResetUrl, origin: SITE_LINK_BASE_ORIGIN }).status !== "ok";

  const handleSubmit = async () => {
    if (lockRef.current) return;
    setFeedback(null);
    setIsSubmitting(true);
    const outcome = await submitPasswordResetRequest(
      { username, email },
      {
        requestPasswordReset,
        isBlocked,
        lock: lockRef,
        resetUrl: resolveResetUrl({
          configured: configuredResetUrl,
          origin: window.location.origin,
          currentPath: window.location.pathname,
        }),
      },
    );
    setIsSubmitting(false);
    const next = toFeedback(outcome);
    if (next !== undefined) setFeedback(next);
  };

  return (
    <>
      {isMisconfigured ? (
        <p role="alert" className="mt-4 rounded-md border border-red-300 p-3 text-sm text-red-700">
          {RECOVERY_MESSAGES.resetUrlMisconfigured}
        </p>
      ) : null}
      <RecoveryFormShell
        formId={formId}
        mode="password"
        feedback={feedback}
        isBusy={isBusy}
        isDisabled={isBlocked || isMisconfigured}
        onSubmit={() => void handleSubmit()}
      >
        <TextField
          id={`${formId}-username`}
          name="username"
          label="Username"
          autoComplete="username"
          value={username}
          onChange={setUsername}
          disabled={isBlocked || isMisconfigured || isBusy}
        />
        <TextField
          id={`${formId}-email`}
          name="email"
          label="Email address"
          type="email"
          autoComplete="email"
          value={email}
          onChange={setEmail}
          disabled={isBlocked || isMisconfigured || isBusy}
          hint="Enter your username, email address, or both."
        />
      </RecoveryFormShell>
      {feedback?.kind === "success" ? (
        <Link href={resetModeHref} className="mt-4 inline-block text-sm font-medium underline">
          {RECOVERY_FORM_DEFAULTS.links.enterCode}
        </Link>
      ) : null}
    </>
  );
};

type PasswordResetFormProps = ModeFormProps & { loginHref: string };

const PasswordResetForm: React.FC<PasswordResetFormProps> = ({ isBlocked, loginHref }) => {
  const { resetPassword, actions } = useShopper();
  const router = useRouter();
  const formId = useId();
  const lockRef = useRef(false);
  const [username, setUsername] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const isBusy = isSubmitting || isRedirecting || Boolean(actions?.resetPassword?.isLoading);

  const handleSubmit = async () => {
    if (lockRef.current) return;
    setFeedback(null);
    setIsSubmitting(true);
    const outcome = await submitPasswordReset(
      { username, verificationCode, newPassword, confirmPassword },
      {
        resetPassword,
        isBlocked,
        lock: lockRef,
        clearSecrets: () => {
          setVerificationCode("");
          setNewPassword("");
          setConfirmPassword("");
        },
      },
    );
    setIsSubmitting(false);
    const next = toFeedback(outcome);
    if (next !== undefined) setFeedback(next);
    if (outcome.status === "success") {
      setIsRedirecting(true);
      router.replace(loginHref);
    }
  };

  const isFieldDisabled = isBlocked || isBusy;

  return (
    <RecoveryFormShell
      formId={formId}
      mode="reset"
      feedback={feedback}
      isBusy={isBusy}
      isDisabled={isBlocked}
      onSubmit={() => void handleSubmit()}
    >
      <TextField
        id={`${formId}-username`}
        name="username"
        label="Username"
        autoComplete="username"
        value={username}
        onChange={setUsername}
        disabled={isFieldDisabled}
        required
      />
      <TextField
        id={`${formId}-code`}
        name="verificationCode"
        label="Verification code"
        autoComplete="one-time-code"
        value={verificationCode}
        onChange={setVerificationCode}
        disabled={isFieldDisabled}
        required
        hint="Copy the code from the password reset email."
      />
      <TextField
        id={`${formId}-new-password`}
        name="newPassword"
        label="New password"
        type="password"
        autoComplete="new-password"
        value={newPassword}
        onChange={setNewPassword}
        disabled={isFieldDisabled}
        required
      />
      <TextField
        id={`${formId}-confirm-password`}
        name="confirmPassword"
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        value={confirmPassword}
        onChange={setConfirmPassword}
        disabled={isFieldDisabled}
        required
      />
    </RecoveryFormShell>
  );
};

type RecoveryContentProps = { params: Params; isBlocked: boolean };

const AccountRecoveryContent: React.FC<RecoveryContentProps> = ({ params, isBlocked }) => {
  const searchParams = useSearchParams();
  // Pages editor and preview URLs carry their own `mode` (e.g. `mode=edit`), so only the authored
  // default applies there.
  const resolution = resolveRecoveryMode(
    isBlocked ? undefined : searchParams?.get(RECOVERY_MODE_QUERY_KEY),
    readRecoveryParam(params, "Default Mode"),
  );
  const description = readRecoveryParam(params, "Description");
  const loginHref = toSiteRelativeHref(readRecoveryParam(params, "Login Page Url")) ?? LOGIN_HREF_DEFAULT;
  const modeHref = buildRecoveryModeQueryHref;

  if (resolution.kind === "unknown") {
    return (
      <>
        <h1 className="text-2xl font-semibold">{RECOVERY_FORM_DEFAULTS.unknownTitle}</h1>
        <p role="alert" className="mt-4 rounded-md border border-red-300 p-3 text-sm text-red-700">
          {RECOVERY_MESSAGES.unknownMode}
        </p>
        <ul className="mt-6 flex flex-col gap-2 text-sm">
          {RECOVERY_MODES.map((mode) => (
            <li key={mode}>
              <Link href={modeHref(mode)} className="underline">
                {RECOVERY_FORM_DEFAULTS.links[mode]}
              </Link>
            </li>
          ))}
        </ul>
      </>
    );
  }

  const { mode } = resolution;
  const title = readRecoveryParam(params, TITLE_PARAM[mode]) ?? RECOVERY_FORM_DEFAULTS.titles[mode];

  const secondaryLinks: Array<{ href: string; label: string }> =
    mode === "username"
      ? [{ href: modeHref("password"), label: RECOVERY_FORM_DEFAULTS.links.password }]
      : mode === "password"
        ? [
            { href: modeHref("reset"), label: RECOVERY_FORM_DEFAULTS.links.reset },
            { href: modeHref("username"), label: RECOVERY_FORM_DEFAULTS.links.username },
          ]
        : [{ href: modeHref("password"), label: RECOVERY_FORM_DEFAULTS.links.requestNewCode }];

  return (
    <>
      <h1 className="text-2xl font-semibold">{title}</h1>
      {description ? <p className="text-muted-foreground mt-2 text-sm">{description}</p> : null}

      {isBlocked ? (
        <p className="text-muted-foreground mt-4 rounded-md border border-dashed p-3 text-xs">
          {RECOVERY_MESSAGES.blocked}
        </p>
      ) : null}

      {/* keyed by mode so switching modes discards any entered values */}
      {mode === "username" ? <UsernameRecoveryForm key={mode} isBlocked={isBlocked} /> : null}
      {mode === "password" ? (
        <PasswordResetRequestForm
          key={mode}
          isBlocked={isBlocked}
          configuredResetUrl={readRecoveryParam(params, "Reset Page Url")}
          resetModeHref={modeHref("reset")}
        />
      ) : null}
      {mode === "reset" ? <PasswordResetForm key={mode} isBlocked={isBlocked} loginHref={loginHref} /> : null}

      <div className="mt-6 flex flex-col gap-2 text-sm">
        {secondaryLinks.map((link) => (
          <Link key={link.href} href={link.href} className="underline">
            {link.label}
          </Link>
        ))}
        <Link href={loginHref} className="underline">
          {RECOVERY_FORM_DEFAULTS.links.login}
        </Link>
      </div>
    </>
  );
};

const RecoveryFallback: React.FC = () => (
  <div aria-busy="true" className="min-h-64">
    <h1 className="text-2xl font-semibold">{RECOVERY_FORM_DEFAULTS.unknownTitle}</h1>
  </div>
);

export const Default: React.FC<AccountRecoveryFormProps> = ({ params, page }) => {
  const isBlocked = isAccountActionBlocked(page?.mode);

  return (
    <section
      className={`component account-recovery-form mx-auto w-full max-w-md px-4 py-10 ${params.styles ?? ""}`}
      id={params.RenderingIdentifier}
      data-component="AccountRecoveryForm"
      data-class-change
      suppressHydrationWarning
    >
      {/* the mode comes from the query string, which static pages only know on the client */}
      <Suspense fallback={<RecoveryFallback />}>
        <AccountRecoveryContent params={params} isBlocked={isBlocked} />
      </Suspense>
    </section>
  );
};
