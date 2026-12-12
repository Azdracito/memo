/*
 * Écrans superposés (menu, bouton +, note, panneau du bas) : chacun ajoute une entrée d'historique,
 * si bien que le bouton Retour du téléphone (ou Échap) ferme le dernier ouvert.
 */
interface Layer {
  name: string;
  close: () => void;
}
const stack: Layer[] = [];

/** Ouvre un écran ; avec `replace`, il prend la place du dernier (ex. le bouton + qui devient une note). */
export function openLayer(name: string, close: () => void, replace = false) {
  if (replace && stack.length) {
    stack.pop()!.close();
    stack.push({ name, close });
    location.replace("#" + name);
  } else {
    stack.push({ name, close });
    location.hash = name;
  }
}

export function back(n = 1) {
  if (stack.length) history.go(-Math.min(n, stack.length));
}

/** Ferme tout jusqu'à l'écran `name` compris. */
export function backTo(name: string) {
  const i = stack.map((l) => l.name).lastIndexOf(name);
  if (i >= 0) back(stack.length - i);
}

export const hasLayers = () => stack.length > 0;
export const topLayer = (): string | undefined => stack.at(-1)?.name;

addEventListener("hashchange", () => {
  const h = location.hash.slice(1);
  while (stack.length && stack.at(-1)!.name !== h) stack.pop()!.close();
});
// Un rechargement sur « #note » ne doit pas laisser une entrée orpheline.
if (location.hash) history.replaceState(null, "", location.pathname);
