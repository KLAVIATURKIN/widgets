import { el } from "../../dom.js";

// Toggle from the card only when the row has no expandable details.
export function createBooleanInput(_field, { getValue, onChange }) {
  const input = el("input", { type: "checkbox", checked: getValue() });
  input.setAttribute("role", "switch");
  input.addEventListener("input", () => onChange(input.checked));
  return {
    input,
    attachCard(card) {
      card.classList.add("toggle-card");
      card.addEventListener("click", (event) => {
        if (
          event.target.closest(".setting") !== card ||
          event.target.closest("button, input, label, .info-dot, .tooltip, .binding, .fine-tune")
        ) {
          return;
        }
        input.click();
      });
    }
  };
}
