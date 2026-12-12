<!-- Carte d'une note dans la grille, avec ses actions rapides (survol à la souris ; l'épingle reste visible au doigt). -->
<script lang="ts">
  import Icon from "./Icon.svelte";
  import { openEd } from "../lib/editor.svelte";
  import { bodyText, clone, norm, plural } from "../lib/notes";
  import { toHtml } from "../lib/rich";
  import type { Note } from "../lib/notes";
  import { drop, duplicate, save } from "../lib/store.svelte";
  import { isSelected, selecting, startSelect, toggleSelect } from "../lib/selection.svelte";
  import { openSheet, toast } from "../lib/ui.svelte";

  let { n }: { n: Note } = $props();

  const open = $derived(n.items.filter((x) => !x.d));
  const done = $derived(n.items.filter((x) => x.d));
  const isEmpty = $derived(!n.title && !bodyText(n).trim() && !n.items.length);

  /* Appui long (0,45 s sans bouger) : sélectionne la note ; le clic qui suit est ignoré. */
  let timer: ReturnType<typeof setTimeout> | undefined;
  let start: [number, number] = [0, 0];
  let pressed = false;
  function down(e: PointerEvent) {
    if (e.button) return;
    pressed = false;
    start = [e.clientX, e.clientY];
    clearTimeout(timer);
    timer = setTimeout(() => {
      pressed = true;
      navigator.vibrate?.(15);
      startSelect(n.id);
    }, 450);
  }
  function move(e: PointerEvent) {
    if (Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 10) clearTimeout(timer);
  }
  const cancel = () => clearTimeout(timer);
  // Au doigt, l'appui long ouvre sinon le menu du navigateur.
  const noMenu = (e: MouseEvent) => (e as PointerEvent).pointerType !== "mouse" && e.preventDefault();

  const picked = $derived(isSelected(n.id));

  function openNote() {
    if (pressed) return void (pressed = false);
    if (selecting()) return toggleSelect(n.id);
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
  const color = () => openSheet({ kind: "color", color: n.color, pick: (c) => { n.color = c; save(n); } });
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

<div class="nw" class:cl={!!n.color} class:sel={selecting()} class:on={picked} style:--c={n.color || null}>
  <button
    class="note"
    aria-pressed={selecting() ? picked : undefined}
    onclick={openNote}
    onpointerdown={down}
    onpointermove={move}
    onpointerup={cancel}
    onpointercancel={cancel}
    onpointerleave={cancel}
    oncontextmenu={noMenu}
  >
    {#if n.title}<div class="t">{n.title}</div>{/if}
    {#if n.list && n.items.length}
      <div class="b ls">
        {#each open.slice(0, 8) as x, k (k)}<div class="li"><Icon name="box" /><span>{x.t}</span></div>{/each}
        {#if open.length > 8}<div class="more">+ {open.length - 8}</div>{/if}
        {#if done.length}<div class="more">+ {plural(done.length, "élément")} {done.length > 1 ? "cochés" : "coché"}</div>{/if}
      </div>
    {:else if !n.list && n.body}
      {#if n.rich}<div class="b rt">{@html toHtml(n.body)}</div>{:else}<div class="b">{n.body}</div>{/if}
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
  .note{border:1px solid var(--line);border-radius:12px;background:var(--c,var(--card));overflow:hidden;cursor:pointer;display:block;width:100%;text-align:left}
  .nw.cl .note{border-color:transparent}
  /* Pas de loupe ni de menu « copier » pendant l'appui long. */
  .note{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}
  /* Sélection : les actions de la carte laissent la place ; la note choisie est entourée et cochée. */
  .nw.sel .qa{display:none}
  .nw.sel .note > :first-child{padding-right:16px}
  .nw.on .note{border-color:var(--acc);box-shadow:0 0 0 2px var(--acc)}
  .t{font-weight:500;font-size:16px;padding:14px 16px 0;overflow-wrap:anywhere}
  .b{padding:12px 16px 14px;white-space:pre-wrap;overflow-wrap:anywhere;max-height:300px;overflow:hidden;font-size:15px;line-height:1.4;color:var(--ink)}
  .b.ls{white-space:normal}
  /* Texte mis en forme : le HTML vient de toHtml (tout est échappé). */
  .b.rt{white-space:normal}
  .rt :global(div){min-height:1.4em}
  .rt :global(h1){font-size:19px;font-weight:500;margin:2px 0;line-height:1.3}
  .rt :global(h2){font-size:17px;font-weight:500;margin:2px 0;line-height:1.3}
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
