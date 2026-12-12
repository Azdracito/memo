/* État de l'interface : écran affiché, recherche, panneau du bas, message temporaire. */
import { openLayer } from "./layers";

export type View = "notes" | "archive" | "trash";
export interface User {
  name?: string;
  email?: string;
}

/** Contenu du panneau du bas. */
export type SheetState =
  | { kind: "confirm"; msg: string; ok: string; run: () => void }
  | { kind: "color"; color: string; pick: (c: string) => void }
  | { kind: "account" }
  | { kind: "menu"; items: [icon: string, label: string, run: () => void][] } // liste d'actions
  | { kind: "more" } // options de la note ouverte
  | { kind: "trashed"; id: string }; // note de la corbeille

export const ui = $state({
  view: "notes" as View,
  q: "",
  /** Menu latéral ouvert (petit écran). */
  menuOpen: false,
  /** Choix Liste / Texte du bouton + ouvert. */
  dialOpen: false,
  user: null as User | null,
  sheet: null as SheetState | null,
  toast: { msg: "", on: false, undo: null as (() => void) | null },
});

export function openSheet(s: SheetState) {
  ui.sheet = s;
  openLayer("sheet", () => {
    ui.sheet = null;
  });
}

let tt: ReturnType<typeof setTimeout> | undefined;
/** Message temporaire, avec un bouton Annuler si `undo` est donné. */
export function toast(msg: string, undo?: () => void) {
  ui.toast.msg = msg;
  ui.toast.undo = undo ?? null;
  ui.toast.on = true;
  clearTimeout(tt);
  tt = setTimeout(() => {
    ui.toast.on = false;
  }, 4500);
}
export function hideToast() {
  clearTimeout(tt);
  ui.toast.on = false;
}
