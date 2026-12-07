import { asNonEmptyString } from "../normalization";

export type ProductReference = {
  id: string;
};

export const parseProductReference = (
  value: unknown,
): ProductReference | undefined => {
  const id = asNonEmptyString(value, { trim: true });
  if (!id || id.startsWith("{") || id.startsWith("[")) return undefined;
  return { id };
};

const decodeSegment = (value: string): string => {
  try {
    return decodeURIComponent(value).trim();
  } catch {
    return value.trim();
  }
};

export const isSitecoreWildcardSegment = (segment: string): boolean =>
  segment === "*" || segment === ",-w-,";

export const resolveProductId = ({
  useRouteWildcard,
  routePath,
  selectedProduct,
  isAuthoring,
}: {
  useRouteWildcard: boolean;
  routePath: readonly string[];
  selectedProduct?: ProductReference;
  isAuthoring: boolean;
}): string | undefined => {
  if (!useRouteWildcard) return selectedProduct?.id;

  const lastSegment = routePath.length
    ? decodeSegment(routePath[routePath.length - 1])
    : "";
  const hasConcreteRouteProduct = Boolean(
    lastSegment && !isSitecoreWildcardSegment(lastSegment),
  );
  if (hasConcreteRouteProduct) return lastSegment;
  return isAuthoring ? selectedProduct?.id : undefined;
};

export const serializeProductReference = (
  reference: ProductReference,
): string => reference.id;
