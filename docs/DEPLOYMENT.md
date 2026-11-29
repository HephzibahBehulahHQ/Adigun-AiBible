# Deployment

The public hostname is adigun-aibible.hephzibahbehulah.com. The Cloudflare production Worker `adigunaibible-product` serves its own static assets from `dist/` and handles the account and reader-translation endpoints. GitHub Actions separately validates pull requests and publishes the Pages origin. A Pages deployment does not update the Worker's assets.

## Production release

1. Check out the intended main revision and use Node.js 24, Python 3, and `npm ci` with the committed lockfile.
2. Run `npm run check` and the desktop and mobile Chromium suite against the production build.
3. Inspect the Worker bundle with `wrangler deploy --env production --dry-run`. From an authorized Cloudflare session, deploy with `wrangler deploy --env production --keep-vars`.
4. Verify `/build-info.json` on the public hostname against the deployed commit. Run the live browser verifier with `ADIGUN_DEPLOYED_URL` and `ADIGUN_EXPECTED_COMMIT` set. It checks the full edition fingerprint and the Genesis and Revelation reader boundaries.

Keep deployment credentials in the authorized account or CI secret store. Preserve existing production variables and private reader records when releasing or rolling back.
