/**
 * Contrôle de confidentialité du HTML d'un artefact public. Ce fichier ne dépend de rien : le dépôt public en garde
 * une copie identique (`public-site/scripts/privacy-guard.ts`), exécutée par le workflow avant l'envoi à Pages.
 */

/** Le corps des scripts en ligne (dont le bundle Mermaid) est du code, pas du contenu : il est écarté avant l'analyse. */
const SCRIPT = /<script\b([^>]*)>[\s\S]*?<\/script\s*>/gi;
const STYLE_BODY = /(<style\b[^>]*>)[\s\S]*?(<\/style\s*>)/gi;
const COMMENT = /<!--[\s\S]*?-->/g;

const RULES: { label: string; pattern: RegExp }[] = [
  { label: "script externe (<script src>)", pattern: /<script\b[^>]*\bsrc\s*=/i },
  { label: "image (<img>, <picture>, <svg image>)", pattern: /<(img|picture)\b|<image\b/i },
  { label: "média (<audio>, <video>, <source>, <track>)", pattern: /<(audio|video|source|track)\b/i },
  { label: "contenu embarqué (<iframe>, <object>, <embed>)", pattern: /<(iframe|object|embed)\b/i },
  { label: "ressource liée (<link>)", pattern: /<link\b/i },
  { label: "attribut de chargement (src, srcset, poster, data)", pattern: /\s(src|srcset|poster|data)\s*=/i },
  { label: "ressource CSS (url(), @import)", pattern: /url\s*\((?!\s*["']?#)|@import\b/i },
  { label: "chemin de photos de slides (slides/)", pattern: /["'(=]\s*(\.\.?\/)*slides\//i },
  { label: "chemin de ressources locales (assets/)", pattern: /["'(=]\s*(\.\.?\/)*assets\//i },
  { label: "durée de l'enregistrement (Durée, Duration)", pattern: />\s*(Durée|Duration)\s*:?\s*</i },
  { label: "repère horaire de l'enregistrement (mm:ss, h:mm:ss)", pattern: />\s*(\d{1,2}:)?\d{1,2}:\d{2}\s*</ },
  { label: "titre de slide d'un ancien rapport", pattern: /<h[23]\b[^>]*\bid="[^"]*slide-\d+"/i },
  { label: "marque « non retrouvé » d'un ancien rapport", pattern: /<mark class="nf">/i },
];

const HTML_TAGS = new Set([
  "a", "article", "aside", "b", "blockquote", "body", "br", "code", "details", "div", "em", "figcaption", "figure", "footer",
  "h1", "h2", "h3", "h4", "h5", "h6", "head", "header", "hr", "html", "i", "li", "main", "mark", "meta", "nav", "ol", "p",
  "pre", "script", "section", "small", "span", "strong", "style", "sub", "summary", "sup", "table", "tbody", "td", "tfoot",
  "th", "thead", "title", "tr", "u", "ul",
]);
const SVG_TAGS = new Set([
  "svg", "g", "defs", "path", "polygon", "polyline", "rect", "circle", "ellipse", "line", "text", "tspan", "pattern",
  "lineargradient", "radialgradient", "stop", "clippath", "marker", "desc",
]);
const GLOBAL_ATTR = /^(class|id|lang|dir|role|style|title|open|scope|colspan|rowspan|focusable|hidden|aria-[a-z-]+|data-[a-z0-9-]+)$/;
const SVG_ATTR = new RegExp(
  "^(viewbox|preserveaspectratio|xmlns|version|d|x|y|x1|x2|y1|y2|cx|cy|r|rx|ry|dx|dy|width|height|points|transform|offset|opacity"
  + "|fill|fill-opacity|fill-rule|clip-rule|stroke|stroke-width|stroke-linecap|stroke-linejoin|stroke-dasharray|stroke-dashoffset|stroke-opacity"
  + "|stroke-miterlimit|font-family|font-size|font-weight|font-style|text-anchor|dominant-baseline|letter-spacing|stop-color|stop-opacity"
  + "|marker-start|marker-end|marker-mid|markerwidth|markerheight|markerunits|refx|refy|orient|patternunits|patterntransform|gradientunits"
  + "|gradienttransform|clip-path|vector-effect|paint-order|shape-rendering|textlength|lengthadjust|pathlength)$",
);
/** Attributs propres à une balise, au-delà des attributs globaux. */
const TAG_ATTR: Record<string, RegExp> = {
  a: /^(href|rel|target)$/,
  meta: /^(charset|name|content|http-equiv)$/,
  script: /^type$/,
  th: /^(abbr|headers)$/,
  td: /^headers$/,
};

const TAG = /<(\/?)([a-zA-Z][\w:-]*)((?:\s+[^\s"'<>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>=`]+))?)*)\s*(\/?)>/y;
const ATTR = /\s+([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>=`]+)))?/g;
const SAFE_HREF = /^\s*(#|https?:\/\/|\/(?!\/))/i;

function structureViolations(markup: string, out: string[]): void {
  const add = (label: string) => { if (!out.includes(label)) out.push(label); };
  for (let at = markup.indexOf("<"); at !== -1; at = markup.indexOf("<", at + 1)) {
    const next = markup[at + 1] ?? "";
    if (/^!doctype\s+html\s*>/i.test(markup.slice(at + 1, at + 16))) continue;
    if (!/[a-zA-Z/]/.test(next)) { add("balise malformée"); continue; }
    TAG.lastIndex = at;
    const m = TAG.exec(markup);
    if (!m) { add("balise malformée"); continue; }
    const closing = m[1] === "/";
    const tag = m[2]!.toLowerCase();
    if (!HTML_TAGS.has(tag) && !SVG_TAGS.has(tag)) { add(`balise non autorisée (${tag})`); continue; }
    if (closing) continue;
    for (const a of m[3]!.matchAll(ATTR)) {
      const name = a[1]!.toLowerCase();
      const value = a[2] ?? a[3] ?? a[4] ?? "";
      const ok = GLOBAL_ATTR.test(name) || TAG_ATTR[tag]?.test(name) || (SVG_TAGS.has(tag) && SVG_ATTR.test(name));
      if (!ok || name.startsWith("on")) { add(`attribut non autorisé (${tag} ${name})`); continue; }
      if (tag === "a" && name === "href" && !SAFE_HREF.test(value)) add("lien non autorisé (href hors #, /chemin et http(s))");
      if (tag === "meta" && name === "http-equiv" && value.trim().toLowerCase() !== "content-security-policy") {
        add("meta non autorisé (http-equiv autre que Content-Security-Policy)");
      }
    }
  }
}

/**
 * Motifs interdits dans le HTML d'un artefact partagé : aucune photo, aucun média, aucune ressource chargée,
 * aucune durée ni repère horaire de l'enregistrement, et seules les balises et attributs du rendu des rapports
 * (liste blanche). Seuls les liens `<a href>` vers `#` ou `http(s)` restent permis.
 * Renvoie la liste des motifs trouvés, vide quand le HTML est conforme.
 */
export const artifactPrivacyViolations = (html: string): string[] => {
  const out: string[] = [];
  for (const m of html.matchAll(SCRIPT)) {
    if (/\bsrc\s*=/i.test(m[1] ?? "")) out.push("script externe (<script src>)");
  }
  const content = html.replace(SCRIPT, "<script></script>");
  for (const { label, pattern } of RULES) {
    if (pattern.test(content) && !out.includes(label)) out.push(label);
  }
  structureViolations(content.replace(COMMENT, "").replace(STYLE_BODY, "$1$2"), out);
  return out;
};
