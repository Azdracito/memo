/*
 * Lecture des fichiers à importer, sans état ni réseau. Formats reconnus :
 *  - Google Keep (Google Takeout) : l'archive .zip telle quelle, ou les fichiers .json qu'elle contient ;
 *  - texte brut / Markdown (.txt, .md) : une note par fichier, « - [ ] » / « - [x] » donnent une liste.
 */
import type { Note } from "./notes";

/** Note lue dans un fichier ; `key` identifie le fichier d'origine pour ne pas l'importer deux fois. */
export type ImportedNote = Omit<Note, "id"> & { key: string };

/** Couleurs Keep, dans l'ordre de COLORS (sans « Par défaut »). */
const KEEP_COLORS = ["RED", "ORANGE", "YELLOW", "GREEN", "TEAL", "BLUE", "CERULEAN", "PURPLE", "PINK", "BROWN", "GRAY"];
const TEXT = /\.(json|txt|md|markdown)$/i;
const KEEP_DIR = /(^|\/)Keep\//;

interface Entry {
  name: string;
  text: string;
  date: number;
}

export async function readImport(files: File[], colors: readonly (readonly [string, string])[]) {
  const entries: Entry[] = [];
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) entries.push(...(await unzip(f)));
    else if (TEXT.test(f.name)) entries.push({ name: f.name, text: await f.text(), date: f.lastModified });
  }
  const notes: ImportedNote[] = [];
  let skipped = 0;
  for (const e of entries) {
    try {
      const n = /\.json$/i.test(e.name) ? fromKeep(JSON.parse(e.text), colors) : fromText(e.name, e.text, e.date);
      if (n) notes.push({ ...n, key: e.name });
    } catch {
      skipped++;
    }
  }
  return { notes, skipped };
}

/* Champs utiles d'une note exportée par Keep. */
interface KeepNote {
  title?: string;
  textContent?: string;
  listContent?: { text?: string; isChecked?: boolean }[];
  color?: string;
  isPinned?: boolean;
  isArchived?: boolean;
  isTrashed?: boolean;
  createdTimestampUsec?: number;
  userEditedTimestampUsec?: number;
}

function fromKeep(k: KeepNote | null, colors: readonly (readonly [string, string])[]): Omit<Note, "id"> | null {
  // Les autres .json de l'archive (Labels.json, etc.) n'ont pas ces champs : ignorés.
  if (!k || typeof k !== "object" || !("textContent" in k || "listContent" in k)) return null;
  const i = KEEP_COLORS.indexOf(k.color ?? "");
  const created = Math.round((k.createdTimestampUsec || k.userEditedTimestampUsec || 0) / 1000) || Date.now();
  const list = Array.isArray(k.listContent);
  return {
    title: String(k.title || ""),
    body: list ? "" : String(k.textContent || ""),
    list,
    items: list ? k.listContent!.map((x) => ({ t: String(x?.text || ""), d: !!x?.isChecked })) : [],
    color: i >= 0 ? (colors[i + 1]?.[0] ?? "") : "",
    pinned: !!k.isPinned && !k.isArchived,
    archived: !!k.isArchived,
    trashed: !!k.isTrashed,
    created,
    updated: Math.round((k.userEditedTimestampUsec || 0) / 1000) || created,
  };
}

function fromText(name: string, text: string, date = Date.now()): Omit<Note, "id"> {
  let lines = text.replace(/\r\n?/g, "\n").split("\n");
  let title = (name.split("/").pop() ?? name).replace(TEXT, "");
  const h = lines.findIndex((l) => l.trim());
  if (h >= 0 && /^#\s+/.test(lines[h]!)) {
    title = lines[h]!.replace(/^#\s+/, "").trim();
    lines = lines.slice(h + 1);
  }
  const filled = lines.filter((l) => l.trim());
  const CB = /^\s*[-*+]\s+\[([ xX])\]\s?(.*)$/;
  const list = filled.length > 0 && filled.every((l) => CB.test(l));
  return {
    title,
    list,
    body: list ? "" : lines.join("\n").trim(),
    items: list ? filled.map((l) => { const m = l.match(CB)!; return { t: m[2]!, d: m[1] !== " " }; }) : [],
    color: "",
    pinned: false,
    archived: false,
    trashed: false,
    created: date,
    updated: date,
  };
}

/** Lecture d'une archive .zip (stockée ou compressée « deflate »), sans bibliothèque. */
async function unzip(file: File): Promise<Entry[]> {
  const b = new Uint8Array(await file.arrayBuffer());
  const v = new DataView(b.buffer);
  const dec = new TextDecoder();
  let e = b.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error(`${file.name} : archive zip illisible`);

  // Répertoire central : nom, méthode, date, taille et position de chaque fichier.
  const dir: { method: number; time: number; day: number; size: number; off: number; name: string }[] = [];
  for (let n = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true); n > 0; n--) {
    const nl = v.getUint16(p + 28, true);
    dir.push({
      method: v.getUint16(p + 10, true),
      time: v.getUint16(p + 12, true),
      day: v.getUint16(p + 14, true),
      size: v.getUint32(p + 20, true),
      off: v.getUint32(p + 42, true),
      name: dec.decode(b.subarray(p + 46, p + 46 + nl)),
    });
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }

  // Archive Takeout complète (Drive, etc.) : ne garder que le dossier Keep.
  const keep = dir.some((x) => KEEP_DIR.test(x.name));
  const out: Entry[] = [];
  for (const { method, time, day, size, off, name } of dir) {
    if (!TEXT.test(name) || size === 0xffffffff || (keep && !KEEP_DIR.test(name))) continue;
    const date = new Date(1980 + (day >> 9), ((day >> 5) & 15) - 1, day & 31, time >> 11, (time >> 5) & 63, (time & 31) * 2).getTime() || Date.now();
    const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true);
    const raw = b.subarray(start, start + size);
    let data: Uint8Array | null = null;
    if (method === 0) data = raw;
    else if (method === 8) {
      const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      data = new Uint8Array(await new Response(stream).arrayBuffer());
    }
    if (data) out.push({ name, text: dec.decode(data), date });
  }
  return out;
}
