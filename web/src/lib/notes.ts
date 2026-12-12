/* Les notes elles-mêmes : forme, valeurs par défaut et petites transformations, sans état ni réseau. */
import { plain } from "./rich";

export interface Item {
  /** Texte de l'élément. */
  t: string;
  /** Coché ? */
  d: boolean;
}

/** Une note telle que l'interface la manipule ; le serveur la stocke telle quelle dans `data`. */
export interface Note {
  id: string;
  title: string;
  body: string;
  /** `body` est mis en forme (voir rich.ts) plutôt que du texte simple. */
  rich: boolean;
  /** Liste à cocher (`items`) plutôt que texte (`body`). */
  list: boolean;
  items: Item[];
  /** Une valeur de COLORS, ou "" pour aucune couleur. */
  color: string;
  pinned: boolean;
  archived: boolean;
  trashed: boolean;
  created: number;
  updated: number;
}

/** Couleurs des notes : [valeur CSS, nom]. La première est « pas de couleur ». */
export const COLORS: readonly (readonly [string, string])[] = [
  ["", "Par défaut"],
  ["light-dark(#faafa8,#77172e)", "Corail"],
  ["light-dark(#f39f76,#692b17)", "Pêche"],
  ["light-dark(#fff8b8,#7c4a03)", "Sable"],
  ["light-dark(#e2f6d3,#264d3b)", "Menthe"],
  ["light-dark(#b4ddd3,#0c625d)", "Sauge"],
  ["light-dark(#d4e4ed,#256377)", "Brume"],
  ["light-dark(#aeccdc,#284255)", "Orage"],
  ["light-dark(#d3bfdb,#472e5b)", "Lavande"],
  ["light-dark(#f6e2dd,#6c394f)", "Pétale"],
  ["light-dark(#e9e3d4,#4b443a)", "Argile"],
  ["light-dark(#efeff1,#232427)", "Craie"],
];

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
/** Copie profonde (fonctionne aussi sur un état Svelte). */
export const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
export const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? "s" : ""}`;

export function blank(): Note {
  const now = Date.now();
  return { id: uid(), title: "", body: "", rich: false, list: false, items: [], color: "", pinned: false, archived: false, trashed: false, created: now, updated: now };
}

/** Remet d'aplomb une note venue du serveur ou d'un import : champs manquants, types, couleur inconnue. */
export function norm(v: Partial<Note>): Note {
  const n = Object.assign(blank(), v);
  n.items = Array.isArray(n.items) ? n.items.map((x) => ({ t: String(x?.t || ""), d: !!x?.d })) : [];
  n.title = String(n.title || "");
  n.body = String(n.body || "");
  n.rich = !!n.rich;
  n.color = COLORS.some(([c]) => c === n.color) ? n.color : "";
  return n;
}

/** Texte de la note sans mise en forme. */
export const bodyText = (n: Note) => (n.rich ? plain(n.body) : n.body);

export const hasContent = (n: Note) => !!(n.title.trim() || bodyText(n).trim() || n.items.some((x) => x.t.trim()));

/** Passe une note du texte aux cases à cocher (une ligne = un élément), ou l'inverse. */
export function toggleMode(n: Note) {
  if (n.list) {
    n.body = n.items.map((x) => x.t).filter(Boolean).join("\n");
    n.rich = false;
    n.items = [];
    n.list = false;
  } else {
    n.items = bodyText(n).split("\n").filter((s) => s.trim()).map((t) => ({ t, d: false }));
    if (!n.items.length) n.items = [{ t: "", d: false }];
    n.body = "";
    n.rich = false;
    n.list = true;
  }
}

/** Texte brut de la note, pour le presse-papiers. */
export function noteText(n: Note) {
  const content = n.list ? n.items.map((x) => (x.d ? "☑ " : "☐ ") + x.t).join("\n") : bodyText(n);
  return [n.title, content].filter(Boolean).join("\n\n");
}

/** Positions (dans `items`) des éléments non cochés, dans l'ordre. */
export const openIndexes = (items: Item[]) => items.flatMap((x, k) => (x.d ? [] : [k]));

/** Range les éléments non cochés dans l'ordre `order` (positions dans `items`), sans bouger les cochés. */
export function reorderOpen(items: Item[], order: number[]): Item[] {
  const out = items.slice();
  openIndexes(items).forEach((slot, k) => {
    out[slot] = items[order[k]!]!;
  });
  return out;
}
