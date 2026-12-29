# Working on Homeslice (for coding assistants and people)

Homeslice is a Home Assistant integration (HACS) that draws a home as an exploded 3D
house: a Lovelace card, an editor (sidebar panel), and a small Python integration that
stores houses, serves the frontend and offers an API (also to AI assistants). Read this
before changing code; `CONTRIBUTING.md` has the setup.

## Map

| Where | What |
|---|---|
| `frontend/model/` | The house format: `types.ts` (input and expanded types, documented), `expand.ts` (input → expanded model, every rule with a fix-it message), geometry, walls, stairs, lights, furniture catalogue (`furniture.ts`, `modern.ts`), `catalog.ts` (what the integration gets) |
| `frontend/render/` | three.js: `scene.ts` (the house), `simple.ts` (built-in shapes), `modern.ts` (Modern furniture drawn in code), `models.ts` (glTF models), `textures.ts` |
| `frontend/card/` | The Lovelace card and its visual config editor |
| `frontend/editor/` | The editor panel (`homeslice-panel.ts`), its operations (`ops.ts`, pure functions on the model), libraries (`library.ts`, `openings.ts`), checklist |
| `frontend/ui/` | Controls the settings share (rows, switches, chips), for the card's editor and the panel |
| `frontend/ha/` | Everything that touches Home Assistant's `hass` object (keep HA internals here) |
| `frontend/i18n/` | `en.json`, `de.json`: every user-visible text, same keys and placeholders |
| `custom_components/homeslice/` | The integration: `store.py` (houses, previous version), `validate.py` (the rules of `expand.ts`, ported), `llm.py` + `guide.md` (AI tools and the guide), `rest_api.py`, `websocket.py`, `assets.py` (Poly Haven and uploaded models), `repairs.py`, `catalog.json` (generated) |
| `assets/` | Generated pictures (`thumbs/`, `plan/`: WebP) |
| `dev/` | Test harness with a fake `hass` (`fake-hass.js`, `harness.html`), fixtures, script entries |
| `scripts/` | Browser tests, thumbnails, catalogue, library sheet and preview, deploy |
| `tests/` | Python tests; `validation_cases.json` (generated, shared by both validators) |
| `.claude/skills/` | Issue triage (`triage-issue`), fixing (`fix-issue`) and pull-request review (`review-pr`): how issues are answered, labelled and fixed, and contributions reviewed |
| `CHANGELOG.md` | What changes for users: *Unreleased* for the next release, then every version (the release notes) |

## Commands

```sh
npm run check            # everything CI runs (below), before every pull request
npm run typecheck
npm test                 # vitest: model, editor ops, i18n, assets, validation cases
npm run test:browser     # build, then the card and editor in headless Chromium (fake hass), files side by side
npx playwright test editor -g "stairs"   # after a build: some files (by name), some tests (-g); --workers, --shard i/n
.venv/bin/python -m pytest
node scripts/thumbnails.mjs   # after changing furniture: library pictures
node scripts/catalog.mjs      # after changing types, kinds, models: custom_components/homeslice/catalog.json
UPDATE_CASES=1 npx vitest run frontend/model/validation.test.ts   # after changing a rule
npm run showcase         # the README's pictures (docs/images/): after changing how things look
node scripts/clips.mjs   # after a build: the editor guide's clips (assets/clips/); names to make only some
```

## Rules

- **A line in the changelog for every change users notice**, under *Unreleased* in
  `CHANGELOG.md`, in the same commit: what's new for users, then what needs their
  attention (renamed things, changed defaults). Link the issue it closes.
