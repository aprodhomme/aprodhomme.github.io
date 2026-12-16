# aprodhomme.github.io

Ce dépôt public ne contient que le workflow GitHub Pages de `https://arnaudprodhomme.dev` et son script de contrôle. Aucun rapport n'y est commité : le contenu vit dans le dépôt privé `aprodhomme/publications`.

## Fonctionnement

`deploy.yml` se lance uniquement à la main, avec le SHA Git complet (40 caractères) d'un commit de `publications` :

```bash
gh workflow run deploy.yml --repo aprodhomme/aprodhomme.github.io -f "publication_sha=<SHA complet>"
```

1. Le SHA est validé (40 caractères hexadécimaux en minuscules).
2. Le commit exact est extrait de `publications` avec une clé de déploiement en lecture seule (secret `PUBLICATIONS_DEPLOY_KEY`), sans persistance des identifiants.
3. `scripts/verify-publication.sh` vérifie que `HEAD` égale le SHA demandé, que `publications.json` a exactement la forme du contrat (clés, types, schéma 1, domaine `arnaudprodhomme.dev`), que `index.html`, `robots.txt` et `sitemap.xml` sont présents, que chaque `site/<slug>/index.html` correspond à son SHA-256, qu'aucun fichier ou dossier n'est hors manifeste, qu'il n'y a aucun lien symbolique et que `site/` reste sous 900 Mo.
4. `scripts/check-html.ts` rejoue sur chaque HTML le contrôle de confidentialité de la construction locale (liste blanche de balises et d'attributs, aucune ressource chargée, aucune durée ni repère horaire). `scripts/privacy-guard.ts` est une copie identique du fichier `src/core/privacy-guard.ts` de `plaud-life` : un test l'impose, et toute modification se fait dans la source puis se recopie ici.
5. Seul `site/` est publié, dans l'environnement `github-pages`.

Déployer l'ancien SHA d'une version précédente rétablit cette version.

## Limite

Une page retirée peut rester dans un artefact ou un cache GitHub pendant leur durée de rétention.
