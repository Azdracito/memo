<!-- Note ouverte : plein écran sur téléphone, fenêtre centrée sur grand écran. -->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import Icon from "./Icon.svelte";
  import { canRedo, canUndo, commit, ed, leaveWith, live, redo, undo } from "../lib/editor.svelte";
  import { back } from "../lib/layers";
  import { openIndexes, plural, reorderOpen, toggleMode } from "../lib/notes";
  import type { Item, Note } from "../lib/notes";
  import { openSheet } from "../lib/ui.svelte";

  let { note: n }: { note: Note } = $props();

  let body: HTMLDivElement | undefined = $state();
  let ta: HTMLTextAreaElement | undefined = $state();

  const rows = $derived(n.items.map((x, i) => ({ x, i })));
  const open = $derived(rows.filter((r) => !r.x.d));
  const done = $derived(rows.filter((r) => r.x.d));
  /** Éléments cochés affichés (repliables). */
  let doneOpen = $state(true);
  const meta = $derived.by(() => {
    if (ed.isNew) return "";
    const d = new Date(n.updated);
    return d.toDateString() === new Date().toDateString()
      ? `Modifiée à ${d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`
      : `Modifiée le ${d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}`;
  });

  onMount(() => {
    if (ed.isNew) setTimeout(() => (n.list ? item(0) : ta)?.focus(), 60);
  });

  /* ---------- texte ---------- */
  // La zone de texte grandit avec son contenu et remplit au moins l'écran (mesurée sans l'étirement).
  // Le temps de la mesure, la zone se replie : on remet le défilement où il était (sinon il remonte en haut).
  function fit() {
    if (!ta) return;
    const top = body?.scrollTop ?? 0;
    ta.style.flexGrow = "0";
    ta.style.height = "auto";
    ta.style.height = Math.max(ta.scrollHeight, innerHeight * 0.4) + "px";
    ta.style.flexGrow = "";
    if (body) body.scrollTop = top;
  }
  // Aussi quand le texte change sans frappe (version arrivée d'un autre appareil).
  $effect(() => {
    void n.body;
    if (ta) fit();
  });

  /* La zone de texte ne défile pas elle-même (elle grandit) : c'est au panneau d'amener le curseur à l'écran,
     au-dessus du clavier. Position du curseur mesurée avec une copie invisible du texte jusqu'au curseur. */
  function showCaret() {
    if (!ta || !body || document.activeElement !== ta) return;
    const cs = getComputedStyle(ta);
    const m = document.createElement("div");
    for (const p of ["font", "lineHeight", "letterSpacing", "padding", "border", "boxSizing", "wordSpacing", "tabSize"] as const) m.style[p] = cs[p];
    Object.assign(m.style, { position: "absolute", visibility: "hidden", whiteSpace: "pre-wrap", overflowWrap: "break-word", width: ta.clientWidth + "px", top: "0", left: "-9999px" });
    m.textContent = ta.value.slice(0, ta.selectionEnd) + "​";
    document.body.append(m);
    const y = m.offsetHeight; // bas de la ligne du curseur, depuis le haut de la zone
    m.remove();
    const line = parseFloat(cs.lineHeight) || 24;
    const caret = ta.getBoundingClientRect().top + y;
    const view = body.getBoundingClientRect();
    if (caret > view.bottom - 8) body.scrollTop += caret - view.bottom + 8 + line;
    else if (caret - line < view.top) body.scrollTop -= view.top - (caret - line) + 8;
  }
  // Le clavier qui s'ouvre réduit l'écran : on garde le curseur visible.
  $effect(() => {
    const vv = window.visualViewport;
    const onResize = () => requestAnimationFrame(showCaret);
    vv?.addEventListener("resize", onResize);
    return () => vv?.removeEventListener("resize", onResize);
  });

  function titleKey(e: KeyboardEvent) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    (ta ?? item(open[0]?.i ?? 0))?.focus();
  }

  /* ---------- barre du haut et du bas ---------- */
  function pin() {
    n.pinned = !n.pinned;
    if (n.pinned) n.archived = false;
    commit();
  }
  const archive = () => leaveWith((m) => { m.archived = !m.archived; if (m.archived) m.pinned = false; }, n.archived ? "Note désarchivée" : "Note archivée");
  function mode() {
    toggleMode(n);
    commit();
  }

  /* ---------- éléments de la liste ---------- */
  const item = (i: number) => body?.querySelector<HTMLTextAreaElement>(`[data-it="${i}"]`) ?? null;
  /** Place le curseur dans l'élément `i` (à la position `caret`, ou à la fin). */
  function focusItem(i: number, caret?: number) {
    const inp = item(i);
    if (!inp) return;
    inp.focus();
    const p = caret ?? inp.value.length;
    inp.setSelectionRange(p, p);
  }

  async function add() {
    n.items.push({ t: "", d: false });
    await tick();
    const ins = body?.querySelectorAll<HTMLTextAreaElement>(".eli:not(.d) textarea");
    ins?.[ins.length - 1]?.focus();
  }
  function check(i: number) {
    n.items[i]!.d = !n.items[i]!.d;
    commit();
  }
  function remove(i: number) {
    n.items.splice(i, 1);
    commit();
  }
  function edit(i: number, el: HTMLTextAreaElement) {
    // Un élément tient sur une seule ligne logique (Entrée en crée un autre) : un retour collé devient une espace.
    if (/\n/.test(el.value)) {
      const p = el.selectionStart;
      el.value = el.value.replace(/\r?\n/g, " ");
      el.setSelectionRange(p, p);
    }
    n.items[i]!.t = el.value;
    size(el);
    live();
  }

  /* Un texte long passe à la ligne au lieu de glisser sous la croix : la zone prend la hauteur de son contenu. */
  function size(el: HTMLTextAreaElement) {
    const top = body?.scrollTop ?? 0;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + "px";
    if (body) body.scrollTop = top;
  }
  function grow(el: HTMLTextAreaElement, _text: string) {
    size(el);
    // Largeur changée (rotation, fenêtre) : les retours à la ligne aussi.
    let w = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== w) {
        w = el.clientWidth;
        size(el);
      }
    });
    ro.observe(el);
    // Texte changé sans frappe (Annuler, version d'un autre appareil) : nouvelle hauteur.
    return { update: () => size(el), destroy: () => ro.disconnect() };
  }

  async function itemKey(e: KeyboardEvent, i: number) {
    const input = e.currentTarget as HTMLTextAreaElement;
    if (e.key === "Enter") {
      // Nouvel élément juste en dessous.
      e.preventDefault();
      n.items.splice(i + 1, 0, { t: "", d: false });
      await tick();
      item(i + 1)?.focus();
    } else if (e.key === "Backspace" && !input.value && n.items.length > 1) {
      // Effacer un élément vide le supprime et remonte au précédent.
      e.preventDefault();
      n.items.splice(i, 1);
      await tick();
      focusItem(Math.max(0, i - 1));
      live();
    } else if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown") && !n.items[i]!.d) {
      // Alt + ↑ / ↓ : déplace l'élément parmi les éléments non cochés.
      e.preventDefault();
      const idx = openIndexes(n.items);
      const p = idx.indexOf(i);
      const q = p + (e.key === "ArrowUp" ? -1 : 1);
      if (q < 0 || q >= idx.length) return;
      const a = idx[p]!;
      const b = idx[q]!;
      [n.items[a], n.items[b]] = [n.items[b]!, n.items[a]!];
      const caret = input.selectionStart ?? undefined;
      await tick();
      focusItem(b, caret);
      live();
    }
  }

  /* ---------- ordre des éléments : glisser la poignée (souris ou doigt) ---------- */
  function drag(e: PointerEvent) {
    const h = e.currentTarget as HTMLElement;
    const row = h.closest<HTMLElement>(".eli");
    if (!body || !row || e.button > 0) return;
    e.preventDefault();
    const box = body;
    const els = [...box.querySelectorAll<HTMLElement>(".eli:not(.d)")];
    const from = els.indexOf(row);
    const mids = els.map((r) => r.offsetTop + r.offsetHeight / 2);
    const H = row.offsetHeight;
    const y0 = e.clientY;
    const s0 = box.scrollTop;
    let to = from;
    let y = e.clientY;
    let raf = 0;
    row.classList.add("drag");
    try { h.setPointerCapture(e.pointerId); } catch {}

    const place = () => {
      const dy = y - y0 + box.scrollTop - s0;
      const c = mids[from]! + dy;
      row.style.transform = `translateY(${dy}px)`;
      to = from;
      while (to < els.length - 1 && c > mids[to + 1]!) to++;
      while (to > 0 && c < mids[to - 1]!) to--;
      els.forEach((r, k) => {
        if (r !== row) r.style.transform = k > from && k <= to ? `translateY(${-H}px)` : k < from && k >= to ? `translateY(${H}px)` : "";
      });
    };
    // Près du haut ou du bas de la note, elle défile toute seule.
    const scroll = () => {
      const b = box.getBoundingClientRect();
      const v = y < b.top + 48 ? -8 : y > b.bottom - 48 ? 8 : 0;
      if (v) {
        box.scrollTop += v;
        place();
      }
      raf = requestAnimationFrame(scroll);
    };
    raf = requestAnimationFrame(scroll);

    const move = (ev: PointerEvent) => {
      y = ev.clientY;
      place();
    };
    const end = () => {
      cancelAnimationFrame(raf);
      h.removeEventListener("pointermove", move);
      h.removeEventListener("pointerup", end);
      h.removeEventListener("pointercancel", end);
      if (to !== from) {
        const order = els.map((r) => Number(r.querySelector("textarea")?.dataset.it));
        const [m] = order.splice(from, 1);
        order.splice(to, 0, m!);
        n.items = reorderOpen(n.items, order);
        commit();
      }
      // Les lignes reprennent leur place sans animation : leur contenu a déjà été échangé.
      for (const r of els) {
        r.style.transition = "none";
        r.style.transform = "";
      }
      row.classList.remove("drag");
      void box.offsetHeight;
      for (const r of els) r.style.transition = "";
    };
    h.addEventListener("pointermove", move);
    h.addEventListener("pointerup", end);
    h.addEventListener("pointercancel", end);
  }

  /* ---------- fermeture au clic sur le fond (grand écran) ---------- */
  // Seulement si le geste a commencé sur le fond : une sélection de texte relâchée dehors ne ferme pas.
  let backdrop: HTMLDivElement | undefined = $state();
  let downOnBackdrop = false;
  const onBackdropDown = (e: PointerEvent) => (downOnBackdrop = e.target === backdrop);
  function onBackdropClick(e: MouseEvent) {
    if (downOnBackdrop && e.target === backdrop) back();
    downOnBackdrop = false;
  }
