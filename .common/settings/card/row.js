import { el } from "../dom.js";
import { createSettingHelp } from "./help.js";

// The help rail is the only hover target. The remaining columns accept composed controls.
export function createRow(field, highlight, labelTag = "div") {
  const card = el("div", { className: "setting" });
  const row = el("div", { className: "row" });
  const title = el(labelTag, { className: "setting-label" });
  const controls = el("div", { className: "setting-controls" });
  row.append(createSettingHelp(field, highlight), title, controls);
  card.append(row);
  return { card, row, title, controls };
}
