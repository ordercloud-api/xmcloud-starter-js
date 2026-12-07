import type { CartData } from "@sitecore-content-sdk/nextjs/commerce";
import type { LineItem } from "@sitecore-content-sdk/commerce";
import { asFiniteNumber, asNonEmptyString, asRecord } from "../normalization";
import { getProductImages, toProductHeroImage } from "../products/images";
import type {
  CommerceCart,
  CommerceCartItem,
  CommerceCartItemSpec,
} from "./types";

const toSpecs = (payload: unknown): CommerceCartItemSpec[] =>
  Array.isArray(payload)
    ? payload.flatMap((spec) => {
        const row = asRecord(spec);
        const specId = asNonEmptyString(row?.SpecID, { trim: true });
        if (!specId) return [];
        return [{
          specId,
          ...(asNonEmptyString(row?.Name, { trim: true })
            ? { name: asNonEmptyString(row?.Name, { trim: true }) }
            : {}),
          ...(asNonEmptyString(row?.OptionID, { trim: true })
            ? { optionId: asNonEmptyString(row?.OptionID, { trim: true }) }
            : {}),
          ...(asNonEmptyString(row?.Value, { trim: true }) ??
          asNonEmptyString(row?.OptionValue, { trim: true })
            ? {
                value:
                  asNonEmptyString(row?.Value, { trim: true }) ??
                  asNonEmptyString(row?.OptionValue, { trim: true }),
              }
            : {}),
        }];
      })
    : [];

export const toCommerceCart = (data: CartData): CommerceCart => {
  const order = data.order;
  if (order.Status && order.Status !== "Unsubmitted") {
    throw new Error("OrderCloud cart response was not an unsubmitted order");
  }

  const items = data.lineItems.flatMap((item: LineItem, index: number) => {
    const productId = asNonEmptyString(item.ProductID);
    if (!productId) return [];
    const product = asRecord(item.Product);
    const hero = toProductHeroImage(getProductImages(asRecord(product?.xp)));
    return [{
      id: asNonEmptyString(item.ID) || `line-${index}`,
      productId,
      name: asNonEmptyString(item.Product?.Name) || productId,
      quantity: asFiniteNumber(item.Quantity) || 1,
      unitPrice: asFiniteNumber(item.UnitPrice),
      ...hero,
      ...(toSpecs(item.Specs).length ? { specs: toSpecs(item.Specs) } : {}),
    } satisfies CommerceCartItem];
  });

  return {
    ...(asNonEmptyString(order.ID) ? { id: asNonEmptyString(order.ID) } : {}),
    status: "Unsubmitted",
    currency: asNonEmptyString(order.Currency),
    subtotal: asFiniteNumber(order.Subtotal),
    taxCost: asFiniteNumber(order.TaxCost),
    total: asFiniteNumber(order.Total),
    isCalculated: asRecord(order)?.IsCalculated === true,
    items,
  };
};