</script>

{#snippet row(x: Item, i: number)}
  <div class="eli" class:d={x.d}>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <span class="dh" aria-hidden="true" title="Déplacer (ou Alt + ↑ / ↓)" onpointerdown={drag}><Icon name="drag" /></span>
    <button class="cb" aria-label={x.d ? "Décocher" : "Cocher"} onclick={() => check(i)}><Icon name={x.d ? "checkf" : "box"} /></button>
    <textarea data-it={i} rows="1" value={x.t} enterkeyhint="next" use:grow={x.t} oninput={(e) => edit(i, e.currentTarget)} onkeydown={(e) => itemKey(e, i)}></textarea>
    <button class="x" aria-label="Supprimer l'élément" onclick={() => remove(i)}><Icon name="close" /></button>
  </div>
{/snippet}

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="edw" bind:this={backdrop} onpointerdown={onBackdropDown} onclick={onBackdropClick}>
  <div class="ed" class:cl={!!n.color} style:--c={n.color || null}>
    <div class="top">
      <button class="ib" aria-label="Retour" onclick={() => back()}><Icon name="back" /></button>
      <span class="sp"></span>
      <button class="sq" class:on={n.pinned} aria-label="Épingler" onclick={pin}><Icon name={n.pinned ? "pinf" : "pin"} /></button>
      <button class="sq" aria-label={n.archived ? "Désarchiver" : "Archiver"} onclick={archive}><Icon name={n.archived ? "unarch" : "archive"} /></button>
    </div>

    <div class="body" bind:this={body}>
      <div class="trow">
        <input class="title" placeholder="Titre" value={n.title} enterkeyhint="next" oninput={(e) => { n.title = e.currentTarget.value; live(); }} onkeydown={titleKey} />
        <button class="ib" aria-label="Plus d'options" onclick={() => openSheet({ kind: "more" })}><Icon name="more" /></button>
      </div>
      {#if n.list}
        {#each open as r (r.i)}{@render row(r.x, r.i)}{/each}
        <button class="addi" onclick={add}><Icon name="plus" />Élément de liste</button>
        {#if done.length}
          <button class="dsep" class:shut={!doneOpen} aria-expanded={doneOpen} onclick={() => (doneOpen = !doneOpen)}>
            <Icon name="expand" />{plural(done.length, "élément")} {done.length > 1 ? "cochés" : "coché"}
          </button>
          {#if doneOpen}{#each done as r (r.i)}{@render row(r.x, r.i)}{/each}{/if}
        {/if}
      {:else}
        <textarea bind:this={ta} class="text" placeholder="Note" value={n.body} oninput={(e) => { n.body = e.currentTarget.value; fit(); showCaret(); live(); }}></textarea>
      {/if}
    </div>

    <div class="bot">
      <button class="rd" aria-label={n.list ? "Passer en texte" : "Cases à cocher"} onclick={mode}><Icon name={n.list ? "text" : "check"} /></button>
      <button class="rd" aria-label="Couleur" onclick={() => openSheet({ kind: "color", color: n.color, pick: (c) => { n.color = c; commit(); } })}><Icon name="palette" /></button>
      <span class="meta">{meta}</span>
      <button class="rd" aria-label="Annuler" title="Annuler" disabled={!canUndo()} onclick={undo}><Icon name="undo" /></button>
      <button class="rd" aria-label="Rétablir" title="Rétablir" disabled={!canRedo()} onclick={redo}><Icon name="redo" /></button>
    </div>
  </div>
</div>

<style>
  .edw{position:fixed;inset:0;z-index:50;display:flex;background:rgba(0,0,0,.55);align-items:center;justify-content:center}
  .ed{width:100%;height:100dvh;display:flex;flex-direction:column;background:var(--c,var(--ed));padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}
  @media(min-width:700px){.ed{width:640px;height:auto;max-height:88dvh;border-radius:16px;box-shadow:0 8px 32px rgba(0,0,0,.45)}}

  .top{display:flex;align-items:center;gap:10px;padding:10px 14px 4px 8px}
  .sp{flex:1}
  .sq{width:52px;height:52px;border-radius:16px;background:var(--btn);display:grid;place-items:center;color:var(--ink)}
  .ed.cl .sq{background:rgba(127,127,127,.2)}
  .sq.on{background:var(--acc);color:var(--on)}

  .body{overflow-y:auto;overscroll-behavior:contain;padding:8px 22px 12px;flex:1;display:flex;flex-direction:column}
  .body > *{flex-shrink:0}
  .trow{display:flex;align-items:center;gap:4px;margin-right:-12px}
  .trow .title{flex:1}
  .title{font-size:24px;padding:14px 0 10px}
  .title::placeholder,.text::placeholder{color:var(--mute)}
  .text{resize:none;min-height:40vh;flex-grow:1;font-size:16px;line-height:1.5;display:block}

  .eli{display:flex;align-items:flex-start;padding:2px 0;gap:4px;min-height:44px;margin-left:-22px;transition:transform .15s}
  /* Poignée pour réordonner : visible au survol (souris), toujours un peu visible au doigt ; pas sur les éléments cochés. */
  .dh{width:20px;height:40px;flex:none;display:grid;place-items:center;color:var(--mute);cursor:grab;touch-action:none;opacity:0}
  .dh :global(svg){width:18px;height:18px}
  .eli:hover .dh,.eli:focus-within .dh{opacity:1}
  .eli.d .dh{visibility:hidden}
  @media(hover:none){.dh{opacity:.6}}
  .eli:global(.drag){position:relative;z-index:1;transition:none;background:var(--c,var(--ed));box-shadow:0 2px 10px rgba(0,0,0,.25);border-radius:8px}
  .eli:global(.drag) .dh{cursor:grabbing;opacity:1}
  .cb{flex:none;width:40px;height:40px;display:grid;place-items:center;color:var(--mute)}
  .eli textarea{flex:1;min-width:0;resize:none;overflow:hidden;font-size:16px;line-height:24px;padding:8px 0;overflow-wrap:anywhere}
  .eli.d textarea{text-decoration:line-through;color:var(--mute)}
  .x{flex:none;width:40px;height:40px;display:grid;place-items:center;color:var(--mute);opacity:0}
  .eli:focus-within .x,.eli:hover .x{opacity:1}
  @media(hover:none){.x{opacity:.7}}
  .addi{color:var(--mute);display:flex;align-items:center;gap:12px;min-height:44px;margin-left:10px}
  .dsep{display:flex;align-items:center;gap:14px;width:calc(100% + 14px);margin:10px 0 2px -14px;padding:8px 0;font-size:15px;color:var(--mute);text-align:left}
  .dsep :global(svg){transition:transform .15s}
  .dsep.shut :global(svg){transform:rotate(-90deg)}

  .bot{display:flex;align-items:center;gap:10px;padding:8px 14px 12px}
  .rd{width:52px;height:52px;border-radius:50%;background:var(--btn);display:grid;place-items:center;color:var(--ink)}
  .ed.cl .rd{background:rgba(127,127,127,.2)}
  .rd:disabled{opacity:.38;cursor:default}
  .meta{flex:1;text-align:center;font-size:13px;color:var(--mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
</style>
