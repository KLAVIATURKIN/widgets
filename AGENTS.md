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

Use **Squash and merge** for every pull request into `master` so that each pull request adds exactly one commit to the branch.

Use `<type> [GH-<number>]: <summary>` as the squash commit title. Use the same feature or area name as in the branch commits, put the pull request number in brackets, and pad single-digit numbers with a leading zero. Summarize the entire pull request.

Example: `repo-guidelines [GH-02]: add agent instructions`
