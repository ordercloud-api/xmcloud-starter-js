'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import CartLineRow from '@/components/commerce/CartLineRow';
import { useOrderCloud } from '@/contexts/OrderCloudContext';
import { formatMoney } from '@/lib/commerce/cart/format';
import type { CommerceCart } from '@/lib/commerce/cart/types';
import { buildProductDetailHref } from '@/lib/commerce/products/href';
import { CATALOG_LIST_HREF } from '@/lib/commerce/products/list-source';

export default function ShoppingCart() {
  const { ensureSession, cart, status, error: sessionError } = useOrderCloud();
  const [loaded, setLoaded] = useState<{
    source: typeof cart;
    seed: number;
    cart: CommerceCart | null;
    error: string | null;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [refreshSeed, setRefreshSeed] = useState(0);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [startingCheckout, setStartingCheckout] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  useEffect(() => {
    if (status !== 'authenticated') return;

    let active = true;
    void cart
      .get()
      .then((nextCart) => {
        if (active) setLoaded({ source: cart, seed: refreshSeed, cart: nextCart, error: null });
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        setLoaded({
          source: cart,
          seed: refreshSeed,
          cart: null,
          error: loadError instanceof Error ? loadError.message : 'Unable to load cart',
        });
      });

    return () => {
      active = false;
    };
  }, [cart, refreshSeed, status]);

  const isAuthenticated = status === 'authenticated';
  const loading =
    status === 'loading' ||
    (isAuthenticated && (loaded?.source !== cart || loaded.seed !== refreshSeed));
  const payload = isAuthenticated ? loaded?.cart ?? null : null;
  const error =
    status === 'error'
      ? sessionError?.message ?? 'Unable to start commerce session'
      : actionError ?? (isAuthenticated ? loaded?.error ?? null : null);

  const checkout = async () => {
    setStartingCheckout(true);
    setCheckoutError(null);

    console.log('CHECKOUT CLICKED')
  };

  const changeQuantity = async (lineItemId: string, quantity: number) => {
    if (quantity < 1) return;
    setUpdatingId(lineItemId);
    setActionError(null);
    try {
      await cart.updateItem({ lineItemId, quantity });
      setRefreshSeed((value) => value + 1);
    } catch (updateError) {
      setActionError(updateError instanceof Error ? updateError.message : 'Unable to update quantity');
    } finally {
      setUpdatingId(null);
    }
  };

  const removeItem = async (lineItemId: string) => {
    setUpdatingId(lineItemId);
    setActionError(null);
    try {
      await cart.removeItem(lineItemId);
      setRefreshSeed((value) => value + 1);
    } catch (removeError) {
      setActionError(removeError instanceof Error ? removeError.message : 'Unable to remove item');
    } finally {
      setUpdatingId(null);
    }
  };

  const itemCount = payload?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
  const isBusy = loading || startingCheckout;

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
                busy={updatingId === item.id}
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
              disabled={isBusy}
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
