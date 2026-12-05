<script lang="ts">
  import Icon from "./Icon.svelte";
  import { importFiles } from "../lib/importNotes";
  import { back } from "../lib/layers";
  import { prefs } from "../lib/store.svelte";
  import { ui } from "../lib/ui.svelte";
  import type { View } from "../lib/ui.svelte";

  const LINKS: [View, string, string][] = [
    ["notes", "bulb", "Notes"],
    ["archive", "archive", "Archives"],
    ["trash", "trash", "Corbeille"],
  ];
  let file: HTMLInputElement | undefined = $state();

  function go(v: View) {
    const show = () => {
      ui.view = v;
      ui.q = "";
      scrollTo(0, 0);
    };
    // Petit écran : on laisse le menu se refermer avant de changer d'écran.
    if (ui.menuOpen) {
      back();
      setTimeout(show, 60);
    } else show();
  }
  function pick() {
    file?.click();
    if (ui.menuOpen) back();
  }
  function picked() {
    const files = [...(file?.files ?? [])];
    if (file) file.value = "";
    if (files.length) void importFiles(files);
  }
</script>

<nav class:open={ui.menuOpen} class:mini={prefs.mini}>
  <div class="hd">Memo</div>
  {#each LINKS as [k, icon, label] (k)}
    <button class:on={ui.view === k} title={label} onclick={() => go(k)}><Icon name={icon} /><span>{label}</span></button>
  {/each}
  <div class="sep"></div>
  <button title="Importer" onclick={pick}><Icon name="upload" /><span>Importer</span></button>
  <input bind:this={file} type="file" multiple accept=".zip,.json,.txt,.md,.markdown" hidden onchange={picked} />
</nav>
{#if ui.menuOpen}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="scrim" onclick={() => back()}></div>
{/if}

<style>
  nav{width:300px;flex:none;padding:8px 12px 8px 0;position:fixed;left:0;top:0;height:100dvh;overflow-y:auto;z-index:40;background:var(--sheet);transform:translateX(-105%);transition:transform .22s;padding-top:calc(12px + env(safe-area-inset-top));border-radius:0 16px 16px 0}
  nav.open{transform:none}
  .hd{font-size:22px;padding:12px 28px 16px;color:var(--ink)}
  button{display:flex;align-items:center;gap:18px;width:100%;height:56px;padding:0 16px 0 28px;border-radius:0 28px 28px 0;font-size:15px;font-weight:500;text-align:left}
  span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  button:hover{background:var(--hov)}button.on{background:var(--acc);color:var(--on)}
  .sep{height:1px;background:var(--line);margin:8px 16px 8px 28px}
  .scrim{position:fixed;inset:0;z-index:30;background:rgba(0,0,0,.5)}
  /* Grand écran : menu toujours visible à gauche, réductible aux icônes. */
  @media(min-width:1000px){
    nav{position:sticky;top:72px;height:calc(100dvh - 72px);transform:none;background:none;width:280px;border-radius:0;padding-top:4px;transition:width .2s}
    .hd,.scrim{display:none}
    nav.mini{width:76px}nav.mini span{display:none}
  }
</style>
