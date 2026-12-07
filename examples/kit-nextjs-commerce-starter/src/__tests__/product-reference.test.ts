import { describe, expect, it } from "vitest";
import {
  parseProductReference,
  resolveProductId,
  serializeProductReference,
} from "../lib/commerce/products/reference";

describe("product references", () => {
  it("round trips picker values", () => {
    const reference = { id: "SKU/123" };
    expect(parseProductReference(serializeProductReference(reference))).toEqual(
      reference,
    );
  });

  it("does not accept structured references", () => {
    expect(
      parseProductReference('{"id":"SKU-123","name":"Headphones"}'),
    ).toBeUndefined();
  });

  it("accepts plain IDs", () => {
    expect(parseProductReference("SKU-123")).toEqual({ id: "SKU-123" });
  });

  it("uses the decoded final route segment in wildcard mode", () => {
    expect(
      resolveProductId({
        useRouteWildcard: true,
        routePath: ["catalog", "SKU%2F123"],
        selectedProduct: { id: "PICKED-123" },
        isAuthoring: false,
      }),
    ).toBe("SKU/123");
  });

  it.each(["*", ",-w-,"])(
    "uses the Product ID for the Sitecore wildcard segment %s while authoring",
    (wildcardSegment) => {
      const selectedProduct = { id: "PREVIEW-123" };
      expect(
        resolveProductId({
          useRouteWildcard: true,
          routePath: ["catalog", wildcardSegment],
          selectedProduct,
          isAuthoring: true,
        }),
      ).toBe("PREVIEW-123");
      expect(
        resolveProductId({
          useRouteWildcard: true,
          routePath: ["catalog", wildcardSegment],
          selectedProduct,
          isAuthoring: false,
        }),
      ).toBeUndefined();
    },
  );

  it("uses Product ID when wildcard mode is disabled", () => {
    expect(
      resolveProductId({
        useRouteWildcard: false,
        routePath: ["catalog", "ignored"],
        selectedProduct: { id: "PICKED-123" },
        isAuthoring: false,
      }),
    ).toBe("PICKED-123");
  });

  it("does not fall back to the URL when wildcard mode is disabled and Product ID is missing", () => {
    expect(
      resolveProductId({
        useRouteWildcard: false,
        routePath: ["catalog", "URL-123"],
        isAuthoring: false,
      }),
    ).toBeUndefined();
  });
});
