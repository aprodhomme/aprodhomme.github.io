#!/usr/bin/env bash
# Contrôle le clone de aprodhomme/publications avant tout déploiement Pages.
# Usage : verify-publication.sh <SHA complet de 40 caractères> <dossier du clone>
# Ne lit que des fichiers locaux. N'écrit rien, n'affiche aucun contenu de rapport.
# Le contrôle du HTML lui-même est fait ensuite par check-html.ts (même validateur que la construction locale).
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
[[ ! -L "$manifest" ]] || fail "publications.json : lien symbolique refusé"
[[ ! -L "$site" ]] || fail "site/ : lien symbolique refusé"
[[ -f "$manifest" ]] || fail "publications.json absent"
[[ -d "$site" ]] || fail "site/ absent"

# Le manifeste doit avoir exactement la forme du contrat, sans clé en plus ni type différent ; lieu, période, accroche et décompte de l'accueil (place, period, blurb, parts) sont facultatifs.
jq -e '
  (type == "object")
  and ((keys | sort) == ["collections", "domain", "schema"])
  and (.schema == 1)
  and (.domain == "arnaudprodhomme.dev")
  and ((.collections | type) == "array")
  and all(.collections[];
        (type == "object")
        and ((keys - ["blurb", "parts", "period", "place"] | sort) == ["date", "path", "sha256", "slug", "title"])
        and ([.slug, .title, .date, .path, .sha256] | all(type == "string"))
        and ([.place?, .period?, .blurb?] | map(select(. != null)) | all(type == "string"))
        and (((.parts // []) | type) == "array" and ((.parts // []) | all(type == "string"))))
' "$manifest" >/dev/null 2>&1 || fail "manifeste : forme du contrat non respectée (clés, types, schema 1, domaine)"

if [[ -n "$(find "$site" -type l -print -quit)" ]]; then fail "lien symbolique dans site/"; fi

for required in index.html robots.txt sitemap.xml; do
  [[ -f "$site/$required" && ! -L "$site/$required" ]] || fail "fichier obligatoire manquant à la racine de site/ : $required"
done

sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi
}

rows="$(jq -r '.collections[] | [.slug, .path, .sha256] | @tsv' "$manifest")" || fail "manifeste illisible"

slugs=()
if [[ -n "$rows" ]]; then
  while IFS=$'\t' read -r slug path sum; do
    [[ "$slug" =~ ^[a-z0-9]+(-[a-z0-9]+)*$ ]] || fail "manifeste : slug invalide"
    [[ "$path" == "$slug/" ]] || fail "manifeste : path divergent pour $slug"
    [[ "$sum" =~ ^[0-9a-f]{64}$ ]] || fail "manifeste : empreinte mal formée pour $slug"
    file="$site/$path""index.html"
    [[ -f "$file" ]] || fail "$slug : index.html absent"
    [[ "$(sha256_of "$file")" == "$sum" ]] || fail "$slug : empreinte différente du manifeste"
    for known in "${slugs[@]-}"; do [[ "$known" != "$slug" ]] || fail "manifeste : slug en double ($slug)"; done
    slugs+=("$slug")
  done <<< "$rows"
fi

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
