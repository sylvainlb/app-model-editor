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

## Intégration dans l'interface (web component embarqué)

L'éditeur n'a **pas de serveur à part** : c'est une bibliothèque de web components vanilla,
embarquée dans l'app hôte (`app-supervision`), comme `@facis/app-ui-editor`.

```js
import '@facis/app-model-editor';            // registers <app-model-editor>
import '@facis/app-model-editor/styles.css';
```

```html
<app-model-editor base="https://api.example.com/" lang="fr" ai-endpoint="https://…/assistant"></app-model-editor>
```

- `base` : origine de l'API fap-ldp (défaut = même origine). Les routes `ext/shacl`
  (`/shapes`, `/shapes/`, `/fragment`, `/apps/<slug>/shapes|fragment|validate`,
  `/shacl/preview`) passent par le `handle` racine de caddy → ORCE → middleware `ext/shacl`
  (réservées côté cœur par le patch A.2) : aucun changement caddy.
- `fetcher` : par défaut `window.sibStore.fetchAuthn` (auth de l'app hôte), sinon `fetch` +
  `Authorization: Bearer <token>`.
- **Toutes les données sont sur fap-ldp** : fragments dans `app.app_packages` (lus via
  `ext/shacl`), contrats SHACL compilés côté serveur, écritures via E11 `POST /admin/apps`.
  Aucun stockage propre ; seuls les brouillons sont en `localStorage` (R2.2).
- Menu : route `model-editor` dans l'`orbit.json` de l'app hôte + ligne `app.features`
  (`route='/model-editor'`, `in_menu=true`, `role_min='admin'` — la publication est
  admin-only en v1 ; la lecture des contrats est ouverte à tout utilisateur authentifié).

## Dev / tests

```bash
npm test    # node --test tck/  (logique pure : schéma annexe A v0.4, diff, arbitrage, router, API mockée)
```

En dev, on l'embarque dans l'app hôte (`app-supervision`, `npm run dev`) ; pas de serveur
standalone.
