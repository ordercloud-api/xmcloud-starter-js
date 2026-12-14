import type {
  PasswordResetRequestInput,
  ResetPasswordInput,
  RetrieveUsernameInput,
} from "@sitecore-content-sdk/commerce";
import { parseLinkParam, readRenderingParam, toSafeRedirectPath } from "./login";

export const RECOVERY_MODES = ["username", "password", "reset"] as const;
export type RecoveryMode = (typeof RECOVERY_MODES)[number];

export const RECOVERY_MODE_QUERY_KEY = "mode";
export const DEFAULT_RECOVERY_MODE: RecoveryMode = "username";
export const LOGIN_HREF_DEFAULT = "/login";

export type RecoveryFormParamKey =
  | "Description"
  | "Default Mode"
  | "Reset Page Url"
  | "Login Page Url"
  | "Username Title"
  | "Password Title"
  | "Reset Title";

export const readRecoveryParam = (
  params: Record<string, unknown> | undefined,
  key: RecoveryFormParamKey,
): string | undefined => readRenderingParam(params, key);

export const RECOVERY_FORM_DEFAULTS = {
  titles: {
    username: "Recover your username",
    password: "Reset your password",
    reset: "Enter your verification code",
  },
  submitLabels: {
    username: "Send my username",
    password: "Send verification code",
    reset: "Reset password",
  },
  busyLabels: {
    username: "Sending…",
    password: "Sending…",
    reset: "Resetting…",
  },
  unknownTitle: "Account recovery",
  links: {
    username: "Forgot your username?",
    password: "Forgot your password?",
    reset: "Already have a verification code?",
    requestNewCode: "Need a new verification code?",
    enterCode: "Enter your verification code",
    login: "Back to sign in",
  },
} as const;

export const RECOVERY_MESSAGES = {
  blocked: "Account recovery is disabled while editing or previewing this page.",
  unknownMode: "This account recovery link isn't valid. Choose one of the options below.",
  resetUrlMisconfigured:
    "Password reset isn't configured correctly for this site. Contact the site administrator.",
  invalidEmail: "Enter a valid email address.",
  missingIdentifier: "Enter your username or email address.",
  missingResetFields: "Enter your username, verification code, and new password.",
  passwordMismatch: "The new passwords don't match.",
  usernameSent:
    "If an account matching the supplied information exists, username recovery instructions will be sent.",
  resetRequested:
    "If an account matching the supplied information exists, we'll email a verification code. Copy the code from the email and enter it on the next step.",
  resetComplete: "Your password has been reset. Redirecting to sign in…",
  invalidCode: "The verification code or username is incorrect, or the code has expired.",
  insecurePassword: "The new password doesn't meet the password requirements.",
  unavailable: "Account recovery isn't available right now. Try again later.",
  network: "We couldn't reach the account service. Try again.",
  generic: "Something went wrong. Try again.",
} as const;

const isRecoveryMode = (value: string): value is RecoveryMode =>
  (RECOVERY_MODES as readonly string[]).includes(value);

export type RecoveryModeResolution =
  | { kind: "mode"; mode: RecoveryMode }
  | { kind: "unknown" };

/**
 * Resolves the `mode` query value against the allow-list. A missing value uses the authored
 * default mode (or `username`); any other value is reported as unknown rather than guessed.
 */
export const resolveRecoveryMode = (
  raw: string | null | undefined,
  configuredDefault?: string,
): RecoveryModeResolution => {
  const value = raw?.trim().toLowerCase();
  if (!value) {
    const fallback = configuredDefault?.trim().toLowerCase();
    return { kind: "mode", mode: fallback && isRecoveryMode(fallback) ? fallback : DEFAULT_RECOVERY_MODE };
  }
  return isRecoveryMode(value) ? { kind: "mode", mode: value } : { kind: "unknown" };
};

export const buildRecoveryModeHref = (pathname: string | null | undefined, mode: RecoveryMode) =>
  `${pathname || "/"}?${RECOVERY_MODE_QUERY_KEY}=${mode}`;

/**
 * Query-only link to another mode on the current page. Avoids the pathname, which differs between
 * the server and client render in the Pages editor (`/api/editing/render` vs. the page route).
 */
export const buildRecoveryModeQueryHref = (mode: RecoveryMode) => `?${RECOVERY_MODE_QUERY_KEY}=${mode}`;

// Fixed origin keeps server and client output identical; authored links must be site-relative.
export const SITE_LINK_BASE_ORIGIN = "https://site.invalid";

export const toSiteRelativeHref = (raw: string | undefined): string | undefined =>
  toSafeRedirectPath(parseLinkParam(raw), SITE_LINK_BASE_ORIGIN);

export type ResetUrlResolution = { status: "ok"; url: string } | { status: "invalid" };

