import type {
  LoginOptions,
  LoginResult,
  ShopperCredentials,
} from "@sitecore-content-sdk/commerce";

export const ACCOUNT_PROFILE_HREF_DEFAULT = "/account-profile";
export const RETURN_URL_QUERY_KEY = "returnUrl";

export const LOGIN_FORM_DEFAULTS = {
  title: "Sign in",
  submitLabel: "Sign in",
  registerLabel: "Create an account",
  recoveryLabel: "Forgot your username or password?",
} as const;

export const LOGIN_MESSAGES = {
  blocked: "Sign-in is disabled while editing or previewing this page.",
  missingCredentials: "Enter your username and password.",
  invalidCredentials: "The username or password is incorrect.",
  unavailable: "Sign-in isn't available right now. Try again later.",
  network: "We couldn't reach the sign-in service. Try again.",
  generic: "Sign-in failed. Try again.",
} as const;

export type LoginFormParamKey =
  | "Title"
  | "Description"
  | "Submit Label"
  | "Success Redirect Url"
  | "Register Page Url"
  | "Recovery Page Url";

const GUID_PATTERN =
  /^\{?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\}?$/i;
const UNSAFE_URL_CHARS = /[\\\u0000-\u001f\u007f]/;

/**
 * Reads a rendering parameter by key (case-insensitive, ignoring spaces and punctuation),
 * returning a trimmed non-empty string.
 */
export const readRenderingParam = (
  params: Record<string, unknown> | undefined,
  key: string,
): string | undefined => {
  if (!params) return undefined;
  const normalize = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  const wanted = normalize(key);
  for (const [name, value] of Object.entries(params)) {
    if (normalize(name) !== wanted || typeof value !== "string") continue;
    const trimmed = value.trim();
    if (trimmed) return trimmed;
  }
  return undefined;
};

export const readLoginParam = (
  params: Record<string, unknown> | undefined,
  key: LoginFormParamKey,
): string | undefined => readRenderingParam(params, key);

const decodeXmlAttribute = (value: string): string =>
  value
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

/**
 * Extracts an href from a link rendering parameter. Accepts a plain path/URL or the General Link
 * XML Sitecore stores in rendering parameters (`<link url="/x" querystring="a=b" />`). Item IDs
 * cannot be resolved client-side, so internal links without a `url` attribute are ignored.
 */
export const parseLinkParam = (raw: string | undefined): string | undefined => {
  const value = raw?.trim();
  if (!value || GUID_PATTERN.test(value)) return undefined;
  if (!value.startsWith("<")) return value;

  const attribute = (name: string) =>
    value.match(new RegExp(`\\s${name}="([^"]*)"`, "i"))?.[1];
  const url = attribute("url");
  if (!url?.trim()) return undefined;
  const querystring = attribute("querystring");
  const anchor = attribute("anchor");
  let href = decodeXmlAttribute(url.trim());
  if (querystring) href += `?${decodeXmlAttribute(querystring).replace(/^\?/, "")}`;
  if (anchor) href += `#${decodeXmlAttribute(anchor).replace(/^#/, "")}`;
  return href;
};

/**
 * Returns a same-origin path (`/path?query#hash`) for a redirect target, or `undefined` when the
 * target is empty, malformed, uses another scheme or origin, or is protocol-relative.
 */
export const toSafeRedirectPath = (
  raw: string | undefined,
  origin: string,
): string | undefined => {
  const value = raw?.trim();
  if (!value || UNSAFE_URL_CHARS.test(value)) return undefined;

  let base: URL;
  try {
    base = new URL(origin);
  } catch {
    return undefined;
  }

  let target: URL;
  if (URL.canParse(value)) {
    target = new URL(value);
    if (target.protocol !== "https:" && target.protocol !== "http:") return undefined;
  } else {
    if (value.startsWith("//")) return undefined;
    try {
      target = new URL(value.startsWith("/") ? value : `/${value}`, base.origin);
    } catch {
      return undefined;
    }
  }

  if (target.origin !== base.origin) return undefined;
  return `${target.pathname}${target.search}${target.hash}`;
};

