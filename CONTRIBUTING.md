# Contributing

Thanks for improving Agent Docs Commands.

## Requirements

- A POSIX `sh` and Git.
- Node.js 18 or newer for the npm CLI.
- At least one supported agent, OpenCode, Claude Code, or Codex, for manual
  testing.
- No third-party runtime dependencies. The prompts and shell scripts stay
  dependency-free, and the npm CLI uses Node.js built-ins only. Do not add a
  build step or a package dependency without discussion.

## Development

1. Fork and clone the repository.
2. Create a topic branch.
3. Make the change and update the tests and documentation that describe it.
4. Run `./Scripts/test.sh` and `npm test`.
5. If you changed either picker, run `./Scripts/install.sh --pick` and
   `npx --no-install . add` in a terminal and check that each restores the
   terminal afterwards.
6. Open a pull request using the template.

## Changing a command

- Keep one command per file in `commands/<name>.md`. The file name is the
  command name that users type.
- Keep the YAML front matter with a short `description`. Both pickers show it,
  so keep it to one clear sentence.
- Keep the `<!-- agent-docs-commands:managed -->` marker. The installer and
  uninstaller depend on it to avoid touching user-owned files.
- Keep an `<arguments>` block containing `$ARGUMENTS` so every supported agent
  receives the raw arguments.
- Update the README command table, behavior section, and examples.
- Add the file name to the command lists in `Scripts/test.sh` and
  `Scripts/uninstall.sh`. `Scripts/install.sh` and the npm package discover
  files in `commands/` automatically.
- Add `grep` assertions to `Scripts/test.sh` for safety-critical instructions.
- Keep prompts platform-neutral. Do not assume a hosting provider or CLI unless
  the command explicitly requires it.
- Do not weaken rules that prevent overwriting files, bypassing hooks, silently
  pushing, or silently updating remote state.
- Do not include credentials, tokens, personal paths, customer data, or raw chat
  transcripts in prompts, tests, or examples.

Renaming a command is a compatibility change. Update the README, tests, and
uninstaller in the same pull request and call it out in the description.

## Style

- Shell scripts use POSIX `sh`, `set -eu`, quoted variables, and no bashisms.
- Node code is CommonJS, uses built-in modules only, and keeps the same
  marker-aware behavior as the shell scripts.
- Markdown wraps near 80 columns and uses the present tense.
- Explain behavior and its limits rather than promising guarantees.
- Commit messages use a short conventional subject, one coherent change per
  commit, and no co-author trailer. This matches the project's `/make-commits`
  behavior.

## Pull requests

- Explain what changed and why.
- List the commands and agents you tested manually.
- Confirm `./Scripts/test.sh` and `npm test` pass locally and CI is green.
- Call out compatibility changes, especially renamed or removed commands.

## Publishing the npm package

1. Update the version in `package.json`.
2. Run `./Scripts/test.sh` and `npm test`.
3. Run `npm pack --dry-run` and confirm the tarball contains `bin/`, `lib/`,
   `commands/`, `README.md`, and `LICENSE`.
4. Run `npm publish`.
5. Tag the release in Git.

The package is scoped to `@franpts2` and sets `publishConfig.access` to
`public`, so plain `npm publish` works. Without that setting, the first publish
of a scoped package needs `npm publish --access public`.

## Security

Do not report vulnerabilities in a public issue. See [SECURITY.md](SECURITY.md).

## License

By contributing, you agree that your contributions are licensed under the
[MIT License](LICENSE).
