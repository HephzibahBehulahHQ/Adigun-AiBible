# Deployment

The public hostname is adigun-aibible.hephzibahbehulah.com. The Cloudflare production Worker `adigunaibible-product` serves its static assets from `dist/` and handles the account and reader-translation endpoints. GitHub Actions validates pull requests and deploys verified main builds through the `cloudflare-production` environment. The production release is independent of GitHub Pages.

## Production release

1. Merge the change to `main` once its checks pass. A manual run from `main` is also supported.
2. The workflow uses Node.js 24, the committed lockfile, and Python 3 to build and test the release. It deploys the same tested artifact with the production account variable and API token from the GitHub environment.
3. The workflow checks `/build-info.json` against the deployed commit, confirms the internal prompt URL is gone, and verifies all 66 books and the Genesis and Revelation reader boundaries in desktop and mobile Chromium.

Keep deployment credentials in the authorized account or CI secret store. Preserve existing production variables and private reader records when releasing or rolling back.
