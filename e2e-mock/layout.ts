import type { Page } from "@playwright/test";

/**
 * Layout problems a person with very large text would hit, as readable lines:
 * text cut off (by itself or by a parent that hides overflow), text outside the
 * screen with nothing to scroll, and controls that can't be scrolled into view
 * or are covered. When a sheet is open only the top one is checked. Boxes are
 * measured, not pixels, so the result is the same on every machine.
 */
export async function layoutProblems(page: Page): Promise<string[]> {
  // Fonts change every width, so measure only once they are in.
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(() => {
    const out = new Set<string>();
    const slack = 1;
    const doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth + slack)
      out.add(`page scrolls sideways (${String(doc.scrollWidth)}px)`);
    const dialogs = document.querySelectorAll('[role="dialog"]');
    // The last dialog in the DOM is the one on top.
    const root = dialogs[dialogs.length - 1] ?? document.body;
    const shown = (el: Element) =>
      el.checkVisibility({ checkVisibilityCSS: true });
    const scrolls = (v: string) => v === "auto" || v === "scroll";
    const name = (el: Element) =>
      (
        el.getAttribute("data-testid") ??
        el.getAttribute("aria-label") ??
        el.textContent
      )
        .trim()
        .slice(0, 40);

    /** Whether `r`, inside `el`, is cut by an ancestor or the screen. */
    const cut = (el: Element, r: DOMRect): boolean => {
      let { left, right, top, bottom } = r;
      for (let box: Element | null = el; box; box = box.parentElement) {
        const s = getComputedStyle(box);
        const b = box.getBoundingClientRect();
        // What a scroller can reach is fine; from here on the scroller itself counts.
        if (scrolls(s.overflowX)) ({ left, right } = b);
        else if (
          s.overflowX !== "visible" &&
          (left < b.left - slack || right > b.right + slack)
        )
          return true;
        if (scrolls(s.overflowY)) ({ top, bottom } = b);
        else if (
          s.overflowY !== "visible" &&
          (top < b.top - slack || bottom > b.bottom + slack)
        )
          return true;
      }
      return (
        left < -slack ||
        top < -slack ||
        right > innerWidth + slack ||
        bottom > innerHeight + slack
      );
    };

    /** Sideways out of a containing box: it lands on whatever is next to it. */
    const spills = (el: Element, r: DOMRect): boolean => {
      for (
        let box: Element | null = el;
        box && box !== root;
        box = box.parentElement
      ) {
        if (getComputedStyle(box).display === "contents") continue;
        const b = box.getBoundingClientRect();
        if (r.left < b.left - slack || r.right > b.right + slack) return true;
        if (scrolls(getComputedStyle(box).overflowX)) break;
      }
      return false;
    };

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement;
      const text = node.textContent?.trim();
      if (!el || !text || !shown(el) || el.closest("style, script, title"))
        continue;
      // Word by word: the space a line wraps at hangs outside its box by design.
      const rects = Array.from(node.textContent.matchAll(/\S+/g), (word) => {
        const range = document.createRange();
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        return Array.from(range.getClientRects());
      }).flat();
      if (rects.some((r) => cut(el, r)))
        out.add(`text cut off: "${text.slice(0, 40)}"`);
      else if (rects.some((r) => spills(el, r)))
        out.add(`text spills out of its box: "${text.slice(0, 40)}"`);
    }

    const controls = root.querySelectorAll<HTMLElement>(
      'button, a[href], input, textarea, [role="button"], [role="link"], [role="radio"], [role="checkbox"], [role="tab"], [role="slider"]',
    );
    for (const el of Array.from(controls)) {
      if (!shown(el)) continue;
      // Scroll only what a finger could; scrollIntoView would also move hidden boxes.
      for (let box = el.parentElement; box; box = box.parentElement) {
        const s = getComputedStyle(box);
        const r = el.getBoundingClientRect();
        const b = box.getBoundingClientRect();
        if (scrolls(s.overflowY))
          box.scrollTop += r.top + r.height / 2 - (b.top + b.height / 2);
      }
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const hit = document.elementFromPoint(x, y);
      if (cut(el.parentElement ?? el, r))
        out.add(`control off screen: ${name(el)}`);
      else if (!hit || !el.contains(hit))
        out.add(`control covered: ${name(el)}`);
    }
    const pen = document.createElement("canvas").getContext("2d");
    for (const el of Array.from(root.querySelectorAll("input"))) {
      if (!pen || !shown(el) || el.value !== "" || el.placeholder === "")
        continue;
      const s = getComputedStyle(el);
      pen.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
      const room =
        el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
      if (pen.measureText(el.placeholder).width > room + slack)
        out.add(`placeholder cut off: "${el.placeholder}"`);
    }
    for (const box of Array.from(document.querySelectorAll("*")))
      if (scrolls(getComputedStyle(box).overflowY)) box.scrollTop = 0;
    return [...out];
  });
}
