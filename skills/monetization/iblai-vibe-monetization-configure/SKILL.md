---
name: iblai-vibe-monetization-configure
description: Let sellers put an item on sale. ItemMonetization puts the selling form on an agent's, course's or program's own page; MonetizationTab is Account › Monetization, with the Sales Overview, an item search and custom items. The form sets prices (the first price turns Sell Access on, deleting the last turns it off), shows the Checkout Link, and holds Advanced Settings (Allow Free Tier, Trial Period, Existing Users). Use when the user mentions selling an item, monetization tab, Sell Access, item pricing, a checkout link, custom items, grandfathering / Existing Users, the Sales Overview, or where buyers land after paying. Journey steps 2, 3 and 8 of /iblai-vibe-monetization. See /iblai-vibe-monetization-onboard for the Stripe prerequisite, /iblai-vibe-monetization-checkout for what buyers see, /iblai-vibe-account for the host page, /iblai-vibe-rbac for can_sell_items.
globs:
alwaysApply: false
metadata:
  kind: ui
---

# /iblai-vibe-monetization-configure

Let the people who sell put an item on sale. The SDK ships the whole
selling form. Your app decides where it appears:

- **On the item's own page** with `ItemMonetization`. This is how the OS
  sells an agent (Edit Agent › Policies › Billing › Monetization) and the
  LMS sells a course or a program. Until Stripe is connected, the same
  component gives the owner the Stripe setup in place.
- **In Account › Monetization** with `MonetizationTab`, rendered by the
  SDK's `Account`. It has the Stripe card, the Sales Overview for admins,
  an item search that opens the same form for anything in the
  organization, the "+" for a custom item, and the list of configured
  items.

Steps 2, 3 and 8 of the journey in `/iblai-vibe-monetization`.

> **Common setup (brand, conventions, env files, verification):** see [docs/skill-setup.md](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/docs/skill-setup.md).

> **Verify the API before you call it.** Fetch the live OpenAPI schema at `{dm_url}/api/docs/schema/` (browsable at `{dm_url}/api/docs/`; `{dm_url}` = `https://api.$DOMAIN/dm`, `DOMAIN` from `iblai.env`, default `iblai.app`) and confirm the URL path, method, request body, and response shape for every endpoint you reach for. The schema is the source of truth; the URLs in this skill exist for orientation and may drift between releases. See [/iblai-vibe-monetization → references/schema-validation.md](../../monetization/iblai-vibe-monetization/references/schema-validation.md) for the exact fetch routine.

