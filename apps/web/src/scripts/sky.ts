/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
// The day moves as you scroll (AAI-060). Sections carry data-sky; the one in the middle of the screen wins.
import { calm } from "./puff.js";

if (!calm() && "IntersectionObserver" in window) {
  const root = document.documentElement;
  const observer = new IntersectionObserver(
    (entries) => {
      for (const e of entries)
        if (e.isIntersecting && e.target instanceof HTMLElement)
          root.dataset.sky = e.target.dataset.sky ?? "dawn";
    },
    { rootMargin: "-50% 0px -50% 0px" },
  );
  for (const el of document.querySelectorAll("main [data-sky]"))
    observer.observe(el);
}
