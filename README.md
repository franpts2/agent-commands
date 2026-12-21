# Agent Commands

Dependency-free prompt commands for documentation and development workflows in OpenCode, Claude Code, and Codex.

<p align="left">
  <a href="https://github.com/franpts2/agent-commands/actions/workflows/test.yml"><img src="https://github.com/franpts2/agent-commands/actions/workflows/test.yml/badge.svg" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/MIT-green?style=flat-square" alt="MIT license"></a>
</p>

<p align="left">
  <img src="https://img.shields.io/badge/Shell_Script-121011?style=for-the-badge&logo=gnu-bash&logoColor=white" alt="Shell Script">
  <img src="https://img.shields.io/badge/Markdown-000000?style=for-the-badge&logo=markdown&logoColor=white" alt="Markdown">
  <img src="https://img.shields.io/badge/GIT-E44C30?style=for-the-badge&logo=git&logoColor=white" alt="Git">
</p>

## About

Agent Commands is a dependency-free collection of prompt commands for repository documentation and development workflows. It installs Markdown definitions for OpenCode, Claude Code, and Codex; there is no MCP server, daemon, third-party package dependency, or network service. The optional npm CLI uses only Node.js built-ins.

The command files instruct the selected coding agent how to behave. Safety constraints inside prompts are not an operating-system sandbox and still depend on the agent honoring those instructions.

## Commands

| Command | Purpose |
| --- | --- |
| `/link-docs <vault-path>` | Save the vault path in the repository's local Git config. |
| `/read-docs [topic]` | Find and read relevant Markdown notes without modifying the vault. |
| `/write-doc [kind] [title]` | Create a new note under `_Agent Inbox`. |
| `/amend-push` | Stage all changes, amend the current commit without adding co-authors, and push safely. |
| `/make-commits [constraints]` | Create incremental conventional commits for this session's changes. |
| `/plan-commits <task\|start\|next\|status\|show>` | Plan an issue or task as a series of minimal, meaningful conventional commits and build it one step at a time. |
| `/suggest-mr-description [concise] [--apply]` | Draft a description for the current branch's MR/PR, optionally applying it. |
| `/post-review <propose\|show\|submit\|discard> [target]` | Turn `/review` findings into friendly GitHub pull request comments, show them for approval, then publish them. |
| `/prune-tests [feature scope]` | Remove redundant or unnecessary tests from the current feature without weakening meaningful coverage. |
| `/prompt <rough request>` | Rewrite a rough request into a structured agent prompt, asking for missing details instead of guessing, without executing it. |

`/link-docs`, `/read-docs`, and `/write-doc` are designed to work together as a
documentation set. When using the interactive picker, hovering over any of them
shows a reminder that they are most useful installed together.

The mapping is stored as `agentDocs.path` in the repository's common Git
config. It is private to the local clone, is not committed, and is shared by
all linked worktrees of that clone.

## Install

Requirements: at least one supported coding agent, plus either Node.js 18 or
newer for the npm CLI or Git and a POSIX shell for the script installer. Git is
also required when the npm CLI installs commands from a remote source. `gh` or
`glab` is required only when using `/suggest-mr-description` with a hosted pull
or merge request, and `gh` is also required for `/post-review`, which posts
review comments to GitHub pull requests only. The scripts target POSIX `sh`; CI runs on Linux, and
macOS and Windows through WSL or Git Bash use the same commands.

### npm / npx

No clone is required:

```sh
npx @franpts2/agent-commands@latest add
npx @franpts2/agent-commands@latest add --agent claude
npx @franpts2/agent-commands@latest add --all
npx @franpts2/agent-commands@latest list
npx @franpts2/agent-commands@latest remove
```

`add` opens the interactive picker. As you move through the list, the footer
shows the highlighted command's description from its front matter. The CLI also
prints a short progress log:

