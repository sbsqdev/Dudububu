# Toffee & Puff: Hearts Apart 💌

A cozy match-3 love story for the web. It's one `index.html` with no build step.

**Story:** Toffee (a fox cub) secretly prepares a birthday surprise for Puff (a bunny).
Puff misreads the clues, decides Toffee is leaving, and runs off into the snow.
There are 4 chapters with 5 levels each (20 levels), and a teaser for Chapter 5.

## How players spend money
| What | Cost |
|---|---|
| Chapters 1–2 | Free |
| Unlock Chapter 3 or 4 | 120 ⭐ each, or the **Story Pass** ($2.99, unlocks every chapter and adds 100 ⭐) |
| +5 moves after running out | 15 ⭐ |
| Refill hearts (5 lives, 1 comes back every 20 min) | 25 ⭐ |
| Star packs | 60 ⭐ $0.99 · 350 ⭐ $4.99 · 800 ⭐ $9.99 |

Players also earn 1–3 ⭐ per level and a free 10 ⭐ daily gift, so they get a taste of spending before they're asked to pay.
The paywall appears right at the Chapter 2 cliffhanger.

## Run locally
Open `index.html` in a browser, or run `npx serve .`.

## Turn on real payments (Stripe + Vercel)
1. In Stripe, create 4 **Payment Links**, one per product in `PRODUCTS`.
   For each one, set *After payment → Redirect* to `https://YOUR-SITE/?paid={CHECKOUT_SESSION_ID}`.
2. In `index.html`, set `PAYMENT.mode = 'stripe'` and paste the 4 link URLs into `PAYMENT.links`.
3. Deploy to Vercel. `api/verify.js` becomes `/api/verify`.
4. In Vercel, add the env vars `STRIPE_SECRET_KEY` and `PRODUCT_BY_LINK`.
   `PRODUCT_BY_LINK` is JSON that maps each `plink_...` id to a product key. See the comment in `api/verify.js`.

Progress is saved in the browser's localStorage. A determined player could edit it to give themselves free stars.
Server-side accounts would fix that, and they're worth adding if the game takes off.
