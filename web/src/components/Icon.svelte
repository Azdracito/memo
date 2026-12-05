<!-- Icône du sprite de index.html. Pour la redimensionner depuis un composant : `.parent :global(svg)`. -->
<script lang="ts">
  let { name }: { name: string } = $props();
</script>

<svg class="i" aria-hidden="true"><use href="#{name}" /></svg>
