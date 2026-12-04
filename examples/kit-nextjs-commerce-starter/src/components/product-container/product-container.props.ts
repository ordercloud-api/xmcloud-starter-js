import type { ComponentProps } from "@/lib/component-props";

export type ProductContainerParams = {
  "Product ID"?: unknown;
  "Use Route Wildcard"?: unknown;
  [key: string]: unknown;
};

export type ProductContainerProps = ComponentProps & {
  params: ComponentProps["params"] & ProductContainerParams;
};
