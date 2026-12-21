---
name: iblai-vibe-monetization-checkout
description: The buyer's side of item monetization. Gate an item with useCheckAccessQuery (a 402 arrives as data), show the SDK's PaywallModal ("Choose your plan", Pay, then Stripe Checkout) from the page or from the web-utils monetization slice, bring the buyer back from Stripe with access (the email / platform_key / subscription_id return parameters, "You now have access to …"), and sell to signed-out visitors through the Checkout Link's /buy page or a guest checkout of your own. Use when the user mentions paywall, checkout, gate content, access check, 402, hard paywall, locked content, PaywallModal, Purchase Now, redirect to Stripe, success_url / cancel_url, the return from Stripe, guest checkout, the /buy page, public pricing, or selling one item to logged-out visitors. Journey steps 3–6 of /iblai-vibe-monetization. Needs /iblai-vibe-monetization-configure (a price) and /iblai-vibe-monetization-onboard (Stripe ready) first.
globs:
alwaysApply: false
metadata:
  kind: ui
---

# /iblai-vibe-monetization-checkout

The buyer's side: an item that sells shows a plans window instead of its
content, Pay sends the buyer to Stripe, and Stripe sends them back with
access. Everything visible here is the SDK's own `PaywallModal`; your app
decides only **when** to open it and **what happens on the way back**.

Journey steps 3–6 of `/iblai-vibe-monetization`:

