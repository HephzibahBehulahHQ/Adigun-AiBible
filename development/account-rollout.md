# Account isolation rollout — 20 December 2026

Reference: HB account-and-saving standard20December v1 and hallo/account-login-proposal. They are documentation only, never runtime/build dependencies.

## Bounded privacy slice

The existing real product password/OTP/registration/recovery flow is retained. New HttpOnly encrypted sessions retain only the verified provider UID/token, a session epoch and provider-bounded expiry. Account/session checks revalidate `/auth/v1/user` and the existing namespaced verified-session RPC; provider credentials never enter response JSON or browser storage. Ownerless old sessions require a fresh sign-in. Existing guest cookies and absolute four-minute deadlines remain compatible. Account requests have a streamed4KB body limit. Remote signout confirmation requires a successful boolean RPC result; unknown legacy sessions never claim confirmed remote revocation.

Private production IndexedDB stores and private reading history/favourites use verified-owner namespaces; presentation preferences remain device-wide. Unknown old databases/keys remain untouched and are not previewed, imported or exported. New guest data belongs to its creating page. Before leaving or changing accounts, a guest with work gets a loss/export warning. Ordinary verse/note interactions are not converted into project-name popups. Transaction aborts, foreground/BFCache suspension, fresh status checks and version fences prevent stale callbacks from reopening private work. Ordinary in-document navigation retains the current unexpired verified lease so reading-position writes do not fail during redundant checks. Explicit begin/verify operations have a separate generation invalidated by real owner changes, logout or restart; background status responses cannot cancel them. Only this creating page's guest work may resume within its original lease after a dismissed code step; no account cache is promoted. Re-authenticating the same verified owner can resume its own unsaved state; another owner clears the old surface before reload. A client marker can only deny/require fresh sign-in, never authorize server APIs. Sign-out writes a durable deny marker and notifies peer tabs synchronously before any HTTP request. Failed remote logout remains locally locked across reload/peers, offers Retry sign out, and never accepts a stale signed-in status from the guest action. A fresh password/OTP sign-in rebuilds a clean owner surface. If the localStorage deny write fails, sessionStorage and a secure host cookie retain deny-only state; BroadcastChannel hides peer surfaces immediately. Storage exceptions never skip the remote revocation attempt. Regression tests force this failure path.

The account popup uses all four existing interface languages and the selected theme. Guest/account lifecycle tests remain; persistence-only feature suites now explicitly use a synthetic verified-owner transport fixture, retaining their original data/queue/revision assertions. Transaction-contract fixtures still test one actor's native database basenames and now model native IDB names/EventTarget callbacks; they are not cross-account privacy acceptance. Cross-account browser tests use actual browser IndexedDB and native study imports/exports.

## Existing provider receipt — do not replay

Root independently tested the additive session lifecycle migration in PostgreSQL/PGlite, then installed exact SHA256 `8d5c8421763ef1e654a41756b930b77b480a2b72acc819542c34d1cd414ee433` on `fqcbfnktdvqojyezxeis` as `20261220111423_adigunaibible_session_lifecycle`. Both existing production/preview schemas were verified for expiry, confirmation, revocation, isolation and ACL. Baseline account migrations were not replayed. No new secret, service, billing or real email was introduced by this agent.

## Limits and next slice

This does not certify hosted two-account privacy or complete the account-and-saving standard. Account-owned profile/image CRUD, actual cloud project storage, and explicit named browser/native-file destinations across each native workspace remain unfinished. Existing exports remain real native formats; they must not be described as cloud saves. No fake cloud controls were added. Local component/transport tests are separate from live authentication acceptance.

## Local verification

- Stable owner/OTP/reset/guest expiry, revocation result, body streaming, localisation and scope model tests pass.
- Native transaction/revision/media storage contract tests pass after owner-aware fixture adaptation.
- Actual browser A/logout/B/logout/A and unknown legacy quarantine, guest export/loss warning/reload/duplicate checks pass using synthetic verified-account transport. On-demand local data transport serves exact tracked Git source bytes to avoid duplicating a327MB dataset; it supplies no placeholder content. Normal CI uses the full production build/data.
- TypeScript and ESLint pass. Full production build/e2e remain required in normal CI before merge.
