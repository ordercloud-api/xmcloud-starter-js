import type { ComponentProps } from "@/lib/component-props";

export type AccountRecoveryFormProps = ComponentProps & {
  params: ComponentProps["params"] & {
    Description?: string;
    /** Mode used when the URL has no `mode` query value: `username` (default), `password`, or `reset`. */
    DefaultMode?: string;
    /** General Link or path; same-origin only. Defaults to the current page with `?mode=reset`. */
    ResetPageUrl?: string;
    /** General Link or path; same-origin only. Defaults to `/login`. */
    LoginPageUrl?: string;
    UsernameTitle?: string;
    PasswordTitle?: string;
    ResetTitle?: string;
  };
};
