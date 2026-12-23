# Safe switch to Supabase

This plan keeps existing accounts and study data. Nothing here deletes users, sessions, tasks, goals, preferences, subscriptions, or notebook pages.

Hearth currently has two possible stores:

- The built-in database: PGlite on a developer machine, or Postgres when `DATABASE_URL` is set.
- Supabase Auth and Postgres, used only after `SUPABASE_URL`, a publishable key (`SUPABASE_PUBLISHABLE_KEY` or legacy `SUPABASE_ANON_KEY`), and a secret key (`SUPABASE_SECRET_KEY` or legacy `SUPABASE_SERVICE_ROLE_KEY`) are all set.

Password hashes in the built-in database cannot be copied into Supabase Auth. A person with a current Hearth password must create a Supabase account, or use password reset after that account exists. Do not turn the live site onto Supabase until the export below is done and you have decided how each existing account will sign in again.

## What stays the same

- Room design, animations, and prices are unchanged.
- Guest tasks and guest notes still live in the browser until someone signs in.
- Premium still depends on a Stripe subscription row, not on the checkout success page.
- Notes that were only in `localStorage` are copied once into the signed-in account the next time that browser opens the study room. Later writes need Premium.

## Before you add Supabase keys to production

1. Leave the live environment variables as they are. Do not add the three Supabase keys yet.
2. Export the current durable store, if one exists:
   - If the host has `DATABASE_URL`, take a database backup or dump of `users`, `profiles`, `preferences`, `tasks`, `study_sessions`, `study_goals`, `stripe_customers`, `subscriptions`, and `notebooks`.
   - If the public site was only using in-memory PGlite, those rows may already be gone after a restart. Guest and note data in each browser is still local.
3. Write down every current account email you still need. Do not delete those rows.
4. Create the Supabase project and run the SQL files in order: `001_init.sql`, `002_rooms.sql`, then `003_notebooks_rate_limits.sql`.
5. Turn on email confirmation and password-reset mail in Supabase. Add the production callback URLs.
6. Ask each current user to sign up again on Supabase with the same email, after you have imported any study rows you exported. Map old user ids to the new Supabase user ids before copying tasks, sessions, preferences, goals, customers, and subscriptions.
7. Only after that mapping is checked, add the three Supabase keys to the host. Sign-in then uses Supabase. The old password hashes are no longer used.
8. Keep the old database backup until you have confirmed that tasks, progress, goals, preferences, notes, and Premium status are present on the new accounts.

## What this codebase will not do

- It will not delete existing accounts.
- It will not convert old password hashes.
- It will not publish the site or change Netlify for you.
- Production without Supabase and without `DATABASE_URL` returns an error instead of opening an in-memory database.
