---
name: iblai-vibe-monetization
description: The family index for selling an agent, a course, a program or a custom item with ibl.ai's item monetization (Stripe Connect Express, a commission to ibl.ai). Walks the journey once with a screenshot per step. The organization's owner connects Stripe from the item's own page. A seller sets a price (the first price turns Sell Access on) and shares the Checkout Link. The buyer meets the plans window or the /buy page, pays on Stripe and comes back with access, then manages it in Profile › Purchases. The seller watches the Sales Overview. Use when the user mentions monetization, selling an agent / course / program, putting an item behind a paywall, Sell Access, a checkout link, Stripe Connect, purchases or revenue, or asks which monetization skill to use. Sub-skills /iblai-vibe-monetization-onboard, -configure, -checkout, -subscription, -analytics. Pay-to-enter for the whole app is /iblai-vibe-monetization-app-paywall; how your organization pays ibl.ai is /iblai-vibe-credit.
globs:
alwaysApply: false
metadata:
  kind: guide
---

# /iblai-vibe-monetization

How someone in your organization sells one item, and how a buyer pays for
it, inside your app. An item is an agent, a course, a program, a pathway or
a custom item. The money goes to the organization's own Stripe account
(Stripe Connect Express), and ibl.ai takes a commission. Every screen is an
SDK component backed by the ibl.ai billing API, so your app mounts the
pieces and gates them. This page walks the journey once, then lists the
sub-skill that wires each step. It builds nothing itself.

The screenshots come from the LMS, selling a course. The OS shows the same
components for an agent, under Edit Agent › Policies › Billing ›
Monetization.

This is rail C in `/iblai-vibe-pricing`. Charging for the whole app is
`/iblai-vibe-monetization-app-paywall`, and how your organization pays ibl.ai
for credits is `/iblai-vibe-credit`.

> **Common setup (brand, conventions, env files, verification):** see [docs/skill-setup.md](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/docs/skill-setup.md).
> Platform details every sub-skill assumes (DM token, URL forms, schema, flags, item types, the RTK slice, RBAC, pitfalls): [references/platform-reference.md](./references/platform-reference.md).

## Before you start

- **Needs iblai-js 4.7.0 or later.** That release brought the Stripe setup
  on an item's own page, the Sales Overview, and the checkout refusal
  messages. vibe-starter pins `^4.3.0`; run `pnpm up @iblai/iblai-js`.
- **An ibl.ai operator turns selling on** for the organization
  (`enable_monetization`). There is no switch in the app. While it is off,
  every surface below stays hidden.
- **Who does what.** Only the organization's owner (`is_owner` on the
  Stripe status) connects Stripe. Admins, and anyone holding
  `/platforms/<org>/#can_sell_items`, set prices. Only admins see the
  Sales Overview and Analytics › Monetization figures.
- **Test with a member account.** The billing API puts admins behind the
  paywall of items they did not create, but an admin already holds the
  items they made. Use Stripe's test mode and a plain member to buy.

## The journey

### 1. Connect Stripe

The seller opens the item's Monetization view: Edit Agent › Policies ›
Billing › Monetization in the OS, and the course's Administration ›
Monetization or the program's Monetization tab in the LMS. Until the
organization's Stripe account can take payments, the owner sees "Sell
Access to this Course", one sentence saying payments go to the
organization's Stripe account, and the **Stripe** card (Not Configured ›
**Configure Stripe**). Stripe's Express onboarding sends them back to the
same page with `stripe_return=1`, and a toast says "Stripe is connected.
Set a price to start selling." Anyone else is told to ask the owner.

![Sell Access to this Course before Stripe is connected: the Stripe card, Not Configured, Configure Stripe](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/monetization/iblai-vibe-monetization/iblai-vibe-monetization-1-connect-stripe.png)

Sub-skill: `/iblai-vibe-monetization-onboard`.

### 2. Set a price

