<script lang="ts">
  import Icon from "./Icon.svelte";
  import { openLayer } from "../lib/layers";
  import { prefs, savePrefs } from "../lib/store.svelte";
  import { openSheet, toast, ui } from "../lib/ui.svelte";

  let { search = $bindable() }: { search?: HTMLInputElement } = $props();

  const initial = $derived((ui.user?.name || ui.user?.email || "?").trim().charAt(0).toUpperCase());

  /* Grand écran : réduit le menu aux icônes ; petit écran : ouvre le menu par-dessus. */
  function menu() {
    if (innerWidth >= 1000) {
      prefs.mini = !prefs.mini;
      savePrefs();
    } else {
      ui.menuOpen = true;
      openLayer("menu", () => (ui.menuOpen = false));
    }
  }
  function toggleLayout() {
    prefs.list = !prefs.list;
    savePrefs();
  }
  function toggleSort() {
    prefs.sort = prefs.sort === "upd" ? "cre" : "upd";
    savePrefs();
    toast(prefs.sort === "upd" ? "Tri : dernière modification" : "Tri : date de création");
  }
  function clear() {
    ui.q = "";
    search?.focus();
  }
</script>

<header>
  <button class="ib" aria-label="Menu" onclick={menu}><Icon name="menu" /></button>
  <label class="pill">
    <input bind:this={search} bind:value={ui.q} type="search" placeholder="Rechercher dans vos notes" autocomplete="off" enterkeyhint="search" />
    {#if ui.q.trim()}<button class="ib" aria-label="Effacer" onclick={clear}><Icon name="close" /></button>{/if}
    <button class="ib" aria-label="Affichage" onclick={toggleLayout}><Icon name={prefs.list ? "grid" : "rows"} /></button>
    <button class="ib" aria-label="Trier" onclick={toggleSort}><Icon name="sort" /></button>
  </label>
  <button class="avatar" aria-label="Compte" onclick={() => openSheet({ kind: "account" })}>{initial}</button>
</header>

<style>
  header{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:6px;padding:calc(8px + env(safe-area-inset-top)) 12px 8px 4px;background:var(--bg)}
  /* Équilibre le bouton Menu pour centrer la barre de recherche sur grand écran. */
  header::after{content:"";flex:none;width:40px}
  @media (max-width:860px){header::after{display:none}}
  .pill{flex:1;max-width:760px;margin-left:auto;display:flex;align-items:center;height:56px;border-radius:28px;background:var(--pill);padding:0 4px 0 22px;gap:2px}
  .pill input{font-size:16px;height:100%}.pill input::placeholder{color:var(--mute)}
  .pill input::-webkit-search-cancel-button{display:none}
  .avatar{width:44px;height:44px;border-radius:50%;flex:none;margin-right:auto;display:grid;place-items:center;background:#7b5cbf;color:#fff;font-weight:500;font-size:18px}
</style>
