import type React from "react";
import { AppPlaceholder } from "@sitecore-content-sdk/nextjs";
import componentMap from ".sitecore/component-map";
import type { ProductContainerProps } from "./product-container.props";

export const Default: React.FC<ProductContainerProps> = ({
  params,
  rendering,
  page,
}) => {
  const placeholderName = `product-container-${params.DynamicPlaceholderId ?? "0"}`;
  // const isAuthoring = page.mode.isEditing || page.mode.isDesignLibrary;
  console.log('params:', JSON.stringify(params, null, 2));

  return (
    <section
      className={params.styles ?? ""}
      id={params.RenderingIdentifier}
      data-component="ProductContainer"
      data-class-change
    >
      {/* <ProductContainerProvider
        source={source}
        selectedProduct={selectedProduct}
        previewProduct={previewProduct}
        isAuthoring={isAuthoring}
      > */}
        <AppPlaceholder
          name={placeholderName}
          rendering={rendering}
          page={page}
          componentMap={componentMap}
        />
      {/* </ProductContainerProvider> */}
    </section>
  );
};
