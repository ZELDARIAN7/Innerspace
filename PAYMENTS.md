# Inner Space Plus: how to get paid

Everything for payment is built and tested. Today it is **asleep**: nothing is locked and nobody sees a price.
It wakes up when you do the steps below. You never need a new build to change a price, a link, or what is free.

---

## What people get

| Free for everyone | Inner Space Plus |
|---|---|
| Everything that was in the app before V127 | Portals · Koi Pond · Sand Garden · The Dive · Orbit · Burn It |
| Rain Window · Time Capsule · Sonic Mandala | 8 more Orb lights (Moon, Sun, Ember, Rose, Nebula, Ice, Aurora, Prism) |
| 2 Orb lights (Emerald, Abyss) | Every new world as it arrives |

Plans (you can change them): Yearly $29.99 · Monthly $4.99 · Lifetime $59.99.

## See it before anyone else does

Open the app → **About · privacy** → tap the version number (next to "Inner Space" at the top) **five times**.
The Plus preview switches on for you only, until you reload the page. Open Wonders: six cards show PLUS, and the
whole paywall works with nothing charged.

---

## Way 1 · Your website (works now): a payment link + an unlock code

1. **Upload this folder** to GitHub as usual. Render restarts by itself.
2. **Render → your service → Environment:** check that `LICENSE_SECRET` is there. If it is not, add it:
   any long random text, 40 letters or more. Never show it to anyone. (`ADMIN_TOKEN` should already be there.)
3. **Make a payment link for each plan** at any payment company that pays out to you (see "Which payment company" below).
4. **Open `pay.json`** (in this folder, on GitHub you can edit it in the browser) and change two things:
   - `"live": false` → `"live": true`
   - put each payment link in its plan's `"url": ""`
5. **Make codes:** open `https://YOUR-SITE/plus-admin.html`, paste your `ADMIN_TOKEN` from Render, choose a plan, press Make.
6. **When someone pays, send them one code.** In the app they tap *I have a code* and paste it.
   You can also send a ready link: `https://YOUR-SITE/inner-space.html?code=IS-XXXXX-XXXXX-XXXXX` opens Plus by itself.

Good to know:

- A monthly code gives 31 days and a yearly code 366 days, **counted from the first time it is used**. Lifetime never ends.
  They do not renew by themselves, and the paywall says so.
- One code works on **3 devices** (change with `LICENSE_DEVICES` in Render).
- **Refund?** On `plus-admin.html` find the code and press *Switch off*. The app notices within a week.
- Unused codes are not listed anywhere after you make them. Copy them when they appear.
- To pause selling: set `"live": false` again. People who already have Plus keep it.

### What you can change in `pay.json`

| Key | What it does |
|---|---|
| `live` | `true` shows prices and locks the Plus things. `false` hides all of it. |
| `plans[].price` | The text shown, for example `"KWD 8.900"` or `"$29.99"`. |
| `plans[].url` | The payment link for that plan. |
| `plans[].best` | `true` puts the "Best value" mark on that plan. |
| `free` | Wonders anyone may open. Ids: `portals rain koi sand dive orbit mandala burn capsule skins`. |
| `freeSkins` | Orb lights anyone may wear: `emerald abyss moon sun ember rose nebula ice aurora prism`. |
| `locks` | Older rooms to put behind Plus, written `"room:music"`. Empty = nothing older is locked (recommended). |
| `renews` | `true` only if your payment company really renews the plan each month or year. |
| `manage` | A link where a buyer manages the plan (optional). |

---

## Way 2 · Google Play (when the app is in the Play Store as a web app)

The app already speaks Google Play's billing (Digital Goods API + Payment Request).

1. In Play Console create three products with **exactly** these ids: `plus_monthly` and `plus_yearly` (subscriptions), `plus_lifetime` (one-time product).
2. Make a Google Cloud **service account**, give it access to your app in Play Console (Users and permissions → Financial data / Manage orders), and download its JSON key.
3. In Render add `PLAY_PACKAGE_NAME` (your app id, like `com.yourname.innerspace`) and `GOOGLE_SERVICE_ACCOUNT_JSON` (the whole key file pasted as one line).
4. Prices then come from Play by themselves, in each buyer's own currency.

**Not yet proven against the real store.** The server's Play check is written to Google's documented interface and passed a
simulated run, but no real purchase has gone through it. Before launch, buy once with a *licence tester* account.

## Way 3 · iPhone (App Store) and a native Android app

Apple requires its own In-App Purchase inside an iPhone app: payment links and codes are **not** allowed there.
The page is ready for it. The native wrapper only has to put this object in the page before it loads:

```js
window.__ISPayBridge = {
  products: async (skus) => [{ sku: 'plus_yearly', price: '$29.99' }, …],   // prices from the store
  buy:      async (sku)  => ({ ok: true, plan: 'yearly', until: 1830000000000 }),   // until = end time in ms, 0 for lifetime
  restore:  async ()     => ({ ok: true, plan: 'yearly', until: 1830000000000 })    // or { ok: false }
};
```

With the bridge present the app shows store prices, the renewal wording Apple asks for, Restore, Terms and Privacy,
and hides everything about codes. Product ids: `plus_monthly`, `plus_yearly`, `plus_lifetime`.

---

## Which payment company (Kuwait)

Stripe does not open accounts in Kuwait, so pick a company that pays out there. Any one that gives you a
**payment link** works with Way 1, because the code is yours and not theirs.

- A **merchant of record** sells for you and handles tax in every country. Polar lists Kuwait among the countries it pays out to.
- **Lemon Squeezy is closing** (it stops taking payments on 31 March 2027), so do not start there.
- A local gateway with payment links (KNET and cards) also works; you send the code yourself after each payment.

Check fees and payout rules on the company's own site before you choose. Tell Claude which one you picked and the
code can be sent automatically after each payment.

## Before you take money

- Put a **support email** on the pages (it is empty now): tell Claude the address.
- Read `terms.html`. It promises a refund within **14 days** for code purchases. Change it if that is not your policy.
- `LICENSE_SECRET` and `ADMIN_TOKEN` live only in Render. Never put them in GitHub or in a chat.
