# app-model-editor — model editor with semantic profile (workstream 2)

Spec: `spec/app-shape-editor.md` rev 4, §4 (screens 1–5, milestones J5–J7). Repository **independent** of the
frontend: vanilla Web Components, zero dependencies, ES modules. English pivot (R2.1), locales in
`src/locales/` (`?lang=fr`).

## Positioning

The editor manipulates the **model fragment** (source of truth) and shows the **compiled SHACL in
read-only** (R2.3 — never presented as editable). No server-side persistence of its own:
everything goes through the existing APIs — `ext/shacl` (contracts, fragments, index, validation) and the
E11 admin channel (`POST /admin/apps`). Drafts live in `localStorage` only (R2.2),
nothing is sent to the server without explicit confirmation (screen 5).

## Screens (J5, J6, J7 delivered)

The AI assistant (J7, `feat/j7-ai-assistant`) calls the workstream 5 endpoint (`?ai=<url>`) ;
every fragment proposal is validated against annex A v0.4 **before** being proposed, and
goes through the arbitration journal (accepted/refused, never applied silently — C11).

| Screen | Status | Contents |
|---|---|---|
| 1 — Gallery | ✅ J5 (`feat/j5-gallery-model-card`) | Sources via `GET /shapes/` (F3.6), state incl. `replaced` via `supersedes` (R1.6/C13), semantic coverage per fragment (F3.5), filters slug/state/unannotated field |
| 2 — Model card | ✅ J5 | Tables as tabs, fields (type, cardinality, closed values, FK), semantic column, Turtle contract read-only + hash, JSON source in expert mode |
| 3 — Semantic profile | ✅ J6 (`feat/j6-semantic-profile-editor`) | Guided/expert modes, annex A v0.4 validation on input (`src/lib/schema.js`), continuous invariants, AI arbitration journal (C11) |
| 4 — Test zone | ✅ J6 | Plain-language schema validation, draft contract preview via `POST /shacl/preview` + diff, sample dataset replayed (mini-regression F5.1) |
| 5 — Publish | ✅ J6 | Fragment diff + contract diff + sample replay, `MINOR`/`MAJOR` bump kind (enum values), `supersedes` in the fragment, `POST /admin/apps` (409 E11 v1 handled) |

## Integration in the UI (embedded web component)

The editor has **no server of its own**: it is a library of vanilla web components,
embedded in the host app (`app-supervision`), like `@facis/app-ui-editor`.

```js
import '@facis/app-model-editor';            // registers <app-model-editor>
import '@facis/app-model-editor/styles.css';
```

```html
<app-model-editor base="https://api.example.com/" lang="fr" ai-endpoint="https://…/assistant"></app-model-editor>
```

- `base`: origin of the fap-ldp API (default = same origin). The `ext/shacl` routes
  (`/shapes`, `/shapes/`, `/fragment`, `/apps/<slug>/shapes|fragment|validate`,
  `/shacl/preview`) go through the caddy root `handle` → ORCE → `ext/shacl` middleware
  (reserved in core by patch A.2): no caddy change.
- `fetcher`: by default `window.sibStore.fetchAuthn` (host app auth), otherwise `fetch` +
  `Authorization: Bearer <token>`.
- **All data lives on fap-ldp**: fragments in `app.app_packages` (read via
  `ext/shacl`), SHACL contracts compiled server-side, writes via E11 `POST /admin/apps`.
  No own storage; only drafts are in `localStorage` (R2.2).
- Menu: `model-editor` route in the host app's `orbit.json` + `app.features` line
  (`route='/model-editor'`, `in_menu=true`, `role_min='admin'` — publishing is
  admin-only in v1; reading contracts is open to any authenticated user).

## Dev / tests

```bash
npm test    # node --test tck/  (pure logic: annex A v0.4 schema, diff, arbitration, router, mocked API)
```

In dev, it is embedded in the host app (`app-supervision`, `npm run dev`); no standalone
server.