The same view becomes the selling form. **Pricing** comes first: Price
(USD), Billing (One-time, Monthly, Yearly) and Name, with a description
and features under More Options. "Adding this price turns Sell Access
on." The **Sell Access** switch stays locked until a price exists.
Deleting the last price turns it off again. **Advanced Settings** hold
Allow Free Tier, Trial Period (Days) and Existing Users. Choose Existing
Users before selling starts: Free Forever lets people who already had
access keep it.

![The course on sale: a One-time purchase price of $49.99, Sell Access on, the Checkout Link, Advanced Settings](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/monetization/iblai-vibe-monetization/iblai-vibe-monetization-2-on-sale.png)

Sub-skill: `/iblai-vibe-monetization-configure`.

### 3. Share the Checkout Link

The **Checkout Link** row holds `<auth>/buy/<paywall id>` with a **Copy
Checkout Link** button. The auth app serves that page: "Choose your plan,
Get access to {item}", one card per price. A signed-out buyer signs in
first, and the checkout resumes. A buyer who already holds the item is
told so on the page.

![The /buy page: Choose your plan, Get access to AI for Education, One-time purchase $49.99, Pay](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/monetization/iblai-vibe-monetization/iblai-vibe-monetization-3-checkout-link.png)

Sub-skill: `/iblai-vibe-monetization-checkout`.

### 4. Meet the paywall in the app

Inside the app, an access check (`useCheckAccessQuery`, where a `402`
arrives as data) tells the page the buyer has no access. The LMS turns the
course's button into **Purchase Now**. The OS shows the banner "Get access
to start chatting with {agent}" with **Purchase Now**. Either opens the
plans window, `PaywallModal`.

![The plans window over the course page: $49.99 one-time, One-time purchase, Pay, Secure checkout](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/monetization/iblai-vibe-monetization/iblai-vibe-monetization-4-paywall.png)

Sub-skill: `/iblai-vibe-monetization-checkout`.

### 5. Pay on Stripe

**Pay** creates a Stripe Checkout session on the organization's connected
account (Sandbox in test mode). The Pay buttons stay disabled until the
browser leaves for Stripe. A refusal is a toast: "You already have access
to this course." or "Couldn't start checkout. Try again."

![Stripe Checkout in Sandbox for AI for Education, $49.99](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/monetization/iblai-vibe-monetization/iblai-vibe-monetization-5-stripe-checkout.png)

Sub-skill: `/iblai-vibe-monetization-checkout`.

### 6. Come back with access

Stripe returns through the billing API's checkout callback to the item's
`on_successful_payment` (or, when it is empty, the checkout's
`success_url`), adding `email`, `platform_key` and `subscription_id`. The
app strips them, re-runs the access check and says "You now have access to
{item}." The course's button reads **Access Course**.

![The course page after paying: Access Course](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/monetization/iblai-vibe-monetization/iblai-vibe-monetization-6-access.png)

Sub-skill: `/iblai-vibe-monetization-checkout` (Step 5).

### 7. Manage purchases

The buyer's Profile › **Purchases** lists what they bought, with status
filters and a detail view. Cancelling a recurring plan opens Stripe's
portal; a one-time or kept purchase cancels at once.

![Profile › Purchases: AI for Education, Course, One-time purchase — $49.99, Active](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/monetization/iblai-vibe-monetization/iblai-vibe-monetization-7-purchases.png)

Sub-skill: `/iblai-vibe-monetization-subscription`.

### 8. Watch sales

Account › **Monetization** is the organization-wide view. It shows the
Stripe card (owner only) and the **Sales Overview** for admins: Total
Revenue, Total Sales, Active Paywalls and Total Subscribers, all time.
Below them, an item search (with "+" for a custom item) opens the same
selling form for anything in the organization, and Configured Items lists
what is set up. Analytics › Monetization shows the same figures with
charts and the subscribers and paywalls tables. Total Revenue is what
reaches the organization's Stripe account, after ibl.ai's commission.

