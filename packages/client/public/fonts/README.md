# Fonts

The game's three typefaces (set B, "Temple Inscription", chosen by the Owner
on 2026-12-15), served from here so players never fetch them from outside.
Latin subset, as Google Fonts serves it; each is under the SIL Open Font
License 1.1 (the OFL files beside them).

| File | Family | Used for |
| --- | --- | --- |
| marcellus-sc-400.woff2 | Marcellus SC | Titles, names over heads (`--font-display`) |
| spectral-400.woff2, -400-italic, -600 | Spectral | What people say, lore, the Bible (`--font-story`) |
| source-sans-3.woff2 (variable 200-900), -italic | Source Sans 3 | HUD, chat, windows (`--font-ui`) |

`client/src/fonts.ts` waits for them before the world draws its first name,
since Phaser text drawn with a font that has not loaded keeps the fallback.
