"use client";

import {
  useProduct,
  type UseProductState,
} from "@sitecore-content-sdk/nextjs/commerce";
import type {
  CommerceProduct,
  CommerceProductXp,
} from "@/lib/commerce/products/types";

type StarterProductState = UseProductState<CommerceProduct, CommerceProductXp>;

/**
 * Product state from the nearest ProductContainer, typed with the starter's `select`
 * (`toCommerceProduct`). Returns null outside a ProductContainer so renderings can show their
 * authoring fallback.
 */
export const useStarterProduct = (): StarterProductState | null =>
  useProduct<CommerceProduct, CommerceProductXp>({ optional: true });

