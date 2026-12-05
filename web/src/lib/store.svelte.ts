/* Les notes et les préférences, et leur envoi au serveur. */
import { api } from "./api";
import { clone, norm, uid } from "./notes";
import type { Note } from "./notes";

/* ---------- préférences (gardées sur l'appareil) ---------- */
export type Sort = "upd" | "cre";
export type Theme = "system" | "light" | "dark";
interface Prefs {
  /** Une colonne au lieu de la grille. */
  list: boolean;
  /** Menu latéral réduit aux icônes (grand écran). */
  mini: boolean;
  sort: Sort;
  theme: Theme;
}
const PREFS = "memo.prefs"; // même clé que web/public/theme.js

function readPrefs(): Prefs {
  const d: Prefs = { list: false, mini: false, sort: "upd", theme: "system" };
  try {
    return { ...d, ...JSON.parse(localStorage.getItem(PREFS) || "{}") };
  } catch {
    return d;
  }
}
export const prefs: Prefs = $state(readPrefs());
export function savePrefs() {
  try {
    localStorage.setItem(PREFS, JSON.stringify(prefs));
  } catch {}
}

/* ---------- notes ---------- */
export const db: { notes: Record<string, Note> } = $state({ notes: {} });

/* Écritures en attente : envoyées dans l'ordre, réessayées toutes les 5 s si le réseau coupe. */
type Op = { note: Note } | { del: true };
const pending = new Map<string, Op>();
let flushing = false;
let retry: ReturnType<typeof setTimeout> | null = null;

export async function flush(): Promise<void> {
  if (flushing) return;
  flushing = true;
  if (retry) clearTimeout(retry);
  retry = null;
  try {
    for (const [id, op] of pending) {
      if ("del" in op) await api("DELETE", `/api/notes/${id}`);
      else await api("PUT", `/api/notes/${id}`, { data: op.note, updated: op.note.updated });
      if (pending.get(id) === op) pending.delete(id);
    }
  } catch {
    retry = setTimeout(flush, 5000);
  } finally {
    flushing = false;
    if (pending.size && !retry) void flush();
  }
}

/** Range la note (sans toucher à sa date) et la met en attente d'envoi ; `flush()` l'envoie. */
export function put(n: Note) {
  db.notes[n.id] = n;
  pending.set(n.id, { note: clone(n) });
}
export function save(n: Note) {
  n.updated = Date.now();
  put(n);
  void flush();
}
export function drop(id: string) {
  delete db.notes[id];
  pending.set(id, { del: true });
  void flush();
}
/** Enregistre une copie de la note (nouvel identifiant, non épinglée). */
export function duplicate(n: Note) {
  save(Object.assign(norm(clone(n)), { id: uid(), pinned: false, created: Date.now() }));
}

addEventListener("beforeunload", (e) => {
  if (pending.size) e.preventDefault();
});

/** Recharge les notes du serveur ; celles qui attendent encore d'être envoyées gardent leur version locale. */
export async function load() {
  try {
    const list = await api<{ id: string; data: Partial<Note> }[]>("GET", "/api/notes");
    const notes: Record<string, Note> = {};
    for (const { id, data } of list) notes[id] = norm({ ...data, id });
    for (const [id, op] of pending) {
      if ("del" in op) delete notes[id];
      else notes[id] = clone(op.note);
    }
    db.notes = notes;
  } catch {}
}
