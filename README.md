# Christmas Bunutan 2026 — Online Edition

React + Vite + Supabase Edge Function application for a shared online Christmas exchange-gift draw.

## What this version does

- Organizer creates an event and receives a shareable URL.
- Organizer manages event name, budget, participants, and directed exclusions.
- Organizer generates a one-to-one assignment and locks it.
- Participants open the same event link, select their name, and draw once.
- A database function atomically marks each participant as drawn and returns only that participant's recipient.
- Organizer can see assignments from the protected organizer area.
- Participants do not create accounts or enter passwords.

## Important name-only limitation

Name-only selection is not identity verification. A person who knows another participant's name could select it before the real participant does. The system prevents the same name from drawing twice, but it cannot prove who is using that name. This is the trade-off requested for a no-login, name-only experience.

The organizer management key is not a participant login. It protects event administration. Do not share it with participants.

## 1. Create a Supabase project

1. Open https://supabase.com and create a project.
2. In Project Settings → API, copy the Project URL and anon/public key.
3. Keep the service_role key private. It belongs only in Supabase Edge Function secrets.

## 2. Create the database schema

In Supabase, open SQL Editor → New query.
Copy and run the complete contents of:

`supabase/migrations/202612120001_bunutan_schema.sql`

The schema enables RLS and denies direct browser access to all tables. The browser calls the Edge Function instead. The included `supabase/config.toml` configures the function's JWT behavior for deployment.

## 3. Configure the Edge Function

Install the Supabase CLI and sign in, then link your project. The ZIP includes `supabase/config.toml`, which disables the built-in JWT check for this login-free function; the function itself checks the organizer management key for admin actions.

```bash
npm install
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
```

Set the Edge Function secrets. Choose a long, random organizer management key and keep it private:

```bash
npx supabase secrets set BUNUTAN_ADMIN_KEY="YOUR_LONG_RANDOM_PRIVATE_KEY"
```

Supabase provides `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions automatically. Never put the service role key in `.env` or frontend code.

Deploy the function:

```bash
npx supabase functions deploy bunutan-api --no-verify-jwt
```

`--no-verify-jwt` is intentional because participant access is login-free. The function itself enforces the organizer management key for every admin action. Public actions expose event/participant status and one-time result claiming only.

## 4. Configure React

Copy `.env.example` to `.env` and fill in:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

Use the anon/public key only. Never use the service_role key in the React app.

## 5. Run locally

```bash
npm install
npm run dev
```

Open the Vite local URL. Create an event and enter your organizer management key. Add participants and exclusions, then generate the draw. Copy the event URL and send it to the group.

## 6. Deploy

Build:

```bash
npm run build
```

Deploy the `dist` folder to Vercel. Add the same two `VITE_` environment variables in Vercel Project Settings → Environment Variables, then redeploy.

## Exclusion rules

Exclusions are directional. If Alex must not draw Sam, add `Alex → Sam`. If neither should draw the other, also add `Sam → Alex`.

The matching algorithm uses randomized backtracking to find a complete one-to-one matching. If the exclusions make a valid draw impossible, it reports an error instead of generating a partial assignment.

## Operational notes

- The event URL contains a UUID, which acts as an unlisted event identifier, not an authentication factor.
- Anyone with the event URL can view participant names and draw status.
- A participant's result is returned only by the server-side draw action. The full assignment table is never returned to participant requests.
- A draw is marked claimed before its recipient is returned. If the browser closes or loses the response after the claim succeeds, that participant cannot draw again; the organizer must handle recovery/reset.
- Reset clears all assignments and draw statuses. It is protected by the organizer management key.
- The organizer management key is a shared secret. Anyone who obtains it can administer the event. Rotate it by changing the `BUNUTAN_ADMIN_KEY` Edge Function secret.
- This implementation is suitable for a small private event, but name-only participation is not strong identity verification. For stronger protection, use per-participant PINs or unique personal links.
