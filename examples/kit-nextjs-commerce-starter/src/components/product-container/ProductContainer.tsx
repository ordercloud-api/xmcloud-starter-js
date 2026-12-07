import type React from "react";
import { AppPlaceholder } from "@sitecore-content-sdk/nextjs";
import componentMap from ".sitecore/component-map";
import type { ProductContainerProps } from "./product-container.props";
import { asBoolean } from "@/lib/commerce/products/product-list-config";
import { parseProductReference } from "@/lib/commerce/products/reference";
import { ProductContainerProvider } from "@/components/commerce/ProductContainerProvider";
const getParam = (params: Record<string, unknown>, label: string): unknown => {
  if (params[label] !== undefined) return params[label];
  const normalizedLabel = label.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return Object.entries(params).find(
    ([name]) => name.toLowerCase().replace(/[^a-z0-9]+/g, "") === normalizedLabel,
  )?.[1];
};

export function Default({
  params,
  rendering,
  page,
}: ProductContainerProps) {
  const placeholderName = `product-container-${params.DynamicPlaceholderId ?? "0"}`;
  const isAuthoring = Boolean(page.mode.isEditing || page.mode.isDesignLibrary);
  const wildcardParam = getParam(params, "Use Route Wildcard");
  const hasWildcardParam = wildcardParam !== undefined;
  const useRouteWildcard = asBoolean(wildcardParam, false);
  const selectedProduct = parseProductReference(getParam(params, "Product ID"));

  const placeholder = (
    <AppPlaceholder
      name={placeholderName}
      rendering={rendering}
      page={page}
      componentMap={componentMap}
    />
  );

  return (
    <section
      className={params.styles ?? ""}
      id={params.RenderingIdentifier}
      data-component="ProductContainer"
      data-class-change
      suppressHydrationWarning
    >
      <ProductContainerProvider
        useRouteWildcard={useRouteWildcard}
        selectedProduct={selectedProduct}
        hasWildcardParam={hasWildcardParam}
        isAuthoring={isAuthoring}
      >
        {placeholder}
      </ProductContainerProvider>
    </section>
  );
}