| Step | What the buyer sees | Section |
|---|---|---|
| 3 | The Checkout Link's `/buy` page (signed out is fine) | [Step 6](#step-6-the-checkout-link-and-guest-buy-pages) |
| 4 | The paywall in your app | [Steps 2–4](#step-2-check-access-on-page-load) |
| 5 | Stripe Checkout | [Step 3](#step-3-show-the-paywall) |
| 6 | Back on the item, with access | [Step 5](#step-5-come-back-from-stripe) |

![The plans window over the course page: $49.99 one-time, One-time purchase, Pay, Secure checkout](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/monetization/iblai-vibe-monetization/iblai-vibe-monetization-4-paywall.png)

> **Common setup (brand, conventions, env files, verification):** see [docs/skill-setup.md](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/docs/skill-setup.md).

> **Verify the API before you call it.** Fetch the live OpenAPI schema at `{dm_url}/api/docs/schema/` (browsable at `{dm_url}/api/docs/`; `{dm_url}` = `https://api.$DOMAIN/dm`, `DOMAIN` from `iblai.env`, default `iblai.app`) and confirm the URL path, method, request body, and response shape for every endpoint you reach for. The schema is the source of truth; the URLs in this skill exist for orientation and may drift between releases. See [/iblai-vibe-monetization → references/schema-validation.md](../../monetization/iblai-vibe-monetization/references/schema-validation.md) for the exact fetch routine.

> **`{dm_url}` + DM token.** Every checkout endpoint lives under the DM
> base (`https://api.iblai.app/dm`; in TypeScript `` `${apiBase}/dm` ``).
> The signed-in flow sends `Authorization: Token <DM token>`, not the AXD
> token (that one returns `401` here). The SDK hooks attach the DM token
> for you.

> **Canonical vs composite URLs**, and why canonical buyer routes 404
> before Stripe when selling is off: [api-overview.md](../../monetization/iblai-vibe-monetization/references/api-overview.md).

## Prerequisites

- **iblai-js 4.7.0 or later** for the behaviour below (the Pay button that
  stays busy until Stripe opens, the plain-language error toasts, a refused
  checkout surfacing as an error). `pnpm up @iblai/iblai-js`. The hooks
  and `PaywallModal` themselves exist in every 4.x release.
- **Auth** (`/iblai-vibe-auth`) for the signed-in flow. The guest flow in
  Step 6 needs none.
- **The item sells**: Sell Access is on with at least one price
  (`/iblai-vibe-monetization-configure`).
- **Stripe is ready**: `is_ready_for_payments` is true
  (`/iblai-vibe-monetization-onboard`). Otherwise checkout returns
  `400 {"detail": "Platform payment system not configured"}`.
- **Test as a member**, not as the admin who created the item: the
  creator always has access, so they never see the paywall.

## Step 1: Validate the API schema

Endpoint catalogues for this skill:

- [`references/access-check.md`](./references/access-check.md): scoped
  and unscoped access checks, 200 vs 402 payloads.
- [`references/checkout-api.md`](./references/checkout-api.md):
  signed-in checkout, guest checkout by item and by price, and the
  callback the buyer returns through.
- [`references/public-pricing.md`](./references/public-pricing.md): the
  two public-pricing endpoints.
- [`references/guest-buy.md`](./references/guest-buy.md): a guest buy
  page of your own.

When this skill and the live schema disagree, the schema wins.

## Step 2: Check access on page load

Call `useCheckAccessQuery` at the top of the gated page. The hook treats
**402 Payment Required as data, not an error**, so always branch on
`data.has_access`; `if (error) return <Crash />` breaks the paywall.

```tsx
// components/gated-item.tsx
"use client";

import type { ReactNode } from "react";
import { useCheckAccessQuery } from "@iblai/iblai-js/data-layer";
import { PaywallScreen } from "./paywall-screen";

export function GatedItem({
  platformKey,
  itemType,
  itemId,
  children,
}: {
  platformKey: string;
  itemType: string;
  itemId: string;
  children: ReactNode;
}) {
  const { data, isLoading } = useCheckAccessQuery({
    platform_key: platformKey,
    item_type: itemType,
    item_id: itemId,
  });

  if (isLoading || !data) return null;
  if (!data.has_access && data.pricing) {
    return (
      <PaywallScreen
        pricing={data.pricing}
        platformKey={platformKey}
        itemType={itemType}
        itemId={itemId}
      />
    );
  }
  return <>{children}</>;
}
```

The payload is the same for 200 and 402: `has_access`, `item_type`,
`item_id`, `reason` (informational only), `requires_payment`,
`pricing_available`, `pricing: { item_name, prices[] }` and
`subscription`. Every field and every `reason` value is in
[`references/access-check.md`](./references/access-check.md). Gate on
`has_access`; hand `pricing` to the paywall.

## Step 3: Show the paywall

`PaywallModal` (from `@iblai/iblai-js/web-containers`) is the whole
plans window: header "Choose your plan", subtitle "Get access to
{item}", one card per price with its interval ("/month", "/year",
"one-time", in the reader's language), features, and Pay. Pass it the
`pricing` block as it came back; don't restyle it or build your own
price cards.

```tsx
// components/paywall-screen.tsx
"use client";

import { useState } from "react";
import { PaywallModal } from "@iblai/iblai-js/web-containers";
import type { AccessCheckResponse } from "@iblai/iblai-js/data-layer";

export function PaywallScreen({
  pricing,
  platformKey,
  itemType,
  itemId,
  hard = false,
}: {
  pricing: NonNullable<AccessCheckResponse["pricing"]>;
  platformKey: string;
  itemType: string;
  itemId: string;
  hard?: boolean;
}) {
  const [open, setOpen] = useState(true);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Purchase Now
      </button>
      <PaywallModal
        pricing={pricing}
        platformKey={platformKey}
        itemType={itemType}
        itemId={itemId}
        open={open}
        onClose={() => setOpen(false)}
        closable={!hard}
      />
    </>
  );
}
```

| Prop | Type | Notes |
|---|---|---|
| `pricing` | `{ item_name; prices }` | Straight from the access check. |
| `platformKey` | `string` | The organization that sells the item. |
| `itemId` | `string` | The item. |
| `itemType` | `string` | `mentor` (agents), `course`, `program`, … |
| `open` / `onClose` | `boolean` / `() => void` | Controlled by you. |
| `closable?` | `boolean`, default `true` | `false` is a hard paywall: no close button, Escape and outside clicks do nothing. Pair it with a page that shows nothing behind the window. |
| `buttonClassName?` | `string` | Classes for the Pay button only. |

What Pay does:

1. Calls `useCreateCheckoutMutation` with
   `success_url = cancel_url = window.location.href`
   (`POST {dm_url}/api/billing/platforms/{platform_key}/items/{item_type}/{item_id}/checkout/`,
   which returns `{ checkout_url, session_id, platform_key }`).
2. Keeps every Pay button busy ("Redirecting...") until the browser has
   left for Stripe, so a double click can't open two sessions. Coming
   back with the browser's Back button frees them again.
3. Sends the browser to `checkout_url`.
4. If checkout is refused, shows a toast and frees the buttons: "You
   already have access to this {type}." when the buyer already holds the
   item (the 400 carries `subscription_id`), otherwise "Couldn't start
   checkout. Try again." The backend's own text is never shown.

![Stripe Checkout in Sandbox for AI for Education, $49.99](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/monetization/iblai-vibe-monetization/iblai-vibe-monetization-5-stripe-checkout.png)

## Step 4: Open the paywall from anywhere (the monetization slice)

When several places can hit a paywall (a chat that gets a 402, a "Purchase
Now" button, a link to a locked item), keep one `PaywallModal` near the
root and open it through the web-utils `monetization` slice, the way the
OS and LMS do. Register the reducer once in `store/iblai-store.ts`:

```text
import { monetizationSlice } from "@iblai/iblai-js/web-utils";
// inside configureStore({ reducer: { … } }):
monetization: monetizationSlice.reducer,
```

Then mount one wrapper inside the store's `<Provider>`:

```tsx
// components/monetization-paywall.tsx
"use client";

import { useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { PaywallModal } from "@iblai/iblai-js/web-containers";
import {
  setDisplayMonetizationCheckoutModal,
  type MonetizationState,
} from "@iblai/iblai-js/web-utils";

export function MonetizationPaywall({ platformKey }: { platformKey: string }) {
  const dispatch = useDispatch();
  const {
    displayMonetizationCheckoutModal,
    accessCheckResponse,
    paywallClosable,
  } = useSelector(
    (state: { monetization: MonetizationState }) => state.monetization,
  );

  // Closing forgets the item; keep the last one so "Purchase Now" can reopen it.
  const lastResponse = useRef(accessCheckResponse);
  if (accessCheckResponse) lastResponse.current = accessCheckResponse;
  const response = accessCheckResponse ?? lastResponse.current;

  if (!displayMonetizationCheckoutModal || !response?.pricing) return null;

  return (
    <PaywallModal
      open
      onClose={() => dispatch(setDisplayMonetizationCheckoutModal(false))}
      pricing={response.pricing}
      platformKey={platformKey}
      itemId={response.item_id}
      itemType={response.item_type}
      closable={paywallClosable}
    />
  );
}
```

Open it with the access-check answer:

```text
dispatch(showMonetizationCheckoutModal({
  ...accessCheck,            // the useCheckAccessQuery data, has_access false
  paywallClosable: true,     // false for a hard paywall
  onClosePayload: undefined, // your own marker, read back when it closes
}));
```

| Action | Does |
|---|---|
| `showMonetizationCheckoutModal({...accessCheck, paywallClosable, onClosePayload})` | Opens the window for that item. |
| `setDisplayMonetizationCheckoutModal(true)` | Reopens it for the last item (the wrapper keeps it), as a "Purchase Now" button does. |
| `setDisplayMonetizationCheckoutModal(false)` | Closes it and resets the item, `paywallClosable` and `onClosePayload`, so the next paywall starts clean (iblai-js 4.7.0+). |
| `setAccessCheckResponse(r)` | Stores an item without opening. |

The starter's store does not register `monetization` yet, so
`state.monetization` is `undefined` until you add the line above.

## Step 5: Come back from Stripe

After payment, Stripe goes to the billing callback, which records the
purchase and then redirects the buyer. **Where to** was decided by the
billing API when the checkout started, not by your `success_url` alone:

- the item's `on_successful_payment` when the seller's form set one, which
  it does on every save for agents, courses and programs (the hosted
  OS/LMS page; see `/iblai-vibe-monetization-configure` Step 6);
- otherwise the checkout's `success_url` (the page Pay was clicked on).

Either way the callback adds `email`, `platform_key` and
`subscription_id` to that URL. On the page that receives them:

1. Wait for the item's access check to answer.
2. If it says `has_access`, confirm once: "You now have access to
   {item}."
3. Remove the three parameters with `history.replaceState`, so the
   buyer's email doesn't stay in the address bar or in a shared link.
4. If `email` names a different account than the one signed in, the OS
   signs the buyer out and back in as the purchaser; do the same or say
   which account bought it.

```tsx
// hooks/use-purchase-return.ts
"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";

const RETURN_PARAMS = ["email", "platform_key", "subscription_id"];

/** Confirms a purchase once the access check grants it, then tidies the URL. */
export function usePurchaseReturn(
  itemName: string | undefined,
  accessChecked: boolean,
  hasAccess: boolean,
) {
  const searchParams = useSearchParams();
  const isReturn = !!searchParams.get("subscription_id");
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current || !isReturn || !accessChecked) return;
    handled.current = true;
    if (hasAccess) {
      toast.success(
        itemName ? `You now have access to ${itemName}.` : "You now have access.",
      );
    }
    const url = new URL(window.location.href);
    RETURN_PARAMS.forEach((key) => url.searchParams.delete(key));
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }, [isReturn, accessChecked, hasAccess, itemName]);
}
```

![The course page after paying: Access Course](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/monetization/iblai-vibe-monetization/iblai-vibe-monetization-6-access.png)

Access can take a moment: the webhook may land after the redirect, and a
denied access check is cached for up to a minute. If the check still says
locked, refetch it once after a few seconds rather than reopening the
paywall straight away.

**A buy flow of your own** (not `PaywallModal`): call
`useCreateCheckoutMutation` yourself with a `success_url` on the unlocked
item or a thank-you page, never the buy page itself. Since iblai-js 4.7.0
`.unwrap()` rejects a refused checkout with `{ status, data }` (a 400
whose `data.subscription_id` means "already has access"), and a 402 is
not retried.

```ts
import { useCreateCheckoutMutation } from "@iblai/iblai-js/data-layer";

export function useBuy(platformKey: string, itemType: string, itemId: string) {
  const [createCheckout, { isLoading }] = useCreateCheckoutMutation();

  async function buy(priceId: string) {
    const result = await createCheckout({
      platform_key: platformKey,
      item_type: itemType,
      item_id: itemId,
      price_id: priceId,
      success_url: `${window.location.origin}/learn/${itemId}`,
      cancel_url: window.location.href,
    }).unwrap();
    window.location.href = result.checkout_url;
  }

  return { buy, isLoading };
}
```

## Step 6: The Checkout Link and guest buy pages

The seller's **Copy Checkout Link** gives `{authURL}/buy/{unique_id}`, a
page the auth app already hosts, so most apps need no buy page at all:

- It shows "Choose your plan", "Get access to {item}" and the prices,
  with no sign-in.
- Pay from a signed-out visitor goes to sign-in first, then the checkout
  resumes on its own.
- Pay from a signed-in buyer starts a guest checkout for their email
  (`POST {dm_url}/api/billing/prices/{price_unique_id}/checkout-guest/`),
  returning to `/buy/{id}?payment=success` (or `?payment=error`).
- A refusal is said in plain words: "You already have access to
  {item}." (on the page, with a way home), "This plan is not available
  right now." (the price or item stopped selling) or "Something went
  wrong. Please try again."

![The /buy page: Choose your plan, Get access to AI for Education, One-time purchase $49.99, Pay](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/monetization/iblai-vibe-monetization/iblai-vibe-monetization-3-checkout-link.png)

Build your own guest page only when it must live on your domain:
public pricing (`…/pricing/`, no auth), then a guest checkout
(`…/checkout-guest/`) with the visitor's email. Code and error table in
[`references/guest-buy.md`](./references/guest-buy.md).

## Step 7: Unscoped access check (embeds with no organization)

An embed that floats over arbitrary pages can use
`useCheckAccessUnscopedQuery({ item_type, item_id, platform_key })`
(`GET {dm_url}/api/billing/access-check/{item_type}/{item_id}/?platform_key=…`).
Same payload, but **a 402 lands in `error`**: this hook has no
`validateStatus` override. Prefer the scoped hook whenever the
organization is known.

## Verify

Run `/iblai-vibe-ops-test` before telling the user the work is ready, and give
every page, control and state this skill added its own checkpoint — one Playwright
test titled `<ID> · …` in `e2e/journeys/`, listed in `e2e/coverage.json`;
`pnpm e2e:coverage` must pass:

1. `pnpm build` passes with zero errors.
2. **Paywall**: as a member, a locked item shows "Choose your plan" and
   "Get access to {item}"; with `closable={false}` Escape and outside
   clicks do nothing.
3. **Pay**: stays on "Redirecting..." until Stripe opens; a buyer who
   already has access gets "You already have access to this {type}."
   (stub the 400 with `subscription_id`; never run a real checkout in
   tests).
4. **Slice**: the "Purchase Now" button reopens the window; closing it and
   opening another item's paywall starts closable again.
5. **Return**: loading the item with `?email=…&platform_key=…&subscription_id=…`
   and an access check that grants access shows "You now have access to
   {item}." once and leaves none of the three in the address bar.
6. **Checkout Link**: `/buy/{unique_id}` loads in a private window and
   lists the prices.

## Common mistakes

- **Treating a 402 as an error.** It arrives in `data` from
  `useCheckAccessQuery`.
- **Testing as the item's creator.** They always have access; use a
  member account.
- **Expecting `success_url` to decide the landing page.** For agents,
  courses and programs the form's `on_successful_payment` wins.
- **Leaving the return parameters in the URL.** The buyer's email stays
  in the address bar and in every copied link.
- **Forgetting the `monetization` reducer.** The wrapper then reads
  `undefined` and never opens.
- **Pointing `success_url` at the buy page.** A refresh re-enters the
  paywall until the access cache clears.
- **Restyling the modal or building price cards.** Use `buttonClassName`
  for the Pay button only.
- **Going straight to Stripe.js.** It skips the Connect account, the
  commission and the purchase record.

## MCP tools for further detail

```
get_component_info("PaywallModal")
get_hook_info("useCheckAccessQuery")
get_hook_info("useCheckAccessUnscopedQuery")
get_hook_info("useGetPublicPricingQuery")
get_hook_info("useCreateCheckoutMutation")
get_hook_info("useCreateGuestCheckoutMutation")
```

## Files in this skill's scope

**Frontend SDK** (`iblai/iblai-web-frontend`):

- `packages/web-containers/src/components/modals/paywall-modal.tsx`:
  `PaywallModal` (props, hard paywall, busy Pay buttons, error toasts).
- `packages/web-utils/src/features/monetization/slice.ts`: the
  `monetization` slice and its four actions.
- `packages/data-layer/src/features/monetization/custom-api-slice.ts`:
  `checkAccess` (402 as data), `checkAccessUnscoped`, `getPublicPricing`,
  `createCheckout`, `createGuestCheckout`.
- `apps/auth/components/buy-product-page.tsx` and
  `apps/auth/lib/utils/guest-checkout.ts`: the Checkout Link's `/buy`
  page and how it sorts refusals.

**Reference apps**: OS `hooks/monetization/use-monetization-check.ts`
(opens the paywall on a 402) and `providers/index.tsx` (the return);
LMS `app/_components/monetization-wrapper.tsx` (the wrapper above) and
`hooks/use-purchase-return.ts`.

**Backend** (`billing/views.py`): `ScopedItemAccessCheckView`,
`ItemAccessCheckView`, `ItemCheckoutView` (its `_resolve_success_url`
picks `on_successful_payment` over `success_url`), `ItemGuestCheckoutView`,
`ItemGuestCheckoutByPriceView`, `PublicItemPricingView`,
`ItemCheckoutCallbackView` (records the purchase, adds the three return
parameters, redirects); `billing/services/item_paywall.py`
(`ItemPaywallService.check_access`); `billing/services/payment_access.py`
(access cache: 5 minutes when granted, 1 minute when denied).

## Related skills

- `/iblai-vibe-monetization`: the journey, wiring order, reference apps.
- `/iblai-vibe-monetization-configure`: prices, the Checkout Link, where buyers land.
- `/iblai-vibe-monetization-onboard`: Stripe Connect, `is_ready_for_payments`.
- `/iblai-vibe-monetization-subscription`: the buyer's Purchases tab afterwards.
- `/iblai-vibe-monetization-app-paywall`: paywalling a whole app instead of one item.
- `/iblai-vibe-auth`: token wiring; reuse it, don't add a second auth layer.
