import { flatten, decode, encode, literal, bindingAllowed, samples, connect } from "./config.js";
const $ = id => document.getElementById(id);
const el = (name, options = {}) => Object.assign(document.createElement(name), options);
const button = (text, fn, options = {}) => {
  const b = el("button", { type: "button", textContent: text, ...options });
  b.addEventListener("click", fn);
  return b;
};
const widgetURL = new URL(document.body.dataset.widget, location.href);
const preview = $("preview"), picker = $("picker"), importer = $("importer");
const tell = text => { $("notice").textContent = text; };

try {
  const res = await fetch(document.body.dataset.schema);
  if (!res.ok) throw new Error("Could not read settings.json");
  const schema = await res.json();
  const fields = flatten(schema.groups);
  if (new Set(fields.map(f => f.id)).size !== fields.length) throw new Error("Duplicate setting IDs");
  $("widgetName").textContent = schema.name;
  let state = decode(fields, new URLSearchParams(location.search));
  let packet = samples.native, activeGroup = schema.groups[0].id, currentTarget, activePick;
  let connectedKey, stopConnection;
  const expanded = new Set();

  function post(message) {
    preview.contentWindow?.postMessage({ channel:"signal-preview", ...message }, location.origin);
  }
  function showPacket(next) {
    packet = next;
    $("eventLabel").textContent = next.source + " / " + next.type;
    $("payload").textContent = JSON.stringify(next.data, null, 2);
    syncPreview();
    if (picker.open && activePick) fillTree(activePick);
  }
  function syncPreview() {
    const url = encode(fields, state, widgetURL);
    $("output").value = url.href;
    post({ kind:"configure", query:url.search, packet });
  }
  function highlight(target) {
    currentTarget = target;
    post({ kind:"highlight", target });
  }
  function syncSocket() {
    const { port, source } = state.values;
    const key = port + "|" + source;
    if (key === connectedKey) return;
    connectedKey = key;
    stopConnection?.();
    stopConnection = connect({
      port, source, onPacket:showPacket,
      onStatus(value) {
        $("socket").textContent = value;
        $("socket").dataset.connected = value === "Connected";
      }
    });
  }
  addEventListener("pagehide", () => { stopConnection?.(); connectedKey = undefined; });
  addEventListener("pageshow", () => syncSocket());
  addEventListener("message", evt => {
    if (evt.origin !== location.origin || evt.source !== preview.contentWindow || evt.data?.channel !== "signal-preview" || evt.data.kind !== "ready") return;
    syncPreview();
    highlight(currentTarget);
  });
  const previewURL = new URL(widgetURL);
  previewURL.searchParams.set("preview", "1");
  preview.src = previewURL.href;

  function renderGroup() {
    $("eventTools").hidden = activeGroup !== "connection";
    $("groups").replaceChildren(...schema.groups.map(group => {
      const go = button(group.label, () => {
        activeGroup = group.id;
        highlight(undefined);
        renderGroup();
        $("groups").querySelector('[aria-pressed="true"]')?.focus();
      });
      go.setAttribute("aria-pressed", group.id === activeGroup);
      return go;
    }));
    $("form").replaceChildren(...schema.groups.find(g => g.id === activeGroup).fields.map(renderField));
  }

  function renderField(f) {
    const card = el("div", { className:"setting" });
    card.dataset.field = f.id;
    const row = el("div", { className:"row" }), title = el("div", { className:"setting-label" }), controls = el("div", { className:"setting-controls" });
    const label = el("label", { textContent:f.label, htmlFor:"field-" + f.id });
    const tooltip = el("p", { id:"help-" + f.id, className:"tooltip", textContent:f.help, hidden:true });
    let pinned = false;
    const info = button("i", () => {
      pinned = !pinned; tooltip.hidden = !pinned;
      info.setAttribute("aria-expanded", String(pinned));
    }, { className:"iconBtn", title:"About " + f.label });
    info.setAttribute("aria-label", "About " + f.label);
    info.setAttribute("aria-controls", tooltip.id);
    info.setAttribute("aria-expanded", "false");
    info.addEventListener("pointerenter", () => { tooltip.hidden = false; });
    info.addEventListener("pointerleave", () => { tooltip.hidden = !pinned; });
    info.addEventListener("focus", () => { tooltip.hidden = false; });
    info.addEventListener("blur", () => { tooltip.hidden = !pinned; });
    info.addEventListener("keydown", event => {
      if (event.key === "Escape") { pinned = false; tooltip.hidden = true; info.setAttribute("aria-expanded", "false"); }
    });
    title.append(info, label);
    row.append(title, controls);
    card.append(row, tooltip);

    const childBox = f.children && el("div", { className:"children", id:"children-" + f.id });
    let pencil, input, bindLine, slider;
    function children() {
      if (!childBox) return;
      const available = f.children.showWhen !== "notEmpty" || String(state.values[f.id]).trim() !== "";
      childBox.hidden = !available || !expanded.has(f.id);
      pencil.disabled = !available;
      pencil.setAttribute("aria-expanded", String(!childBox.hidden));
    }
    function changed(value) {
      state.values[f.id] = literal(f, value);
      if (slider) slider.value = state.values[f.id];
      children();
      syncPreview();
      if (f.id === "source") syncSocket();
    }
    if (f.type === "switch") {
      input = el("div", { className:"segment" });
      input.setAttribute("role", "group");
      input.setAttribute("aria-label", f.label);
      for (const opt of f.options) {
        const b = button(opt.label, () => {
          changed(opt.value);
          for (const sibling of input.children) sibling.setAttribute("aria-pressed", String(sibling === b));
        });
        b.setAttribute("aria-pressed", String(opt.value === state.values[f.id]));
        input.append(b);
      }
    } else if (f.type === "font") {
      input = el("select");
      for (const opt of f.options) input.append(el("option", { value:opt.value, textContent:opt.label }));
      input.value = state.values[f.id];
      input.addEventListener("change", () => changed(input.value));
    } else {
      const type = f.type === "input-field" ? f.format : f.type;
      input = el("input", { type });
      if (type === "text") input.maxLength = 360;
      if (type === "number") for (const bound of ["min","max","step"]) if (f[bound] != null) input[bound] = f[bound];
      if (type === "checkbox") input.checked = state.values[f.id];
      else input.value = state.values[f.id];
      input.addEventListener("input", () => {
        if (type !== "number" || (input.value !== "" && f.id !== "port")) changed(type === "checkbox" ? input.checked : input.value);
      });
      if (type === "number") input.addEventListener("change", () => {
        if (input.value !== "") changed(input.value);
        input.value = state.values[f.id];
        if (f.id === "port") syncSocket();
      });
    }
    input.id = "field-" + f.id;
    if (f.type === "switch") label.removeAttribute("for");
    if (f.slider && f.format === "number") {
      slider = el("input", { type:"range", min:f.min, max:f.max, step:f.step, value:state.values[f.id] });
      slider.setAttribute("aria-label", f.label + " slider");
      slider.addEventListener("input", () => { input.value = slider.value; changed(slider.value); });
      const sliderControl = el("div", { className:"slider-control" });
      sliderControl.append(slider, input);
      controls.append(sliderControl);
    } else controls.append(input);

    const supported = f.variable !== false && (f.type === "checkbox" || f.type === "input-field");
    if (supported) {
      const open = () => openPicker(f, input);
      controls.append(button("{}", open, { className:"iconBtn", title:"Event parameters", ariaLabel:"Event parameters for " + f.label }));
      card.addEventListener("contextmenu", event => {
        if (event.target.closest(".setting") !== card) return;
        event.preventDefault();
        open();
      });
      if (f.type === "checkbox" || f.format === "number") {
        bindLine = el("div", { className:"binding", hidden:!state.bindings[f.id] });
        const boundName = el("span");
        const b = state.bindings[f.id];
        if (b) boundName.textContent = "Bound to {" + b.key + "}" + (typeof b.equals === "boolean" ? " = " + b.equals : "");
        bindLine.append(boundName, button("Remove binding", () => {
          delete state.bindings[f.id]; syncPreview(); renderGroup();
          $(input.id)?.focus();
        }));
        input.disabled = Boolean(b);
        if (slider) slider.disabled = Boolean(b);
        card.append(bindLine);
      }
    } else {
      card.addEventListener("contextmenu", event => {
        if (event.target.closest(".setting") !== card) return;
        event.preventDefault();
        openPicker(f, input);
      });
    }

    if (childBox) {
      pencil = button("✎", () => {
        if (expanded.has(f.id)) expanded.delete(f.id); else expanded.add(f.id);
        children();
      }, { className:"iconBtn", title:"Fine-tune " + f.label, ariaLabel:"Fine-tune " + f.label });
      pencil.setAttribute("aria-controls", childBox.id);
      controls.append(pencil);
      childBox.append(el("h3", { textContent:f.label + " styling" }), ...f.children.fields.map(renderField));
      card.append(childBox);
      children();
    }
    card.addEventListener("pointerover", evt => {
      if (evt.target.closest(".setting") === card) highlight(f.previewTarget);
    });
    card.addEventListener("pointerleave", () => highlight(card.parentElement?.closest(".setting")?.querySelector(".row")?.dataset.target));
    row.dataset.target = f.previewTarget ?? "";
    card.addEventListener("focusin", evt => {
      if (evt.target.closest(".setting") === card) highlight(f.previewTarget);
    });
    card.addEventListener("focusout", evt => {
      if (!card.contains(evt.relatedTarget)) highlight(undefined);
    });
    return card;
  }

  function openPicker(field, input) {
    activePick = { field, input, start: input.type === "text" ? input.selectionStart : null, end:input.type === "text" ? input.selectionEnd : null };
    $("pickTitle").textContent = field.label + " · Event data";
    const textField = field.format === "text", condition = field.type === "checkbox";
    $("pickHint").textContent = textField ? "Click a value to insert its variable at the cursor." :
      condition ? "Pick a boolean value and choose how it controls this checkbox." :
      field.format === "number" && field.variable !== false ? "Click a numeric value to bind it to this field." : "This control uses a fixed value. The event data is shown for reference.";
    $("bindingModes").hidden = !condition;
    const selected = state.bindings[field.id]?.equals;
    $("bindingRule").value = typeof selected === "boolean" ? String(selected) : "";
    fillTree(activePick);
    if (!picker.open) picker.showModal();
  }

  function fillTree(choice) {
    const { field } = choice, tree = $("jsonTree"), schemaVars = schema.events[packet?.type]?.variables ?? {};
    $("pickerSource").textContent = packet.source + " · " + packet.type;
    tree.replaceChildren();
    function line(depth, text) {
      const item = el("div", { className:"json-line", textContent:"  ".repeat(depth) + text });
      tree.append(item);
      return item;
    }
    function walk(node, depth, keys, prefix, suffix) {
      if (depth > 8 || tree.childElementCount > 300) return;
      if (node !== null && typeof node === "object") {
        const array = Array.isArray(node);
        line(depth, prefix + (array ? "[" : "{"));
        const entries = Object.entries(node).slice(0, 60);
        entries.forEach(([key,value], index) => walk(value, depth + 1, [...keys,key], array ? "" : JSON.stringify(key) + ": ", index < entries.length - 1 ? "," : ""));
        line(depth, (array ? "]" : "}") + suffix);
      } else {
        const path = keys.join(".");
        const alias = Object.entries(schemaVars).find(([, v]) => v.path === path)?.[0];
        const safe = keys.every(key => /^[A-Za-z0-9_-]+$/.test(key) && !["__proto__", "prototype", "constructor"].includes(key));
        const key = alias ?? "event." + path;
        const row = line(depth, "");
        const shown = (JSON.stringify(node) ?? "null").slice(0, 240);
        if (safe && bindingAllowed(field, node)) {
          const b = button(prefix + shown, () => applyParameter(choice, key), {
            title:"Use {" + key + "}", className:"json-" + (typeof node === "boolean" ? "bool" : typeof node)
          });
          b.setAttribute("aria-label", "Use " + path + " as {" + key + "}");
          row.append(b);
        } else row.append(document.createTextNode(prefix + shown));
        row.append(document.createTextNode(suffix));
      }
    }
    walk(packet.data, 0, [], "", "");
  }

  function applyParameter({ field, input, start, end }, key) {
    if (field.format === "text") {
      const token = "{" + key + "}", value = input.value, pos = start ?? value.length;
      const next = value.slice(0,pos) + token + value.slice(end ?? pos);
      if (next.length > input.maxLength) { tell("The message cannot fit this parameter."); return; }
      input.value = next;
      input.dispatchEvent(new Event("input"));
      picker.close();
      input.focus();
      input.setSelectionRange(pos + token.length, pos + token.length);
    } else {
      const condition = $("bindingRule").value;
      state.bindings[field.id] = { key, ...(field.type === "checkbox" && condition ? { equals:condition === "true" } : {}) };
      picker.close();
      syncPreview();
      renderGroup();
      document.querySelector('[data-field="' + CSS.escape(field.id) + '"] button[title="Event parameters"]')?.focus();
    }
    tell("Applied {" + key + "}");
  }

  $("closePick").addEventListener("click", () => picker.close());
  $("nativeTest").addEventListener("click", () => showPacket(samples.native));
  $("actionTest").addEventListener("click", () => showPacket(samples.action));
  $("copy").addEventListener("click", async () => {
    const b = $("copy"); clearTimeout(b.resetText);
    try {
      await navigator.clipboard.writeText($("output").value);
      b.textContent = "Copied";
      tell("Widget URL copied");
    } catch {
      $("output").select();
      b.textContent = "Select & copy";
      tell("URL selected. Press Control+C or Command+C to copy.");
    }
    b.resetText = setTimeout(() => { b.textContent = "Copy link"; }, 1800);
  });
  $("output").addEventListener("focus", () => $("output").select());
  $("openImport").addEventListener("click", () => {
    $("importUrl").value = "";
    $("importError").textContent = "";
    importer.showModal();
  });
  $("cancelImport").addEventListener("click", () => importer.close());
  $("importForm").addEventListener("submit", evt => {
    evt.preventDefault();
    let url;
    try {
      url = new URL($("importUrl").value.trim(), widgetURL);
      const folder = widgetURL.pathname.split("/").at(-2);
      if (!["http:","https:"].includes(url.protocol) || ![url.pathname.endsWith("/" + folder + "/index.html"), url.pathname.endsWith("/" + folder + "/")].some(Boolean)) throw new Error("Wrong widget");
    } catch { $("importError").textContent = "Paste a URL for this widget."; return; }
    state = decode(fields, url.searchParams);
    importer.close();
    tell("Widget settings imported");
    renderGroup();
    syncPreview();
    syncSocket();
  });
  $("reset").addEventListener("click", () => {
    state = decode(fields, new URLSearchParams());
    expanded.clear();
    renderGroup();
    syncPreview();
    syncSocket();
    tell("Default settings restored");
  });
  renderGroup();
  showPacket(samples.native);
  syncSocket();
} catch (error) {
  console.error(error);
  $("form").textContent = "Could not load widget settings.";
  tell("Could not load widget settings.");
}