/**
 * Builds the absolute reset page URL OrderCloud includes in the ForgottenPassword message. An
 * authored `Reset Page Url` must be same-origin; when none is authored, the current page in
 * `reset` mode is used. The verification code is never placed in this URL.
 */
export const resolveResetUrl = ({
  configured,
  origin,
  currentPath,
}: {
  configured?: string;
  origin: string;
  currentPath?: string | null;
}): ResetUrlResolution => {
  const candidate = configured
    ? parseLinkParam(configured)
    : buildRecoveryModeHref(currentPath, "reset");
  const path = toSafeRedirectPath(candidate, origin);
  if (!path) return { status: "invalid" };
  return { status: "ok", url: new URL(path, origin).toString() };
};

type ErrorLike = {
  code?: unknown;
  status?: unknown;
  source?: unknown;
  name?: unknown;
  errors?: Array<{ ErrorCode?: unknown; Data?: unknown }>;
};

const errorCodesOf = ({ code, errors }: ErrorLike): string[] =>
  [code, ...(Array.isArray(errors) ? errors.map((entry) => entry?.ErrorCode) : [])].filter(
    (value): value is string => typeof value === "string",
  );

const isUpstreamClientError = ({ source, status }: ErrorLike) =>
  (source === "ordercloud" || source === "proxy") &&
  typeof status === "number" &&
  status >= 400 &&
  status < 500 &&
  status !== 401 &&
  status !== 429;

const isTransientError = ({ source, status, name }: ErrorLike) =>
  source === "network" ||
  name === "AbortError" ||
  status === 429 ||
  (typeof status === "number" && status >= 500);

/**
 * Selected upstream 4xx responses to username/password-reset requests can reveal whether an account
 * exists, so they are reported to the shopper as the same generic success. HTTP 400 responses are
 * actionable request failures and are not masked.
 */
export const isNonDisclosingFailure = (error: unknown): boolean => {
  const details = (error ?? {}) as ErrorLike;
  return typeof details.status === "number" && details.status !== 400 && isUpstreamClientError(details);
};

type PasswordPolicyData = {
  MinimumCharacterCount?: unknown;
  UpperCaseRequired?: unknown;
  SpecialCharacterRequired?: unknown;
  NumericRequired?: unknown;
};

/**
 * Describes OrderCloud password requirements (`PasswordReset.InsecurePassword` error data).
 */
export const describePasswordPolicy = (data: unknown): string | undefined => {
  if (!data || typeof data !== "object") return undefined;
  const policy = data as PasswordPolicyData;
  const rules: string[] = [];
  if (typeof policy.MinimumCharacterCount === "number" && policy.MinimumCharacterCount > 0) {
    rules.push(`at least ${policy.MinimumCharacterCount} characters`);
  }
  if (policy.UpperCaseRequired === true) rules.push("an uppercase letter");
  if (policy.NumericRequired === true) rules.push("a number");
  if (policy.SpecialCharacterRequired === true) rules.push("a special character");
  return rules.length ? `Use ${rules.join(", ")}.` : undefined;
};

/**
 * Maps a normalized Commerce SDK error to a UI message for the given mode. Never echoes upstream
 * text, which could disclose account details.
 */
