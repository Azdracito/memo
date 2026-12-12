/* La note ouverte : une copie, enregistrée 0,5 s après la dernière modification et à la fermeture. */
import { backTo, openLayer } from "./layers";
import { blank, clone, hasContent, norm } from "./notes";
import type { Note } from "./notes";
import { db, drop, editing, flush, put, save } from "./store.svelte";
import { toast } from "./ui.svelte";

export const ed = $state({
  note: null as Note | null,
  /** Note pas encore enregistrée : elle ne l'est qu'une fois qu'elle a du contenu. */
  isNew: false,
  /** Déjà enregistrée par une action qui ferme la note (archiver, supprimer). */
  skip: false,
  /** Dernière version envoyée (JSON), pour ne pas renvoyer une note inchangée. */
  saved: "",
  /** Versions successives de la note (sans la date) pour Annuler / Rétablir ; `at` : la version affichée. */
  steps: [] as string[],
  at: 0,
  /** Modifiée depuis le dernier enregistrement (frappe en attente). */
  dirty: false,
});
const snap = (n: Note) => JSON.stringify({ ...n, updated: 0 });
function resetSteps(n: Note) {
  ed.steps = [snap(n)];
  ed.at = 0;
}
let timer: ReturnType<typeof setTimeout> | undefined;

function store(n: Note) {
  n.updated = Date.now();
  put(clone(n));
  void flush();
  ed.saved = JSON.stringify(n);
  ed.dirty = false;
  // Nouvelle version : elle remplace ce qui avait été annulé.
  const s = snap(n);
  if (s !== ed.steps[ed.at]) {
    ed.steps = [...ed.steps.slice(Math.max(0, ed.at - 99), ed.at + 1), s];
    ed.at = ed.steps.length - 1;
  }
}

/** Ouvre une note existante (`id`) ou une nouvelle (`init`). */
export function openEd(id: string | null, init: Partial<Note> = {}, replace = false) {
  const src = id ? db.notes[id] : undefined;
  if (id && !src) return;
  ed.note = src ? norm(clone(src)) : Object.assign(blank(), init);
  ed.isNew = !src;
  ed.skip = false;
  editing.id = ed.note.id;
  editing.refresh = refresh;
  ed.dirty = false;
  resetSteps(ed.note);
  ed.saved = JSON.stringify(ed.note);
  openLayer("note", closeEd, replace);
}

export function commit() {
  const n = ed.note;
  if (!n || (ed.isNew && !hasContent(n))) return;
  clearTimeout(timer);
  store(n);
  ed.isNew = false;
}

/** À appeler à chaque frappe : enregistre un peu plus tard. */
export function live() {
  clearTimeout(timer);
  ed.dirty = true;
  timer = setTimeout(commit, 500);
}

/**
 * Version arrivée du serveur pour la note ouverte (modifiée sur un autre appareil). Refusée si des
 * modifications ne sont pas encore enregistrées, sauf `force` (conflit : elles sont déjà gardées en copie).
 */
function refresh(n: Note, force = false): boolean {
  const cur = ed.note;
  if (!cur || cur.id !== n.id) return false;
  if (!force && JSON.stringify(cur) !== ed.saved) return false;
  clearTimeout(timer);
  Object.assign(cur, norm(n));
  ed.saved = JSON.stringify(cur);
  ed.dirty = false;
  resetSteps(cur);
  return true;
}

function closeEd() {
  clearTimeout(timer);
  const n = ed.note;
  if (n && !ed.skip) {
    if (hasContent(n)) {
      n.items = n.items.filter((x) => x.t.trim());
      if (JSON.stringify(n) !== ed.saved) store(n);
    } else if (db.notes[n.id]) {
      drop(n.id);
      toast("Note vide supprimée");
    }
  }
  editing.id = null;
  editing.refresh = null;
  ed.note = null;
}

/** Action qui ferme la note (archiver, supprimer), avec possibilité d'annuler. */
export function leaveWith(change: (n: Note) => void, msg: string) {
  const n = ed.note;
  if (!n) return;
  if (ed.isNew && !hasContent(n)) return backTo("note");
  const prev = clone(n);
  change(n);
  clearTimeout(timer);
  store(n);
  ed.skip = true;
  backTo("note");
  toast(msg, () => save(norm(prev)));
}

/* ---------- Annuler / Rétablir ---------- */
export const canUndo = () => ed.at > 0 || ed.dirty;
export const canRedo = () => ed.at < ed.steps.length - 1 && !ed.dirty;

function goTo(at: number) {
  const n = ed.note;
  const s = ed.steps[at];
  if (!n || s === undefined) return;
  ed.at = at;
  const { updated: _, ...rest } = JSON.parse(s) as Note;
  Object.assign(n, rest);
  store(n); // version déjà dans la liste : rien n'est ajouté
}
export function undo() {
  // Une frappe pas encore enregistrée devient d'abord une version, pour pouvoir y revenir.
  if (ed.dirty) commit();
  if (ed.at > 0) goTo(ed.at - 1);
}
export function redo() {
  if (canRedo()) goTo(ed.at + 1);
}
