/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
// Shake the birch (AAI-061): it sways, lets go of some pollen, and every third time says "Bless you!".
import { centre, puff } from "./puff.js";

for (const button of document.querySelectorAll<HTMLButtonElement>(
  "[data-birch]",
)) {
  const stage = button.closest<HTMLElement>(".stage");
  const bubble = button.querySelector<HTMLElement>("[data-bless]");
  const tree = stage?.querySelector(".birch");
  if (!stage || !bubble || !tree) continue;
  let shakes = 0;
  let timer = 0;
  button.hidden = false;
  button.addEventListener("click", () => {
    shakes++;
    tree.classList.remove("shake");
    tree.getBoundingClientRect(); // restarts the animation
    tree.classList.add("shake");
    puff(stage, ...centre(button, stage));
    bubble.textContent = shakes % 3 === 0 ? (button.dataset.birch ?? "") : "";
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      tree.classList.remove("shake");
      bubble.textContent = "";
    }, 1800);
  });
}
