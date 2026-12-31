# Hearth

Hearth is a virtual study room. You pick a room, start a timer, play a little weather, and keep a short list of what you came to do.

The free rooms work without an account. An account keeps that desk across devices. Premium, once Stripe confirms it, opens the rest of the rooms, a sound mixer, custom timers, and a longer study record.

## How it is built

- Next.js, TypeScript, Tailwind, and shadcn/ui
- Rooms are the same painted interiors, delivered as 3840×2160 plates so a large monitor is not stretching the original 1280×720 files. There is no separate native 4K master; fine detail is recovered from those paintings. Rain, fire, café, storms, ocean, forest, wind, and typing are field recordings in `public/sounds` (see `public/sounds/CREDITS.md`). White noise and brown noise are generated masks. Nothing plays until you press play.
- The timer stores an end timestamp. Hiding the tab does not stretch or shrink the minute.
- Accounts and study data use Supabase when `SUPABASE_URL`, a publishable key, and a secret key are set. Prefer `SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_...`) and `SUPABASE_SECRET_KEY` (`sb_secret_...`). Legacy `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` still work as fallbacks.
- Local development can still use PGlite when those keys are empty. Production never opens that in-memory store. If production has neither Supabase nor `DATABASE_URL`, account APIs return an error.
- Signed-in notes, plans, and reflections are saved with the account. Guest notes stay in the browser until that person signs in on the same browser.
- Premium is stored as a subscription row. API routes reject premium settings for free accounts, and database triggers strip those fields if a write gets past the API. Stripe webhooks are verified with the webhook secret and marked processed only after the subscription write succeeds. The checkout success page does not unlock Premium by itself.
- Read `MIGRATION.md` before switching a live site from the built-in accounts to Supabase Auth. Existing password hashes cannot be copied across.

## Run it locally

```bash
npm install
npm run dev
```

Open http://127.0.0.1:3457

Midnight Library and Rainy Bedroom are the animated rooms. In the library, rain stays in the gothic windows, the candles flicker, and lightning flashes outside. In the bedroom, rain hits only the window glass. Weather turns that rain on or off. Premium weather, at the bottom of the same panel, switches it between Steady Rain, Heavy Rain, Thunder Storm, and Hurricane. Settings, under Room animation, has Animations On, Animations Off, and Reduced Motion. On is the default unless the device asks for reduced motion. A saved choice is kept.

```bash
npm test
npm run typecheck
npm run lint
```

Copy `.env.example` to `.env.local` when you are ready to connect Supabase or Stripe. Leave the secrets empty and the free study room, local accounts, and the built-in database still work in local development. New local accounts open `/verify-email` and remain signed out until you click **Verify email in preview**. This simulated email is available only with the in-memory development database. Production uses Supabase to send verification emails. Checkout will explain that Stripe is not connected, and Premium stays locked.

## Plans

Free:

- Rainy Bedroom, Midnight Library, and Night Café
- 25 minute focus, 5 minute short break, 15 minute long break
- Start, pause, resume, and reset
- Optional browser notification when a phase ends
- Optional automatic switch into the next phase
- Rain, fireplace, or café, one at a time, with volume
- A task list
- Today and this week, plus the current streak once you have an account
- Guest settings stay in this browser

Premium, after a confirmed subscription:

- Snowy Cabin, Japanese Garden, Paris Apartment, Forest Cottage, Autumn Library, Ocean View, and Midnight Observatory
- Favourites
- Mixer: heavy rain, thunderstorm, fireplace, ocean, forest birds, wind, keyboard, white noise, and brown noise, each with its own slider (up to six at once)
- Custom durations, saved presets, long-break frequency, and a weekly routine
- Monthly hours, a heatmap, longest streak, average focus length, completed tasks, and personal goals
- Lists, priorities, and due dates

Prices, in USD:

- Monthly: $4.99
- Yearly: $39.99

Cancel in the Stripe customer portal. If the paid period has not ended, Premium stays on until that date. A failed renewal keeps Premium only until the current period ends. Deleting an account cancels the Stripe subscription first, then removes the Hearth data.

## Supabase

