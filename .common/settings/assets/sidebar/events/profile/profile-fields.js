import { createFieldRenderer } from "../../../ui/card/field.js";
import { createEffectList } from "./effect-list.js";
import { createFieldScope } from "./field-scope.js";

// Reuse ordinary field cards and insert the effect list only under its declared parent.
export function createProfileFields(
  profile,
  { model, expanded, highlight, openPicker, onChange, rerender }
) {
  const scope = createFieldScope(profile);
  const list = model.effectList;
  const renderer = createFieldRenderer({
    getValue: scope.getValue,
    isInherited: scope.isInherited,
    getBinding: (id) => model.getBinding(profile, scope.keyFor(id)),
    changeValue(field, value, refresh) {
      if (field.updateValue) {
        field.updateValue(value);
        return;
      }
      scope.setValue(field, value);
      refresh();
      renderer.refreshInherited(field.valueKey);
      onChange();
    },
    removeBinding(id) {
      model.setBinding(profile, scope.keyFor(id), undefined);
      onChange();
      rerender(id);
    },
    highlight(target) {
      highlight(target, profile.id);
    },
    renderExtra(field) {
      if (!list || field.valueKey !== list.parentField) {
        return;
      }
      return createEffectList({
        list,
        profile,
        expanded,
        renderer,
        rerender,
        onChange,
        scopeField: scope.scopeField
      });
    },
    expanded,
    openPicker
  });
  return model.fieldsFor(profile.id).map((field) => renderer.renderField(scope.scopeField(field)));
}
