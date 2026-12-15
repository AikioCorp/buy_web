# Site Buymore sur Coolify

Cette configuration utilise le dépôt Buy_Web comme contexte Docker.

## Réglages de l'application

- Build Pack : Dockerfile.
- Base Directory : `/` si le dépôt contient directement Buy_Web ; `/Buy_Web` si le dépôt contient tout le projet.
- Dockerfile Location : `/Dockerfile` (dans le dossier de base).
- Ports Exposes : `8080`.
- Contrôle de santé HTTP : `/health`, port `8080`.
- Domaine : le domaine HTTPS du site choisi dans Coolify.

## Variable de compilation obligatoire

Configurer `VITE_API_BASE_URL` avec l'origine HTTPS publique de l'API, sans `/api` ni barre finale. L'activer pour la compilation (Build Variable). Exemple fictif : `https://api.example.com`.

Cette valeur est publique et intégrée au JavaScript. Ne jamais y mettre de secret. Une modification exige une nouvelle compilation. Les fichiers `.env` locaux sont exclus du contexte Docker.

Le site utilise Nginx sur 8080, avec repli vers index.html pour React Router. Coolify gère le HTTPS. Le conteneur du site ne relaie pas l'API : le navigateur appelle directement VITE_API_BASE_URL.

## Vérification manuelle avec Docker démarré

Depuis Buy_Web :

```powershell
docker build --build-arg VITE_API_BASE_URL=https://api.example.com -t buymore-web:local .
docker run --rm --name buymore-web-local -p 8080:8080 buymore-web:local
```

Ouvrir http://localhost:8080 et une route interne directement ; /health doit répondre 200. L'URL d'API ci-dessus est un exemple à remplacer.

Les fichiers ont été préparés localement. Aucun commit, envoi Git ou déploiement n'a été effectué. Les corrections produit restent suivies séparément.
