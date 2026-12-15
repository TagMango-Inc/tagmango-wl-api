# Dashboard auth sessions

Last verified: 2026-12-15

> Lives here until a `docs/` folder lands on main.

## Tokens

| Token   | TTL | Where |
|---------|-----|-------|
| Access  | 12h (`ACCESS_TOKEN_TTL_SECONDS`) | `Authorization: Bearer`; rejected by `middleware/authentication.ts` if `type === "refresh"` |
| Refresh | 30d, renewed on every rotation (`REFRESH_TOKEN_TTL_SECONDS`) | `POST /wl/auth/refresh` only |

Defined in `src/utils/authTokens.ts`.

## Sessions

Each login creates one entry in `adminusers.customhostDashboardAccess.refreshSessions`:
`{ sid, hash, prevHash?, rotatedAt?, createdAt, lastUsedAt }`. The refresh JWT carries
`sid`. At most `MAX_REFRESH_SESSIONS` (10) are kept; the least recently used is dropped.

- **Login** (`/auth/login`) — pushes a new session; other browsers/devices stay signed in.
- **Refresh** — atomic compare-and-swap on the session's `hash`. The loser of a
  concurrent refresh with the same token, within `REFRESH_GRACE_SECONDS` (60s), gets
  `{ token, refreshToken: null }` and keeps the refresh token it already has (the
  dashboard reads the winner's from shared localStorage). Later replays → 401.
- **Password change** — replaces all sessions with a single new one (signs out elsewhere).
- **Legacy** — pre-session tokens (no `sid`) are matched against the old single
  `refreshTokenHash`, migrated into a session, and the field is unset.

## Dashboard contract (tagmango-wl-dashboard `src/lib/refresh.ts`)

- `refreshToken: null` in the refresh response → keep the stored refresh token.
- Only a 401 from `/auth/refresh` clears the session; network errors and 5xx keep it.
- Before refreshing, compare the stored access token with the one that failed; if
  another tab already replaced it, retry with that instead of refreshing.

## History

- 2026-12-15 — multi-session refresh, 60s rotation grace, 12h access TTL, refresh
  tokens rejected as bearer. Fixes logouts ~2h after logging in on a second
  browser/device or two tabs refreshing at once.
