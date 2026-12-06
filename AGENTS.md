# Repository Guidelines

## Language

Use English for repository files, code comments, commit messages, and pull requests.

## Branch names

Use `<category>/<short-name>`. Write the name in lowercase and separate words with hyphens.

- `feature/` for new functionality: `feature/glow-widget`
- `bug/` for fixes: `bug/glow-animation-reset`
- `enhancement/` for improvements: `enhancement/glow-color-controls`

## Commit messages

Use `<type>: <summary>`.

- `<type>` is the name of the feature or area you are working on, not a category such as `feat` or `fix`. Use one or two short lowercase words; join two words with a hyphen. Keep the same prefix across commits for the same work.
- `<summary>` briefly describes what changed in that commit.

Examples:

- `glow: initial commit`
- `glow: implementing effects`


## Squash merges

Squash and merge every PR into `master`.

Use `<type> [GH-<number>]: <summary>` with at least two digits, e.g. `repo-guidelines [GH-02]: add agent instructions`.

## AI model attribution

At the end of the commit body, list known contributing models on one `AI-Models:` line, separated by commas. For squash commits, include all known models that contributed changes to the PR, without duplicates. Omit the line if no model is known.

Example: `AI-Models: GPT-5, GPT-5 mini`
