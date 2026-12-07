import { fromMarkup } from "../dom.js";

const barMarkup = `
<header class="link-bar" aria-label="Widget link">
  <h1 id="widgetName">Widget</h1>
  <div class="url-control">
    <label class="sr" for="output">OBS Browser Source URL</label>
    <input id="output" type="url" readonly spellcheck="false" tabindex="-1">
    <button id="copy" type="button" aria-label="Copy widget URL"><span id="copyLabel">Click to copy URL</span></button>
  </div>
  <button id="openImport" type="button">Import</button>
  <button id="reset" type="button">Reset</button>
</header>
`;

const importMarkup = `
<dialog id="importer" aria-labelledby="importTitle">
  <form id="importForm">
    <h2 id="importTitle">Import widget URL</h2><p>Replace these settings with a previously copied widget URL.</p>
    <label for="importUrl" class="sr">Widget URL</label>
    <input id="importUrl" placeholder="Paste a Browser Source URL" required>
    <p class="form-error" id="importError" role="alert"></p>
    <div class="checks"><button type="button" id="cancelImport">Cancel</button><button class="primary" type="submit">Apply URL</button></div>
  </form>
</dialog>
`;

export function createLinkBar({ widgetURL, name, tell, onImport, onReset }) {
  const element = fromMarkup(barMarkup);
  const importer = fromMarkup(importMarkup);
  const $ = id => element.querySelector("#" + id) ?? importer.querySelector("#" + id);
  $("widgetName").textContent = name;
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
    importer.close();
    tell("Widget settings imported");
    onImport(url.searchParams);
  });
  $("reset").addEventListener("click", () => {
    onReset();
    tell("Default settings restored");
  });

  return { element, importer, setURL(url) { $("output").value = url.href; } };
}