export const getRecoveryErrorMessage = (error: unknown, mode: RecoveryMode): string => {
  const details = (error ?? {}) as ErrorLike;
  const codes = errorCodesOf(details);

  if (codes.includes("editing-mode")) return RECOVERY_MESSAGES.blocked;
  if (codes.includes("invalid-input")) {
    if (mode === "username") return RECOVERY_MESSAGES.invalidEmail;
    if (mode === "password") return RECOVERY_MESSAGES.missingIdentifier;
    return RECOVERY_MESSAGES.missingResetFields;
  }
  if (codes.includes("unsupported-operation")) {
    return RECOVERY_MESSAGES.unavailable;
  }
  if (isTransientError(details)) return RECOVERY_MESSAGES.network;

  if (mode === "reset") {
    const policyIndex = (details.errors ?? []).findIndex(
      (entry) => typeof entry?.ErrorCode === "string" && /InsecurePassword/i.test(entry.ErrorCode),
    );
    if (policyIndex >= 0 || codes.some((value) => /InsecurePassword/i.test(value))) {
      const hint = describePasswordPolicy(details.errors?.[policyIndex]?.Data);
      return hint ? `${RECOVERY_MESSAGES.insecurePassword} ${hint}` : RECOVERY_MESSAGES.insecurePassword;
    }
    if (isUpstreamClientError(details)) return RECOVERY_MESSAGES.invalidCode;
  }
  return RECOVERY_MESSAGES.generic;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type RecoveryOutcome =
  | { status: "duplicate" }
  | { status: "blocked" | "invalid" | "error"; message: string }
  | { status: "success"; message: string };

type RecoveryRunDeps = {
  isBlocked: boolean;
  /** Shared across renders (a React ref) so double clicks and re-submits are ignored. */
  lock: { current: boolean };
  /** Clears verification codes and passwords from form state; called after every attempt. */
  clearSecrets?: () => void;
};

const runRecovery = async (
  deps: RecoveryRunDeps,
  mode: RecoveryMode,
  {
    validate,
    action,
    successMessage,
    discloseFailures,
    keepLockedOnSuccess = false,
  }: {
    validate: () => string | undefined;
    action: () => Promise<void>;
    successMessage: string;
    discloseFailures: boolean;
    keepLockedOnSuccess?: boolean;
  },
): Promise<RecoveryOutcome> => {
  if (deps.lock.current) return { status: "duplicate" };
  try {
    if (deps.isBlocked) return { status: "blocked", message: RECOVERY_MESSAGES.blocked };
    const invalid = validate();
    if (invalid) return { status: "invalid", message: invalid };

    deps.lock.current = true;
    try {
      await action();
      if (!keepLockedOnSuccess) deps.lock.current = false;
      return { status: "success", message: successMessage };
    } catch (error) {
      deps.lock.current = false;
      if (!discloseFailures && isNonDisclosingFailure(error)) {
        return { status: "success", message: successMessage };
      }
      return { status: "error", message: getRecoveryErrorMessage(error, mode) };
    }
  } finally {
    deps.clearSecrets?.();
  }
};

export type UsernameRecoveryDeps = RecoveryRunDeps & {
  retrieveUsername: (input: RetrieveUsernameInput) => Promise<void>;
};

/**
 * Requests a username reminder. The response never reveals whether the email matched an account.
 */
export const submitUsernameRecovery = (
  { email }: { email: string },
  deps: UsernameRecoveryDeps,
): Promise<RecoveryOutcome> => {
  const trimmedEmail = email.trim();
  return runRecovery(deps, "username", {
    validate: () => (EMAIL_PATTERN.test(trimmedEmail) ? undefined : RECOVERY_MESSAGES.invalidEmail),
    action: () => deps.retrieveUsername({ email: trimmedEmail }),
    successMessage: RECOVERY_MESSAGES.usernameSent,
    discloseFailures: false,
  });
};

export type PasswordResetRequestDeps = RecoveryRunDeps & {
  requestPasswordReset: (input: PasswordResetRequestInput) => Promise<void>;
  resetUrl: ResetUrlResolution;
};

/**
 * Starts a forgotten-password reset. OrderCloud emails the verification code through the
 * ForgottenPassword Message Sender; the response never reveals whether the account exists.
 */
export const submitPasswordResetRequest = (
  { username, email }: { username: string; email: string },
  deps: PasswordResetRequestDeps,
): Promise<RecoveryOutcome> => {
  const trimmedUsername = username.trim();
  const trimmedEmail = email.trim();
  return runRecovery(deps, "password", {
    validate: () => {
      if (deps.resetUrl.status !== "ok") return RECOVERY_MESSAGES.resetUrlMisconfigured;
      if (!trimmedUsername && !trimmedEmail) return RECOVERY_MESSAGES.missingIdentifier;
      if (trimmedEmail && !EMAIL_PATTERN.test(trimmedEmail)) return RECOVERY_MESSAGES.invalidEmail;
      return undefined;
    },
    action: () =>
      deps.requestPasswordReset({
        ...(trimmedUsername ? { username: trimmedUsername } : {}),
        ...(trimmedEmail ? { email: trimmedEmail } : {}),
        url: deps.resetUrl.status === "ok" ? deps.resetUrl.url : "",
      }),
    successMessage: RECOVERY_MESSAGES.resetRequested,
    discloseFailures: false,
  });
};

export type PasswordResetInput = {
  username: string;
  verificationCode: string;
  newPassword: string;
  confirmPassword: string;
};

export type PasswordResetDeps = RecoveryRunDeps & {
  resetPassword: (input: ResetPasswordInput) => Promise<void>;
};

/**
 * Completes a reset with the verification code the shopper copied from the email. The form stays
 * locked after success because it redirects to sign-in.
 */
export const submitPasswordReset = (
  { username, verificationCode, newPassword, confirmPassword }: PasswordResetInput,
  deps: PasswordResetDeps,
): Promise<RecoveryOutcome> => {
  const trimmedUsername = username.trim();
  const trimmedCode = verificationCode.trim();
  return runRecovery(deps, "reset", {
    validate: () => {
      if (!trimmedUsername || !trimmedCode || !newPassword) return RECOVERY_MESSAGES.missingResetFields;
      if (newPassword !== confirmPassword) return RECOVERY_MESSAGES.passwordMismatch;
      return undefined;
    },
    action: () =>
      deps.resetPassword({
        username: trimmedUsername,
        verificationCode: trimmedCode,
        newPassword,
      }),
    successMessage: RECOVERY_MESSAGES.resetComplete,
    discloseFailures: true,
    keepLockedOnSuccess: true,
  });
};
