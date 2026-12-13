# Riftbound optional Discord account backend

This service provides optional Discord OAuth2 sign-in for cloud saves. Riftbound is
publicly playable and does not require Discord sign-in or a beta role.

## Requirements

- Node.js 20 or newer
- A Discord application
- A PostgreSQL database
- A deployed HTTPS backend for optional cloud saves

## Local setup

1. Open a terminal in this folder.
2. Run `npm install`.
3. Copy `.env.example` to `.env`.
4. Fill in the Discord Client ID and Client Secret from the Discord Developer Portal.
5. Generate a separate random `SESSION_SECRET` with at least 32 characters.
6. Set `FRONTEND_ORIGIN` to the exact local origin used by your frontend.
7. Add the exact value of `DISCORD_REDIRECT_URI` to the Discord application's OAuth2 Redirects list.
8. Set `DATABASE_URL` to your PostgreSQL connection string.
9. Run `npm run dev`.

The backend creates the `player_saves` and `redeemed_trait_codes` tables automatically on first startup.

The only Discord OAuth scope requested is `identify`. No server membership or role is checked.

## Hosting

For a Render Web Service, use:

- Root Directory: `server`
- Build Command: `npm install`
- Start Command: `npm start`
- Runtime: Node

Set all variables from `.env.example` in the hosting provider's environment
settings. Set `NODE_ENV=production`, use the deployed HTTPS frontend origin,
and set `DISCORD_REDIRECT_URI` to the backend's HTTPS callback URL. Add that
same callback URL in the Discord Developer Portal.

Never commit `.env`, expose the Client Secret in browser code, or paste secrets
into chat. The backend encrypts the short-lived Discord access token inside an
HttpOnly cookie. Discord is optional; the game remains playable if the backend is unavailable.

## API

- `GET /health` — service health check
- `GET /auth/discord` — begin Discord OAuth2 login
- `GET /auth/discord/callback` — Discord OAuth2 callback
- `GET /api/session` — check optional Discord sign-in
- `POST /auth/logout` — clear the login cookie
- `POST /api/traits/redeem` — redeem a trait code once per Discord account
- `GET /api/save` — load the signed-in player's cloud save
- `PUT /api/save` — validate and update the signed-in player's cloud save
- `DELETE /api/save` — delete the signed-in player's cloud save

Saves are stored in PostgreSQL and keyed by the authenticated Discord user ID. Trait ownership, equipped trait, remaining rolls, pity counters, total rolls, and redeemed-code history are included in the validated progression save. A separate database uniqueness constraint prevents the same Discord account from redeeming the same code more than once. Active expedition state is intentionally excluded from cloud saves; only permanent progression and settings persist between sessions.

The frontend must call the API with credentials enabled when checking the
session and logging out.
