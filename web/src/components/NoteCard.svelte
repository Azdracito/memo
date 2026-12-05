<!-- Carte d'une note dans la grille, avec ses actions rapides (survol à la souris ; l'épingle reste visible au doigt). -->
<script lang="ts">
  import Icon from "./Icon.svelte";
  import { openEd } from "../lib/editor.svelte";
  import { clone, norm, plural } from "../lib/notes";
  import type { Note } from "../lib/notes";
  import { drop, duplicate, save } from "../lib/store.svelte";
  import { openSheet, toast } from "../lib/ui.svelte";

  let { n }: { n: Note } = $props();

  const open = $derived(n.items.filter((x) => !x.d));
  const done = $derived(n.items.filter((x) => x.d));
  const isEmpty = $derived(!n.title && !n.body && !n.items.length);

  function openNote() {
    if (n.trashed) openSheet({ kind: "trashed", id: n.id });
    else openEd(n.id);
  }

  /** Modifie la note, l'enregistre et propose d'annuler. */
  function change(apply: () => void, msg?: string) {
    const prev = clone(n);
    apply();
    save(n);
    if (msg) toast(msg, () => save(norm(prev)));
  }
  const pin = () => change(() => { n.pinned = !n.pinned; if (n.pinned) n.archived = false; });
  const archive = () => change(() => { n.archived = !n.archived; if (n.archived) n.pinned = false; }, n.archived ? "Note désarchivée" : "Note archivée");
  const trash = () => change(() => { n.trashed = true; n.pinned = false; }, "Note placée dans la corbeille");
  const restore = () => change(() => { n.trashed = false; }, "Note restaurée");
  const color = () => openSheet({ kind: "color", note: n, changed: () => save(n) });
  function copy() {
    duplicate(n);
    toast("Copie créée");
  }
  function kill() {
    openSheet({
      kind: "confirm",
      msg: "Supprimer définitivement cette note ?",
      ok: "Supprimer",
      run: () => { drop(n.id); toast("Note supprimée définitivement"); },
    });
  }
</script>

<div class="nw" class:cl={!!n.color} style:--c={n.color || null}>
  <button class="note" onclick={openNote}>
    {#if n.title}<div class="t">{n.title}</div>{/if}
    {#if n.list && n.items.length}
      <div class="b ls">
        {#each open.slice(0, 8) as x, k (k)}<div class="li"><Icon name="box" /><span>{x.t}</span></div>{/each}
        {#if open.length > 8}<div class="more">+ {open.length - 8}</div>{/if}
        {#if done.length}<div class="more">+ {plural(done.length, "élément")} {done.length > 1 ? "cochés" : "coché"}</div>{/if}
      </div>
    {:else if !n.list && n.body}
      <div class="b">{n.body}</div>
    {/if}
    {#if isEmpty}<div class="b mute">Note vide</div>{/if}
  </button>
  <div class="qa">
    {#if n.trashed}
      <button title="Restaurer" aria-label="Restaurer" onclick={restore}><Icon name="restore" /></button>
      <button title="Supprimer définitivement" aria-label="Supprimer définitivement" onclick={kill}><Icon name="trash" /></button>
    {:else}
      <button title="Couleur" aria-label="Couleur" onclick={color}><Icon name="palette" /></button>
      <button title={n.archived ? "Désarchiver" : "Archiver"} aria-label={n.archived ? "Désarchiver" : "Archiver"} onclick={archive}><Icon name={n.archived ? "unarch" : "archive"} /></button>
      <button title="Créer une copie" aria-label="Créer une copie" onclick={copy}><Icon name="copy" /></button>
      <button title="Supprimer" aria-label="Supprimer" onclick={trash}><Icon name="trash" /></button>
      <button class="qp" title={n.pinned ? "Désépingler" : "Épingler"} aria-label={n.pinned ? "Désépingler" : "Épingler"} onclick={pin}><Icon name={n.pinned ? "pinf" : "pin"} /></button>
    {/if}
  </div>
</div>

<style>
  .nw{position:relative;break-inside:avoid;margin-bottom:10px}
  .note{border:1px solid var(--line);border-radius:12px;background:var(--c,transparent);overflow:hidden;cursor:pointer;display:block;width:100%;text-align:left}
  .nw.cl .note{border-color:transparent}
  .t{font-weight:500;font-size:16px;padding:12px 14px 0;overflow-wrap:anywhere}
  .b{padding:10px 14px 12px;white-space:pre-wrap;overflow-wrap:anywhere;max-height:300px;overflow:hidden;font-size:14px;line-height:1.4;color:var(--ink)}
  .b.ls{white-space:normal}
  .b.mute{color:var(--mute)}
  .t+.b{padding-top:6px}
  .li{display:flex;gap:8px;align-items:flex-start;padding:1px 0}
  .li :global(svg){width:18px;height:18px;margin-top:1px;flex:none;color:var(--mute)}
  .more{font-size:12px;color:var(--mute);padding:2px 0 0 26px}

  /* Actions rapides : l'épingle reste visible au toucher ; avec une souris, toute la barre apparaît au survol (ou au clavier). */
  .qa{position:absolute;inset:0;display:flex;align-items:flex-end;gap:2px;padding:0 6px 4px;pointer-events:none}
  .qa button{display:none;width:34px;height:34px;border-radius:50%;place-items:center;color:var(--mute);pointer-events:auto}
  .qa :global(svg){width:18px;height:18px}
  .qa .qp{display:grid;position:absolute;top:2px;right:2px;width:40px;height:40px}
  .nw:has(.qp) .note > :first-child{padding-right:42px}
  @media (hover:hover) and (pointer:fine){
    .note{padding-bottom:38px}
    .qa button{display:grid;opacity:0;pointer-events:none;transition:opacity .15s}
    .qa .qp{top:4px;right:4px;width:34px;height:34px}
    .nw:hover .qa button,.nw:focus-within .qa button{opacity:1;pointer-events:auto}
    .qa button:hover{background:rgba(127,127,127,.2);color:var(--ink)}
  }
</style>
