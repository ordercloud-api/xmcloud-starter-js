import "server-only";
import scConfig from "sitecore.config";
import {
  createShopperService,
  createShopperTokenVerifier,
  readBearerToken,
} from "@sitecore-content-sdk/nextjs/commerce/server";
import type { CommerceCart } from "./types";
import { toCommerceCart } from "./select";

const createRequestBoundService = (shopperToken: string) =>
  createShopperService({
    contextId: scConfig.api.edge.contextId,
    edgeUrl: scConfig.api.edge.edgeUrl,
    accessToken: shopperToken,
  });

export const getCart = async (shopperToken: string): Promise<CommerceCart> => {
  const service = createRequestBoundService(shopperToken);
  const order = await service.cart.get();
  const lineItems = order.ID
    ? await service.cart.listLineItems({ all: true })
    : { Items: [] };
  return toCommerceCart({ order, lineItems: lineItems.Items });
};

export const markCartCheckoutPending = async (
  shopperToken: string,
  input: { clientId: string; stripeSessionId: string },
): Promise<void> => {
  await createRequestBoundService(shopperToken).cart.patch({
    xp: {
      CheckoutStatus: "Pending",
      ocClientId: input.clientId,
      stripeSessionId: input.stripeSessionId,
    },
  });
};

export { readBearerToken };

export const verifyShopperToken = (token: string) =>
  createShopperTokenVerifier({
    contextId: scConfig.api.edge.contextId,
    edgeUrl: scConfig.api.edge.edgeUrl,
    allowedClientIds: (process.env.ORDERCLOUD_SHOPPER_ALLOWED_CLIENT_IDS || "")
      .split(",")
      .map((clientId) => clientId.trim())
      .filter(Boolean),
  }).verify(token);
