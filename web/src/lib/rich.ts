/*
 * Texte mis en forme d'une note (`rich: true`), rangé en texte simple ligne par ligne :
 *   « # » titre, « ## » sous-titre en début de ligne ; *gras*, _italique_, +souligné+ ;
 *   \ devant * _ + # \ pour un caractère tel quel.
 * Chaque marque bascule une seule mise en forme, donc l'ordre et les marques collées ne sont jamais ambigus.
 * Le HTML produit est entièrement échappé : seules les balises div, h1, h2, b, i, u, br en sortent.
 */

type Fmt = { b: boolean; i: boolean; u: boolean };
const MARK = { "*": "b", _: "i", "+": "u" } as const;

const html = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const esc = (s: string) => s.replace(/[\\*_+#]/g, "\\$&");

/** Texte simple → texte mis en forme (rien n'est interprété). */
export const fromPlain = (text: string) => text.split("\n").map(esc).join("\n");

function line(md: string): { tag: "div" | "h1" | "h2"; rest: string } {
  if (md.startsWith("## ")) return { tag: "h2", rest: md.slice(3) };
  if (md.startsWith("# ")) return { tag: "h1", rest: md.slice(2) };
  return { tag: "div", rest: md };
}

/** Parcourt une ligne : appelle `run` pour chaque morceau de texte avec sa mise en forme. */
function scan(s: string, run: (text: string, f: Fmt) => void) {
  const f: Fmt = { b: false, i: false, u: false };
  let buf = "";
  const flush = () => {
    if (buf) run(buf, { ...f });
    buf = "";
  };
  for (let k = 0; k < s.length; k++) {
    const c = s[k]!;
    if (c === "\\" && k + 1 < s.length) buf += s[++k];
    else if (c in MARK) {
      flush();
      const key = MARK[c as keyof typeof MARK];
      f[key] = !f[key];
    } else buf += c;
  }
  flush();
}

/** Texte mis en forme → HTML (échappé) pour l'éditeur et l'aperçu des cartes. */
export function toHtml(md: string): string {
  return md
    .split("\n")
    .map((l) => {
      const { tag, rest } = line(l);
      let out = "";
      scan(rest, (t, f) => {
        let h = html(t);
        if (f.u) h = `<u>${h}</u>`;
        if (f.i) h = `<i>${h}</i>`;
        if (f.b) h = `<b>${h}</b>`;
        out += h;
      });
      return `<${tag}>${out || "<br>"}</${tag}>`;
    })
    .join("");
}

/** Texte sans mise en forme (recherche, copie, passage en cases à cocher). */
export function plain(md: string): string {
  return md
    .split("\n")
    .map((l) => {
      let out = "";
      scan(line(l).rest, (t) => (out += t));
      return out;
    })
    .join("\n");
}

const BLOCK = new Set(["DIV", "P", "H1", "H2", "H3", "H4", "H5", "H6", "LI", "UL", "OL", "BLOCKQUOTE", "PRE"]);

/** Contenu de la zone éditable → texte mis en forme. */
export function toMarkup(root: HTMLElement): string {
  const lines: string[] = [];
  let cur: string | null = null;
  let head = "";
  const flush = () => {
    if (cur !== null) lines.push(head + cur);
    cur = null;
  };

  function walk(node: Node, f: Fmt) {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        const t = (child.textContent ?? "").replace(/ /g, " ").replace(/​/g, "");
        if (!t) continue;
        const open = (f.b ? "*" : "") + (f.i ? "_" : "") + (f.u ? "+" : "");
        const close = [...open].reverse().join("");
        // Retour à la ligne tapé dans le texte même (certains navigateurs) : nouvelle ligne.
        t.split("\n").forEach((part, k) => {
          if (k) {
            cur ??= "";
            flush();
          }
          if (part) cur = (cur ?? "") + open + esc(part) + close;
        });
        continue;
      }
      if (!(child instanceof HTMLElement)) continue;
      const tag = child.tagName;
      if (tag === "BR") {
        cur ??= "";
        flush();
      } else if (BLOCK.has(tag)) {
        flush();
        head = tag === "H1" ? "# " : tag === "H2" ? "## " : "";
        walk(child, f);
        flush();
        head = "";
      } else {
        walk(child, styled(child, f));
      }
    }
  }
  walk(root, { b: false, i: false, u: false });
  flush();
  while (lines.length && !lines.at(-1)!.trim()) lines.pop();
  return lines.join("\n");
}

/** Mise en forme apportée par une balise en ligne (b, strong, i, em, u, ou un span stylé par le navigateur). */
function styled(el: HTMLElement, f: Fmt): Fmt {
  const g = { ...f };
  const tag = el.tagName;
  if (tag === "B" || tag === "STRONG") g.b = true;
  if (tag === "I" || tag === "EM") g.i = true;
  if (tag === "U" || tag === "INS") g.u = true;
  const s = el.style;
  if (s.fontWeight) g.b = s.fontWeight === "bold" || Number(s.fontWeight) >= 600;
  if (s.fontStyle) g.i = s.fontStyle === "italic";
  const deco = s.textDecorationLine || s.textDecoration;
  if (deco) g.u = deco.includes("underline");
  return g;
}
