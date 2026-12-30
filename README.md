# Amy Lounge Loyalty

A mobile-first, installable loyalty stamp card for Amy Lounge. Customer cards are anonymous; only the Vercel API uses the Supabase service-role key. The browser never connects directly to Supabase.

## 1. Configure Supabase

1. Create a Supabase project and run [`supabase/schema.sql`](./supabase/schema.sql) in its SQL Editor.
2. Copy the project URL and **service role** key from Project Settings → API. Keep the service-role key private.

The schema enables RLS and grants data access only to `service_role`. Its `apply_card_action` function serializes stamp/reward changes; redeeming a full card records the reward and starts the next stamp round.

## 2. Configure push keys and environment

Generate a VAPID key pair:

```sh
npx web-push generate-vapid-keys
```

Copy `.env.example` to `.env.local` and set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, and a strong `ADMIN_PIN`. Use the same VAPID public key in the Vite-prefixed variable and private key on the server. Never expose the service-role key, private VAPID key, or admin PIN in client code.

## 3. Run locally

```sh
npm install
npm run dev
```

Vite serves the frontend locally. To exercise `/api/*` serverless functions, run the Vercel development server:

```sh
npx vercel dev
```

Open `/` for the customer card and `/admin` for the staff dashboard. Camera scanning, service workers, and push notifications require localhost or HTTPS; browser permission is requested only after the customer opts in.

## 4. Deploy to Vercel

1. Import this project into Vercel.
2. Add all six environment variables from `.env.example` to the Vercel project. `VITE_VAPID_PUBLIC_KEY` is intentionally public; the other keys must remain server-side.
3. Deploy with the Vite framework preset (the Vercel TypeScript functions in `/api` are deployed as serverless functions).
4. Use the deployed HTTPS URL to install/test the PWA and configure browser push.

Deleting a card removes its stamp history and push subscription. Staff can update the shared offer banner, scan cards, send notifications to opted-in browsers, and view aggregate counts at `/admin`.