1. Create a project.
2. Run `supabase/migrations/001_init.sql`, then `002_rooms.sql`, then `003_notebooks_rate_limits.sql` in the SQL editor. Together they create profiles, preferences, tasks, study sessions, goals, notebooks, rate limits, Stripe customers, subscriptions, and webhook records, with Row Level Security. Billing tables have no client write policies. A trigger on `auth.users` creates the profile rows, and further triggers keep premium columns empty unless the subscription row says the person still has access. If the database already has those tables, run `004_api_grants.sql` instead of recreating them. That file only reapplies grants and the premium check.
3. In Authentication, enable email/password, confirm email, and the confirmation and reset emails.
4. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SECRET_KEY` in the server environment. Copy the publishable and secret keys from Supabase → Settings → API Keys. Do not expose the secret key to the browser. Hearth reads these only on the server.
5. Add `http://127.0.0.1:3457/auth/callback` and `https://hearthstudyroom.com/auth/callback` to the Supabase redirect allow list.

Switching an existing site from the built-in database to Supabase starts a new user store. Follow `MIGRATION.md` and export anything you need first. Do not delete the old accounts.

## Stripe

1. Create a product with two recurring prices in USD: $4.99 monthly and $39.99 yearly. Use live mode for the public site.
2. Set `STRIPE_SECRET_KEY`, `STRIPE_PRICE_MONTHLY`, and `STRIPE_PRICE_YEARLY` on the host that serves the site.
3. Turn on the Customer Portal in the Stripe dashboard, with cancellation allowed at period end.
4. Point a webhook at `https://hearthstudyroom.com/api/stripe/webhook` for:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.paid`
   - `invoice.payment_failed`
5. Set `STRIPE_WEBHOOK_SECRET` from that endpoint. For local forwarding:

```bash
stripe listen --forward-to localhost:3457/api/stripe/webhook
```

Hearth never stores card numbers. Checkout is Stripe’s hosted page. Local development can still use Stripe test keys and card `4242 4242 4242 4242`.

One Stripe customer is created per account, with an idempotency key. The success page polls and may ask the server to re-read that customer’s subscriptions from Stripe. The redirect alone is not trusted. Renewals, failures, and cancellations are applied when the signed webhook arrives, including when the person is not on the site.

Set `APP_URL` to `https://hearthstudyroom.com` so checkout return links, the billing portal return URL, and the sitemap use the public host. Put Stripe keys and `APP_URL` in the host’s environment — not in the repo. The webhook URL must reach that same deployment.

## Deploy

The app expects `npm run build`, which runs `next build` and then `scripts/migrate.mjs`. The migration script applies `migrations/*.sql` when `DATABASE_URL` is set. Supabase schema changes are applied from `supabase/migrations` in the Supabase SQL editor, not by that script.

On Netlify, use the settings in `netlify.toml`, set the environment variables from `.env.example`, run the Supabase SQL, and put the Stripe webhook on `https://hearthstudyroom.com/api/stripe/webhook`.

On a host you run yourself, set the same environment variables, run the Supabase SQL if you use Supabase, and start `npm run start`.

A hosted Postgres `DATABASE_URL` can keep the built-in account store durable until you finish the Supabase migration. Production will not fall back to PGlite.

## Before a real launch

These are not finished, and they are labeled as such in the product:

- The privacy policy, terms of service, and subscription policy match the current product.
- The contact form stores a message in the database and emails a copy to hearthstudyroom@gmail.com through Resend. Replies go out from that inbox. Production needs `RESEND_API_KEY`.
- Environmental sounds are Mixkit field recordings, licensed for a commercial product. The file, creator, and license are in `public/sounds/CREDITS.md`. White noise and brown noise are still generated. Room art is original painted illustration in `public/rooms`. Replace a file with the same name if you commission different art. The paintings are the rooms; they are not CSS gradients.
- Email verification and password reset need Supabase Auth and its confirmation emails. The built-in database does not send mail.
- There is no social login, team plan, or native app.
- The “no ads” Premium line is a promise about a future ad placement. There are no ads now.
- Audiovisual code is delivered to the browser. Saved premium data, goals, and subscription status are enforced on the server.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server on port 3457 |
| `npm test` | Timer, entitlement, stats, preference, and database tests |
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint |
| `npm run build` | Production build and database migrations |
