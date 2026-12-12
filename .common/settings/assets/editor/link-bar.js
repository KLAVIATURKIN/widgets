import { button, submitButton } from "../ui/button/button.js";
import { importParams } from "../model/resources.js";
import { el, fromMarkup } from "../ui/dom.js";

const barMarkup = `
<header class="link-bar" aria-label="Widget link">
  <h1 id="widgetName">Widget</h1>
  <div class="url-control">
    <label class="sr" for="output">OBS Browser Source URL</label>
    <input id="output" type="url" readonly spellcheck="false" tabindex="-1">
  </div>
</header>
`;

const importMarkup = `
<dialog id="importer" aria-labelledby="importTitle">
  <form id="importForm">
    <h2 id="importTitle">Import widget URL</h2><p>Replace these settings with a previously copied widget URL.</p>
    <label for="importUrl" class="sr">Widget URL</label>
    <input id="importUrl" placeholder="Paste a Browser Source URL" required>
    <p class="form-error" id="importError" role="alert"></p>
    <div class="checks"></div>
  </form>
</dialog>
`;

// Copy, validate or reset a URL without owning the editor state.
export function createLinkBar({ widgetURL, name, tell, onImport, onReset }) {
  const element = fromMarkup(barMarkup);
  const importer = fromMarkup(importMarkup);
  const $ = (id) => element.querySelector("#" + id) ?? importer.querySelector("#" + id);
  $("widgetName").textContent = name;
  const control = element.querySelector(".url-control");
  const label = el("span", { id: "copyLabel", textContent: "Click to copy URL" });
  const copy = button("", copyURL, { id: "copy", ariaLabel: "Copy widget URL" });
  copy.append(label);
  control.append(copy);
  element.append(
    button("Import", openImport, { id: "openImport" }),
    button("Reset", reset, { id: "reset" })
  );
  importer.querySelector(".checks").append(
    button("Cancel", () => importer.close(), { id: "cancelImport" }),
    submitButton("Apply URL")
  );

  let resetText;
  async function copyURL() {
    clearTimeout(resetText);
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
    resetText = setTimeout(() => {
      delete control.dataset.copied;
      label.textContent = "Click to copy URL";
    }, 1600);
  }

  $("output").addEventListener("blur", () => {
    delete control.dataset.manual;
  });

  function openImport() {
    $("importUrl").value = "";
    $("importError").textContent = "";
    importer.showModal();
  }

  $("importForm").addEventListener("submit", (evt) => {
    evt.preventDefault();
    let params;
    try {
      params = importParams($("importUrl").value, widgetURL);
    } catch {
      $("importError").textContent = "Paste a URL for this widget.";
      return;
    }
    importer.close();
    tell("Widget settings imported");
    onImport(params);
  });

  function reset() {
    onReset();
    tell("Default settings restored");
  }

  return {
    element,
    importer,
    setURL(url) {
      $("output").value = url.href;
    }
  };
}
