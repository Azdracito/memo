/* Sélection de plusieurs notes (appui long sur une carte), pour agir sur toutes d'un coup. */
import { back, openLayer, topLayer } from "./layers";

/** `ids` : notes choisies ; `visible` : notes à l'écran (pour « Tout sélectionner »), tenu à jour par NoteList. */
export const sel = $state({ ids: [] as string[], visible: [] as string[] });

export const selecting = () => sel.ids.length > 0;
export const isSelected = (id: string) => sel.ids.includes(id);

/** Entre en sélection avec cette note ; le bouton Retour (ou Échap) en sort. */
export function startSelect(id: string) {
  if (selecting()) return toggleSelect(id);
  sel.ids = [id];
  openLayer("select", () => {
    sel.ids = [];
  });
}

export function toggleSelect(id: string) {
  if (!isSelected(id)) sel.ids = [...sel.ids, id];
  else if (sel.ids.length > 1) sel.ids = sel.ids.filter((x) => x !== id);
  else exitSelect();
}

/** Quitte la sélection tout de suite ; l'entrée d'historique part dès que les écrans au-dessus sont fermés. */
export function exitSelect() {
  if (!selecting()) return; // déjà sortie : un second appel ne doit pas reculer encore dans l'historique
  sel.ids = [];
  popLayer();
}
function popLayer() {
  const top = topLayer();
  if (top === "select") back();
  else if (top) addEventListener("hashchange", popLayer, { once: true });
}
