function validateSlug(slug) {
  if (!slug || ["shared", "common"].includes(slug) || !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(slug)) {
    throw new Error("Invalid widget folder");
  }
  return slug;
}

// The editor is served from {mapping}/[.]common/settings/assets/editor/index.html.
function widgetFolder(slug, editor) {
  return new URL("../../../../" + slug + "/", editor);
}

// Resolve only resources belonging to the selected widget.
export function resourcesFor(editorHref) {
  const editor = new URL(editorHref);
  const slug = validateSlug(editor.searchParams.get("widget"));
  const root = widgetFolder(slug, editor);
  return {
    widget: new URL("index.html", root),
    schema: new URL("settings/settings.json", root),
    eventModule: new URL(slug === "glowo" ? "assets/events/profiles.js" : "events.js", root)
  };
}

// Keep the public launcher URL and the editor on the same origin.
export function editorFor(launcherHref, editorHref) {
  const launcher = new URL(launcherHref);
  const editor = new URL(editorHref);
  const slug = validateSlug(new URL("../", launcher).pathname.split("/").at(-2));
  const folder = new URL("settings/", widgetFolder(slug, editor));
  if (
    launcher.origin !== editor.origin ||
    ![folder.pathname, new URL("index.html", folder).pathname].includes(launcher.pathname)
  ) {
    throw new Error("The settings launcher must be beside its widget");
  }
  editor.search = launcher.search;
  editor.hash = "";
  editor.searchParams.set("widget", slug);
  return editor;
}

// Accept a Browser Source from another HTTP mapping, but not a different widget.
export function importParams(value, widgetURL) {
  const url = new URL(value.trim(), widgetURL);
  const folder = widgetURL.pathname.split("/").at(-2);
  const sameWidget =
    url.pathname.endsWith("/" + folder + "/index.html") || url.pathname.endsWith("/" + folder + "/");
  if (!["http:", "https:"].includes(url.protocol) || !sameWidget) {
    throw new Error("Wrong widget");
  }
  return url.searchParams;
}
