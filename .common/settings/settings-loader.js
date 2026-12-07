import { editorFor } from "./settings-context.js";

const frame = document.getElementById("settingsEditor");
try {
  const stylesheet = document.createElement("link");
  stylesheet.rel = "stylesheet";
  stylesheet.href = new URL("./settings-shell.css", import.meta.url).href;
  document.head.append(stylesheet);
  frame.src = editorFor(location.href, new URL("./index.html", import.meta.url)).href;
  frame.hidden = false;
} catch (error) {
  console.error(error);
  document.getElementById("settingsError").hidden = false;
}