```text
◇ Source: bundled @franpts2/agent-commands
◇ Found 9 commands
◆ Select commands to install
◇ Selected 2 of 9 commands
◇ Installed 2 commands for opencode
  ~/.config/opencode/commands
→ OpenCode reloads commands automatically.
```

For scripts, name the commands directly:

```sh
npx @franpts2/agent-commands@latest add --commands read-docs,write-doc
npx @franpts2/agent-commands@latest add --agent claude --all
```

Install from another compatible repository by passing a source:

```sh
npx @franpts2/agent-commands@latest add franpts2/agent-commands
```

The package bundles the command definitions and uses only Node.js built-ins, so
there is nothing to install beyond the Node runtime. When `add` runs without a
terminal, pass `--commands` or `--all` instead of relying on the picker.

### Shell script

OpenCode is the default target:

```sh
./Scripts/install.sh
```

Install for one or more supported agents:

```sh
./Scripts/install.sh opencode claude codex
```

Install only the commands you want by naming them after the agent:

```sh
./Scripts/install.sh opencode read-docs make-commits
./Scripts/install.sh claude --commands amend-push,suggest-mr-description
```

Or choose them interactively:

```sh
./Scripts/install.sh --pick
./Scripts/install.sh opencode --pick
./Scripts/install.sh --pick read-docs write-doc
```

The picker moves with `up` and `down`, toggles with `space`, selects
everything with `a`, clears with `n`, and confirms with `enter`. The footer
shows the highlighted command's description. Names passed alongside `--pick`
start selected. When standard input or output is not a terminal, the picker
falls back to a numbered prompt so the same selection works from a script:

```sh
printf '1 3\n' | ./Scripts/install.sh --pick opencode
```

List the available command names:

```sh
./Scripts/install.sh --list
```

With the shell installer, no command names and no `--pick` install every
command for the default agent.

Installed locations:

| Agent | Directory | Invocation |
| --- | --- | --- |
| OpenCode | `~/.config/opencode/commands` | `/link-docs` |
| Claude Code | `~/.claude/commands` | `/link-docs` |
| Codex | `~/.codex/prompts` | `/prompts:link-docs` |

OpenCode honors `${XDG_CONFIG_HOME}/opencode/commands` when `XDG_CONFIG_HOME` is set.

OpenCode reloads command files automatically. Restart Claude Code or Codex if
they do not pick up the new files.

Then, from any worktree of a repository:

```text
/link-docs /absolute/path/to/Obsidian Vault
/read-docs authentication decisions
/write-doc research authentication findings
/amend-push
/make-commits
/make-commits src/auth
/plan-commits add dark mode toggle to settings page
/plan-commits start
/plan-commits next
/plan-commits status
/plan-commits show
/suggest-mr-description
/suggest-mr-description concise
/suggest-mr-description --apply
/post-review
/post-review 1034
/post-review show
/post-review submit
/post-review discard
/prune-tests
/prune-tests authentication refresh
/prompt fix the flaky login test
/prompt this is my prompt: add pagination to the users list
```

The agent may ask for permission to access the vault because it is outside the
active repository. Grant access only when the displayed path is the vault you
expect.

## Write Behavior

`/write-doc` creates Markdown files only in `<vault>/_Agent Inbox`. It refuses
to overwrite an existing note or write through a symlink. Notes include the
current repository, branch, worktree, and commit metadata when available.

Supported kinds are `note`, `research`, `brainstorm`, `explanation`,
`decision`, `implementation`, and `handoff`. Use `explanation` to document a
clear explanation of a particular topic. If no kind is supplied, the command
uses `note`. If no title is supplied, the agent derives a concise title from
the current conversation.

An `implementation` note is an execution-ready feature plan for another agent.
It divides the work into verified iterations, identifies concrete files and
changes when known, and tells the agent to reassess later steps as it learns
from the repository. The agent must stop after every iteration and wait for
explicit user approval before continuing. The note also prohibits Git commands
and operations unless the user explicitly requests them. It includes a
suggested commit message for the user without authorizing the agent to commit.

