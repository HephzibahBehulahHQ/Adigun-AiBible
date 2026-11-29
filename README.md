# Adigun-AiBible

A Scripture reader and study application from HB Evangelism.

[Open Adigun-AiBible](https://adigun-aibible.hephzibahbehulah.com/)

## Reading

The reader provides 42 Bible editions, including Adigun and the World English Bible. One Quran edition is available in the separate library.

- The complete Adigun Edition contains 66 books, 1,189 chapters, and 31,103 numbered verse records.
- English, Adigun, Deutsch, Yorùbá, and Nigerian Pidgin appear first in the reading choices. The reader retains your choice when you move through verses, chapters, and books.
- Nigerian Pidgin and Gen Z English generate alternate wording from the World English Bible for the selected passage. Installed editions provide complete or source-defined coverage.
- Parallel Versions shows the same selected passage in multiple editions. The edition catalog includes publisher and license details.
- Search, reading plans, bookmarks, notes, saved layouts, and offline downloads support ordinary reading and private study.

## Study tools

Study tools include Law Diary, Gospel comparison, Bible concordance, Hebrew and Greek source study, audio, historical texts, and personal study notebooks. Account sign-in is available from the header. Private study records use browser storage. Export your study records when you need a portable copy.

## Local development

Use Node.js 24 and Python 3. Install locked dependencies with npm ci, start the development server with npm run dev, and validate with npm run check. npm run build writes the production site to dist. npm run preview serves the build. Install Playwright Chromium before running npm run test:e2e.

[Source notices and licenses](docs/SOURCES_AND_LICENSES.md)

[Development specification](docs/specs/Adigun-AiBible_Codex_Master_Prompt.md) · [Deployment](docs/DEPLOYMENT.md)
