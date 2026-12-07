'use client';

import { useState } from 'react';
import { useCart, useCommerce } from '@sitecore-content-sdk/nextjs/commerce';
import Link from 'next/link';
import CartLineRow from '@/components/commerce/CartLineRow';
import { formatMoney } from '@/lib/commerce/cart/format';
import { toCommerceCart } from '@/lib/commerce/cart/select';
import { buildProductDetailHref } from '@/lib/commerce/products/href';
import { CATALOG_LIST_HREF } from '@/lib/commerce/products/list-source';

export default function ShoppingCart() {
  const { isEditing } = useCommerce();
  const {
    cart: payload,
    itemCount,
    status,
    isLoading,
    isRefetching,
    error: cartError,
    updateLineItem,
    removeLineItem,
  } = useCart({ select: toCommerceCart });
  const [actionError, setActionError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [startingCheckout, setStartingCheckout] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const loading = isLoading || status === 'idle';
  const error =
    actionError ??
    (status === 'error'
      ? cartError?.message ?? 'Unable to load cart'
      : null);

  const checkout = async () => {
    if (isEditing) return;
    setStartingCheckout(true);
    setCheckoutError(null);

    console.log('CHECKOUT CLICKED')
  };

  const changeQuantity = async (lineItemId: string, quantity: number) => {
    if (isEditing || quantity < 1) return;
    setUpdatingId(lineItemId);
    setActionError(null);
    try {
      await updateLineItem(lineItemId, quantity);
    } catch (updateError) {
      setActionError(updateError instanceof Error ? updateError.message : 'Unable to update quantity');
    } finally {
      setUpdatingId(null);
    }
  };

  const removeItem = async (lineItemId: string) => {
    if (isEditing) return;
    setUpdatingId(lineItemId);
    setActionError(null);
    try {
      await removeLineItem(lineItemId);
    } catch (removeError) {
      setActionError(removeError instanceof Error ? removeError.message : 'Unable to remove item');
    } finally {
      setUpdatingId(null);
    }
  };

  const isBusy = loading || isRefetching || startingCheckout;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Shopping Cart</h1>
        {!loading && payload && payload.items.length > 0 && (
          <p className="text-muted-foreground mt-1 text-sm">
            {itemCount} {itemCount === 1 ? 'item' : 'items'}
          </p>
        )}
      </div>

      {loading && <p className="text-muted-foreground text-sm">Loading cart…</p>}
      {!loading && error && <p className="text-sm text-red-700">{error}</p>}

      {!loading && !error && payload && payload.items.length === 0 && (
        <div className="space-y-3 rounded-lg border px-5 py-8">
          <p className="font-medium">Your shopping cart is empty</p>
          <p className="text-muted-foreground text-sm">Add a product, then come back here to check out.</p>
          <Link href="/products" className="text-sm font-semibold underline">
            Continue shopping
          </Link>
        </div>
      )}

      {!loading && payload && payload.items.length > 0 && (
        <>
          <ul className="divide-y rounded-lg border">
            {payload.items.map((item) => (
              <CartLineRow
                key={item.id}
                item={item}
                currency={payload.currency}
                href={buildProductDetailHref(CATALOG_LIST_HREF, item.productId)}
                busy={isEditing || updatingId === item.id}
                onChangeQuantity={(lineItemId, quantity) => {
                  void changeQuantity(lineItemId, quantity);
                }}
                onRemove={(lineItemId) => {
                  void removeItem(lineItemId);
                }}
              />
            ))}
          </ul>

          <div className="ml-auto w-full max-w-sm space-y-2">
            {typeof payload.subtotal === 'number' && (
              <div className="text-muted-foreground flex justify-between text-sm">
                <span>Subtotal</span>
                <span>{formatMoney(payload.subtotal, payload.currency)}</span>
              </div>
            )}
            {typeof payload.taxCost === 'number' && payload.taxCost > 0 && (
              <div className="text-muted-foreground flex justify-between text-sm">
                <span>Tax</span>
                <span>{formatMoney(payload.taxCost, payload.currency)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-semibold">
              <span>Total</span>
              <span>{formatMoney(payload.total, payload.currency)}</span>
            </div>
            <button
              type="button"
              onClick={() => void checkout()}
              disabled={isEditing || isBusy}
              className="border-primary bg-primary text-primary-foreground hover:opacity-90 mt-4 w-full rounded-md border px-4 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
            >
              {startingCheckout ? 'Starting checkout…' : 'Checkout'}
            </button>
            <p className="text-center">
              <Link href="/products" className="text-muted-foreground text-sm underline">
                Continue shopping
              </Link>
            </p>
            {checkoutError && <p className="text-sm text-red-700">{checkoutError}</p>}
          </div>
        </>
      )}
    </div>
  );
}
