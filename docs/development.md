# Development

See [CONTRIBUTING.md](../CONTRIBUTING.md) and [AGENTS.md](../AGENTS.md) (the code, its
rules and step-by-step recipes; coding assistants read it on their own).

```sh
npm install
npm test             # unit tests (vitest)
npm run typecheck
npm run build        # bundles → custom_components/homeslice/frontend/ (card and editor)
npm run deploy       # build and copy to Home Assistant over SSH (settings in .deploy.env)
```

The repository itself doesn't contain the built frontend; `npm run build` builds it.

Private house files go into `houses/` (ignored by git); `npm test` validates them too.

## Browser tests

```sh
npm run test:browser   # build, then click through the card in headless Chromium (fake hass, Playwright)
HOMESLICE_HA_URL=ws://host:8123/api/websocket node scripts/snapshot-hass.mjs houses/home.yaml
                       # private fixture from a real HA, used by test:browser
HOMESLICE_HA_HTTP=http://host:8123 HOMESLICE_DASHBOARD=/dashboard-x/house node scripts/e2e-ha.mjs
                       # read-only check against a real HA dashboard
```

Screenshots land in `test-results/`.

The README's pictures show the demo house (`npm run dev`) and are made by
`node scripts/showcase.mjs`.

## Integration tests

Python, Home Assistant's own test framework:

```sh
scripts/python-env.sh   # .venv with Home Assistant's test framework, bluetooth versions as Home Assistant pins them
.venv/bin/python -m pytest
```

## Adding furniture

Library pieces are checked automatically (`npm test`, `frontend/assets.test.ts`): each
built-in piece builds at several sizes, fits its box, stays under a triangle budget and
has its names, aliases and pictures; every type has a default piece. After adding or
changing a piece, run `node scripts/thumbnails.mjs` (pictures) and
`node scripts/library-sheet.mjs` for an overview page (`test-results/library.html`). While
drawing one, `node scripts/preview-models.mjs <piece>:option=value` shows it large from four sides
in `test-results/preview/`, and once more in a check shading: magenta is a face seen from its
back (inside out), yellow a normal pointing away.

## Releasing

Publish a GitHub release with a tag like `v0.1.0`. The *Release* workflow builds the
frontend, sets that version in `manifest.json` and attaches `homeslice.zip`, which HACS
installs and offers as an update.

Since 0.1.0 the house format only grows. `tests/frozen/<version>/` keeps houses saved by
releases, and both validators and the editor must open them without errors
(`frontend/model/frozen.test.ts`, `tests/test_validate.py`): a change that breaks one
needs a way for the old file to keep working (an alias, like `FOLDED` in
`frontend/model/modern.ts`). Add a folder for each release that adds to the format.