const pathOnly = (path: string): string =>
  (path.split(/[?#]/)[0] ?? path).replace(/\/+$/, "").toLowerCase() || "/";

export type LoginRedirectInput = {
  /** Originating protected route, from the `returnUrl` query parameter. */
  returnUrl?: string | null;
  /** Authored `SuccessRedirectUrl` rendering parameter. */
  configuredRedirect?: string;
  /** Current origin, e.g. `window.location.origin`. */
  origin: string;
  /** Current pathname, so the login page never redirects back to itself. */
  currentPath?: string;
  accountProfileHref?: string;
};

/**
 * Picks the post-login destination: the originating protected route, then the authored success
 * redirect, then the account profile route. Every candidate must be same-origin.
 */
export const resolveLoginRedirect = ({
  returnUrl,
  configuredRedirect,
  origin,
  currentPath,
  accountProfileHref = ACCOUNT_PROFILE_HREF_DEFAULT,
}: LoginRedirectInput): string => {
  const candidates = [returnUrl ?? undefined, parseLinkParam(configuredRedirect)];
  for (const candidate of candidates) {
    const safe = toSafeRedirectPath(candidate, origin);
    if (!safe) continue;
    if (currentPath && pathOnly(safe) === pathOnly(currentPath)) continue;
    return safe;
  }
  return toSafeRedirectPath(accountProfileHref, origin) ?? ACCOUNT_PROFILE_HREF_DEFAULT;
};

type ErrorLike = { code?: unknown; status?: unknown; source?: unknown; name?: unknown };

/**
 * Maps a normalized Commerce SDK error to a UI message. Never echoes upstream text, which could
 * disclose account details.
 */
export const getLoginErrorMessage = (error: unknown): string => {
  const { code, status, source, name } = (error ?? {}) as ErrorLike;
  if (code === "editing-mode") return LOGIN_MESSAGES.blocked;
  if (code === "invalid-input") return LOGIN_MESSAGES.missingCredentials;
  if (code === "invalid_grant" || status === 401) return LOGIN_MESSAGES.invalidCredentials;
  if (status === 400 && (source === "ordercloud" || source === "proxy")) {
    return LOGIN_MESSAGES.invalidCredentials;
  }
  if (code === "unsupported-operation") {
    return LOGIN_MESSAGES.unavailable;
  }
  if (
    source === "network" ||
    name === "AbortError" ||
    (typeof status === "number" && status >= 500)
  ) {
    return LOGIN_MESSAGES.network;
  }
  return LOGIN_MESSAGES.generic;
};

export type PageModeLike = {
  isEditing?: boolean;
  isPreview?: boolean;
  isDesignLibrary?: boolean;
};

export const isAccountActionBlocked = (mode: PageModeLike | undefined): boolean =>
  Boolean(mode?.isEditing || mode?.isPreview || mode?.isDesignLibrary);

export type LoginAttempt =
  | { status: "blocked"; message: string }
  | { status: "duplicate" }
  | { status: "invalid"; message: string }
  | { status: "success"; result: LoginResult }
  | { status: "error"; message: string };

export type LoginAttemptDeps = {
  login: (credentials: ShopperCredentials, options?: LoginOptions) => Promise<LoginResult>;
  isBlocked: boolean;
  /** Shared across renders (a React ref) so double clicks and re-submits are ignored. */
  lock: { current: boolean };
};

/**
 * Runs one login attempt. Credentials are passed straight through to the SDK and never stored.
 */
export const attemptLogin = async (
  { username, password }: ShopperCredentials,
  { login, isBlocked, lock }: LoginAttemptDeps,
): Promise<LoginAttempt> => {
  if (isBlocked) return { status: "blocked", message: LOGIN_MESSAGES.blocked };
  if (lock.current) return { status: "duplicate" };

  const trimmedUsername = username.trim();
  if (!trimmedUsername || !password) {
    return { status: "invalid", message: LOGIN_MESSAGES.missingCredentials };
  }

  lock.current = true;
  try {
    const result = await login(
      { username: trimmedUsername, password },
      { mergeAnonymousCart: "merge" },
    );
    // stays locked: the form is redirecting and must not submit again
    return { status: "success", result };
  } catch (error) {
    lock.current = false;
    return { status: "error", message: getLoginErrorMessage(error) };
  }
};

export type LoginFormSubmitDeps = LoginAttemptDeps & {
  configuredRedirect?: string;
  location: Pick<Location, "origin" | "pathname" | "search">;
  navigate: (href: string) => void;
  clearPassword: () => void;
  setError: (message: string | null) => void;
  setSubmitting: (value: boolean) => void;
  setRedirecting: (value: boolean) => void;
};

/**
 * Form submit flow: runs the attempt, always clears the password, then shows an error or
 * redirects. Shopper and cart state reload inside the SDK when the identity changes.
 */
export const submitLoginForm = async (
  credentials: ShopperCredentials,
  deps: LoginFormSubmitDeps,
): Promise<LoginAttempt> => {
  if (deps.lock.current) return { status: "duplicate" };

  deps.setError(null);
  deps.setSubmitting(true);
  const attempt = await attemptLogin(credentials, deps);
  deps.clearPassword();
  deps.setSubmitting(false);

  if (attempt.status === "success") {
    const { origin, pathname, search } = deps.location;
    deps.setRedirecting(true);
    deps.navigate(
      resolveLoginRedirect({
        returnUrl: new URLSearchParams(search).get(RETURN_URL_QUERY_KEY),
        configuredRedirect: deps.configuredRedirect,
        origin,
        currentPath: pathname,
      }),
    );
  } else if (attempt.status !== "duplicate") {
    deps.setError(attempt.message);
  }
  return attempt;
};
