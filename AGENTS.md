# Repository Guidelines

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

Squash and merge every PR into `master`.

Use `<type> [GH-<number>]: <summary>` for the squash commit title. Pad single-digit PR numbers with a leading zero.

Examples:

- `repo-guidelines [GH-02]: add agent instructions`

### Attributes

* `AI-Models`: At the end of the commit body, list known contributing models on one comma-separated line, without duplicates. For squash commits, include all known models that contributed changes to the PR. Omit the line if no model is known.

  Example: `AI-Models: GPT-5, GPT-5 mini`

* `Pull-Request`: Include the full PR URL in the squash commit body.

  Example: `Pull-Request: https://github.com/KLAVIATURKIN/widgets/pull/3`