![Account › Monetization: Stripe Configured, the Sales Overview ($75.00, 2 sales, 1 active paywall, 7 subscribers), Configure item for sale, Configured Items](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/monetization/iblai-vibe-monetization/iblai-vibe-monetization-8-sales-overview.png)

Sub-skills: `/iblai-vibe-monetization-configure` (the tab),
`/iblai-vibe-monetization-analytics` (the figures).

## The sub-skills

| Skill | Kind | What it wires | Journey steps |
|---|---|---|---|
| `/iblai-vibe-monetization-onboard` | ui | The Stripe card, Stripe's Express onboarding and the return to the page it started from (`stripe_return`, `isStripeConnectReturn`), the dashboard link | 1 |
| `/iblai-vibe-monetization-configure` | ui | `ItemMonetization` on an item's own page, `MonetizationTab` in Account (Sales Overview, item search, custom items), the selling form: prices, Sell Access, Checkout Link, Advanced Settings | 2, 3, 8 |
| `/iblai-vibe-monetization-checkout` | ui | The access check, `PaywallModal`, the paywall store slice, the `/buy` page, refusals, the return from Stripe | 3, 4, 5, 6 |
| `/iblai-vibe-monetization-subscription` | ui | Profile › Purchases: list, detail, cancel | 7 |
| `/iblai-vibe-monetization-analytics` | ui | Analytics › Monetization (`AnalyticsMonetizationStats`) and the revenue, subscribers and paywalls hooks | 8 |
| `/iblai-vibe-monetization-app-paywall` | ui | Pay to enter the whole app, on the organization's own Stripe account, with no commission. A different system | — |
| `/iblai-vibe-pricing` | guide | Choosing how money works overall | before 1 |

## Wiring it into an app

vibe-starter has the Account surface (`components/admin/account-panel.tsx`)
but no selling yet. In this order:

1. `pnpm up @iblai/iblai-js` (4.7.0 or later), and ask your ibl.ai operator
   to turn monetization on for the organization.
2. An admin page for Account › Monetization:
   `<AccountPanel tab="monetization" />` at `/admin/monetization`, shown
   when the organization has `enable_monetization`
   (`/iblai-vibe-monetization-configure` Step 2).
3. Selling on each item's own page: `ItemMonetization`, or the agent
   settings' `monetization` prop. A host that keeps it behind a tab opens
   that tab when `isStripeConnectReturn()` is true
   (`/iblai-vibe-monetization-configure` Step 3,
   `/iblai-vibe-monetization-onboard` Step 4).
4. The buyer's gate: the access check and `PaywallModal` where the item is
   used (`/iblai-vibe-monetization-checkout` Steps 2–4).
5. The return from Stripe: strip `email`, `platform_key` and
   `subscription_id`, then confirm access
   (`/iblai-vibe-monetization-checkout` Step 5).
6. Profile › Purchases comes with the SDK's `Profile`
   (`/iblai-vibe-monetization-subscription`).
7. Optional: Analytics › Monetization (`/iblai-vibe-monetization-analytics`).

## Reference apps

Both ibl.ai apps sell on the SDK (OS on iblai-js 4.8.2, LMS on 4.9.0). Read
them when a sub-skill leaves a question open:

