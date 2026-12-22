/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
// Pollen year slider (AAI-062). Without JavaScript the list shows April.
for (const root of document.querySelectorAll<HTMLElement>("[data-year]")) {
  const range = root.querySelector<HTMLInputElement>("input");
  const month = root.querySelector<HTMLElement>("[data-month]");
  const months = (root.dataset.months ?? "").split(",");
  const words = (root.dataset.words ?? "").split(",");
  if (!range || !month) continue;
  const show = () => {
    const m = range.valueAsNumber;
    const name = months[m] ?? "";
    month.textContent = name;
    range.setAttribute("aria-valuetext", name);
    for (const chip of root.querySelectorAll<HTMLElement>("[data-levels]")) {
      const level = Number(chip.dataset.levels?.split(",")[m] ?? 0);
      chip.dataset.level = String(level);
      const word = chip.querySelector("[data-word]");
      if (word) word.textContent = words[level] ?? "";
    }
  };
  range.addEventListener("input", show);
  show(); // browsers may restore the slider after a reload
  range.disabled = false;
}
