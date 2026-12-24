/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
// Sends the sign-up form to the waitlist endpoint. Nothing is sent before the visitor presses the button.
import { answerFor } from "../signup.js";

for (const form of document.querySelectorAll<HTMLFormElement>(
  "[data-signup]",
)) {
  const status = form.parentElement?.querySelector<HTMLElement>(
    "[data-signup-status]",
  );
  const button = form.querySelector("button");
  if (!status || !button) continue;
  button.disabled = false;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    status.textContent = "";
    const data = new FormData(form);
    const field = (name: string) => {
      const value = data.get(name);
      return typeof value === "string" ? value : "";
    };
    fetch(form.dataset.signup ?? "", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "signup",
        email: field("email").trim(),
        locale: document.documentElement.lang,
        consent: data.has("consent"),
        website: field("website"),
      }),
    })
      .then(
        (r) => answerFor(r.status),
        () => answerFor(0),
      )
      .then((answer) => {
        status.textContent = status.dataset[answer] ?? "";
        button.disabled = false;
        if (answer === "sent") form.hidden = true;
      })
      .catch(() => undefined);
  });
}
