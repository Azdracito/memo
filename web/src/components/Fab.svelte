<!-- Bouton + : propose une liste ou une note texte. -->
<script lang="ts">
  import Icon from "./Icon.svelte";
  import { openEd } from "../lib/editor.svelte";
  import { back, openLayer } from "../lib/layers";
  import { ui } from "../lib/ui.svelte";

  const shown = $derived(ui.view === "notes" || !!ui.q.trim());

  function toggle() {
    if (ui.dialOpen) return back();
    ui.dialOpen = true;
    openLayer("new", () => (ui.dialOpen = false));
  }
  // La note prend la place du menu dans l'historique : Retour revient à la liste.
  const create = (list: boolean) => openEd(null, list ? { list: true, items: [{ t: "", d: false }] } : {}, true);
</script>

{#if shown}
  {#if ui.dialOpen}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="dscrim" onclick={() => back()}></div>
    <div class="dial">
      <button onclick={() => create(true)}><Icon name="checkf" />Liste</button>
      <button onclick={() => create(false)}><Icon name="text" />Texte</button>
    </div>
  {/if}
  <button class="fab" class:on={ui.dialOpen} aria-label="Nouvelle note" onclick={toggle}><Icon name="plus" /></button>
{/if}

<style>
  .fab{position:fixed;right:calc(16px + env(safe-area-inset-right));bottom:calc(20px + env(safe-area-inset-bottom));width:64px;height:64px;border-radius:18px;background:var(--acc);color:var(--on);display:grid;place-items:center;z-index:46;box-shadow:0 3px 8px rgba(0,0,0,.3);transition:border-radius .2s}
  .fab :global(svg){width:30px;height:30px;transition:transform .2s}
  .fab.on :global(svg){transform:rotate(45deg)}
  .dscrim{position:fixed;inset:0;z-index:44;background:rgba(0,0,0,.6)}
  .dial{position:fixed;right:calc(16px + env(safe-area-inset-right));bottom:calc(98px + env(safe-area-inset-bottom));z-index:45;display:flex;flex-direction:column;align-items:flex-end;gap:12px}
  .dial button{display:flex;align-items:center;gap:14px;height:56px;padding:0 24px 0 20px;border-radius:28px;background:var(--acc);color:var(--on);font-size:17px;font-weight:500;box-shadow:0 2px 6px rgba(0,0,0,.25);animation:pop .16s ease-out backwards}
  @keyframes pop{from{opacity:0;transform:translateY(12px) scale(.9)}}
</style>
