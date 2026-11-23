# app-model-editor — éditeur de modèles avec profil sémantique (chantier 2)

Spec : `spec/app-shape-editor.md` rev 4, §4 (écrans 1–5, jalons J5–J7). Dépôt **indépendant** du
front : Web Components vanilla, zéro dépendance, ES modules. Anglais pivot (R2.1), locales dans
`src/locales/` (`?lang=fr`).

## Positionnement

L'éditeur manipule le **fragment de modèle** (source de vérité) et montre la **SHACL compilée en
lecture seule** (R2.3 — jamais présentée comme éditable). Aucune persistance propre côté serveur :
tout passe par les API existantes — `ext/shacl` (contrats, fragments, index, validation) et le
canal admin E11 (`POST /admin/apps`). Les brouillons vivent en `localStorage` uniquement (R2.2),
aucun envoi au serveur sans confirmation explicite (écran 5).

## Écrans (J5, J6, J7 livrés)

L'assistant IA (J7, `feat/j7-ai-assistant`) appelle le endpoint du chantier 5 (`?ai=<url>`) ;
toute proposition de fragment est validée contre l'annexe A v0.4 **avant** d'être proposée, et
passe par le journal d'arbitrage (accepté/refusé, jamais appliqué en silence — C11).

| Écran | Statut | Contenu |
|---|---|---|
| 1 — Galerie | ✅ J5 (`feat/j5-gallery-model-card`) | Sources via `GET /shapes/` (F3.6), état incl. `replaced` via `supersedes` (R1.6/C13), couverture sémantique par fragment (F3.5), filtres slug/état/champ non annoté |
| 2 — Fiche de modèle | ✅ J5 | Tables en onglets, champs (type, cardinalité, valeurs fermées, FK), colonne sémantique, contrat Turtle en lecture seule + hash, source JSON en mode expert |
| 3 — Profil sémantique | ✅ J6 (`feat/j6-semantic-profile-editor`) | Modes guidé/expert, validation annexe A v0.4 à la saisie (`src/lib/schema.js`), invariants continus, journal d'arbitrage IA (C11) |
| 4 — Zone de test | ✅ J6 | Validation schéma en langage clair, preview contrat brouillon via `POST /shacl/preview` + diff, jeu d'essai rejoué (mini-régression F5.1) |
| 5 — Publication | ✅ J6 | Diff fragment + diff contrat + rejou échantillons, MINEUR/MAJEUR, `supersedes` dans le fragment, `POST /admin/apps` (409 E11 v1 géré) |

## Lancer en dev

```bash
npm run serve          # http://localhost:8080/  (?base=https://<pod>/&lang=fr)
npm test               # node --test tck/  (logique pure + client API mocké)
```

Auth : token Bearer en `localStorage['app-model-editor:token']` (dev) — même canal que le cœur
(§7.6). Côté pod : `ext/shacl` doit être activé et les routes réservées (patch A.2).

## API consommées (contrat `ext/shacl/contracts/ldp-shacl-api-v1.yaml`)

`GET /shapes/` · `GET /shapes` · `GET /fragment` · `GET /apps/<slug>/shapes` ·
`GET /apps/<slug>/fragment` · `POST /apps/<slug>/validate[/<table>]` · `POST /admin/apps` (E11)
