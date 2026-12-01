# Security Policy

Shatria handles accounts, sessions and real-time games, so security reports are taken seriously
and welcome.

## Reporting a vulnerability

**Please do not open a public issue for a security problem.**

1. Use GitHub's private reporting: open the repository's **Security** tab → **Report a vulnerability**.
2. If that is not available to you, reach the author through [www.srfilif.dev](https://www.srfilif.dev)
   and ask for a private channel. Do not post details publicly.

Include what you can: affected version or commit, steps to reproduce, impact, and a proof of concept
if you have one. No exploit code is needed to be taken seriously.

### What to expect

| Step | Target |
|---|---|
| Acknowledgement of your report | within 3 days |
| First assessment and severity | within 7 days |
| Fix or mitigation plan for confirmed issues | within 30 days (critical issues sooner) |
| Public disclosure | after a fix is available, crediting you if you wish |

This is a one-person open source project, so these are honest targets, not a contractual SLA.

## Supported versions

Only the latest commit on `main` is supported. There are no long-term support branches yet.

## Scope

In scope: the API (`apps/api`), the web client (`apps/web`), the shared engine (`packages/chess-core`),
and the default configuration in this repository.

Out of scope: vulnerabilities in third-party dependencies that are already public (open a normal
issue or a Dependabot PR instead), denial of service by raw traffic volume, social engineering,
and issues that need a compromised device or browser.

## Safe harbor

If you act in good faith — you test only against your own local instance or accounts you own, avoid
privacy violations and data destruction, and give a reasonable time to fix before disclosing — I will
not pursue any action against you.

## Security measures already in place

- **Passwords:** scrypt with a random per-user salt and constant-time comparison.
- **Sessions:** random 32-byte tokens stored only as SHA-256 hashes, sent in `HttpOnly`,
  `SameSite=Lax` cookies (`Secure` when `COOKIE_SECURE=true`). No token lives in JavaScript-readable storage.
- **Input validation:** every payload is validated and whitelisted (class-validator); PGN is capped at
  200,000 characters and JSON bodies at 512 kB. Errors never echo stack traces.
- **Authorization:** every resource is addressed by owner on the server (games, friendships, notifications,
  rooms). Rewards, ratings, ownership and results are decided by the server, never the client.
- **Privacy by default:** profiles, leaderboard presence and shared games are opt-in. A private profile and
  a missing one return the same `404`. Emails are never included in any public or friends payload.
- **Server-authoritative games:** the server replays every game with the shared rules engine, owns the
  clocks and rejects illegal or out-of-turn moves.
- **Abuse limits:** rate limiting on sign-in and registration, per-user limits on friend search and
  challenges, caps on open games, friends and pending requests.
- **HTTP hardening:** `Content-Security-Policy` (no inline or third-party scripts), `X-Content-Type-Options`,
  `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, and HSTS
  when the deployment is HTTPS. `X-Powered-By` is disabled.
- **Database:** all SQL goes through Prisma with bound parameters.
- **Supply chain:** lockfile committed, Dependabot and CodeQL enabled in `.github/`.

## Known limitations (read before deploying publicly)

These are documented on purpose so nobody assumes more protection than exists:

- **No email verification or password reset.** Anyone can register with any address.
- **The auth rate limiter is in memory** and assumes a single API process. Multiple instances need a shared
  store (for example Redis).
- **No CSRF token.** Protection relies on `SameSite=Lax` cookies and same-origin serving; do not host the API
  on a different site than the client without adding one.
- **No audit log, account deletion or data export endpoint on the server** yet.
- **Online games have no anti-cheat** beyond requiring an account and server-side rules enforcement; there is
  no engine-assistance detection.
- **No formal penetration test or accessibility audit** has been done.

## Deploying safely

- Serve over HTTPS and set `COOKIE_SECURE=true`.
- Use a strong, unique PostgreSQL password and keep `apps/api/.env` out of version control (it is git-ignored).
- Run behind a reverse proxy that limits request rate and body size.
- Keep dependencies updated (Dependabot PRs) and run the test suite before every release.
