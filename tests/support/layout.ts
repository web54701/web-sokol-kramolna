import type { Frame, Page } from '@playwright/test';

/**
 * Projde obrazovku (nebo jen otevřené okno `root`) a vrátí seznam potíží:
 *   přetéká    – stránka jde posunout do strany,
 *   mimo       – ovládací prvek nelze celý dostat na obrazovku,
 *   zakryto    – nad středem prvku leží něco jiného, nedá se stisknout,
 *   vyčnívá    – prvek přesahuje rámeček, do kterého patří,
 *   překryv    – přes text odkazu nebo tlačítka leží jiný text,
 *   popisek    – text vytéká z tlačítka,
 *   oříznuto   – text je uříznutý okrajem obrazovky nebo rámečku.
 */
export function layoutProblems(page: Page | Frame, root = 'body'): Promise<string[]> {
  return page.evaluate((rootSelector) => {
    const problems = new Set<string>();
    const roots = document.querySelectorAll<HTMLElement>(rootSelector);
    if (roots.length !== 1) return [`kořen ${rootSelector} nalezen ${roots.length}×`];
    const width = document.documentElement.clientWidth;
    const name = (el: Element) => {
      const input = el as HTMLInputElement;
      return (el.textContent?.trim() || el.getAttribute('aria-label') || el.getAttribute('title') || input.placeholder
        || input.id || input.value || el.className || el.tagName).slice(0, 40).replace(/\s+/g, ' ');
    };
    const clips = (el: Element) => /hidden|clip/.test(getComputedStyle(el).overflowX);
    const scrolls = (el: Element) => /auto|scroll/.test(getComputedStyle(el).overflowX);
    const visible = (el: Element) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });

    const full = document.documentElement.scrollWidth;
    if (full > width + 1) problems.add(`přetéká: stránka má ${full} místo ${width} bodů`);

    /** Meze, ve kterých je obsah vidět bez posouvání do strany. */
    const bounds = (el: Element): [number, number] => {
      let [left, right] = [0, width];
      for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
        if (!clips(p)) continue;
        const r = p.getBoundingClientRect();
        [left, right] = [Math.max(left, r.left), Math.min(right, r.right)];
      }
      return [left, right];
    };

    for (const el of roots[0].querySelectorAll<HTMLElement>('button, a, input, select, textarea, .sk-action-card, .sk-cal-slot.free')) {
      if (!visible(el)) continue;
      // Stačí jedna poloha, ve které je prvek celý vidět a nic ho nezakrývá.
      let [inside, hittable] = [false, false];
      let r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      for (const position of ['end', 'start', 'pod hlavičkou', 'center'] as const) {
        el.scrollIntoView({ block: position === 'pod hlavičkou' ? 'start' : position, inline: 'center', behavior: 'instant' });
        // scrollIntoView posune i to, co uživatel posunout nemůže.
        for (let p: Element | null = el.parentElement; p; p = p.parentElement) if (clips(p)) p.scrollLeft = 0;
        window.scrollTo({ left: 0, top: window.scrollY - (position === 'pod hlavičkou' ? 120 : 0), behavior: 'instant' });
        r = el.getBoundingClientRect();
        const [left, right] = bounds(el);
        if (r.left < left - 1 || r.right > right + 1 || r.top < -1 || r.top > window.innerHeight) continue;
        inside = true;
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height, window.innerHeight - r.top) / 2);
        if (hit && (el.contains(hit) || hit.closest('label')?.contains(el))) { hittable = true; break; }
      }
      if (!inside) problems.add(`mimo: ${name(el)}`);
      else if (!hittable) problems.add(`zakryto: ${name(el)}`);
      if (!inside) continue;

      const box = el.parentElement!;
      const pr = box.getBoundingClientRect();
      if (getComputedStyle(el).position === 'static' && !scrolls(box) && getComputedStyle(box).display !== 'inline'
        && (r.right > pr.right + 1 || r.left < pr.left - 1)) problems.add(`vyčnívá: ${name(el)}`);

      if (el.matches('button, a.sk-navlink, .sk-subnav a, a.cms-topbar-link') && el.textContent?.trim()) {
        const range = document.createRange();
        range.selectNodeContents(el);
        const t = range.getBoundingClientRect();
        if (t.left < r.left - 1 || t.right > r.right + 1 || t.top < r.top - 1 || t.bottom > r.bottom + 1) problems.add(`popisek: ${name(el)}`);
      }
    }

    // Vrátit i posun uvnitř oken, který způsobila kontrola výše.
    for (const el of [roots[0], ...roots[0].querySelectorAll('*')]) if (el.scrollTop > 0) el.scrollTop = 0;
    window.scrollTo(0, 0);
    const texts: { node: Node; control: Element | null; r: DOMRect }[] = [];
    const walker = document.createTreeWalker(roots[0], NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement!;
      if (!node.textContent!.trim() || !visible(parent)) continue;
      // Zkrácení třemi tečkami je záměr, posuvný rámeček lze posunout.
      let skip = false;
      for (let p: Element | null = parent; p && p !== document.body; p = p.parentElement) {
        if (scrolls(p) && p.scrollWidth > p.clientWidth + 1 || getComputedStyle(p).textOverflow === 'ellipsis') { skip = true; break; }
      }
      if (skip) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (r.width > 0) texts.push({ node, control: parent.closest('a, button'), r });
      const [left, right] = bounds(parent);
      const [l, rr] = clips(parent) ? [Math.max(left, parent.getBoundingClientRect().left), Math.min(right, parent.getBoundingClientRect().right)] : [left, right];
      if (r.width > 0 && (r.left < l - 1 || r.right > rr + 1 || r.top < -1)) problems.add(`oříznuto: ${node.textContent!.trim().slice(0, 40)}`);
    }
    for (const a of texts) {
      // Číslo v buňce kalendáře správce leží přes konec jména záměrně.
      if (!a.control || a.control.matches('.sk-admin-cal-res-btn')) continue;
      for (const b of texts) {
        if (a.control.contains(b.node)) continue;
        const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (x > 3 && y > 5) problems.add(`překryv: ${name(a.control)} × ${b.node.textContent!.trim().slice(0, 30)}`);
      }
    }
    return [...problems];
  }, root);
}
