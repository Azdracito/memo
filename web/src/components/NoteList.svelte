<script lang="ts">
  import { untrack } from "svelte";
  import Icon from "./Icon.svelte";
  import NoteCard from "./NoteCard.svelte";
  import { exitSelect, sel } from "../lib/selection.svelte";
  import { bodyText } from "../lib/notes";
  import { db, drop, prefs } from "../lib/store.svelte";
  import { openSheet, ui } from "../lib/ui.svelte";

  const q = $derived(ui.q.trim().toLowerCase());

  /** Notes de l'écran courant (ou résultats de la recherche), les plus récentes d'abord. */
  const notes = $derived.by(() => {
    const key = prefs.sort === "cre" ? "created" : "updated";
    const all = Object.values(db.notes).sort((a, b) => b[key] - a[key]);
    if (q) return all.filter((n) => !n.trashed && [n.title, bodyText(n), ...n.items.map((x) => x.t)].join(" ").toLowerCase().includes(q));
    if (ui.view === "trash") return all.filter((n) => n.trashed);
    if (ui.view === "archive") return all.filter((n) => n.archived && !n.trashed);
    return all.filter((n) => !n.archived && !n.trashed);
  });
  // Les épinglées passent devant, sur l'écran Notes et dans la recherche.
  const grouped = $derived(ui.view === "notes" || !!q);
  const isPinned = (n: { pinned: boolean; archived: boolean }) => grouped && n.pinned && !n.archived;
  const pinned = $derived(notes.filter(isPinned));
  const others = $derived(notes.filter((n) => !isPinned(n)));

  // Changer d'écran ou de recherche retire de la sélection les notes qui ne sont plus affichées.
  $effect(() => {
    const ids = notes.map((n) => n.id);
    sel.visible = ids;
    untrack(() => {
      const keep = sel.ids.filter((id) => ids.includes(id));
      if (keep.length === sel.ids.length) return;
      if (keep.length) sel.ids = keep;
      else exitSelect();
    });
  });

  const empty = $derived<[string, string]>(
    q ? ["bulb", "Aucune note correspondante."]
    : ui.view === "trash" ? ["trash", "Aucune note dans la corbeille."]
    : ui.view === "archive" ? ["archive", "Les notes archivées s'affichent ici."]
    : ["bulb", "Les notes ajoutées s'affichent ici."],
  );

  function emptyTrash() {
    openSheet({
      kind: "confirm",
      msg: "Vider la corbeille ? Ces notes seront supprimées définitivement.",
      ok: "Vider",
      run: () => Object.values(db.notes).filter((n) => n.trashed).forEach((n) => drop(n.id)),
    });
  }
</script>

{#if ui.view === "trash" && !q}
  <div class="tbar">
    <span>Les notes restent dans la corbeille jusqu'à ce que vous la vidiez.</span>
    {#if notes.length}<button onclick={emptyTrash}>Vider</button>{/if}
  </div>
{/if}

{#if !notes.length}
  <div class="empty"><Icon name={empty[0]} />{empty[1]}</div>
{:else}
  {#if pinned.length}
    <div class="sec">Notes épinglées</div>
    <div class="grid" class:lv={prefs.list}>{#each pinned as n (n.id)}<NoteCard {n} />{/each}</div>
    {#if others.length}<div class="sec">Autres</div>{/if}
  {/if}
  {#if others.length}
    <div class="grid" class:lv={prefs.list}>{#each others as n (n.id)}<NoteCard {n} />{/each}</div>
  {/if}
{/if}

<style>
  .sec{font-size:14px;font-weight:500;color:var(--mute);margin:14px auto 12px;padding-left:6px;max-width:1240px;letter-spacing:.02em}
  .grid{columns:2;column-gap:10px;max-width:1240px;margin:0 auto 12px}
  @media(min-width:700px){.grid{columns:220px;column-gap:14px}}
  .grid.lv{columns:1;max-width:640px}
  .empty{display:flex;flex-direction:column;align-items:center;justify-content:center;color:var(--ink);min-height:62vh;text-align:center;font-size:16px;padding:0 24px}
  .empty :global(svg){width:120px;height:120px;color:var(--mute);margin-bottom:22px;opacity:.9}
  .tbar{max-width:1240px;margin:4px auto 16px;display:flex;justify-content:space-between;align-items:center;gap:12px;color:var(--mute);font-size:14px;padding:0 6px}
  .tbar button{background:var(--acc);color:var(--on);font-weight:500;padding:10px 12px;border-radius:20px;white-space:nowrap}
</style>
