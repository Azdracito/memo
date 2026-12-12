<!-- Note ouverte : plein écran sur téléphone, fenêtre centrée sur grand écran. -->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import Icon from "./Icon.svelte";
  import { canRedo, canUndo, commit, ed, leaveWith, live, redo, undo } from "../lib/editor.svelte";
  import { back } from "../lib/layers";
  import { bodyText, openIndexes, plural, reorderOpen, toggleMode } from "../lib/notes";
  import { fromPlain, toHtml, toMarkup } from "../lib/rich";
  import type { Item, Note } from "../lib/notes";
  import { openSheet } from "../lib/ui.svelte";

  let { note: n }: { note: Note } = $props();

  let body: HTMLDivElement | undefined = $state();
  let ta: HTMLDivElement | undefined = $state();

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

  /* ---------- texte (mis en forme) ---------- */
  /*
   * Zone éditable : le contenu est relu en texte mis en forme (rich.ts) à chaque frappe. On ne réécrit
   * son HTML que si la note change autrement (Annuler, autre appareil), pour ne pas déplacer le curseur.
   */
  let shown: string | null = null;
  $effect(() => {
    const md = n.body;
    if (!ta || md === shown) return;
    ta.innerHTML = toHtml(n.rich ? md : fromPlain(md));
    shown = md;
  });
  const emptyText = $derived(!bodyText(n).trim() && !/^#/m.test(n.body));

  function onText() {
    if (!ta) return;
    const md = toMarkup(ta);
    shown = md;
    n.body = md;
    n.rich = true;
    showCaret();
    live();
    readFormat();
  }
  // Collé depuis ailleurs : texte seul (pas de styles ni d'images d'une page web).
  function onPaste(e: ClipboardEvent) {
    e.preventDefault();
    document.execCommand("insertText", false, e.clipboardData?.getData("text/plain") ?? "");
  }

  /* Barre de mise en forme : titre, sous-titre, normal, gras, italique, souligné. */
  let fmtOpen = $state(false);
  const cur = $state({ block: "", b: false, i: false, u: false });
  let saved: Range | null = null;
  const inText = (node: Node | null) => !!(ta && node && ta.contains(node));
  function readFormat() {
    const s = getSelection();
    if (!s?.rangeCount || !inText(s.anchorNode)) return;
    saved = s.getRangeAt(0).cloneRange();
    cur.block = String(document.queryCommandValue("formatBlock") || "").toLowerCase();
    cur.b = document.queryCommandState("bold");
    cur.i = document.queryCommandState("italic");
    cur.u = document.queryCommandState("underline");
  }
  $effect(() => {
    document.addEventListener("selectionchange", readFormat);
    return () => document.removeEventListener("selectionchange", readFormat);
  });
  function format(cmd: "h1" | "h2" | "div" | "bold" | "italic" | "underline") {
    if (!ta) return;
    // Le bouton a pu prendre le focus : on revient dans le texte, à la sélection d'avant.
    if (!inText(getSelection()?.anchorNode ?? null)) {
      ta.focus();
      if (saved) {
        const s = getSelection();
        s?.removeAllRanges();
        s?.addRange(saved);
      }
    }
    if (cmd === "bold" || cmd === "italic" || cmd === "underline") document.execCommand(cmd);
    // Un titre déjà appliqué, retouché : la ligne redevient normale.
    else document.execCommand("formatBlock", false, `<${cur.block === cmd ? "div" : cmd}>`);
    onText();
  }
  /** Garde le clavier ouvert : un appui sur la barre ne retire pas le focus du texte. */
  const keep = (e: Event) => e.preventDefault();

  /* La zone ne défile pas elle-même (elle grandit) : c'est au panneau d'amener le curseur à l'écran, au-dessus du clavier. */
  function showCaret() {
    if (!body) return;
    const s = getSelection();
    if (!s?.rangeCount || !inText(s.anchorNode)) return;
    const r = s.getRangeAt(0).cloneRange();
    r.collapse(false);
    let rect = r.getBoundingClientRect();
    if (!rect.height) {
      // Ligne vide : pas de rectangle pour le curseur, on prend celui de la ligne.
      const node = r.startContainer;
      const el = node instanceof Element ? node : node.parentElement;
      if (el) rect = el.getBoundingClientRect();
    }
    const view = body.getBoundingClientRect();
    if (rect.bottom > view.bottom - 8) body.scrollTop += rect.bottom - view.bottom + 8;
    else if (rect.top < view.top + 8) body.scrollTop -= view.top + 8 - rect.top;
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
    navigator.vibrate?.(10);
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
        <div
          bind:this={ta}
          class="text"
          class:empty={emptyText}
          contenteditable="true"
          role="textbox"
          tabindex="0"
          aria-multiline="true"
          aria-label="Note"
          data-ph="Note"
          oninput={onText}
          onpaste={onPaste}
        ></div>
      {/if}
    </div>

    {#if fmtOpen && !n.list}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="bot fmt" role="toolbar" aria-label="Mise en forme" tabindex="-1" onpointerdown={keep} onmousedown={keep}>
        <button class="fb" class:on={cur.block === "h1"} aria-pressed={cur.block === "h1"} title="Titre" onclick={() => format("h1")}>H1</button>
        <button class="fb" class:on={cur.block === "h2"} aria-pressed={cur.block === "h2"} title="Sous-titre" onclick={() => format("h2")}>H2</button>
        <button class="fb" class:on={cur.block !== "h1" && cur.block !== "h2"} title="Texte normal" onclick={() => format("div")}>Aa</button>
        <span class="vs"></span>
        <button class="fb b" class:on={cur.b} aria-pressed={cur.b} title="Gras" onclick={() => format("bold")}>B</button>
        <button class="fb i" class:on={cur.i} aria-pressed={cur.i} title="Italique" onclick={() => format("italic")}>I</button>
        <button class="fb u" class:on={cur.u} aria-pressed={cur.u} title="Souligné" onclick={() => format("underline")}>U</button>
        <span class="sp"></span>
        <button class="fb" aria-label="Fermer la mise en forme" title="Fermer" onclick={() => (fmtOpen = false)}><Icon name="close" /></button>
      </div>
    {:else}
      <div class="bot">
        <button class="rd" aria-label={n.list ? "Passer en texte" : "Cases à cocher"} onclick={mode}><Icon name={n.list ? "text" : "check"} /></button>
        <button class="rd" aria-label="Couleur" onclick={() => openSheet({ kind: "color", color: n.color, pick: (c) => { n.color = c; commit(); } })}><Icon name="palette" /></button>
        {#if !n.list}
          <button class="rd" aria-label="Mise en forme" title="Mise en forme" onpointerdown={keep} onmousedown={keep} onclick={() => { fmtOpen = true; readFormat(); }}><Icon name="format" /></button>
        {/if}
        <span class="meta">{meta}</span>
        <button class="rd" aria-label="Annuler" title="Annuler" disabled={!canUndo()} onclick={undo}><Icon name="undo" /></button>
        <button class="rd" aria-label="Rétablir" title="Rétablir" disabled={!canRedo()} onclick={redo}><Icon name="redo" /></button>
      </div>
    {/if}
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
  .title{font-size:20px;padding:14px 0 10px}
  .title::placeholder{color:var(--mute)}
  .text{position:relative;min-height:40vh;flex-grow:1;font-size:14px;line-height:1.5;outline:0;overflow-wrap:anywhere;white-space:pre-wrap;padding-bottom:24px}
  .text.empty::before{content:attr(data-ph);position:absolute;color:var(--mute);pointer-events:none}
  .text :global(h1){font-size:22px;line-height:1.3;font-weight:500;margin:6px 0 2px}
  .text :global(h2){font-size:18px;line-height:1.35;font-weight:500;margin:4px 0 2px}
  .text :global(div),.text :global(p){margin:0}
  /* Barre de mise en forme (à la place de la barre du bas). */
  .fmt{gap:2px}
  .fb{min-width:48px;height:48px;border-radius:24px;display:grid;place-items:center;font-size:17px;font-weight:500;color:var(--ink)}
  .fb.on{background:var(--acc);color:var(--on)}
  .fb.b{font-weight:800}.fb.i{font-style:italic;font-family:Georgia,serif}.fb.u{text-decoration:underline}
  .vs{width:1px;height:28px;background:var(--line);margin:0 4px}


  .eli{display:flex;align-items:flex-start;padding:2px 0;gap:4px;min-height:44px;margin-left:-22px;transition:transform .15s}
  /* Poignée pour réordonner : visible au survol (souris), toujours un peu visible au doigt ; pas sur les éléments cochés. */
  .dh{width:20px;height:40px;flex:none;display:grid;place-items:center;color:var(--mute);cursor:grab;touch-action:none;opacity:0}
  .dh :global(svg){width:18px;height:18px}
  .eli:hover .dh,.eli:focus-within .dh{opacity:1}
  .eli.d .dh{visibility:hidden}
  /* Au doigt : poignée plus grande, toujours visible, et éloignée du bord de l'écran (où glisser déclenche le geste Retour du téléphone). */
  @media (pointer:coarse){
    .eli{margin-left:-10px}
    .dh{width:40px;height:44px;margin-top:-2px;opacity:.8}
    .dh :global(svg){width:22px;height:22px}
    .body .addi{margin-left:42px}
  }
  .eli:global(.drag){position:relative;z-index:1;transition:none;background:var(--c,var(--ed));box-shadow:0 2px 10px rgba(0,0,0,.25);border-radius:8px}
  .eli:global(.drag) .dh{cursor:grabbing;opacity:1}
  .cb{flex:none;width:40px;height:40px;display:grid;place-items:center;color:var(--mute)}
  .eli textarea{flex:1;min-width:0;resize:none;overflow:hidden;font-size:14px;line-height:22px;padding:9px 0;overflow-wrap:anywhere}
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
