# Adigun-AiBible agent instructions

## Adigun Edition

Adigun is creating an original English Bible edition called **Adigun Edition**. Treat it as its own Bible version throughout authoring, data, and product work. Do not describe, classify, or display it as a paraphrase, secondary overlay, or third-party edition. In the reader, show only the selected version's own text; show other versions only when the reader explicitly opens the 2–5 parallel versions feature. Never substitute another edition's wording for missing Adigun text.

### Shared text source and rules

- Translate from the project's pinned World English Bible source: `data/manifest.json` and `data/books/{BOOKID}.json`. The WEB publisher states the text is public domain and permits adaptation and redistribution, provided changed text is not called the World English Bible: https://ebible.org/engwebp/copyright.htm.
- Produce original Adigun wording. Do not copy another modern translation or any third-party Bible edition content.
- Cover every book, chapter, and verse in the WEB 66-book manifest. Preserve canonical book IDs, order, chapter numbers, verse numbers, quotations, speakers, names, events, and meaning. Add no missing text, doctrines, events, or placeholders.
- Write every chapter in the unmistakable Gen Z voice of the owner-approved Genesis 1:1–5 sample. Use spoken cadence, natural youth phrasing, relaxed dialogue, vivid idioms, and fitting emojis woven through the verses across the chapter. The wording must feel distinct from generic modern English. Let each speaker, scene, and emotion guide the phrasing and emoji choices. Keep each verse faithful to its source meaning and add no events, doctrine, or claims. Do not use racial slurs or hate speech.
- Preserve one record per pinned WEB verse position. For a position where the pinned WEB text is exactly empty, keep the number and sourceRef, use an empty text string, and list the verse number in the chapter’s sourceGaps array. All other records need complete, nonempty original Adigun text. Keep numbering discrepancies explicit.
- Keep the owner-approved Genesis 1:1–5 wording exactly as shown in the current sample in `content/genz/ot/GEN/01.json`; the owner has approved this as the project's voice reference.
- The installed edition ID is `adigun-edition`; source ID is `eng-web`. Existing authoring files may retain their legacy `adigun-genz` source ID until they are migrated. Do not use the old editorial-overlay data as the edition corpus; integrate the text through the dedicated edition pipeline.

### Canonical book order and conflict prevention

- Agent 1 owns Matthew through Acts in canonical order. Agent 2 owns Revelation through Romans in reverse order. Agent 3 owns Malachi through Daniel in reverse order. Primary Codex owns Jeremiah through Ezekiel in canonical order and integrates the canon. These ranges are exclusive. Finish and validate each book before starting the next in its lane.
- Before authoring any book, inspect the current main repository for existing chapters. Reuse complete, source-aligned chapters; author only the missing chapters. Do not duplicate completed work or infer completion from another agent's report.
- Verify New Testament files against the pinned WEB manifest, recover sound existing wording, and repair missing or unusable records. Review the retained chapters for the required voice.
- Each chapter file uses `schemaVersion`, `editionId`, `sourceEditionId`, `sourceManifestSha256`, `bookId`, `bookName`, `chapterNumber`, and a `verses` array with `number`, `sourceRef`, and `text`.
- Each agent edits only its assigned book/chapter files and must not edit the other lane or shared files such as `AGENTS.md`, catalog/manifests, rights registers, editorial records, runtime code, import scripts, tests, or release ledgers. The primary integrator owns shared pipeline changes and final merging.
- Work locally through full-canon validation, before any merge or deployment. Report exact book, chapter, and verse counts. After local validation, release in controlled increments. Any staged reader portion must identify exactly what it contains. Verify the deployed full canon before calling the release complete.
