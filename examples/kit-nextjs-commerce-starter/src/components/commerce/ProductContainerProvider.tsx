"use client";

import type { ReactNode } from "react";
import { ProductProvider } from "@sitecore-content-sdk/nextjs/commerce";
import { useRoutePath } from "@/contexts/RoutePathContext";
import { useStarterProduct } from "@/hooks/useStarterProduct";
import { toCommerceProduct } from "@/lib/commerce/products/mapper";
import { resolveProductId, type ProductReference } from "@/lib/commerce/products/reference";
import { validateSpecValue } from "@/lib/commerce/products/specs";
import type {
  CommerceProduct,
  CommerceProductXp,
} from "@/lib/commerce/products/types";

const ProductContainerStatus = ({
  productId,
  useRouteWildcard,
  hasWildcardParam,
  isAuthoring,
  children,
}: {
  productId?: string;
  useRouteWildcard: boolean;
  hasWildcardParam: boolean;
  isAuthoring: boolean;
  children: ReactNode;
}) => {
  const productData = useStarterProduct();

  if (!productId) {
    if (!isAuthoring) return null;

    const message = useRouteWildcard
      ? "Editors can set the Product ID parameter to preview this page using specific product data."
      : hasWildcardParam
        ? "Set the Product ID parameter to display a product in this container."
        : "Configure the Product Container by enabling Use Route Wildcard or selecting a Product ID.";

    return (
      <>
        <div className="rounded border border-dashed border-amber-500 p-3 text-sm text-amber-700">
          {message}
        </div>
        {children}
      </>
    );
  }

  if (productData?.isNotFound) {
    if (!isAuthoring) return null;
    return (
      <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="status">
        Product {productId} was not found.
      </div>
    );
  }

  if (productData?.isError) {
    if (!isAuthoring) return null;
    return (
      <div className="space-y-2 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
        <p>{productData.error?.message ?? "Unable to load product data."}</p>
        <button
          type="button"
          onClick={() => void productData.refetch()}
          className="font-semibold underline"
        >
          Retry
        </button>
      </div>
    );
  }

  return <>{children}</>;
};

export const ProductContainerProvider = ({
  useRouteWildcard,
  selectedProduct,
  hasWildcardParam,
  isAuthoring,
  children,
}: {
  useRouteWildcard: boolean;
  selectedProduct?: ProductReference;
  hasWildcardParam: boolean;
  isAuthoring: boolean;
  children: ReactNode;
}) => {
  const routePath = useRoutePath();
  const productId = resolveProductId({
    useRouteWildcard,
    routePath,
    selectedProduct,
    isAuthoring,
  });

  return (
    <ProductProvider<CommerceProduct, CommerceProductXp>
      productId={productId}
      select={toCommerceProduct}
      validateSpec={validateSpecValue}
    >
      <ProductContainerStatus
        productId={productId}
        useRouteWildcard={useRouteWildcard}
        hasWildcardParam={hasWildcardParam}
        isAuthoring={isAuthoring}
      >
        {children}
      </ProductContainerStatus>
    </ProductProvider>
  );
};
