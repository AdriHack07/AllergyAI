/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
export const calm = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A short cloud of 8 to 12 pollen grains at (x, y) inside `box`. Nothing under reduced motion. */
export function puff(box: HTMLElement, x: number, y: number): void {
  if (calm()) return;
  const n = 8 + Math.floor(Math.random() * 5);
  for (let i = 0; i < n; i++) {
    const grain = document.createElement("i");
    grain.className = "puff";
    grain.style.left = `${String(x)}px`;
    grain.style.top = `${String(y)}px`;
    box.append(grain);
    const angle = (i / n) * 2 * Math.PI;
    const far = 40 + Math.random() * 60;
    const to = `${String(Math.cos(angle) * far)}px ${String(Math.sin(angle) * far - 30)}px`;
    grain
      .animate(
        [
          { translate: "0 0", scale: 0.4, opacity: 1 },
          { translate: to, scale: 1, opacity: 0 },
        ],
        {
          duration: 900 + Math.random() * 500,
          easing: "cubic-bezier(.2,.7,.3,1)",
        },
      )
      .finished.finally(() => {
        grain.remove();
      })
      .catch(() => undefined);
  }
}

/** Centre of `el` in the coordinates of `box`. */
export function centre(el: Element, box: Element): [number, number] {
  const a = el.getBoundingClientRect();
  const b = box.getBoundingClientRect();
  return [a.left - b.left + a.width / 2, a.top - b.top + a.height / 2];
}
