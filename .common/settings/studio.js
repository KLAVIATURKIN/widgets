import { resourcesFor } from "./settings-context.js";
import { flatten, settingsGroups, decode, encode, literal, ipv4, bindingAllowed, samples, connect } from "./config.js";
const $ = id => document.getElementById(id);
const el = (name, options = {}) => Object.assign(document.createElement(name), options);
const button = (text, fn, options = {}) => {
  const b = el("button", { type: "button", textContent: text, ...options });
  b.addEventListener("click", fn);
  return b;
};

const preview = $("preview"), picker = $("picker"), importer = $("importer");
const tell = text => { $("notice").textContent = text; };

try {
  const { widget: widgetURL, schema: schemaURL } = resourcesFor(location.href);
  const res = await fetch(schemaURL);
  if (!res.ok) throw new Error("Could not read settings.json");
  const schema = await res.json();
  const groups = settingsGroups(schema);
  const fields = flatten(groups);
  if (new Set(fields.map(f => f.id)).size !== fields.length) throw new Error("Duplicate setting IDs");
  $("widgetName").textContent = schema.name;
  let state = decode(fields, new URLSearchParams(location.search));
  const controlGroups = groups.filter(group => group.id !== "connection");
  const connectionGroup = groups.find(group => group.id === "connection");
  let packet = samples.native, activeGroup = controlGroups[0]?.id, currentTarget, activePick;
  let connectedKey, stopConnection;
  const expanded = new Set();
  const inspector = document.querySelector(".inspector");
  const pickerShade = el("div", { className:"picker-shade", hidden:true });
  pickerShade.setAttribute("aria-hidden", "true");
  const shadePanels = Array.from({ length:4 }, () => el("div"));
  pickerShade.append(...shadePanels);
  document.body.append(pickerShade);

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
    const { host, port, source } = state.values;
    const key = host + "|" + port + "|" + source;
    if (key === connectedKey) return;
    connectedKey = key;
    stopConnection?.();
    stopConnection = connect({
      host, port, source, onPacket:showPacket,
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
    if (picker.open) closePicker();
    $("connectionSettings").hidden = !connectionGroup;
    $("sidebarHead").hidden = controlGroups.length < 2;
    $("groups").replaceChildren(...controlGroups.map(group => {
      const go = button(group.label, () => {
        activeGroup = group.id;
        highlight(undefined);
        renderGroup();
        $("groups").querySelector('[aria-pressed="true"]')?.focus();
      });
      go.setAttribute("aria-pressed", group.id === activeGroup);
      return go;
    }));
    $("form").replaceChildren(...(controlGroups.find(g => g.id === activeGroup)?.fields ?? []).map(renderField));
    const connectionFields = connectionGroup?.fields ?? [];
    const endpointFields = connectionFields.filter(f => f.id === "host" || f.id === "port");
    $("connectionFields").replaceChildren(renderEndpoint(endpointFields), ...connectionFields.filter(f => !endpointFields.includes(f)).map(renderField));
  }

  function renderEndpoint(fields) {
    const endpoint = el("fieldset", { className:"endpoint-card" });
    const row = el("div", { className:"endpoint-row" });
    const controls = fields.map(field => {
      const fieldCard = renderField(field);
      return {
        field,
        label:fieldCard.querySelector("label"),
        input:fieldCard.querySelector("input"),
        help:fieldCard.querySelector(".setting-help")
      };
    });
    if (controls.length) {
      const help = controls[0].help;
      help.querySelector(".info-dot").setAttribute("aria-label", "About WebSocket endpoint");
      help.querySelector(".tooltip").textContent = "IP and port of the Streamer.bot WebSocket server, not the HTTP server.";
      row.append(help);
    }
    for (const { field, label, input } of controls) {
      label.dataset.endpointField = field.id;
      input.dataset.endpointField = field.id;
      row.append(label, input);
    }
    row.addEventListener("contextmenu", event => {
      const id = event.target.closest("[data-endpoint-field]")?.dataset.endpointField;
      const control = controls.find(entry => entry.field.id === id) ?? controls[0];
      if (!control) return;
      event.preventDefault();
      openPicker(control.field, control.input, endpoint);
    });
    endpoint.append(el("legend", { textContent:"WebSocket endpoint" }), row);
    return endpoint;
  }

  function renderField(f) {
    const card = el("div", { className:"setting" });
    card.dataset.field = f.id;
    const row = el("div", { className:"row" });
    const helpArea = el("div", { className:"setting-help" });
    const title = el(f.children ? "h3" : "div", { className:"setting-label" });
    const controls = el("div", { className:"setting-controls" });
    const label = el("label", { textContent:f.label, htmlFor:"field-" + f.id });
    const tooltip = el("p", { id:"help-" + f.id, className:"tooltip", textContent:f.help, hidden:true });
    tooltip.setAttribute("role", "tooltip");
    const info = el("span", { className:"info-dot", textContent:"i", tabIndex:0 });
    info.setAttribute("aria-label", "About " + f.label);
    info.setAttribute("aria-describedby", tooltip.id);
    function hint(visible) {
      tooltip.hidden = !visible;
      highlight(visible ? f.previewTarget : undefined);
    }
    helpArea.addEventListener("pointerenter", () => hint(true));
    helpArea.addEventListener("pointerleave", () => hint(false));
    info.addEventListener("keydown", event => { if (event.key === "Escape") hint(false); });
    helpArea.append(info, tooltip);
    title.append(label);
    row.append(helpArea, title, controls);
    card.append(row);

    const childBox = f.children && el("div", { className:"fine-tune", id:"children-" + f.id });
    let pencil, input, bindLine, scrub;
    function children() {
      if (!childBox) return;
      const available = f.children.showWhen !== "notEmpty" || String(state.values[f.id]).trim() !== "";
      childBox.hidden = !available || !expanded.has(f.id);
      pencil.disabled = !available;
      pencil.setAttribute("aria-expanded", String(!childBox.hidden));
    }
    function changed(value) {
      state.values[f.id] = literal(f, value);
      if (scrub) scrub.setAttribute("aria-valuenow", state.values[f.id]);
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
      if (type === "checkbox") { input.setAttribute("role", "switch"); card.classList.add("toggle-card"); }
      if (type === "text") input.maxLength = f.validate === "ipv4" ? 15 : 360;
      if (f.validate === "ipv4") { input.inputMode = "decimal"; input.spellcheck = false; }
      if (type === "number") for (const bound of ["min","max","step"]) if (f[bound] != null) input[bound] = f[bound];
      if (type === "checkbox") input.checked = state.values[f.id];
      else input.value = state.values[f.id];
      input.addEventListener("input", () => {
        if (f.validate === "ipv4") { input.setCustomValidity(""); return; }
        if (type !== "number" || (input.value !== "" && f.id !== "port")) changed(type === "checkbox" ? input.checked : input.value);
      });
      if (f.validate === "ipv4") input.addEventListener("change", () => {
        const value = input.value.trim() ? ipv4(input.value) : f.default;
        if (!value) {
          input.setCustomValidity("Enter an IPv4 address, for example 127.0.0.1.");
          input.reportValidity();
          return;
        }
        input.setCustomValidity("");
        input.value = value;
        changed(value);
        syncSocket();
      });
      if (type === "number") input.addEventListener("change", () => {
        if (input.value !== "") changed(input.value);
        input.value = state.values[f.id];
        if (f.id === "port") syncSocket();
      });
    }
    input.id = "field-" + f.id;
    if (f.type === "switch") label.removeAttribute("for");
    if (f.format === "number" && (f.unit === "px" || f.slider)) {
      // Vanilla DOM port of the BeautifulUI Fine-tune Card's scrub field.
      scrub = el("span", { className:"scrub-handle", textContent:"↔", tabIndex:0, title:"Drag to adjust " + f.label });
      scrub.setAttribute("role", "slider");
      for (const [k,v] of Object.entries({ label:f.label + " adjustment", valuenow:state.values[f.id], valuemin:f.min, valuemax:f.max })) {
        if (v != null) scrub.setAttribute("aria-" + k, v);
      }
      const step = f.step ?? 1;
      let drag;
      function setNumber(value) { changed(value); input.value = state.values[f.id]; }
      scrub.addEventListener("pointerdown", e => {
        if (input.disabled || e.button !== 0) return;
        scrub.setPointerCapture?.(e.pointerId);
        drag = { x:e.clientX, v:state.values[f.id] };
      });
      scrub.addEventListener("pointermove", e => {
        if (drag) setNumber(drag.v + (e.clientX - drag.x) / 2 * step);
      });
      for (const event of ["pointerup","pointercancel","lostpointercapture"]) scrub.addEventListener(event, () => { drag = undefined; });
      scrub.addEventListener("keydown", e => {
        const direction = { ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1 }[e.key];
        if (!direction || input.disabled) return;
        e.preventDefault();
        setNumber(state.values[f.id] + direction * step * (e.shiftKey ? 10 : 1));
      });
      const scrubField = el("div", { className:"scrub-field" });
      scrubField.append(scrub, input);
      if (f.unit === "px") scrubField.append(el("span", { className:"scrub-unit", textContent:"px" }));
      controls.append(scrubField);
    } else controls.append(input);
    if (f.type === "checkbox") {
      card.addEventListener("click", event => {
        if (event.target.closest(".setting") !== card || event.target.closest("button, input, label, .info-dot, .tooltip, .binding, .fine-tune")) return;
        input.click();
      });
    }

    const supported = f.variable !== false && (f.type === "checkbox" || f.type === "input-field");
    if (supported) {
      const open = () => openPicker(f, input, card);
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
        if (b) boundName.textContent = "{" + b.key + "}" + (b.op ? " " + b.op + (b.value === undefined ? "" : " " + JSON.stringify(b.value)) : typeof b.equals === "boolean" ? " = " + b.equals : "");
        bindLine.append(boundName, button("Remove binding", () => {
          delete state.bindings[f.id]; syncPreview(); renderGroup();
          $(input.id)?.focus();
        }));
        input.disabled = Boolean(b) && f.type !== "checkbox";
        if (b && f.type === "checkbox") input.setAttribute("aria-label", f.label + " fallback");
        if (scrub && input.disabled) { scrub.tabIndex = -1; scrub.setAttribute("aria-disabled", "true"); }
        row.append(bindLine);
      }
    } else {
      card.addEventListener("contextmenu", event => {
        if (event.target.closest(".setting") !== card) return;
        event.preventDefault();
        openPicker(f, input, card);
      });
    }

    if (childBox) {
      function toggleChildren() {
        if (pencil.disabled) return;
        if (expanded.has(f.id)) expanded.delete(f.id); else expanded.add(f.id);
        children();
      }
      pencil = button("✎", toggleChildren, { className:"iconBtn", title:"Fine-tune " + f.label, ariaLabel:"Fine-tune " + f.label });
      pencil.setAttribute("aria-controls", childBox.id);
      controls.append(pencil);
      card.addEventListener("click", event => {
        if (pencil.disabled || event.target.closest(".setting") !== card ||
            event.target.closest(".setting-controls, .info-dot, .tooltip, .binding, .fine-tune, a, button, input, select, textarea")) return;
        if (event.target.closest("label")) event.preventDefault();
        toggleChildren();
      });
      const fineBody = el("div", { className:"fine-tune-body" });
      fineBody.append(...f.children.fields.map(renderField));
      childBox.append(fineBody);
      card.append(childBox);
      children();
    }
    return card;
  }

  function shadeInspector(rect, width, height) {
    const sidebar = inspector.getBoundingClientRect();
    const left = Math.max(0, sidebar.left), top = Math.max(0, sidebar.top);
    const right = Math.min(width, sidebar.right), bottom = Math.min(height, sidebar.bottom);
    const bound = (x, min, max) => Math.min(max, Math.max(min, x));
    const x1 = bound(rect.left, left, right), x2 = bound(rect.right, left, right);
    const y1 = bound(rect.top, top, bottom), y2 = bound(rect.bottom, top, bottom);
    const panels = [
      [left, top, right - left, y1 - top],
      [left, y2, right - left, bottom - y2],
      [left, y1, x1 - left, y2 - y1],
      [x2, y1, right - x2, y2 - y1]
    ];
    shadePanels.forEach((panel, i) => {
      const [x,y,w,h] = panels[i];
      Object.assign(panel.style, { left:x + "px", top:y + "px", width:Math.max(0,w) + "px", height:Math.max(0,h) + "px" });
    });
    pickerShade.hidden = right <= left || bottom <= top;
  }

  function positionPicker() {
    if (!picker.open) return;
    if (!activePick?.card.isConnected) { closePicker(); return; }
    const rect = activePick.card.getBoundingClientRect();
    const viewport = document.documentElement;
    const width = viewport.clientWidth || innerWidth;
    const height = viewport.clientHeight || innerHeight;
    shadeInspector(rect, width, height);
    const gap = 7, pad = 8;
    const below = height - rect.bottom - gap - pad;
    const above = rect.top - gap - pad;
    const useBelow = below >= Math.min(290, height / 2) || below >= above;
    picker.dataset.placement = useBelow ? "below" : "above";
    picker.style.setProperty("--available", Math.max(100, useBelow ? below : above) + "px");
    const size = picker.getBoundingClientRect();
    picker.style.left = Math.max(pad, Math.min(rect.left, width - size.width - pad)) + "px";
    picker.style.top = (useBelow ? Math.max(pad, rect.bottom + gap) : Math.max(pad, rect.top - size.height - gap)) + "px";
  }
  function closePicker(restoreFocus = false) {
    pickerShade.hidden = true;
    if (!picker.open) return;
    const owner = activePick;
    picker.close();
    activePick = undefined;
    if (restoreFocus && owner?.input.tabIndex >= 0) owner.input.focus();
  }
  picker.addEventListener("close", () => { if (!picker.open) pickerShade.hidden = true; });
  addEventListener("resize", positionPicker);
  addEventListener("scroll", event => { if (!event.target?.nodeType || !picker.contains(event.target)) positionPicker(); }, true);
  document.addEventListener("pointerdown", event => {
    if (picker.open && !picker.contains(event.target)) closePicker();
  });
  document.addEventListener("keydown", event => {
    if (picker.open && event.key === "Escape") { event.preventDefault(); closePicker(true); }
  });

  function openPicker(field, input, card) {
    const condition = field.type === "checkbox", saved = condition ? state.bindings[field.id] : undefined;
    activePick = {
      field, input, card,
      start: input.type === "text" ? input.selectionStart : null,
      end: input.type === "text" ? input.selectionEnd : null,
      selected: saved ? { key:saved.key, observed:saved.value ?? true } : undefined
    };
    $("pickTitle").textContent = field.label + " · Event data";
    $("pickHint").textContent = field.format === "text" ? "Select a field to insert its variable at the cursor." :
      condition ? "Select a field, then build a visibility condition." :
      field.format === "number" && field.variable !== false ? "Select a number to bind it to this field." : "This control uses a fixed value. The event data is shown for reference.";
    $("bindingModes").hidden = !condition;
    $("bindingRule").value = saved?.op ?? (saved?.equals === false ? "isFalse" : "isTrue");
    $("bindingValue").value = saved?.value ?? "";
    $("bindingError").textContent = "";
    syncComposer();
    fillTree(activePick);
    if (!picker.open) picker.show();
    positionPicker();
  }
  const unary = op => op === "isTrue" || op === "isFalse";
  function syncComposer() {
    const b = activePick?.selected, op = $("bindingRule").value;
    $("bindingParameter").textContent = b ? "{" + b.key + "}" : "Choose a field in JSON";
    $("bindingValue").hidden = unary(op);
    $("applyCondition").disabled = !b || (!unary(op) && $("bindingValue").value === "");
  }
  $("bindingValue").addEventListener("input", () => { $("bindingError").textContent = ""; syncComposer(); });
  $("bindingRule").addEventListener("change", () => {
    $("bindingError").textContent = "";
    syncComposer();
    positionPicker();
  });
  $("bindingModes").addEventListener("submit", event => {
    event.preventDefault();
    const choice = activePick, picked = choice?.selected;
    if (!picked || choice.field.type !== "checkbox") return;
    const op = $("bindingRule").value;
    let value = $("bindingValue").value;
    if (unary(op) && typeof picked.observed !== "boolean") {
      $("bindingError").textContent = "Pick a boolean field for this condition.";
      return;
    }
    if (!unary(op) && op !== "equals" && typeof picked.observed !== "string") {
      $("bindingError").textContent = "Pick a text field for this condition.";
      return;
    }
    if (op === "equals" && typeof picked.observed === "number") {
      if (!value.trim() || !Number.isFinite(Number(value))) {
        $("bindingError").textContent = "Enter a number to compare.";
        return;
      }
      value = Number(value);
    } else if (op === "equals" && typeof picked.observed === "boolean") {
      if (!["true","false"].includes(value.trim().toLowerCase())) {
        $("bindingError").textContent = "Enter true or false.";
        return;
      }
      value = value.trim().toLowerCase() === "true";
    }
    if (!unary(op) && value === "") return;
    saveBinding(choice, { key:picked.key, op, ...(unary(op) ? {} : { value }) });
  });

  function fillTree(choice) {
    const { field } = choice, tree = $("jsonTree"), schemaVars = schema.events[packet?.type]?.variables ?? {};
    $("pickerSource").textContent = packet.source + " · " + packet.type;
    tree.replaceChildren();
    function line(depth, text) {
      const row = el("div", { className:"json-line" });
      const code = el("span", { className:"json-indent", textContent:text });
      code.style.paddingInlineStart = depth * 2 + "ch";
      row.append(code);
      tree.append(row);
      return code;
    }
    function walk(node, depth, keys, prefix, suffix) {
      if (tree.childElementCount > 300) return;
      if (node !== null && typeof node === "object") {
        const array = Array.isArray(node);
        if (depth > 8) { line(depth, prefix + (array ? "[…]" : "{…}") + suffix); return; }
        line(depth, prefix + (array ? "[" : "{"));
        const all = Object.entries(node), entries = all.slice(0, 60);
        entries.forEach(([key,value], index) => walk(value, depth + 1, [...keys,key], array ? "" : JSON.stringify(key) + ": ", index < all.length - 1 ? "," : ""));
        if (all.length > entries.length) line(depth + 1, "…");
        line(depth, (array ? "]" : "}") + suffix);
      } else {
        const path = keys.join(".");
        const alias = Object.entries(schemaVars).find(([, v]) => v.path === path)?.[0];
        const safe = keys.every(key => /^[A-Za-z0-9_-]+$/.test(key) && !["__proto__", "prototype", "constructor"].includes(key));
        const key = alias ?? "event." + path;
        const row = line(depth, "");
        const shown = (JSON.stringify(node) ?? "null").slice(0, 240);
        if (safe && bindingAllowed(field, node)) {
          const b = button(prefix + shown, event => {
            const selection = document.getSelection();
            if (event.detail && selection && !selection.isCollapsed && selection.containsNode(b, true)) return;
            applyParameter(choice, key, node);
          }, {
            title:"Use {" + key + "}", className:"json-" + (typeof node === "boolean" ? "bool" : typeof node)
          });
          b.addEventListener("pointerdown", event => {
            const selection = document.getSelection();
            if (event.button === 0 && !event.shiftKey && selection?.containsNode(b, true)) selection.removeAllRanges();
          });
          b.setAttribute("aria-label", "Use " + path + " as {" + key + "}");
          row.append(b);
        } else row.append(document.createTextNode(prefix + shown));
        row.append(document.createTextNode(suffix));
      }
    }
    walk(packet.data, 0, [], "", "");
    positionPicker();
  }

  function saveBinding(choice, binding) {
    state.bindings[choice.field.id] = binding;
    closePicker();
    syncPreview();
    renderGroup();
    document.querySelector('[data-field="' + CSS.escape(choice.field.id) + '"] button[title="Event parameters"]')?.focus();
    tell("Applied {" + binding.key + "}");
  }

  function applyParameter(choice, key, observed) {
    const { field, input, start, end } = choice;
    if (field.format === "text") {
      const token = "{" + key + "}", value = input.value, pos = start ?? value.length;
      const next = value.slice(0,pos) + token + value.slice(end ?? pos);
      if (next.length > input.maxLength) { tell("The message cannot fit this parameter."); return; }
      input.value = next;
      input.dispatchEvent(new Event("input"));
      closePicker();
      input.focus();
      input.setSelectionRange(pos + token.length, pos + token.length);
      tell("Applied {" + key + "}");
    } else if (field.type === "checkbox") {
      choice.selected = { key, observed };
      $("bindingError").textContent = "";
      if (unary($("bindingRule").value) && typeof observed !== "boolean") $("bindingRule").value = "equals";
      syncComposer();
      positionPicker();
      if (unary($("bindingRule").value)) saveBinding(choice, { key, op:$("bindingRule").value });
      else $("bindingValue").focus();
    } else saveBinding(choice, { key });
  }

  $("closePick").addEventListener("click", () => closePicker(true));
  $("nativeTest").addEventListener("click", () => showPacket(samples.native));
  $("actionTest").addEventListener("click", () => showPacket(samples.action));
  $("copy").addEventListener("click", async () => {
    const b = $("copy"), label = $("copyLabel"), control = b.closest(".url-control");
    clearTimeout(b.resetText);
    try {
      await navigator.clipboard.writeText($("output").value);
      control.dataset.copied = "true";
      label.textContent = "Copied";
      tell("Widget URL copied");
    } catch {
      control.dataset.manual = "true";
      $("output").focus();
      $("output").select();
      label.textContent = "URL selected";
      tell("URL selected. Press Control+C or Command+C to copy.");
    }
    b.resetText = setTimeout(() => {
      delete control.dataset.copied;
      label.textContent = "Click to copy URL";
    }, 1600);
  });
  $("output").addEventListener("blur", () => { delete $("output").closest(".url-control").dataset.manual; });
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
