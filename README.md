# aprodhomme.github.io

Ce dépôt public ne contient que le workflow GitHub Pages de `https://arnaudprodhomme.dev` et son script de contrôle. Aucun rapport n'y est commité : le contenu vit dans le dépôt privé `aprodhomme/publications`.

## Fonctionnement

`deploy.yml` se lance uniquement à la main, avec le SHA Git complet (40 caractères) d'un commit de `publications` :

```bash
gh workflow run deploy.yml --repo aprodhomme/aprodhomme.github.io -f "publication_sha=<SHA complet>"
```

1. Le SHA est validé (40 caractères hexadécimaux en minuscules).
2. Le commit exact est extrait de `publications` avec une clé de déploiement en lecture seule (secret `PUBLICATIONS_DEPLOY_KEY`), sans persistance des identifiants.
3. `scripts/verify-publication.sh` vérifie que `HEAD` égale le SHA demandé, que `publications.json` annonce `arnaudprodhomme.dev`, que chaque `site/<slug>/index.html` correspond à son SHA-256, qu'aucun fichier ou dossier n'est hors manifeste, qu'il n'y a aucun lien symbolique et que `site/` reste sous 900 Mo.
4. Seul `site/` est publié, dans l'environnement `github-pages`.

Déployer l'ancien SHA d'une version précédente rétablit cette version.

## Limite

Une page retirée peut rester dans un artefact ou un cache GitHub pendant leur durée de rétention.
