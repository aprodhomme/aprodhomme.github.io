// Rejoue le contrôle de confidentialité de la construction locale sur chaque HTML de site/.
// Usage : bun check-html.ts <dossier site>   (exit 0 conforme, 1 refus)
// N'affiche que le chemin des fichiers fautifs et le nom des motifs, jamais le contenu des pages.
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { artifactPrivacyViolations } from "./privacy-guard.ts";

const root = process.argv[2];
if (!root) {
  console.error("usage : bun check-html.ts <dossier site>");
  process.exit(1);
}
if (!lstatSync(root, { throwIfNoEntry: false })?.isDirectory()) {
  console.error(`refus : dossier introuvable : ${root}`);
  process.exit(1);
}

function* htmlFiles(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`lien symbolique : ${relative(root!, path)}`);
    if (entry.isDirectory()) yield* htmlFiles(path);
    else if (entry.name.toLowerCase().endsWith(".html")) yield path;
  }
}

let count = 0;
let refused = 0;
try {
  for (const file of htmlFiles(root)) {
    count++;
    const violations = artifactPrivacyViolations(readFileSync(file, "utf8"));
    if (violations.length > 0) {
      refused++;
      console.error(`refus : ${relative(root, file)} : ${violations.join(" ; ")}`);
    }
  }
} catch (error) {
  console.error(`refus : ${(error as Error).message}`);
  process.exit(1);
}
if (count === 0) {
  console.error("refus : aucun fichier HTML à contrôler");
  process.exit(1);
}
if (refused > 0) process.exit(1);
console.log(`${count} fichier(s) HTML conformes au contrôle de confidentialité`);
