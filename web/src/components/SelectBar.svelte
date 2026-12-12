<!-- Barre affichée à la place de l'en-tête pendant une sélection : actions sur toutes les notes choisies. -->
<script lang="ts">
  import Icon from "./Icon.svelte";
  import { clone, norm, plural } from "../lib/notes";
  import type { Note } from "../lib/notes";
  import { exitSelect, sel } from "../lib/selection.svelte";
  import { db, drop, duplicate, save } from "../lib/store.svelte";
  import { openSheet, toast } from "../lib/ui.svelte";

  const chosen = $derived(sel.ids.map((id) => db.notes[id]).filter((n): n is Note => !!n));
  const count = $derived(chosen.length);
  const inTrash = $derived(chosen.some((n) => n.trashed));
  const allPinned = $derived(chosen.every((n) => n.pinned));
  const allArchived = $derived(chosen.every((n) => n.archived));
  const allShown = $derived(sel.visible.length > 0 && sel.visible.every((id) => sel.ids.includes(id)));

  const notes = (k: number) => (k > 1 ? `${k} notes` : "Note");

  /** Applique la modification à chaque note choisie, quitte la sélection et propose d'annuler. */
  function bulk(apply: (n: Note) => void, msg: string) {
    const list = chosen;
    const prev = list.map(clone);
    for (const n of list) {
      apply(n);
      save(n);
    }
    exitSelect();
    toast(msg, () => prev.forEach((p) => save(norm(p))));
  }

  const pin = () => {
    const on = !allPinned;
    bulk((n) => { n.pinned = on; if (on) n.archived = false; }, `${notes(count)} ${on ? "épinglée" : "désépinglée"}${count > 1 ? "s" : ""}`);
  };
  const archive = () => {
    const on = !allArchived;
    bulk((n) => { n.archived = on; if (on) n.pinned = false; }, `${notes(count)} ${on ? "archivée" : "désarchivée"}${count > 1 ? "s" : ""}`);
  };
  const trash = () => bulk((n) => { n.trashed = true; n.pinned = false; }, `${plural(count, "note")} dans la corbeille`);
  const restore = () => bulk((n) => { n.trashed = false; }, `${notes(count)} restaurée${count > 1 ? "s" : ""}`);

  function color() {
    const list = chosen;
    const same = list.every((n) => n.color === list[0]?.color);
    openSheet({
      kind: "color",
      color: same ? (list[0]?.color ?? "") : "-",
      pick: (c) => list.forEach((n) => { n.color = c; save(n); }),
    });
  }
  function kill() {
    const ids = chosen.map((n) => n.id);
    openSheet({
      kind: "confirm",
      msg: `Supprimer définitivement ${ids.length > 1 ? `ces ${ids.length} notes` : "cette note"} ?`,
      ok: "Supprimer",
      run: () => {
        ids.forEach(drop);
        exitSelect();
        toast(ids.length > 1 ? `${ids.length} notes supprimées définitivement` : "Note supprimée définitivement");
      },
    });
  }
  function copy() {
    const list = chosen;
    list.forEach(duplicate);
    exitSelect();
    toast(list.length > 1 ? `${list.length} copies créées` : "Copie créée");
  }
  /** Menu ⋮ : actions moins fréquentes. */
  function more(full: boolean) {
    const items: [string, string, () => void][] = [];
    if (full) items.push(["trash", "Supprimer", trash], ["copy", "Créer une copie", copy]);
    items.push([allShown ? "checkf" : "check", allShown ? "Désélectionner" : "Tout sélectionner", selectAll]);
    openSheet({ kind: "menu", items });
  }
  const selectAll = () => (sel.ids = allShown ? sel.ids.slice(0, 1) : [...sel.visible]);
</script>

<div class="bar" role="toolbar" aria-label="Notes sélectionnées">
  <button class="ib" aria-label="Annuler la sélection" onclick={exitSelect}><Icon name="close" /></button>
  <span class="n" aria-live="polite" aria-label={`${count} sélectionnée${count > 1 ? "s" : ""}`}>{count}</span>
  {#if inTrash}
    <button class="ib" title="Restaurer" aria-label="Restaurer" onclick={restore}><Icon name="restore" /></button>
    <button class="ib" title="Supprimer définitivement" aria-label="Supprimer définitivement" onclick={kill}><Icon name="trash" /></button>
    <button class="ib" title="Plus d'options" aria-label="Plus d'options" onclick={() => more(false)}><Icon name="more" /></button>
  {:else}
    <button class="ib" title={allPinned ? "Désépingler" : "Épingler"} aria-label={allPinned ? "Désépingler" : "Épingler"} onclick={pin}><Icon name={allPinned ? "pinf" : "pin"} /></button>
    <button class="ib" title="Couleur" aria-label="Couleur" onclick={color}><Icon name="palette" /></button>
    <button class="ib" title={allArchived ? "Désarchiver" : "Archiver"} aria-label={allArchived ? "Désarchiver" : "Archiver"} onclick={archive}><Icon name={allArchived ? "unarch" : "archive"} /></button>
    <button class="ib" title="Plus d'options" aria-label="Plus d'options" onclick={() => more(true)}><Icon name="more" /></button>
  {/if}
</div>

<style>
  .bar{position:fixed;top:0;left:0;right:0;z-index:25;display:flex;align-items:center;gap:2px;padding:calc(8px + env(safe-area-inset-top)) 8px 8px 4px;min-height:calc(72px + env(safe-area-inset-top));background:var(--ed);box-shadow:0 4px 0 var(--pill);animation:in .15s ease-out}
  @keyframes in{from{opacity:0;transform:translateY(-8px)}}
  .n{flex:1;font-size:22px;font-weight:500;padding-left:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
</style>
