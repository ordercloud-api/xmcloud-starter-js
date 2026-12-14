import type { ComponentProps } from "@/lib/component-props";

export type LoginFormProps = ComponentProps & {
  params: ComponentProps["params"] & {
    Title?: string;
    Description?: string;
    SubmitLabel?: string;
    /** General Link or path; same-origin only. */
    SuccessRedirectUrl?: string;
    RegisterPageUrl?: string;
    RecoveryPageUrl?: string;
  };
};