- **The house says what is there, a card what it shows of it.** What is the same for every
  card belongs in the house (a room's name on cards, the sensor that measures it); whether
  something shows is a card option (`rooms:`, `values`, `hide`). A card offers only what the
  house has.
- **Two copies of the rules.** `expand.ts` (editor, card) and `validate.py` (API, AI
  tools) must agree: same rules, order and messages. Change both, regenerate the cases
  (`UPDATE_CASES=1 …`), and `pytest tests/test_validate.py` proves the Python side.
- **Every text in every language** (English and German by hand; French, Dutch, Spanish, Italian, Polish, Simplified Chinese need the key too) (`frontend/i18n/*.json`, and
  `custom_components/homeslice/translations/` for the integration); `npm test` checks keys
  and placeholders.
- **Tests with every change**: a unit test for logic (`*.test.ts`, `tests/*.py`), a browser
  test for UI behaviour (Playwright, `tests/browser/*.spec.mjs`: tests in a file build on each
  other and share one page; a new area gets its own file). Look at the screenshots in
  `test-results/` when you change what is drawn; a failed run keeps a trace there too.
- **Pictures in every pull request that changes what people see** (card, editor, furniture):
  the feature at work, before and after where that tells more, and its control in an editor.
  Of a demo or made-up house, never a real home, with real icons (`open(…, { icons: true })` in
  `tests/browser/helpers.mjs`); attached with `gh pr create --attach` (or `gh pr edit`), not committed.
- **Comments say why**, in plain sentences; code reads like its neighbours (lit
  templates, pure functions in `ops.ts`, `this.t()` for texts, `this.n()` for numbers).
- **Never commit or upload a real home or personal data**: `houses/`, `test-results/`,
  `dev/fixtures/private/` are ignored; photos, floor plans, names, addresses, real entity ids
  and pictures showing any of them never go into the repo, issues or pull requests.
- **Generated files are committed** and checked: `assets/thumbs`, `assets/plan`,
  `custom_components/homeslice/catalog.json`,
  `tests/validation_cases.json`.
- **Models never load from other sites.** Uploads and Poly Haven downloads are checked
  (`assets.py`: `check_links`, allowed file types), the browser's loader refuses other
  origins (`allowedModelUrl`), and shipped models are tested in CI.
- **Workflows with write rights never run pull-request code** (see
  `library-preview-comment.yml`).
- The house format is for people and language models: short, slug ids, defaults,
  room-relative positions. New fields get a default, a doc comment in `types.ts`, a line
  in `guide.md` and `docs/yaml.md`.

## Recipes

**A built-in (Modern) furniture piece.** Add the kind to `MODERN_GROUPS` in
`frontend/model/modern.ts` (type, default size, finishes, `accents` for a second colour, mount), its builder to
`BUILDERS` in `frontend/render/modern.ts` (build to the given `w`, `d`, `h` with the finish `f` and accent `a`; centred, back
at −z, on y = 0), names `modern.<kind>` and search words `alias.<kind>` in every `i18n` file, its tags (what it links to
and does when linked: `screen`, `speaker`, `vehicle`, `bin`, `plant`…) in `TAG_RULES` if a rule doesn't
match it already, and mark the parts that react (`part(m, "screen")`, `warmMat`, `b.spinner`, `b.pulser`); if it is the
best piece for its type, it can become the type's default (`DEFAULT_KIND`). Build closed shapes: a
bowl goes up the outside, over the rim and down the inside (no single walls light shines
through); thin open things (shades, cloth, glass) get a double-sided material. Then
`node scripts/thumbnails.mjs`, `node scripts/catalog.mjs`, `npm test` (the asset checks
build it at several sizes, check its box, triangles and pictures).

**A door or window kind.** `OpeningStyle` in `types.ts`, the style lists in `expand.ts`,
`validate.py` and `catalog.ts`, the 3D look in `scene.ts` (walls around openings), the plan
symbol in the panel (`openingSymbol`), a preset with its icon in `editor/openings.ts`,
names in `i18n`, a line in `guide.md`.

**A rule in the house format.** `expand.ts` and `validate.py` (same message), a mutation
in `frontend/model/validation.test.ts`, `UPDATE_CASES=1 …`, both test suites.

**A card option.** `HomesliceCardConfig` in `homeslice-card.ts` (doc comment), its control
in `homeslice-card-editor.ts`, `cardeditor.*` texts, `docs/card.md`.

**A release.** Bump `version` in `package.json` and `custom_components/homeslice/manifest.json`, keep its houses (`node scripts/freeze.mjs X.Y.Z`: `tests/frozen/X.Y.Z`),
let CI pass, then publish a GitHub release with tag `vX.Y.Z` and title `Homeslice X.Y.Z`
(notes: *Unreleased* from `CHANGELOG.md`, which then gets the version as its heading).
Both start with a short summary of the version's major changes: a few plain sentences on
what is new for users, before the list. `release.yml` attaches `homeslice.zip`.

**A change users notice.** A line under *Unreleased* in `CHANGELOG.md`: what's new for
users, then what needs their attention (renamed things, changed defaults).

**A websocket command.** `websocket.py` (admins only if it changes anything), a Python
test in `tests/test_init.py`, and the fake in `dev/fake-hass.js` if the frontend uses it.

## For assistants helping a user set up their home

Don't work from this repository: use the running Home Assistant. Read
`custom_components/homeslice/guide.md` or, better, `GET /api/homeslice/guide` (or the
`homeslice__get_guide` tool) which adds that installation's floors, areas and entities.
