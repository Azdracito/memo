/* Les notes et les préférences, et leur envoi au serveur. */
import { api, HttpError } from "./api";
import { clone, norm, uid } from "./notes";
import type { Note } from "./notes";
import { toast } from "./ui.svelte";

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

/*
 * Version (`updated`) de chaque note telle que le serveur l'a : chaque envoi la joint (`base`).
 * Si la note a changé sur le serveur depuis (autre appareil), il refuse (409) au lieu d'écraser.
 */
const known: Record<string, number> = {};
/** Moment (horloge de la page) du dernier envoi réussi de chaque note : une liste demandée avant est déjà dépassée pour elle. */
const sentAt: Record<string, number> = {};

/**
 * Note ouverte dans l'éditeur. `refresh` y met la version du serveur et renvoie false si l'éditeur
 * a des modifications pas encore enregistrées (on ne les écrase pas).
 */
export const editing: { id: string | null; refresh: ((n: Note, force?: boolean) => boolean) | null } = { id: null, refresh: null };

/* Écritures en attente : envoyées dans l'ordre, réessayées toutes les 5 s si le réseau coupe. */
type Op = { note: Note; base: number } | { del: true };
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
      if ("del" in op) {
        await api("DELETE", `/api/notes/${id}`);
        delete known[id];
        sentAt[id] = performance.now();
      } else {
        try {
          await api("PUT", `/api/notes/${id}`, { data: op.note, updated: op.note.updated, base: op.base });
          known[id] = op.note.updated;
          sentAt[id] = performance.now();
          // Une modification faite pendant l'envoi part de celle-ci : elle a désormais cette version pour base.
          const next = pending.get(id);
          if (next && next !== op && "note" in next && next.base === op.base) next.base = op.note.updated;
        } catch (e) {
          if (!(e instanceof HttpError && e.status === 409)) throw e;
          conflict(op.note, e.body as { data: Partial<Note>; updated: number });
        }
      }
      if (pending.get(id) === op) pending.delete(id);
    }
  } catch {
    retry = setTimeout(flush, 5000);
  } finally {
    flushing = false;
    if (pending.size && !retry) void flush();
  }
}

/** Contenu comparable de deux versions (sans les dates). */
const content = (n: Note) => JSON.stringify({ ...n, updated: 0, created: 0 });

/**
 * La note a été modifiée sur un autre appareil depuis que celui-ci l'a chargée : la version du serveur
 * est gardée, et celle de cet appareil devient une copie, pour ne rien perdre.
 */
function conflict(mine: Note, theirs: { data: Partial<Note>; updated: number }) {
  const server = norm({ ...theirs.data, id: mine.id });
  known[mine.id] = theirs.updated;
  db.notes[mine.id] = server;
  if (editing.id === mine.id) editing.refresh?.(clone(server), true);
  if (content(mine) === content(server)) return;
  const now = Date.now();
  const copy = Object.assign(norm(clone(mine)), { id: uid(), pinned: false, created: now, updated: now });
  copy.title = copy.title ? `${copy.title} (conflit)` : "Conflit";
  put(copy);
  toast("Note modifiée sur un autre appareil : la vôtre est gardée en copie « (conflit) »");
}

/** Range la note (sans toucher à sa date) et la met en attente d'envoi ; `flush()` l'envoie. */
export function put(n: Note) {
  db.notes[n.id] = n;
  const prev = pending.get(n.id);
  // Pas encore envoyée : elle part toujours de la même version du serveur.
  const base = prev && "note" in prev ? prev.base : (known[n.id] ?? 0);
  pending.set(n.id, { note: clone(n), base });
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

/**
 * Recharge les notes du serveur. Celles qui attendent encore d'être envoyées gardent leur version locale
 * (et la version de départ de leur envoi) ; la note ouverte est mise à jour si elle n'a rien en cours.
 */
let loading: Promise<void> | null = null;
export function load(): Promise<void> {
  return (loading ??= (async () => {
    const asked = performance.now();
    try {
      const list = await api<{ id: string; data: Partial<Note>; updated: number }[]>("GET", "/api/notes");
      const notes: Record<string, Note> = {};
      for (const { id, data, updated } of list) {
        const n = norm({ ...data, id });
        notes[id] = n;
        if (pending.has(id) || known[id] === updated) continue;
        if ((sentAt[id] ?? 0) > asked) {
          // Envoyée pendant le chargement : la liste reçue a l'ancienne version.
          if (db.notes[id]) notes[id] = db.notes[id];
          else delete notes[id];
          continue;
        }
        if (id === editing.id && !editing.refresh?.(clone(n))) {
          // Modifications en cours dans l'éditeur : on garde l'ancienne base, l'envoi signalera le conflit.
          notes[id] = db.notes[id] ?? n;
          continue;
        }
        known[id] = updated;
      }
      // Créées et envoyées pendant le chargement : absentes de la liste reçue.
      for (const id in sentAt) if (sentAt[id]! > asked && db.notes[id] && !notes[id]) notes[id] = db.notes[id];
      for (const [id, op] of pending) {
        if ("del" in op) delete notes[id];
        else notes[id] = clone(op.note);
      }
      db.notes = notes;
    } catch {
    } finally {
      loading = null;
    }
  })());
}
