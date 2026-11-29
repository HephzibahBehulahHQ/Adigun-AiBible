# Adigun-AiBible project specification

## Production scope

Adigun-AiBible is an HB Evangelism Scripture reader and study application. The installed catalog has 42 entries, comprising 41 Bible entries and one Quran entry. The World English Bible is available through its separate baseline manifest, bringing the reader to 42 Bible editions. Use the edition catalog and source manifests as the authority for coverage. The Adigun Edition has 66 books, 1,189 chapters, and 31,103 numbered verse records, including five explicit gaps in the pinned source.

The reader supports parallel editions, search, offline reading, reading plans, bookmarks, notes, and private study. Study tools include Gospel comparison, Law Diary, concordance, Hebrew and Greek source study, audio, and historical works. Cloudflare hosts the public Worker and its optional account and passage-translation services. See [deployment](../DEPLOYMENT.md) and [source notices](../SOURCES_AND_LICENSES.md).

The application declares 34 view IDs, including the local-only Editorial Workbench. Several study and settings features share a view. The navigation in `src/App.tsx` defines the public menu.

## Implementation rules

- Preserve selected edition, passage range, verse boundaries, and source wording through reading and navigation.
- Keep Bible, Quran, historical works, and independently numbered original-language corpora distinct.
- Keep the published Adigun Edition independent. Author from pinned WEB and keep approved Genesis 1:1–5 wording, the conversational voice, and fitting emojis. Preserve explicit source gaps.
- Display source attribution, license conditions, availability, and meaningful reader status. Keep internal copy and editorial workflows out of the public reader.
- Keep the editorial research inventory separate from approved publication and preserve reviewer and provenance checks.
- Use Node 24, Python 3, and the committed lockfile. Verify source integrity, type checking, browser behavior, and the public release receipt before reporting a deployment.

## Appendix A: Audit of the original comparison examples

The 50 research leads below are preserved as editorial source records.

| ID | Original research lead |
| --- | --- |
| 01 | Genesis 1:1 | 6:101 |
| 02 | Isaiah 45:5 | 112:1–2 |
| 03 | Proverbs 15:3 | 57:4 |
| 04 | 1 Samuel 2:6 | 2:258 |
| 05 | Revelation 1:8 | 57:3 |
| 06 | Luke 1:37 | 2:284 |
| 07 | 1 John 1:5 | 24:35 |
| 08 | Acts 17:25 | 29:6 |
| 09 | Isaiah 40:8 | 18:109 |
| 10 | Psalm 86:15 | 7:156 |
| 11 | Matthew 7:7 | 40:60 |
| 12 | Psalm 145:18 | 50:16 |
| 13 | Proverbs 3:5 | 65:3 |
| 14 | Isaiah 26:3 | 13:28 |
| 15 | 2 Chronicles 15:2 | 2:152 |
| 16 | Romans 12:12 | 2:153 |
| 17 | 1 Corinthians 10:13 | 2:286; distinguish temptation from every kind of hardship |
| 18 | Luke 6:31 | 55:60; thematic connection does not establish identical formulation |
| 19 | Romans 12:21 | 41:34 |
| 20 | Proverbs 21:3 | 4:135 |
| 21 | Ephesians 4:32 | 24:22; preserve the Christ-related qualification |
| 22 | Proverbs 16:18 | 31:18 |
| 23 | James 1:26 | 49:12 |
| 24 | Ephesians 4:29 | 2:83 |
| 25 | Matthew 5:28 | 24:30 |
| 26 | Exodus 20:16 | 25:72 |
| 27 | Leviticus 19:36 | 83:1–3 |
| 28 | Matthew 23:28 | 2:8–9 |
| 29 | John 6:67–68 | 2:256; distinguish a narrative scene from a general proposition |
| 30 | Exodus 20:12 | 17:23 |
| 31 | Isaiah 58:7 | 76:8 |
| 32 | Matthew 6:3 | 2:271 |
| 33 | Psalm 82:3 | 93:9 |
| 34 | Proverbs 11:24 | 2:261 |
| 35 | 1 Corinthians 13:3 | 2:264 |
| 36 | Ezekiel 18:21 | 25:70 |
| 37 | Isaiah 1:18 | 39:53 |
| 38 | 1 Peter 5:8 | 2:208 |
| 39 | Luke 15:7 | 2:222 |
| 40 | James 4:6 | 4:36 |
| 41 | 1 John 2:17 | 57:20; do not introduce simulation theory |
| 42 | Matthew 6:19–20 | 87:17 |
| 43 | Ecclesiastes 12:14 | 99:7–8 |
| 44 | Galatians 6:5 | 35:18; inspect the surrounding argument and meaning of burden |
| 45 | Hebrews 9:27 | 3:185 |
| 46 | Psalm 49:7 in some English editions | 2:48; verify edition-specific Psalm numbering |
| 47 | 1 Corinthians 15:52 | 36:51 |
| 48 | 1 Corinthians 2:9 | Quran 32:17 is a separate candidate; the supplied longer saying belongs to Hadith, Sahih al-Bukhari 3244 |
| 49 | John 6:44 | 28:56 |
| 50 | Luke 24:36 | 36:58; preserve the resurrection-appearance context in Luke |
