import { el } from "../dom.js";
import { createSettingHelp } from "../cards/setting-help.js";
import { createChoiceInput } from "../inputs/choice-input.js";

const field = {
  id:"preview-mode", label:"Preview mode",
  help:"Static keeps the effect visible for editing. Dynamic uses the same timing and visibility as OBS.",
  options:[{ value:"static", label:"Static" }, { value:"dynamic", label:"Dynamic" }]
};

export function createPreviewMode({ getValue, onChange }) {
  const card = el("div", { className:"setting" });
  const row = el("div", { className:"row" });
  const controls = el("div", { className:"setting-controls" });
  const { input } = createChoiceInput(field, { getValue, onChange });
  controls.append(input);
  row.append(createSettingHelp(field, () => {}),
    el("div", { className:"setting-label", textContent:field.label }), controls);
  card.append(row);
  return card;
}
