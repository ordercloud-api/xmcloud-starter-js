import { describe, expect, it } from "vitest";
import { toCommerceCart } from "../lib/commerce/cart/select";

describe("toCommerceCart", () => {
  it("maps SDK cart and line-item data into the starter view model", () => {
    const cart = toCommerceCart({
      order: {
        ID: "cart-1",
        Status: "Unsubmitted",
        Currency: "USD",
        Subtotal: 25,
        TaxCost: 2,
        Total: 27,
      },
      lineItems: [
        {
          ID: "line-1",
          ProductID: "SKU-1",
          Product: {
            ID: "SKU-1",
            Name: "Configured product",
            xp: {
              Images: [
                {
                  Url: "https://images.example.test/detail.jpg",
                  Thumbnailurl: "https://images.example.test/thumb.jpg",
                  Primary: true,
                },
              ],
            },
          },
          Quantity: 2,
          UnitPrice: 12.5,
          Specs: [
            {
              SpecID: "SIZE",
              OptionID: "SMALL",
              Value: "Small",
            },
          ],
        },
      ],
    });

    expect(cart).toMatchObject({
      id: "cart-1",
      currency: "USD",
      subtotal: 25,
      taxCost: 2,
      total: 27,
      items: [
        {
          id: "line-1",
          productId: "SKU-1",
          name: "Configured product",
          quantity: 2,
          unitPrice: 12.5,
          imageUrl: "https://images.example.test/detail.jpg",
          thumbnailUrl: "https://images.example.test/thumb.jpg",
          specs: [
            {
              specId: "SIZE",
              optionId: "SMALL",
              value: "Small",
            },
          ],
        },
      ],
    });
  });
});
