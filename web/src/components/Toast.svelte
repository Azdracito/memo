<!-- Message temporaire en bas de l'écran, avec Annuler quand l'action peut l'être. -->
<script lang="ts">
  import { hideToast, ui } from "../lib/ui.svelte";

  function undo() {
    ui.toast.undo?.();
    hideToast();
  }
</script>

<div class="toast" class:on={ui.toast.on} role="status">
  <span>{ui.toast.msg}</span>
  {#if ui.toast.undo}<button onclick={undo}>Annuler</button>{/if}
</div>

<style>
  .toast{position:fixed;left:12px;right:12px;bottom:calc(98px + env(safe-area-inset-bottom));margin:0 auto;max-width:560px;z-index:70;background:light-dark(#303030,#e3e3e3);color:light-dark(#f2f2f2,#303030);border-radius:8px;padding:4px 6px 4px 16px;display:flex;align-items:center;gap:12px;font-size:14px;min-height:48px;box-shadow:0 3px 10px rgba(0,0,0,.3);opacity:0;pointer-events:none;transform:translateY(20px);transition:.2s}
  .toast.on{opacity:1;pointer-events:auto;transform:none}
  span{flex:1}
  button{background:var(--acc);color:var(--on);font-weight:500;padding:8px 14px;border-radius:18px}
</style>