| Piece | OS (`iblai/os`) | LMS (`iblai/lms`) |
|---|---|---|
| Who may sell | `canMonetize`: `enable_monetization` and `#can_sell_items` (`app-sidebar/index.tsx`) | `canMonetize` in `utils/localstorage.ts`, `useCanSellItems` |
| Selling an item | Edit Agent › Billing: `AgentSpendCapsTab` with `monetization={{ authURL, itemName }}` (`edit-mentor-modal/tabs/spend-caps-tab.tsx`) | Course: route `course-content/[course_id]/monetization/page.tsx` (`ItemMonetization itemType="course"`). Program: a tab in `programs/[program_id]/page.tsx`, opened by `isStripeConnectReturn()` |
| Account › Monetization | `PlatformAccountSheet` with `isAdmin`, from the sidebar or `?profileTab=monetization` | `PlatformAccountSheet` from the sidebar (no `isAdmin` yet, so no Sales Overview there) |
| Access check, paywall | `hooks/monetization/use-monetization-check.ts` → `showMonetizationCheckoutModal`; `MonetizationWrapper` (banner + `PaywallModal`) | `hooks/courses/use-course-detail.ts` (Purchase Now) → `setDisplayMonetizationCheckoutModal`; `app/_components/monetization-wrapper.tsx` |
| Return from Stripe | `providers/index.tsx` (`PURCHASE_RETURN_PARAMS`; signs a buyer whose `email` differs out and back in) | `hooks/use-purchase-return.ts` (toast, strip) |
| Analytics › Monetization | none (Costs only) | `analytics/monetization/page.tsx` |
| e2e | `e2e/journeys/121-agent-monetization.spec.ts` | journeys 43 (buying) and 44 (selling) |

## Verify the journey

In Stripe's test mode, with an owner, an admin and a member account:

1. As the owner, open an item's Monetization view: the Stripe card shows.
   As another admin: "Ask your organization's owner to connect it."
2. Configure Stripe, finish Stripe's test onboarding, and land back on the
   same view with the toast and the selling form.
3. Add a price: Sell Access turns on and the Checkout Link appears.
4. As the member, open the item: the paywall shows the price. Pay with
   Stripe's test card.
5. Back in the app: the return parameters are gone, the item opens, and
   Profile › Purchases lists it.
6. As an admin, Account › Monetization's Sales Overview counts the sale.
7. Delete the last price: Sell Access turns off with a toast saying how to
   sell again.

## Important Notes

- **Buyers land where `on_successful_payment` points.** The billing API
  prefers it to the checkout's `success_url`. The selling form sets it on
  every save: an agent goes to `https://mentorai.<domain>/platform/<org>/<agent>`,
  a course or program to `https://skillsai.<domain>/…`, and a pathway gets
  none. So a buyer of your app's agent lands in the hosted OS, not your
  app. A custom item's "Product URL (optional)" is yours to set. For a
  built-in item, set `on_successful_payment` over REST after the last save
  (`/iblai-vibe-monetization-configure` Step 6).
- **Existing Users runs once.** Free Forever covers the people who already
  had access when selling turned on; they show as Legacy. Save it before
  adding the first price.
- **Trial Period needs Allow Free Tier,** and applies to monthly and
  yearly prices only.
- **Turning Sell Access off cancels nobody.** Existing subscriptions keep
  running until the buyer cancels them in Stripe's portal.
- **Monetization is not credits.** `enable_monetization` gates selling;
  `show_paywall` gates the credit widget and Billing. They are separate
  flags for separate products (see the reference's "Monetization vs
  credits").

## Related skills

- `/iblai-vibe-monetization-onboard` — connect the organization's Stripe account
- `/iblai-vibe-monetization-configure` — sell an item: prices, Sell Access, the Checkout Link, Account › Monetization
- `/iblai-vibe-monetization-checkout` — the access check, the plans window, `/buy`, the return from Stripe
- `/iblai-vibe-monetization-subscription` — Profile › Purchases and cancelling
- `/iblai-vibe-monetization-analytics` — revenue, sales, subscribers
- `/iblai-vibe-monetization-app-paywall` — pay to enter the whole app (the organization's own Stripe account, no commission)
- `/iblai-vibe-pricing` — which rail to use
- `/iblai-vibe-credit` — how your organization pays ibl.ai (a different product)
- `/iblai-vibe-account` — the Account surface that hosts Monetization
- `/iblai-vibe-profile` — the Profile surface that hosts Purchases
- `/iblai-vibe-rbac` — `#can_sell_items`
- **Brand guidelines**: [BRAND.md](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/BRAND.md)
