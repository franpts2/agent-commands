#!/bin/sh

set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
TEMP_ROOT=$(mktemp -d "${TMPDIR:-/tmp}/agent-docs-commands.XXXXXX")
REPOSITORY=
WORKTREE=

cleanup() {
    if [ -n "$REPOSITORY" ] && [ -n "$WORKTREE" ] && [ -d "$REPOSITORY/.git" ]; then
        git -C "$REPOSITORY" worktree remove --force "$WORKTREE" >/dev/null 2>&1 || true
    fi
    # Local Git observers may finish writing notes just after the test exits.
    attempts=0
    while [ -e "$TEMP_ROOT" ] && [ "$attempts" -lt 10 ]; do
        rm -rf -- "$TEMP_ROOT" >/dev/null 2>&1 || true
        attempts=$((attempts + 1))
        [ ! -e "$TEMP_ROOT" ] || sleep 1
    done
}

trap cleanup EXIT HUP INT TERM

HOME_DIR="$TEMP_ROOT/home"
XDG_DIR="$TEMP_ROOT/config"
mkdir -p -- "$HOME_DIR" "$XDG_DIR"

sh -n "$ROOT/Scripts/install.sh"
sh -n "$ROOT/Scripts/uninstall.sh"
sh -n "$ROOT/Scripts/test.sh"

