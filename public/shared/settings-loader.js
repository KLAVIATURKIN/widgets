import { editorFor } from "./settings-context.js";

const frame = document.getElementById("settingsEditor");
try {
  frame.src = editorFor(location.href, new URL("./settings.html", import.meta.url)).href;
  frame.hidden = false;
} catch (error) {
  console.error(error);
  document.getElementById("settingsError").hidden = false;
}
