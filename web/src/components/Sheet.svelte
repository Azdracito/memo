<!-- Panneau du bas (centré sur grand écran) : confirmation, couleur, compte, options de la note… -->
<script lang="ts">
  import Icon from "./Icon.svelte";
  import { ed, leaveWith } from "../lib/editor.svelte";
  import { back } from "../lib/layers";
  import { COLORS, noteText } from "../lib/notes";
  import { db, drop, duplicate, flush, prefs, save, savePrefs } from "../lib/store.svelte";
  import type { Theme } from "../lib/store.svelte";
  import { toast, ui } from "../lib/ui.svelte";
  import type { SheetState } from "../lib/ui.svelte";

  let { sheet }: { sheet: SheetState } = $props();

  const THEMES: [Theme, string, string][] = [
    ["system", "auto", "Système"],
    ["light", "sun", "Clair"],
    ["dark", "moon", "Sombre"],
  ];

  /** Ferme le panneau, puis lance l'action une fois revenu sur l'écran d'avant. */
  function afterClose(run: () => void) {
    back();
    setTimeout(run, 60);
  }

  function setTheme(t: Theme) {
    prefs.theme = t;
    savePrefs();
    window.memoTheme?.(t);
  }
  async function logout() {
    back();
    await flush();
    const r = await fetch("/auth/logout", { method: "POST" }).then((r) => r.json()).catch(() => ({}));
    location.href = r.redirect || "/";
  }

  /* Note ouverte dans l'éditeur. */
  function copyText() {
    const n = ed.note;
    if (n) navigator.clipboard?.writeText(noteText(n)).then(() => toast("Texte copié"), () => toast("Copie impossible"));
    back();
  }
  const trashOpen = () => afterClose(() => leaveWith((n) => { n.trashed = true; n.pinned = false; }, "Note placée dans la corbeille"));
  function copyOpen() {
    const n = ed.note;
    afterClose(() => {
      if (!n) return;
      duplicate(n);
      toast("Copie créée");
    });
  }

  /* Note de la corbeille. */
  function restore(id: string) {
    back();
    const n = db.notes[id];
    if (!n) return;
    n.trashed = false;
    save(n);
    toast("Note restaurée");
  }
  function kill(id: string) {
    back();
    drop(id);
    toast("Note supprimée définitivement");
  }
  function accept(run: () => void) {
    back();
    run();
  }

  // Clic sur le fond (pas dans le panneau) : ferme.
  let backdrop: HTMLDivElement | undefined = $state();
  const onBackdrop = (e: MouseEvent) => e.target === backdrop && back();
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="shw" bind:this={backdrop} onclick={onBackdrop}>
  <div class="sheet">
    <div class="grab"></div>

    {#if sheet.kind === "confirm"}
      {@const s = sheet}
      <h3 class="msg">{s.msg}</h3>
      <div class="acts">
        <button onclick={() => back()}>Annuler</button>
        <button onclick={() => accept(s.run)}>{s.ok}</button>
      </div>

    {:else if sheet.kind === "color"}
      {@const s = sheet}
      <h3>Couleur</h3>
      <div class="sw">
        {#each COLORS as [c, label] (label)}
          <button aria-label={label} class:none={!c} class:on={s.color === c} style:--c={c || "transparent"} onclick={() => { s.color = c; s.pick(c); }}>
            {#if !c}<Icon name="close" />{/if}
          </button>
        {/each}
      </div>

    {:else if sheet.kind === "account"}
      <div class="who"><b>{ui.user?.name || "…"}</b>{ui.user?.email || ""}</div>
      <h3>Thème</h3>
      <div class="seg" role="group" aria-label="Thème">
        {#each THEMES as [t, icon, label] (t)}
          <button class:on={prefs.theme === t} aria-pressed={prefs.theme === t} onclick={() => setTheme(t)}><Icon name={icon} />{label}</button>
        {/each}
      </div>
      <button class="opt" onclick={logout}><Icon name="logout" />Se déconnecter</button>

    {:else if sheet.kind === "menu"}
      {#each sheet.items as [icon, label, run] (label)}
        <button class="opt" onclick={() => accept(run)}><Icon name={icon} />{label}</button>
      {/each}

    {:else if sheet.kind === "more"}
      <button class="opt" onclick={trashOpen}><Icon name="trash" />Supprimer</button>
      <button class="opt" onclick={copyOpen}><Icon name="copy" />Créer une copie</button>
      <button class="opt" onclick={copyText}><Icon name="text" />Copier le texte</button>

    {:else if sheet.kind === "trashed"}
      {@const s = sheet}
      <h3>{db.notes[s.id]?.title || "Note dans la corbeille"}</h3>
      <button class="opt" onclick={() => restore(s.id)}><Icon name="restore" />Restaurer</button>
      <button class="opt" onclick={() => kill(s.id)}><Icon name="trash" />Supprimer définitivement</button>
    {/if}
  </div>
</div>

<style>
  .shw{position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;justify-content:center}
  .sheet{width:100%;max-width:560px;max-height:85dvh;overflow-y:auto;overscroll-behavior:contain;background:var(--sheet);border-radius:24px 24px 0 0;padding:10px 0 calc(16px + env(safe-area-inset-bottom));animation:up .2s ease-out}
  @keyframes up{from{transform:translateY(40%);opacity:.4}}
  @media(min-width:700px){.shw{align-items:center}.sheet{border-radius:20px}}
  .grab{width:32px;height:4px;border-radius:2px;background:var(--line);margin:0 auto 10px}
  h3{margin:4px 24px 12px;font-size:16px;font-weight:500}
  h3.msg{font-weight:400;line-height:1.4}
  .who{padding:4px 24px 14px;color:var(--mute);font-size:14px;overflow-wrap:anywhere}
  .who b{display:block;color:var(--ink);font-size:16px;font-weight:500}
  .opt{display:flex;align-items:center;gap:18px;width:100%;min-height:52px;padding:0 24px;text-align:left;font-size:16px}
  .opt:hover{background:var(--hov)}
  .seg{display:flex;gap:8px;padding:0 24px 14px}
  .seg button{flex:1;display:flex;align-items:center;justify-content:center;gap:8px;height:44px;border-radius:22px;border:1px solid var(--line);font-size:14px}
  .seg button:hover{background:var(--hov)}
  .seg button.on{background:var(--acc);color:var(--on);border-color:transparent}
  .sw{display:flex;gap:10px;overflow-x:auto;padding:4px 20px 12px;scroll-snap-type:x mandatory}
  .sw button{flex:none;width:48px;height:48px;border-radius:50%;border:2px solid transparent;background:var(--c);scroll-snap-align:start}
  .sw button.on{border-color:var(--acc);box-shadow:inset 0 0 0 2px var(--sheet)}
  .sw button.none{border-color:var(--line);display:grid;place-items:center;color:var(--mute)}
  .acts{display:flex;justify-content:flex-end;gap:8px;padding:8px 16px 0}
  .acts button{padding:10px 18px;border-radius:20px;font-weight:500;background:var(--acc);color:var(--on)}
</style>