![The price form on a course's Monetization view: Price (USD) 49.99, Billing One-time, Name One-time purchase, More Options, "Adding this price turns Sell Access on.", Add Price](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/monetization/iblai-vibe-monetization-configure/iblai-vibe-monetization-configure-1-price-form.png)

## Prerequisites

- Auth is wired (`/iblai-vibe-auth`), and the Account surface exists
  (`/iblai-vibe-account`; vibe-starter's `components/admin/account-panel.tsx`).
- **iblai-js 4.7.0 or later** (`pnpm up @iblai/iblai-js`; vibe-starter pins
  `^4.3.0`). Older releases have no Sales Overview, no Stripe setup in
  place and no `isStripeConnectReturn`.
- The organization has `enable_monetization`. An ibl.ai operator sets it;
  there is no switch in the app.
- The seller is an admin of the organization or holds
  `/platforms/<org>/#can_sell_items` (`/iblai-vibe-rbac`). vibe-starter is
  single-organization with RBAC off, so there it means admins.
- Stripe is connected (`is_ready_for_payments`). If not, `ItemMonetization`
  shows the owner the Stripe card, and `MonetizationTab` shows "Connect
  Stripe first to configure paywalls." See `/iblai-vibe-monetization-onboard`.

## What you get

| Section | What the seller sees |
|---|---|
| Heading | "Sell Access to this {Type}" and one sentence: set a price, then send customers the checkout link |
| Pricing | The prices, each with edit and delete. **Add Price** opens Price (USD), Billing (One-time, Monthly, Yearly), Name, and under More Options a description and features. The first price's form says "Adding this price turns Sell Access on." |
| Sell Access | The switch. Locked, with a lock icon and "Add a price to start selling.", while there is no price |
| Checkout Link | `<auth>/buy/<paywall id>` and **Copy Checkout Link**. "Send this link to your customers…" while selling, "Turn Sell Access on before sharing it." while not |
| Advanced Settings | Closed unless changed: Allow Free Tier, Trial Period (Days), Existing Users (Require Subscription or Free Forever), Save |
| Account › Monetization only | The Stripe card (owner), the Sales Overview (admins), **Configure item for sale** (search agents, courses and programs; "+" for a custom item), Configured Items (All / Active / Disabled) |

![Advanced Settings open on a course on sale: Allow Free Tier off, Trial Period 0, Existing Users Free Forever, Save](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/monetization/iblai-vibe-monetization-configure/iblai-vibe-monetization-configure-2-advanced.png)

## Step 1: Validate the API schema

Every endpoint lives under `{dm_url}` and takes `Authorization: Token <DM
token>` (the DM token, not the AXD token, which gets `401`). The SDK's
hooks wrap them; know the shapes:

| Capability | Canonical (recommended) | Composite (legacy) |
|---|---|---|
| Paywall config | `GET / PUT / DELETE {dm_url}/api/billing/items/{item_unique_id}/paywall/` | `GET / POST / PUT / DELETE {dm_url}/api/billing/platforms/{platform_key}/items/{item_type}/{item_id}/paywall/` |
| Prices list / create | `GET / POST {dm_url}/api/billing/items/{item_unique_id}/paywall/prices/` | `GET / POST {dm_url}/api/billing/platforms/{platform_key}/items/{item_type}/{item_id}/paywall/prices/` |
| Price detail | `GET / PUT / DELETE {dm_url}/api/billing/items/prices/{price_unique_id}/` | `GET / PUT / DELETE {dm_url}/api/billing/platforms/{platform_key}/items/{item_type}/{item_id}/paywall/prices/{price_id}/` |

- **Create first with the composite URL.** `item_unique_id` exists only
  after the config does. `PUT` on a never-configured item creates it.
- **An unconfigured item still answers `200`,** with empty fields and no
  `unique_id`. Keep the form's defaults.
- **Prices need an enabled paywall.** `POST …/prices/` answers `400`
  "Paywall must be enabled before creating prices" while `is_enabled` is
  false, which is why the first price turns selling on.
- **The canonical price route finds only active prices on enabled
  paywalls.** Use the composite form to read an inactive one.

All of them require `IsPlatformAdmin` (or `#can_sell_items`). Bodies and
enums: [`references/paywall-config-api.md`](./references/paywall-config-api.md),
[`references/prices-api.md`](./references/prices-api.md); the form's
behaviour: [`references/selling-form.md`](./references/selling-form.md).

## Step 2: Add Account › Monetization

In vibe-starter, the admin pages are thin wrappers over `AccountPanel`. Add
one for Monetization:

```tsx
// app/(app)/admin/monetization/page.tsx
"use client";

import { AccountPanel } from "@/components/admin/account-panel";

/** Stripe, the Sales Overview, and every item for sale (see /iblai-vibe-monetization-configure). */
export default function AdminMonetizationPage() {
  return <AccountPanel tab="monetization" />;
}
```

Then link it from Admin mode, only while the organization can sell. In
`app/(app)/layout.tsx`, add `{ key: 'monetization', href:
'/admin/monetization', segment: 'admin' }` to `ADMIN_LINKS` and drop it
when the flag is off:

```text
const adminLinks = ADMIN_LINKS.filter(
  (l) => l.key !== 'monetization' || currentTenant?.enable_monetization,
);
const source = liveAdmin ? [...MEMBER_LINKS, ...adminLinks] : MEMBER_LINKS;
```

Add `"monetization"` to the `Nav` messages: "Monetization", "Monetización",
"Monétisation", "变现" (the SDK's own words for the tab).

`Account` passes `isAdmin` to `MonetizationTab`, which shows admins the
**Sales Overview**: Total Revenue, Total Sales, Active Paywalls and Total
Subscribers, all time, from the same queries Analytics › Monetization
makes. A figure that can't load shows "—", never a made-up zero. A host
that renders `MonetizationTab` on its own passes `platformKey`, `authURL`
and `isAdmin` itself.

`authURL` must be the real auth host (`config.authUrl()`). The form builds
the Checkout Link from it and derives the default post-payment page from
its domain (Step 6).

## Step 3: Sell from the item's own page

Put `ItemMonetization` where the item is edited. It needs no wrapper:
loading, the Stripe card for the owner, "ask the owner" for others, and
the selling form are all inside.

```tsx
// components/item-monetization-section.tsx
"use client";

import { ItemMonetization } from "@iblai/iblai-js/web-containers";
import config from "@/lib/iblai/config";
import { readTenants, resolveAppTenant } from "@/lib/iblai/tenant";

/** The selling form for one item. Render it only for people who may sell. */
export function ItemMonetizationSection({
  itemType,
  itemId,
  itemName,
}: {
  itemType: "agent" | "course" | "program";
  itemId: string;
  itemName?: string;
}) {
  const tenantKey = resolveAppTenant();
  const org = readTenants().find((t) => t.key === tenantKey);
  if (!org?.enable_monetization || !org.is_admin) return null;

  return (
    <ItemMonetization
      platformKey={tenantKey}
      authURL={config.authUrl()}
      itemType={itemType}
      itemId={itemId}
      itemName={itemName}
    />
  );
}
```

`itemType` takes `agent` (sent to the API as `mentor`), `course`,
`program`, or any other string as a custom type. The component remounts
per item, so switching items never carries one item's form into the next.

**For an agent,** don't render it yourself: pass `monetization` to the
agent settings and the SDK adds the section.

| Component | Prop | Where it shows |
|---|---|---|
| `AgentSpendCapsTab` | `monetization={{ authURL, itemName }}` | Billing › Monetization, after Costs and Limits (the OS) |
| `AgentSettingsTab` | `monetization={{ authURL }}` | Settings › Monetization |

Pass the prop only to people who may sell. Both tabs open on Monetization
by themselves when the seller comes back from Stripe.

**If your page keeps the form behind its own tab,** open that tab on the
way back from Stripe (`/iblai-vibe-monetization-onboard` Step 4):

```tsx
// in the page that owns the tabs
import { useEffect } from "react";
import { isStripeConnectReturn } from "@iblai/iblai-js/web-containers";

useEffect(() => {
  if (canSell && isStripeConnectReturn()) setActiveTab("monetization");
}, [canSell]);
```

`ItemMonetization` removes the `stripe_return` marker once it has shown
the result, so a reload neither repeats the toast nor reopens the tab.

## Step 4: How the form behaves

You build none of this, but tell sellers what to expect, and don't fight
it in custom code:

1. **The first price starts selling.** The billing API accepts prices
   only on an enabled paywall, so adding a price while Sell Access is off
   turns it on first ("Selling is on").
2. **The switch saves itself.** No Save button for Sell Access.
3. **Deleting the last price stops selling**, in the same step, with
   "Sell Access was turned off because there's no price left. Add a price
   to sell again." Buyers never meet an empty plans window.
4. **Editing a price's amount or interval makes a new Stripe price.**
   Existing subscriptions keep the old one.
5. **Delete is soft.** The price stays in analytics and is deactivated in
   Stripe.
6. **Currency is US dollars** in the form. Prices made over the API in
   another currency show in their own currency everywhere ("€1,200.00/mes").

## Step 5: Existing Users and the other Advanced Settings

| Setting | What it does |
|---|---|
| Existing Users: **Require Subscription** (default) | Everyone, including people who already had access, must buy |
| Existing Users: **Free Forever** | People who had access when selling first turned on keep it free. They show as Legacy in Purchases and analytics |
| Allow Free Tier | Lets users in without paying, to the item's basic features |
| Trial Period (Days) | Days free before the first charge. Applies only with Allow Free Tier on, and only to monthly and yearly prices |

Existing Users takes effect once, when selling first turns on
(`paywall_enabled_at`). Changing it later moves nobody. That is why
Advanced Settings stay open while selling is off: save Free Forever
before adding the first price. Turning Sell Access off later cancels no
existing subscription.

## Step 6: Where buyers land after paying

The billing API sends a paying buyer to the item's
`on_successful_payment`, and to the checkout's `success_url` only when
that is empty. The form sets `on_successful_payment` on every save,
from `authURL`'s domain (`https://auth.iblai.app` → `iblai.app`):

| Item type | `on_successful_payment` |
|---|---|
| agent (`mentor`) | `https://mentorai.{ext}/platform/{org}/{agentId}` |
| `course` | `https://skillsai.{ext}/courses/{courseId}` |
| `program` | `https://skillsai.{ext}/programs/{programId}` |
| `pathway` | none |
| custom | the "Product URL (optional)" the seller typed |

So a buyer of an agent sold from your app lands in the hosted OS. To land
them in your app, sell a custom item with your page as its Product URL,
or set the URL over REST after the seller's last save (the form writes the
default back on its next save). Send the stored settings back with it:

```bash
PAYWALL="$DM/api/billing/platforms/$PLATFORM/items/mentor/$AGENT_ID/paywall/"
curl -s -H "Authorization: Token $DM_TOKEN" "$PAYWALL" \
  | jq '{is_enabled, allow_free_tier, trial_period_days, grandfathering_strategy, item_name,
         on_successful_payment: "https://app.example.com/agents/'"$AGENT_ID"'"}' \
  | curl -s -X PUT -H "Authorization: Token $DM_TOKEN" -H "Content-Type: application/json" \
      --data @- "$PAYWALL"
```

The buyer arrives with `email`, `platform_key` and `subscription_id` on
the URL; `/iblai-vibe-monetization-checkout` Step 5 handles them.

## Verify

Run `/iblai-vibe-ops-test` before telling the user the work is ready, and give
every page, control and state this skill added its own checkpoint — one Playwright
test titled `<ID> · …` in `e2e/journeys/`, listed in `e2e/coverage.json`;
`pnpm e2e:coverage` must pass. Mock `GET …/stripe/connect/status/` and the
paywall routes; never create a real Stripe account or price from a test.

1. `pnpm build` passes.
2. With `enable_monetization` off, Admin mode has no Monetization link and
   the item page shows no selling form.
3. On an item page, with Stripe ready: the heading, Pricing and a locked
   Sell Access switch. Adding a price turns Sell Access on and shows the
   Checkout Link; deleting it turns Sell Access off with the toast.
4. `/admin/monetization` as an admin: the Sales Overview's four figures (or
   "—"), Configure item for sale, Configured Items.
5. "+" → Item Type "workshop", Item Name "Test Workshop" → Create Item: the
   form opens with the slug previews `workshop` / `test-workshop`.

## Common mistakes

- **Rebuilding the form.** `ItemMonetization` and `MonetizationTab` are the
  whole surface; a hand-made version misses the price-first rule, the
  last-price rule and the Stripe return.
- **Rendering `ItemMonetization` for everyone.** Gate it on
  `enable_monetization` and the seller's rights, as the OS and LMS do;
  members would see "ask the owner".
- **An empty or wrong `authURL`.** The Checkout Link and the post-payment
  page are built from it.
- **Expecting buyers back in your app.** They go to `on_successful_payment`
  (Step 6).
- **Saving Free Forever after the first price.** It no longer applies.
- **Confusing `enable_monetization` with `show_paywall`.** The second is
  credits (`/iblai-vibe-credit`).
- **Stripping `stripe_return` or `?profileTab=monetization` in a layout.**
  The way back from Stripe relies on them.

## MCP tools for further detail

- `get_component_info("ItemMonetization")`, `get_component_info("MonetizationTab")`, `get_component_info("PlatformAccountSheet")`, `get_component_info("AgentSpendCapsTab")`
- `get_hook_info("useGetPaywallConfigQuery")`, `get_hook_info("useEnablePaywallMutation")`, `get_hook_info("useUpdatePaywallMutation")`
- `get_hook_info("useListPricesQuery")`, `get_hook_info("useCreatePriceMutation")`, `get_hook_info("useUpdatePriceMutation")`, `get_hook_info("useDeletePriceMutation")`
- `get_hook_info("useListPaywallsQuery")`, `get_hook_info("useGetRevenueQuery")`, `get_hook_info("useListSubscribersQuery")`

## Files in this skill's scope

Frontend SDK (`packages/web-containers/src/components/profile/monetization/`, read-only):

- `item-monetization.tsx` — `ItemMonetization` (Stripe setup in place, then the form)
- `index.tsx` — `MonetizationTab` (Stripe card, Sales Overview, items)
- `sales-overview.tsx`, `paywall-config.tsx`, `paywalled-items-list.tsx`, `item-search-dropdown.tsx`
- `paywall-detail.tsx` — the selling form: heading, Sell Access, Checkout Link, Advanced Settings, custom items
- `price-management.tsx` — Pricing
- `paywall-utils.ts` — `slugify`, `buildOnSuccessfulPaymentUrl`, `isStripeConnectReturn`, price formatting

Backend (`ibl-dm-billing-app/billing/views.py`): `ItemPaywallConfigView`,
`ItemPriceListView`, `ItemPriceDetailView`, and `_resolve_success_url`
(the `on_successful_payment` rule).

## Related skills

- `/iblai-vibe-monetization` — the journey, the family map, platform reference
- `/iblai-vibe-monetization-onboard` — the Stripe prerequisite and the way back from Stripe
- `/iblai-vibe-monetization-checkout` — what buyers see, and the return trip
- `/iblai-vibe-monetization-analytics` — the same figures in Analytics › Monetization
- `/iblai-vibe-account` — the Account surface that hosts the tab
- `/iblai-vibe-agent-billing` — the agent's Billing tab, which hosts the agent's Monetization section
- `/iblai-vibe-rbac` — `#can_sell_items`
- **Brand guidelines**: [BRAND.md](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/BRAND.md)