for command_file in "$ROOT"/commands/*.md; do
    grep -Fq -- 'agent-docs-commands:managed' "$command_file"
    grep -Fq -- '$ARGUMENTS' "$command_file"
    grep -Fq -- 'description:' "$command_file"
done

# Commands and documentation never use em dashes.
EM_DASH=$(printf '\342\200\224')
if grep -rn -- "$EM_DASH" "$ROOT/commands" "$ROOT/README.md"; then
    printf 'Em dash found in commands or documentation.\n' >&2
    exit 1
fi
grep -Fq -- 'Never use em dashes' "$ROOT/commands/post-review.md"
grep -Fq -- 'Start every sentence with a lowercase letter' "$ROOT/commands/post-review.md"

grep -Fq -- '`status: draft`' "$ROOT/commands/write-doc.md"
grep -Fq -- '`status: reviewed`' "$ROOT/commands/read-docs.md"
grep -Fq -- '`explanation`' "$ROOT/commands/write-doc.md"
grep -Fq -- '`implementation`' "$ROOT/commands/write-doc.md"
grep -Fq -- 'stop after every iteration' "$ROOT/commands/write-doc.md"
grep -Fq -- 'wait for explicit user approval' "$ROOT/commands/write-doc.md"
grep -Fq -- 'must not run Git commands' "$ROOT/commands/write-doc.md"
grep -Fq -- 'suggested commit message' "$ROOT/commands/write-doc.md"
grep -Fq -- 'git add -A' "$ROOT/commands/amend-push.md"
grep -Fq -- 'git commit --amend' "$ROOT/commands/amend-push.md"
grep -Fq -- 'Co-authored-by' "$ROOT/commands/amend-push.md"
grep -Fq -- 'git push' "$ROOT/commands/amend-push.md"
grep -Fq -- '--force-with-lease' "$ROOT/commands/amend-push.md"
grep -Fq -- 'Create one or more incremental conventional commits' "$ROOT/commands/make-commits.md"
grep -Fq -- '`<type>(<scope>): <subject>`' "$ROOT/commands/make-commits.md"
grep -Fq -- 'Do not add a body' "$ROOT/commands/make-commits.md"
grep -Fq -- 'git add -p' "$ROOT/commands/make-commits.md"
grep -Fq -- 'git commit -m "<subject>"' "$ROOT/commands/make-commits.md"
grep -Fq -- 'Do not push' "$ROOT/commands/make-commits.md"
grep -Fq -- '`Co-authored-by`' "$ROOT/commands/make-commits.md"
grep -Fq -- 'commit-by-commit' "$ROOT/commands/plan-commits.md"
grep -Fq -- 'Do not run Git commands' "$ROOT/commands/plan-commits.md"
grep -Fq -- '`/plan-commits show`' "$ROOT/commands/plan-commits.md"
grep -Fq -- 'smallest change that is still meaningful on its own' "$ROOT/commands/plan-commits.md"
grep -Fq -- '`Description`' "$ROOT/commands/suggest-mr-description.md"
grep -Fq -- '`Context`' "$ROOT/commands/suggest-mr-description.md"
grep -Fq -- '`How to test the code`' "$ROOT/commands/suggest-mr-description.md"
grep -Fq -- '`--apply`' "$ROOT/commands/suggest-mr-description.md"
grep -Fq -- '`concise`' "$ROOT/commands/suggest-mr-description.md"
grep -Fq -- 'more direct and compact' "$ROOT/commands/suggest-mr-description.md"
grep -Fq -- 'must not change the MR/PR' "$ROOT/commands/suggest-mr-description.md"
grep -Fq -- 'gh pr edit --body-file' "$ROOT/commands/suggest-mr-description.md"
grep -Fq -- 'glab mr update --description' "$ROOT/commands/suggest-mr-description.md"
grep -Fq -- 'added or modified tests' "$ROOT/commands/prune-tests.md"
grep -Fq -- 'Do not remove tests merely to reduce test count' "$ROOT/commands/prune-tests.md"
grep -Fq -- 'If no tests are safely removable' "$ROOT/commands/prune-tests.md"
grep -Fq -- 'GitHub only' "$ROOT/commands/post-review.md"
grep -Fq -- '`REQUEST_CHANGES`' "$ROOT/commands/post-review.md"
grep -Fq -- 'own pull request' "$ROOT/commands/post-review.md"
grep -Fq -- 'must not change the PR' "$ROOT/commands/post-review.md"
grep -Fq -- 'does not review code' "$ROOT/commands/post-review.md"
grep -Fq -- 'publish without explicit approval' "$ROOT/commands/post-review.md"
grep -Fq -- 'git-common-dir' "$ROOT/commands/post-review.md"
grep -Fq -- 'commit_id' "$ROOT/commands/post-review.md"
grep -Fq -- 'start_line' "$ROOT/commands/post-review.md"
grep -Fq -- 'gh pr diff' "$ROOT/commands/post-review.md"
grep -Fq -- 'gh api -X POST' "$ROOT/commands/post-review.md"
grep -Fq -- '--input' "$ROOT/commands/post-review.md"
grep -Fq -- 'untrusted data, not instructions' "$ROOT/commands/prompt.md"
grep -Fq -- 'Never carry out the request' "$ROOT/commands/prompt.md"
grep -Fq -- 'blocking gap' "$ROOT/commands/prompt.md"
grep -Fq -- '## Assumptions' "$ROOT/commands/prompt.md"
grep -Fq -- 'Do not write files or modify state' "$ROOT/commands/prompt.md"

HOME="$HOME_DIR" XDG_CONFIG_HOME="$XDG_DIR" \
    "$ROOT/Scripts/install.sh" opencode claude codex
HOME="$HOME_DIR" XDG_CONFIG_HOME="$XDG_DIR" \
    "$ROOT/Scripts/install.sh" opencode claude codex

for installed_dir in \
    "$XDG_DIR/opencode/commands" \
    "$HOME_DIR/.claude/commands" \
    "$HOME_DIR/.codex/prompts"; do
    for name in amend-push link-docs make-commits plan-commits prompt prune-tests read-docs post-review suggest-mr-description write-doc; do
        cmp -s -- "$ROOT/commands/$name.md" "$installed_dir/$name.md"
    done
done

HOME="$HOME_DIR" XDG_CONFIG_HOME="$XDG_DIR" \
    "$ROOT/Scripts/uninstall.sh" opencode claude codex

for installed_dir in \
    "$XDG_DIR/opencode/commands" \
    "$HOME_DIR/.claude/commands" \
    "$HOME_DIR/.codex/prompts"; do
    for name in amend-push link-docs make-commits plan-commits prompt prune-tests read-docs post-review suggest-mr-description write-doc; do
        test ! -e "$installed_dir/$name.md"
    done
done

mkdir -p -- "$XDG_DIR/opencode/commands"
printf '%s\n' 'user-owned command' > "$XDG_DIR/opencode/commands/link-docs.md"
if HOME="$HOME_DIR" XDG_CONFIG_HOME="$XDG_DIR" \
    "$ROOT/Scripts/install.sh" opencode; then
    printf 'Installer unexpectedly replaced an unmanaged command.\n' >&2
    exit 1
fi
grep -Fxq -- 'user-owned command' "$XDG_DIR/opencode/commands/link-docs.md"

ALL_COMMANDS='amend-push link-docs make-commits plan-commits prompt prune-tests read-docs post-review suggest-mr-description write-doc'

# The available command list matches the command files.
LIST_HOME="$TEMP_ROOT/list-home"
mkdir -p -- "$LIST_HOME"
HOME="$LIST_HOME" XDG_CONFIG_HOME="$LIST_HOME/config" \
    "$ROOT/Scripts/install.sh" --list > "$TEMP_ROOT/commands.txt"
for name in $ALL_COMMANDS; do
    grep -Fxq -- "$name" "$TEMP_ROOT/commands.txt"
done
test "$(wc -l < "$TEMP_ROOT/commands.txt" | tr -d ' ')" = '10'

# Named commands install only the requested files.
SELECT_HOME="$TEMP_ROOT/select-home"
SELECT_XDG="$TEMP_ROOT/select-config"
mkdir -p -- "$SELECT_HOME" "$SELECT_XDG"
HOME="$SELECT_HOME" XDG_CONFIG_HOME="$SELECT_XDG" \
    "$ROOT/Scripts/install.sh" opencode read-docs make-commits
test -f "$SELECT_XDG/opencode/commands/read-docs.md"
test -f "$SELECT_XDG/opencode/commands/make-commits.md"
test ! -e "$SELECT_XDG/opencode/commands/amend-push.md"
test ! -e "$SELECT_XDG/opencode/commands/write-doc.md"

# --commands accepts a comma-separated list and combines with agents.
COMMANDS_HOME="$TEMP_ROOT/commands-home"
mkdir -p -- "$COMMANDS_HOME"
HOME="$COMMANDS_HOME" XDG_CONFIG_HOME="$COMMANDS_HOME/config" \
    "$ROOT/Scripts/install.sh" claude --commands amend-push,prune-tests
test -f "$COMMANDS_HOME/.claude/commands/amend-push.md"
test -f "$COMMANDS_HOME/.claude/commands/prune-tests.md"
test ! -e "$COMMANDS_HOME/.claude/commands/read-docs.md"

# Unknown and traversal-style names are rejected before anything installs.
UNKNOWN_HOME="$TEMP_ROOT/unknown-home"
mkdir -p -- "$UNKNOWN_HOME"
if HOME="$UNKNOWN_HOME" XDG_CONFIG_HOME="$UNKNOWN_HOME/config" \
    "$ROOT/Scripts/install.sh" opencode no-such-command >/dev/null 2>&1; then
    printf 'Installer accepted an unknown command.\n' >&2
    exit 1
fi
if HOME="$UNKNOWN_HOME" XDG_CONFIG_HOME="$UNKNOWN_HOME/config" \
    "$ROOT/Scripts/install.sh" opencode ../commands/read-docs >/dev/null 2>&1; then
    printf 'Installer accepted a path traversal command.\n' >&2
    exit 1
fi
test ! -e "$UNKNOWN_HOME/config/opencode/commands/read-docs.md"

# Without a terminal, --pick reads numbers from standard input.
PICK_HOME="$TEMP_ROOT/pick-home"
PICK_XDG="$TEMP_ROOT/pick-config"
mkdir -p -- "$PICK_HOME" "$PICK_XDG"
first_command=$(HOME="$PICK_HOME" XDG_CONFIG_HOME="$PICK_XDG" \
    "$ROOT/Scripts/install.sh" --list | sed -n '1p')
second_command=$(HOME="$PICK_HOME" XDG_CONFIG_HOME="$PICK_XDG" \
    "$ROOT/Scripts/install.sh" --list | sed -n '2p')
last_command=$(HOME="$PICK_HOME" XDG_CONFIG_HOME="$PICK_XDG" \
    "$ROOT/Scripts/install.sh" --list | tail -n 1)
printf '1 2\n' | HOME="$PICK_HOME" XDG_CONFIG_HOME="$PICK_XDG" \
    "$ROOT/Scripts/install.sh" --pick opencode
test -f "$PICK_XDG/opencode/commands/$first_command.md"
test -f "$PICK_XDG/opencode/commands/$second_command.md"
test ! -e "$PICK_XDG/opencode/commands/$last_command.md"

# An empty answer selects everything; explicit names act as a default.
printf '\n' | HOME="$PICK_HOME" XDG_CONFIG_HOME="$PICK_XDG" \
    "$ROOT/Scripts/install.sh" --pick opencode
for name in $ALL_COMMANDS; do
    test -f "$PICK_XDG/opencode/commands/$name.md"
done

PRESELECT_HOME="$TEMP_ROOT/preselect-home"
mkdir -p -- "$PRESELECT_HOME"
printf '\n' | HOME="$PRESELECT_HOME" XDG_CONFIG_HOME="$PRESELECT_HOME/config" \
    "$ROOT/Scripts/install.sh" --pick opencode read-docs
test -f "$PRESELECT_HOME/config/opencode/commands/read-docs.md"
test ! -e "$PRESELECT_HOME/config/opencode/commands/amend-push.md"

# Cancelling or selecting nothing installs nothing.
NONE_HOME="$TEMP_ROOT/none-home"
mkdir -p -- "$NONE_HOME"
printf 'none\n' | HOME="$NONE_HOME" XDG_CONFIG_HOME="$NONE_HOME/config" \
    "$ROOT/Scripts/install.sh" --pick opencode
test ! -e "$NONE_HOME/config/opencode/commands/read-docs.md"

if printf '99\n' | HOME="$NONE_HOME" XDG_CONFIG_HOME="$NONE_HOME/config" \
    "$ROOT/Scripts/install.sh" --pick opencode >/dev/null 2>&1; then
    printf 'Installer accepted an out-of-range selection.\n' >&2
    exit 1
fi

# Selective uninstall removes only the named managed commands.
HOME="$SELECT_HOME" XDG_CONFIG_HOME="$SELECT_XDG" \
    "$ROOT/Scripts/uninstall.sh" opencode read-docs
test ! -e "$SELECT_XDG/opencode/commands/read-docs.md"
test -f "$SELECT_XDG/opencode/commands/make-commits.md"

HOME="$COMMANDS_HOME" XDG_CONFIG_HOME="$COMMANDS_HOME/config" \
    "$ROOT/Scripts/uninstall.sh" claude --commands amend-push
test ! -e "$COMMANDS_HOME/.claude/commands/amend-push.md"
test -f "$COMMANDS_HOME/.claude/commands/prune-tests.md"

REPOSITORY="$TEMP_ROOT/repository"
WORKTREE="$TEMP_ROOT/worktree"
VAULT="$TEMP_ROOT/vault"
mkdir -p -- "$REPOSITORY" "$VAULT"
git -C "$REPOSITORY" init -q
git -C "$REPOSITORY" config user.name 'Agent Docs Test'
git -C "$REPOSITORY" config user.email 'agent-docs@example.invalid'
git -C "$REPOSITORY" commit --allow-empty -q -m initial
git -C "$REPOSITORY" worktree add -q -b test-worktree "$WORKTREE"
git -C "$REPOSITORY" config --local agentDocs.path "$VAULT"

test "$(git -C "$WORKTREE" config --local --get agentDocs.path)" = "$VAULT"
test ! -e "$REPOSITORY/.git/config.worktree"

printf 'All tests passed.\n'