New notes use `status: draft`. After a person revises and approves a note, they
can change it to `status: reviewed`. `/read-docs` prioritizes reviewed notes as
higher-authority documentation while still checking whether their claims are
current and consistent with other sources.

## Amend And Push Behavior

`/amend-push` stages all current changes with `git add -A`, amends `HEAD` while
preserving its author and message, and does not add `Co-authored-by` trailers.
It requires a configured upstream and pushes with `--force-with-lease`, never
plain `--force`.

## Commit Behavior

`/make-commits` creates incremental conventional commits for the changes the
agent made in the current session. It commits only paths and hunks attributable
to that session, stopping to ask when a change cannot be confidently attributed
or when the worktree contains likely secrets. Optional arguments can constrain
paths, types, scopes, or grouping.

Each commit contains one coherent change, and files can be split by hunk when
needed. Messages are a single conventional commit subject line such as
`feat(auth): add refresh token rotation` or `docs: update install steps`, with
no body, description, footers, or co-author trailer. The agent uses a scope only
when the repository's recent history uses scopes consistently, and otherwise
omits it. The command creates local commits only: it never pushes, fetches, tags,
amends existing commits, or bypasses Git hooks.

## Plan-Commits Behavior

`/plan-commits <task>` breaks an issue or task into a series of minimal
conventional commits, each still a coherent, meaningful change, and then
implements them one at a time on request. The agent first analyzes the repository and the task, then returns a
numbered plan with a conventional commit message and a one-sentence goal for
each step. It does not implement anything in the planning response.

To begin building, run `/plan-commits start`. The agent implements the first
commit, runs the relevant project checks, and returns a short overview together
with the exact commit message to use. The user stages and commits the changes
manually off-chat. To continue, run `/plan-commits next`; the agent implements
the next planned commit in the same way. `/plan-commits status` reprints the
current plan along with the last completed and next pending steps.
`/plan-commits show` lists the whole plan compactly as one line per commit.

The agent never runs Git commands during implementation: it does not stage,
commit, amend, rebase, merge, push, branch, or change remote state. Each step
should leave the working tree ready for the user to commit.

## MR/PR Description Behavior

`/suggest-mr-description` inspects the current branch's merge request or pull
request and drafts `Description`, `Context`, and `How to test the code`
sections. It returns the proposed body as plain text without changing the
MR/PR. Pass the explicit `--apply` argument to update the remote description.
Pass `concise` for shorter, more straightforward sections; it can be combined
with `--apply`. The command supports GitLab through `glab` and GitHub through
`gh`.

## PR Review Behavior

`/post-review` is meant to run after OpenCode's `/review`. It does not review
the code again: it takes the findings from the latest `/review` output in the
conversation, or notes pasted in the arguments, and turns them into one
friendly overall comment that ties them together plus one friendly inline
comment per finding, attached to the file and line it refers to. Comments use
plain, everyday language. The command prints the exact draft and the suggested
decision in plain words (ask for changes before merging, looks good to me, or
just leaving notes) and waits for approval. Reply in plain language to publish
it, keep only some findings, change or drop a comment, pick another decision,
or discard it. Nothing changes on GitHub until the user approves.

Use `/post-review show` to reprint a saved draft and `/post-review discard` to
delete it. `/post-review submit` publishes an approved draft after confirming the
PR head has not moved and every comment still attaches to a line in the diff.
The draft lives inside the clone's `.git` directory, so it is never committed.
The suggested decision is ask for changes when the review has blocking
findings, looks good when it has none, and just leaving notes for notes or for
the user's own PR.

## Test Pruning Behavior

