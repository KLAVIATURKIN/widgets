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
    schema: new URL("settings/settings.json", root),
    eventModule: new URL(slug === "glowo" ? "assets/events/profiles.js" : "events.js", root)
  };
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
