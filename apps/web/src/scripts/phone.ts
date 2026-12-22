/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
// The try-it phone (AAI-059): a face, then a symptom, saved. Nothing is stored or sent.
import { centre, puff } from "./puff.js";

const RESET_MS = 3000;

function setUp(phone: HTMLElement): void {
  const stage = phone.closest<HTMLElement>(".stage");
  const flower = phone.querySelector<SVGElement>(".flower");
  const title = phone.querySelector<HTMLElement>(".question");
  const sheet = phone.querySelector<HTMLElement>(".sheet");
  const sheetTitle = phone.querySelector<HTMLElement>(".sheet-title");
  const close = phone.querySelector<HTMLButtonElement>(".close");
  const live = stage?.querySelector<HTMLElement>("[data-live]");
  const hint = stage?.querySelector<HTMLElement>("[data-hint]");
  if (!stage || !flower || !title || !sheet || !sheetTitle || !close || !live)
    return;
  const faces = [...phone.querySelectorAll<HTMLButtonElement>("[data-face]")];
  const levels = [
    ...phone.querySelectorAll<HTMLButtonElement>("button[data-level]"),
  ];
  const symptoms = [
    ...phone.querySelectorAll<HTMLButtonElement>("[data-symptom]"),
  ];
  const text = phone.dataset;
  let timer = 0;

  const mood = (level: string) => {
    flower.dataset.mood = level;
    for (const b of [...faces, ...levels])
      b.setAttribute(
        "aria-pressed",
        String((b.dataset.face ?? b.dataset.level) === level),
      );
  };
  const reset = (focus = sheet.contains(document.activeElement)) => {
    clearTimeout(timer);
    const back = faces.find((f) => f.ariaPressed === "true") ?? faces[0];
    phone.classList.remove("open", "saved");
    sheet.inert = true;
    for (const f of faces) f.disabled = false;
    if (focus) back?.focus({ preventScroll: true });
    flower.dataset.mood = "0";
    for (const b of [...faces, ...symptoms]) b.ariaPressed = "false";
    title.textContent = text.question ?? "";
    sheetTitle.textContent = text.ask ?? "";
  };
  const saved = (from: Element, words: string) => {
    clearTimeout(timer);
    phone.classList.add("saved");
    live.textContent = words;
    puff(stage, ...centre(from, stage));
    timer = window.setTimeout(() => {
      reset();
      live.textContent = "";
    }, RESET_MS);
  };

  for (const face of faces)
    face.addEventListener("click", () => {
      const level = face.dataset.face ?? "0";
      clearTimeout(timer);
      live.textContent = "";
      mood(level);
      if (level === "0") {
        title.textContent = text.fine ?? "";
        saved(face, `${text.savedText ?? ""}. ${text.fine ?? ""}`);
        return;
      }
      phone.classList.add("open");
      sheet.inert = false;
      for (const f of faces) f.disabled = true;
      symptoms[0]?.focus({ preventScroll: true });
    });
  for (const level of levels)
    level.addEventListener("click", () => {
      mood(level.dataset.level ?? "1");
    });
  for (const symptom of symptoms)
    symptom.addEventListener("click", () => {
      symptom.ariaPressed = String(symptom.ariaPressed !== "true");
      const names = symptoms
        .filter((s) => s.ariaPressed === "true")
        .map((s) => s.textContent.trim());
      if (names.length === 0) {
        clearTimeout(timer);
        phone.classList.remove("saved");
        sheetTitle.textContent = text.ask ?? "";
        live.textContent = "";
        return;
      }
      sheetTitle.textContent = text.savedText ?? "";
      saved(symptom, `${text.savedText ?? ""}: ${names.join(", ")}`);
    });
  close.addEventListener("click", () => {
    reset(true);
  });
  sheet.addEventListener("keydown", (e) => {
    if (e.key === "Escape") reset(true);
  });

  // Without JavaScript the phone is a picture; from here on it works.
  phone.role = "group";
  phone.ariaLabel = text.tryLabel ?? "";
  for (const b of phone.querySelectorAll("button")) b.disabled = false;
  reset(false);
  if (hint) hint.textContent = text.hintText ?? "";
}

for (const phone of document.querySelectorAll<HTMLElement>("[data-phone]"))
  setUp(phone);
