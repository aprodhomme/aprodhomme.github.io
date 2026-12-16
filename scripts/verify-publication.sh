#!/usr/bin/env bash
# Contrôle le clone de aprodhomme/publications avant tout déploiement Pages.
# Usage : verify-publication.sh <SHA complet de 40 caractères> <dossier du clone>
# Ne lit que des fichiers locaux. N'écrit rien, n'affiche aucun contenu de rapport.
set -euo pipefail

fail() { echo "refus : $1" >&2; exit 1; }

expected="${1-}"
dir="${2-}"

[[ "$expected" =~ ^[0-9a-f]{40}$ ]] || fail "SHA complet de 40 caractères hexadécimaux en minuscules attendu"
[[ -n "$dir" && -d "$dir" ]] || fail "dossier du clone introuvable"

head="$(git -C "$dir" rev-parse HEAD 2>/dev/null)" || fail "dépôt Git illisible"
[[ "$head" == "$expected" ]] || fail "le commit extrait ($head) diffère du SHA demandé ($expected)"

manifest="$dir/publications.json"
site="$dir/site"
[[ -f "$manifest" ]] || fail "publications.json absent"
[[ -d "$site" ]] || fail "site/ absent"

[[ "$(jq -r '.schema' "$manifest")" == "1" ]] || fail "manifeste : schema 1 attendu"
[[ "$(jq -r '.domain' "$manifest")" == "arnaudprodhomme.dev" ]] || fail "manifeste : domaine arnaudprodhomme.dev attendu"

if [[ -n "$(find "$site" -type l -print -quit)" ]]; then fail "lien symbolique dans site/"; fi

sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi
}

slugs=()
while IFS=$'\t' read -r slug path sum; do
  [[ "$slug" =~ ^[a-z0-9]+(-[a-z0-9]+)*$ ]] || fail "manifeste : slug invalide"
  [[ "$path" == "$slug/" ]] || fail "manifeste : path divergent pour $slug"
  [[ "$sum" =~ ^[0-9a-f]{64}$ ]] || fail "manifeste : empreinte mal formée pour $slug"
  file="$site/$path""index.html"
  [[ -f "$file" ]] || fail "$slug : index.html absent"
  [[ "$(sha256_of "$file")" == "$sum" ]] || fail "$slug : empreinte différente du manifeste"
  slugs+=("$slug")
done < <(jq -r '.collections[] | [.slug, .path, .sha256] | @tsv' "$manifest")

for entry in "$site"/*; do
  name="$(basename "$entry")"
  if [[ -d "$entry" ]]; then
    listed=0
    for s in "${slugs[@]-}"; do [[ "$s" == "$name" ]] && listed=1; done
    [[ $listed -eq 1 ]] || fail "dossier hors manifeste : $name"
    [[ "$(find "$entry" -type f | wc -l | tr -d ' ')" == "1" ]] || fail "$name : fichier inattendu"
  else
    case "$name" in
      index.html|robots.txt|sitemap.xml) ;;
      *) fail "fichier inattendu à la racine de site/ : $name" ;;
    esac
  fi
done

# Limite des sites GitHub Pages : 1 Go.
size="$(du -sk "$site" | cut -f1)"
(( size < 900000 )) || fail "site/ dépasse 900 Mo"

echo "publication ${expected} cohérente : ${#slugs[@]} collection(s)"
