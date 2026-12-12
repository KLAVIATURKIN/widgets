export const el = (name, options = {}) => Object.assign(document.createElement(name), options);

// Only use with static component markup, never schema or event data.
export function fromMarkup(markup) {
  const template = el("template", { innerHTML: markup.trim() });
  return template.content.firstElementChild;
}
