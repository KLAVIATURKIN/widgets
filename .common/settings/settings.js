import { editorFor } from "./assets/model/resources.js";

// Public entry for each widget's settings/index.html. Keep the widget URL in the address bar.
export function startSettings() {
  const frame = document.getElementById("settingsEditor");
  const editor = editorFor(location.href, new URL("./assets/editor/index.html", import.meta.url));
  const stylesheet = document.createElement("link");
  stylesheet.rel = "stylesheet";
  stylesheet.href = new URL("./assets/editor/launcher.css", import.meta.url).href;
  document.head.append(stylesheet);
  frame.src = editor.href;
  frame.hidden = false;
}

// Only the editor iframe needs the full control tree, preview and Streamer.bot connection.
export async function startEditor() {
  let editor;
  try {
    const { createEditor } = await import("./assets/editor/editor.js");
    editor = createEditor();
    await editor.open(location.href);
  } catch (error) {
    console.error(error);
    if (editor) {
      editor.showError();
    } else {
      document.querySelector(".workbench").textContent = "Could not load widget settings.";
    }
  }
}
