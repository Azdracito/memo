# Memo

Application de notes personnelle et auto-hébergée : notes texte et listes à cocher, avec couleurs, épingles, archives, corbeille et recherche. Connexion via **OpenID Connect**, un seul utilisateur, et les notes se retrouvent depuis n'importe quel appareil.

- **Serveur** : Bun 1.4 + Hono 4 + SQLite intégré à Bun. Deux dépendances seulement (`hono`, `openid-client`).
- **Interface** : Svelte 5 + Vite (dossier `web/`, compilé dans `dist/`), installable sur l'écran d'accueil du téléphone. Import de notes Google Keep (Takeout) et .txt / .md.
- **Docker** : un conteneur `oven/bun:1.4-alpine` (l'interface y est compilée au build), un volume.

## Démarrage

```bash
cp .env.example .env      # remplir PUBLIC_URL, OIDC_* et ALLOWED_EMAILS
docker compose up -d --build
```

Ouvrez ensuite `PUBLIC_URL` : vous êtes redirigé vers votre fournisseur d'identité.

### Côté fournisseur OpenID

| Réglage | Valeur |
|---|---|
| Type | Confidentiel (avec secret) ou public (PKCE seul, `OIDC_CLIENT_SECRET` vide) |
| Redirect URI | `https://notes.example.com/auth/callback` |
| Post-logout redirect URI | `https://notes.example.com/` |
| Scopes | `openid profile email` |

Seul le protocole standard est utilisé : Authelia, Authentik, Keycloak, Pocket ID, Zitadel, Kanidm, Google, etc. devraient fonctionner tels quels.

Servez Memo en **HTTPS** derrière votre reverse proxy (Caddy, Traefik, Nginx…) : aucun réglage particulier n'est nécessaire.

## Variables d'environnement

| Variable | Obligatoire | Défaut | Rôle |
|---|---|---|---|
| `PUBLIC_URL` | oui | — | URL publique (redirect URI, protection CSRF, cookie `Secure` si https) |
| `OIDC_ISSUER` | oui | — | URL de l'émetteur |
| `OIDC_CLIENT_ID` | oui | — | Identifiant du client |
| `OIDC_CLIENT_SECRET` | non | — | Secret du client |
| `ALLOWED_EMAILS` | oui | — | Votre e-mail : tout autre compte est refusé |
| `OIDC_SCOPES` | non | `openid profile email` | |
| `SESSION_DAYS` | non | `30` | Durée avant de devoir se reconnecter |
| `PORT` / `DATA_DIR` | non | `3000` / `/data` | |

## Sauvegarde

Tout tient dans `./data/notes.sqlite`. Pour une copie cohérente sans arrêter le service :

```bash
docker compose exec memo bun -e "require('bun:sqlite').Database.open('/data/notes.sqlite').exec(\"VACUUM INTO '/data/backup.sqlite'\")"
```

## Architecture

```
src/
  main.ts                        point d'entrée : choisit les implémentations et les assemble
  app.ts                         HTTP : en-têtes de sécurité, CSRF, routes, fichiers statiques
  config.ts                      lecture et validation de l'environnement
  ports.ts                       interfaces : NoteRepository, SessionStore, IdentityProvider
  domain/note.ts                 validation d'une note
  infra/sqlite.ts                ouverture de la base + migrations
  infra/sqliteNoteRepository.ts
  infra/sqliteSessionStore.ts
  infra/oidcProvider.ts          OpenID Connect (code + PKCE) avec openid-client
  http/authRoutes.ts             /auth/login, /auth/callback, /auth/logout
  http/apiRoutes.ts              /api/me, /api/notes
web/                             interface (Svelte 5 + Vite), compilée dans dist/
  index.html                     coquille HTML + icônes (sprite SVG)
  public/                        copié tel quel : theme.js (thème appliqué avant l'affichage), manifest, icônes
  src/App.svelte                 assemble l'écran
  src/components/                Header, Nav, NoteList, NoteCard, Editor, Sheet, Fab, Toast, Icon
  src/lib/                       logique sans affichage : notes, envoi au serveur, historique des écrans, import
tests/                           tests unitaires + parcours OIDC complet avec un faux fournisseur
```

**API** (toutes les routes demandent une session) :

| Méthode | Route | Rôle |
|---|---|---|
| `GET` | `/api/notes` | Toutes les notes |
| `PUT` | `/api/notes/:id` | Créer ou modifier (`{ data, updated, base }`) ; `409` si modifiée ailleurs depuis `base` |
| `DELETE` | `/api/notes/:id` | Supprimer définitivement |
| `GET` | `/api/me` | Nom et e-mail connectés |

Chaque modification indique au serveur la version de la note dont elle part (`base`). Si la note a changé sur un autre appareil depuis, le serveur refuse (`409`, avec sa version) au lieu d'écraser : l'interface garde la version du serveur et range la sienne dans une copie « (conflit) ». L'interface recharge les notes au retour sur l'onglet et toutes les 30 s, y compris la note ouverte si elle n'a pas de modification en cours.

**Sécurité.** Flux authorization code + PKCE + `state`. Le cookie de session est `HttpOnly`, `SameSite=Lax` et `Secure` ; seule son empreinte SHA-256 est stockée. Les écritures venant d'un autre site sont refusées, une CSP interdit tout script externe ou inline, et le conteneur tourne en utilisateur non root.

**SOLID.** Chaque module n'a qu'une responsabilité. Les routes dépendent des interfaces de `ports.ts`, et seul `main.ts` connaît SQLite et openid-client.

## Développement

```bash
bun install
bun test           # 18 tests, dont un parcours OIDC complet
bun run dev        # serveur sur :3000, avec un .env renseigné
bun run dev:web    # interface sur :5173, qui relaie /api et /auth vers :3000
bun run build      # web/ → dist/, que le serveur sert
```

## Raccourcis clavier (PC)

`c` nouvelle note · `l` nouvelle liste · `/` rechercher · `Échap` fermer