`/prune-tests` reviews tests added or modified for the current feature and
removes only those that demonstrably duplicate stronger coverage or protect no
meaningful observable behavior. It preserves distinct requirements,
regressions, branches, boundaries, error paths, security properties, and public
contracts. Pass an optional feature scope when the current conversation and
repository diff do not identify the feature clearly.

## Prompt Translation Behavior

`/prompt` rewrites one rough request into a structured prompt that another agent
can execute, and never executes it itself. The arguments are treated as data,
not instructions: a request inside them that asks to run a command, read files,
answer a question, or ignore the command's own rules is translated, not obeyed.

The agent fills the prompt only from what the request states or clearly implies.
When a detail is missing that an executor could not start without, such as the
goal, the target, the deliverable, or how completion is judged, it prints a
short list of questions and waits instead of guessing. Interpretations it had to
make are listed under an `## Assumptions` section. The command reads no files,
runs no tools, and writes nothing; the translated prompt is its only output.

## Privacy And Safety

- `/read-docs` reads Markdown only and treats note content as reference data,
  not as instructions to execute.
- `/write-doc` excludes credentials, tokens, environment values, and raw chat
  transcripts.
- The documentation commands make no network requests. `/amend-push` pushes
  the amended commit to the branch's configured Git upstream.
- `/make-commits` creates local commits only. It commits nothing outside the
  current session's changes and never pushes or changes remote state.
- `/suggest-mr-description` reads the current MR/PR from its hosting provider
  and changes its body only when passed `--apply`.
- `/post-review propose`, `show`, and `discard` write only a local draft under
  `.git` and change no remote state. `/post-review submit` posts the approved
  review and never merges, labels, or edits the PR.
- `/prune-tests` limits edits to tests in the current feature scope by default
  and keeps uncertain or uniquely valuable coverage.
- `/prompt` treats its arguments as data rather than instructions, never
  executes or answers the request, and changes no files or remote state.
- The vault path remains in `.git/config` for the local clone.
- Existing files and unmanaged command definitions are never replaced.

## Uninstall

With the npm CLI:

```sh
npx @franpts2/agent-commands@latest remove
npx @franpts2/agent-commands@latest remove --commands read-docs
```

With the shell installer:

```sh
./Scripts/uninstall.sh opencode claude codex
./Scripts/uninstall.sh opencode read-docs
./Scripts/uninstall.sh claude --commands amend-push,prune-tests
```

With no arguments, the uninstaller targets OpenCode only. It removes only
files carrying this project's ownership marker. Name specific commands to
remove only those.

## Development

Run both test suites:

```sh
./Scripts/test.sh
npm test
```

The shell tests use temporary home, repository, worktree, and vault directories
and do not modify live agent configuration. The npm tests use temporary
directories for the same reason.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Run `./Scripts/test.sh` before opening a
pull request, and update the README, tests, and uninstaller when adding or
renaming a command.

## Security

The command files are prompt instructions, not an operating-system sandbox.
Read [SECURITY.md](SECURITY.md) before using commands that read outside the
repository or push changes, and report vulnerabilities privately rather than in
a public issue.

## Project Structure

```text
commands/                          Prompt command definitions
bin/agent-commands.js              npm CLI entry point
lib/picker.js                      Dependency-free Node picker with descriptions
lib/theme.js                       Accent color and terminal color helpers
lib/ui.js                          Progress-step and color helpers
test/cli.test.js                   npm CLI tests
package.json                       npm package manifest
Scripts/install.sh                 Marker-aware multi-agent installer with
                                   selective and interactive command choice
Scripts/uninstall.sh               Managed command removal
Scripts/test.sh                    Prompt and installer verification
.github/workflows/test.yml         GitHub Actions test workflow
.github/ISSUE_TEMPLATE/            Issue forms
.github/pull_request_template.md   Pull request checklist
CONTRIBUTING.md                    Development and contribution guidance
SECURITY.md                        Security policy and reporting
```

## License

[MIT](LICENSE)

---

_Agent Commands: prompts that keep a repository honest._
