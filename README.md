# susboy beat showcase

A static beat showcase with username-based member accounts and a Supabase-backed admin dashboard. No npm build is required; the Supabase browser client is loaded from jsDelivr.

The public, account, and admin pages offer English and Persian; Persian uses right-to-left layout. The language choice is saved in browser storage.

## Connect Supabase

1. Create a Supabase project and keep the **Email** auth provider enabled (the site uses Supabase password auth behind the username interface). In Supabase Auth settings, turn **Confirm email** off. This project-wide setting is needed because members do not provide an email address.
2. In the Supabase SQL Editor, run `supabase-schema.sql`. It is safe to re-run on the earlier susboy schema; it adds usernames and makes profile email optional.
3. Copy the project URL and **publishable/anon key** into `SUSBOY_SUPABASE_URL` and `SUSBOY_SUPABASE_ANON_KEY` in `supabase-config.js`. Never put a service-role key in browser code.
4. Deploy the username auth function from this folder. Install the Supabase CLI, then run:

   ```text
   supabase login
   supabase link --project-ref YOUR_PROJECT_REF
   supabase functions deploy username-auth
   ```

   The function uses Supabase's normal password sign-up/sign-in API and does not need a service-role key. Supabase Auth's built-in protections remain in the request path. `supabase/config.toml` disables JWT verification for this public endpoint; it validates inputs and returns only a user session.
5. Serve this folder on localhost or deploy it to HTTPS. Add the site URL to Supabase Auth URL configuration; `file://` is not a suitable production origin.
6. Open `account.html` and create an account using a username and password. Usernames are 3–24 letters, numbers, or underscores; passwords must be at least 8 characters. No email address is requested or sent.
7. In the Supabase SQL Editor, grant admin access to your account by username:

   ```sql
   update public.profiles
   set role = 'admin'
   where username = lower('your-admin-username');
   ```

   Existing email-based admin accounts can still be promoted with `where lower(email) = lower('your-admin-email@example.com')`.
8. Sign in at `admin.html` with the admin username or email. Use the dashboard to upload/delete beats, add manual license orders and update their status, and view members, page views, and beat play counts.

The Edge Function maps usernames to internal `.invalid` addresses so Supabase can authenticate them without sending email. Profile email stays empty for username accounts; the internal address is not shown to members. Turning off email confirmation applies to the whole Supabase project, including any email-based sign-ups. The account page still allows existing email-based members to sign in with their email. The schema enables row-level security. Public visitors can read published tracks and increment aggregate counters; only profiles with the `admin` role can access member lists, orders, analytics totals, track writes, or beat uploads/deletes. Admin role assignment is done from the Supabase SQL Editor, not the browser.

The page-view total counts homepage loads, not unique people. Track plays increment after the browser successfully starts playback; no IP address or visitor identity is stored. Orders are manually tracked and do not process payments.

## Local preview without Supabase

Without Supabase URL/key configured, `index.html` shows the demo beat list and the account/admin actions remain unavailable. Username sign-up/sign-in additionally requires the `username-auth` Edge Function to be deployed. Add real tracks from `admin.html` after configuring Supabase; the dashboard stores audio in the public `beats` bucket and writes catalog metadata to the database.

## Replace the site placeholders

- Replace `susboy` with your artist or producer name in `index.html` and the page titles.
- Update the contact address (`hello@example.com`) and YouTube and TikTok URLs in `index.html`. The Instagram and Telegram links are set to the handles provided for this site.
- Confirm your actual license rights, availability, and terms before publishing. The license cards intentionally contain no prices or legal guarantees.

## Visual effects

The navigation uses a translucent, blurred glass treatment. The hero CD spins automatically, and the signal artwork animates like an audio visualizer. These animations are disabled when reduced motion is requested.

The typefaces are loaded from Google Fonts, and the Supabase JS client is loaded from jsDelivr.
