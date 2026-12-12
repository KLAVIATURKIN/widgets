export const byId = (id) => document.getElementById(id);
export const el = (name, options = {}) => Object.assign(document.createElement(name), options);

export function button(text, onClick, options = {}) {
  const node = el("button", { type: "button", textContent: text, ...options });
  node.addEventListener("click", onClick);
  return node;
}

// Only use with static component markup, never schema or event data.
export function fromMarkup(markup) {
  const template = el("template", { innerHTML: markup.trim() });
  return template.content.firstElementChild;
}
