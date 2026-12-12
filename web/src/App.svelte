<script lang="ts">
  import { onMount } from "svelte";
  import Editor from "./components/Editor.svelte";
  import Fab from "./components/Fab.svelte";
  import Header from "./components/Header.svelte";
  import Nav from "./components/Nav.svelte";
  import NoteList from "./components/NoteList.svelte";
  import SelectBar from "./components/SelectBar.svelte";
  import Sheet from "./components/Sheet.svelte";
  import Toast from "./components/Toast.svelte";
  import { api } from "./lib/api";
  import { ed, openEd } from "./lib/editor.svelte";
  import { back, hasLayers } from "./lib/layers";
  import { load } from "./lib/store.svelte";
  import { selecting } from "./lib/selection.svelte";
  import { ui } from "./lib/ui.svelte";
  import type { User } from "./lib/ui.svelte";

  let search: HTMLInputElement | undefined = $state();

  onMount(() => {
    api<User>("GET", "/api/me").then((u) => (ui.user = u), () => {});
    void load();
  });

  /* Clavier (PC) : Échap ferme, « / » cherche, « c » nouvelle note, « l » nouvelle liste. */
  function onkeydown(e: KeyboardEvent) {
    const typing = /INPUT|TEXTAREA/.test(document.activeElement?.tagName ?? "");
    if (e.key === "Escape" && hasLayers()) {
      e.preventDefault();
      back();
    } else if (typing || hasLayers() || e.ctrlKey || e.metaKey || e.altKey) {
      return;
    } else if (e.key === "/") {
      e.preventDefault();
      search?.focus();
    } else if (e.key === "c" || e.key === "l") {
      e.preventDefault();
      openEd(null, e.key === "l" ? { list: true, items: [{ t: "", d: false }] } : {});
    }
  }

  // Revenir sur l'onglet recharge les notes (utile si elles ont été modifiées depuis un autre appareil).
  function onvisibilitychange() {
    if (!document.hidden && !hasLayers()) void load();
  }
</script>

<svelte:window {onkeydown} />
<svelte:document {onvisibilitychange} />

<Header bind:search />
{#if selecting()}<SelectBar />{/if}
<div class="wrap">
  <Nav />
  <main><NoteList /></main>
</div>
{#if !selecting()}<Fab />{/if}
{#if ed.note}<Editor note={ed.note} />{/if}
{#if ui.sheet}<Sheet sheet={ui.sheet} />{/if}
<Toast />

<style>
  .wrap{display:flex}
  main{flex:1;padding:8px 12px calc(120px + env(safe-area-inset-bottom))}
</style>
