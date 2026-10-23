# Google OAuth — exact browser test (you must run)

Code path is configured: `/auth/google` → Supabase → Google → `/auth/callback` → session cookie `noro_data_sid` → return path.  
**Full PASS requires your interactive Google account** (agent cannot complete this).

## Preconditions (verify in dashboards)

1. **Supabase** project `fxyyzhqnznxudpvqluev` → Authentication → URL configuration:
   - Site URL: `https://www.n0ro.com`
   - Redirect URLs include: `https://www.n0ro.com/auth/callback`
2. **Google Cloud** OAuth client used by Supabase:
   - Authorized redirect URI includes Supabase callback  
     `https://fxyyzhqnznxudpvqluev.supabase.co/auth/v1/callback`
3. Production env already has `NEXT_PUBLIC_SITE_URL=https://www.n0ro.com` and Supabase anon/service keys.

## Test A — Sign-in to Seller Workspace

1. Open a private/incognito window.
2. Go to:  
   `https://www.n0ro.com/auth/google?next=%2Fdata%2Fmarketplace`
3. You must land on Google “Sign in” (continue to `fxyyzhqnznxudpvqluev.supabase.co`).
4. Choose your real Google account and approve.
5. After redirect, URL must be `https://www.n0ro.com/data/marketplace` (not stuck on `/auth` or `/data/billing` unless you requested a billed product).
6. Confirm the Marketplace UI shows an authenticated state (profile / “Signed in” / seller workspace — not the signed-out gate).
7. Hard-refresh the page → still signed in (session cookie persists).

## Test B — Logout and return

1. Use the workspace **Sign out** control.
2. Confirm you are signed out (access gate / Sign in shown).
3. Go again to:  
   `https://www.n0ro.com/auth/google?next=%2Fdata%2Fmarketplace`
4. Complete Google sign-in.
5. Land again on `/data/marketplace` authenticated.

## Test C — Account creation

1. Use a Google account that has never signed into N0RO.
2. Repeat Test A.
3. Confirm a N0RO account is created (marketplace profile can be created afterward as seller/buyer).

## Pass / Fail

| Check | Pass criteria |
|---|---|
| Provider reach | Google Sign-In page (already proven in prod smoke) |
| Callback | No `google_signin_failed` on `/auth` |
| Return path | Final URL `/data/marketplace` |
| Session | Survives refresh |
| Logout | Clears access; re-login works |

Reply with: **PASS** or **FAIL** + the final URL and any error query (`error=…`) if FAIL.

## What the agent already verified

- HTTP 307 from `/auth/google?next=/data/marketplace` to Supabase `authorize?provider=google` with `redirect_to=…/auth/callback?next=%2Fdata%2Fmarketplace`
- Cookie `noro_oauth_next=/data/marketplace`
- Playwright screenshot of Google Sign-In for the Supabase host
