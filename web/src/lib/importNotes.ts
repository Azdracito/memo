/* Import de notes (Google Keep, .txt, .md) dans les notes de l'utilisateur. */
import { readImport } from "./importer";
import { COLORS, norm, plural } from "./notes";
import { db, drop, flush, put } from "./store.svelte";
import { toast } from "./ui.svelte";

/** Identifiant stable tiré du fichier d'origine : réimporter le même export ne crée pas de doublons. */
function hash(s: string) {
  let a = 0x811c9dc5;
  let b = 0x1505;
  for (const c of s) {
    const k = c.codePointAt(0)!;
    a = Math.imul(a ^ k, 0x01000193) >>> 0;
    b = (Math.imul(b, 33) + k) >>> 0;
  }
  return a.toString(36) + b.toString(36);
}

export async function importFiles(files: File[]) {
  toast("Import en cours…");
  let res: Awaited<ReturnType<typeof readImport>>;
  try {
    res = await readImport(files, COLORS);
  } catch (err) {
    toast(err instanceof Error && err.message ? err.message : "Import impossible");
    return;
  }
  const ids: string[] = [];
  let dup = 0;
  for (const { key, ...data } of res.notes) {
    const id = "imp-" + hash(key);
    if (db.notes[id]) { dup++; continue; } // déjà importée : on ne l'écrase pas
    put(norm({ ...data, id }));
    ids.push(id);
  }
  void flush();

  const extra = [
    dup && `${dup} déjà présente${dup > 1 ? "s" : ""}`,
    res.skipped && `${res.skipped} illisible${res.skipped > 1 ? "s" : ""}`,
  ].filter(Boolean).join(", ");
  const detail = extra ? ` (${extra})` : "";
  if (ids.length) toast(`${plural(ids.length, "note")} importée${ids.length > 1 ? "s" : ""}${detail}`, () => ids.forEach(drop));
  else toast(`Aucune note importée${detail}`);
}
