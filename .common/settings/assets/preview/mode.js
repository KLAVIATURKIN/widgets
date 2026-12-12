import { createRow } from "../ui/card/row.js";
import { createChoiceInput } from "../ui/card/type/switch.js";

const field = {
  id: "preview-mode",
  label: "Preview mode",
  help: "Static keeps the effect visible for editing. Dynamic uses the same timing and visibility as OBS.",
  options: [
    { value: "static", label: "Static" },
    { value: "dynamic", label: "Dynamic" }
  ]
};

// Preview mode belongs to the editor, not to the widget URL.
export function createPreviewMode({ getValue, onChange }) {
  const { card, title, controls } = createRow(field, () => {});
  const { input } = createChoiceInput(field, { getValue, onChange });
  title.textContent = field.label;
  controls.append(input);
  return card;
}
