# The selling form

How the SDK's selling form behaves, from the seller's first visit to the
last price deleted. It is one page, not a wizard: the three-step wizard
(Item Details → Paywall → Pricing) and its step indicator were removed in
October 2026.

- **Component:** `packages/web-containers/src/components/profile/monetization/paywall-detail.tsx`
- **Pricing:** `price-management.tsx`
- **Hosts:** `item-monetization.tsx` (an item's own page) and `paywall-config.tsx` (Account › Monetization, after the item search or "+")

## What decides what is shown

| State | What the seller sees |
|---|---|
| Stripe not ready, viewer is the owner | (`ItemMonetization` only) the heading, "To sell this {type}, connect your organization's Stripe account first…", the Stripe card |
| Stripe not ready, anyone else | "Stripe isn't connected for this organization yet. Ask your organization's owner to connect it." (Account › Monetization: "Connect Stripe first to configure paywalls.") |
| Custom item, not created yet | Item Details: Item Type, Item Name (with live slug previews), Description, Product URL (optional), Create Item |
| Item exists | Heading and intro, Pricing, the Sell Access group (switch, Checkout Link, Advanced Settings) |

`ItemMonetization` keys `PaywallDetail` on `type:id`, so a new item starts
from a fresh form.

## Rules

1. **Price first.** `PriceManagement` gets `onBeforeCreate={ensureSelling}`:
   if the paywall is off or not created, it is saved with
   `is_enabled: true` before the price is posted, because the billing API
   refuses prices on a disabled paywall. The form says so beforehand
   ("Adding this price turns Sell Access on.").
2. **The switch is locked without a price.** `sellingLocked = !isEnabled && !hasActivePrice`;
   the lock icon and the accessible name read "Add a price to start selling."
3. **The switch saves itself.** On failure it flips back and toasts
   "Failed to save paywall configuration".
4. **Last price deleted → selling off.** `onLastPriceDeleted` saves
   `is_enabled: false` and toasts "Sell Access was turned off because
   there's no price left. Add a price to sell again." Until a read of the
   config says selling is off, a stale read saying it is on is ignored.
5. **Advanced Settings stay available while off,** and open by themselves
   when any of them differs from its default. They save with their own
   Save button.
6. **Defaults:** `allow_free_tier: false`, `trial_period_days: 0`,
   `grandfathering_strategy: 'require_subscription'`.
7. **Every save sends `on_successful_payment`** from
   `buildOnSuccessfulPaymentUrl` (and `item_name`).
8. **Checkout Link** = `${authURL}/buy/${unique_id}`, shown once the
   config has a `unique_id`, with "Copy Checkout Link" (toast "URL copied
   to clipboard").

## Custom items

`slugify()` turns both fields into the wire values: lowercase, trimmed,
non-word characters stripped, spaces and underscores to `-`, repeated and
edge dashes removed. "Advanced Prompt Engineering 2026" →
`advanced-prompt-engineering-2026`. The form sends the slugged type as is;
the backend stores it as `custom:<slug>` on save. Create Item posts a
dormant config (`is_enabled: false`) so prices can be added; the first
price then turns selling on.

## Related

- [paywall-config-api.md](./paywall-config-api.md) — the config endpoint and its side effects
- [prices-api.md](./prices-api.md) — the prices endpoints
- [/iblai-vibe-monetization-configure](../SKILL.md) — where the form goes in your app
