# Repository Guidelines

## Table of Contents

- [Language](#language)
- [Branch names](#branch-names)
- [Commit messages](#commit-messages)
  - [Titles](#titles)
  - [Squash and merge](#squash-and-merge)
  - [Attributes](#attributes)
- [Widget development](#widget-development)

## Language

Use English for repository files, code comments, commit messages, and pull requests.

## Branch names

Use `<category>/<short-name>`. Write the name in lowercase and separate words with hyphens.

- `feature/` for new functionality: `feature/glow-widget`
- `bug/` for fixes: `bug/glow-animation-reset`
- `enhancement/` for improvements: `enhancement/glow-color-controls`

## Commit messages

### Titles

Use `<type>: <summary>`.

- `<type>` is the name of the feature or area you are working on, not a category such as `feat` or `fix`. Use one or two short lowercase words; join two words with a hyphen. Keep the same prefix across commits for the same work.
- `<summary>` briefly describes what changed in that commit.

Examples:

- `glow: initial commit`
- `glow: implementing effects`

### Squash and merge

Use `<type> [GH-<number>]: <summary>` as the squash commit title for every PR into `master`, with at least two digits for the PR number.

Examples:

- `repo-guidelines [GH-02]: add agent instructions`

### Attributes

* `AI-Models`: At the end of the commit body, list known contributing models on one comma-separated line, without duplicates. For squash commits, include all known models that contributed changes to the PR. Omit the line if no model is known.

  Example: `AI-Models: GPT-5, GPT-5 mini`

* `Pull-Request`: Include the full PR URL in the squash commit body.

  Example: `Pull-Request: https://github.com/KLAVIATURKIN/widgets/pull/3`

## Widget development

1. Keep widget and editor scripts separate. Widgets must not load scripts from `.common/settings`, but may load data from their own folder, including `settings/settings.json`.
2. Keep the full schema of available widget settings in the widget’s `settings/settings.json`. Use pretty-printed JSON, not a reference to another file.
3. When the user hovers over the left `(i)` region of a setting card, highlight the corresponding element if it is visible in the preview. Clear the highlight when the pointer leaves that region. Hovering over the rest of the card must not highlight the preview.
4. Keep startup explicit: `index.html` loads `index.js`, and `settings/index.html` calls `startSettings()`.
5. Group widget internals by responsibility under `assets/` and keep reusable code in the appropriate `.common/` package. Give each module one clear responsibility. Compose features from focused modules with small public APIs, so adding a control or effect does not require changing unrelated modules.
6. Write readable, Java-style JavaScript with named functions, explicit braces and short comments explaining non-obvious decisions.
