function validateSlug(slug) {
  if (!slug || ["shared", "common"].includes(slug) || !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(slug)) {
    throw new Error("Invalid widget folder");
  }
  return slug;
}

export function resourcesFor(editorHref) {
  const editor = new URL(editorHref);
  const slug = validateSlug(editor.searchParams.get("widget"));
  const root = new URL("../../" + slug + "/", editor);
  return {
    widget: new URL("index.html", root),
    schema: new URL("settings/settings.json", root)
  };
}

export function widgetFile(widget, name, extension) {
  if (typeof name !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9_-]*\.(js|json)$/.test(name) ||
      !name.endsWith("." + extension)) {
    throw new Error("Invalid widget file");
  }
  return new URL(name, widget);
}

export async function readEditorSchema({ widget, schema }, fetchFile = fetch) {
  const read = async url => {
    const response = await fetchFile(url);
    if (!response.ok) throw new Error("Could not read " + url.pathname);
    return response.json();
  };
  const manifest = await read(schema);
  return manifest.schema ? { ...await read(widgetFile(widget, manifest.schema, "json")), ...manifest } : manifest;
}

export function editorFor(launcherHref, editorHref) {
  const launcher = new URL(launcherHref);
  const editor = new URL(editorHref);
  const slug = validateSlug(new URL("../", launcher).pathname.split("/").at(-2));
  const folder = new URL("../../" + slug + "/settings/", editor);
  if (launcher.origin !== editor.origin || ![folder.pathname, new URL("index.html", folder).pathname].includes(launcher.pathname)) {
    throw new Error("The settings launcher must be beside its widget");
  }
  editor.search = launcher.search;
  editor.hash = "";
  editor.searchParams.set("widget", slug);
  return editor;
}
