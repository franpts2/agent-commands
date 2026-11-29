#!/bin/sh

set -eu

MARKER='agent-docs-commands:managed'
DEFAULT_COMMANDS='amend-push link-docs make-commits plan-commits prune-tests read-docs suggest-mr-description thermo-nuclear-code-quality-review write-doc'

TARGETS=''
REQUESTED=''

usage() {
    cat >&2 <<'EOF'
Usage: uninstall.sh [agent...] [command...]

Agents: opencode (default), claude, codex
Commands: any installed command name. With none, every managed command in
          this project's set is removed.

Examples:
  uninstall.sh                          all managed commands, opencode
  uninstall.sh opencode read-docs       one command
  uninstall.sh claude --commands amend-push,prune-tests
EOF
}

fail_usage() {
    printf '%s\n' "$1" >&2
    usage
    exit 64
}

add_requested_list() {
    requested_list=$(printf '%s' "$1" | tr ' ' ',')
    case "$requested_list" in
        *[!a-z0-9,-]*)
            fail_usage "Invalid value for --commands: $1"
            ;;
    esac
    requested_count=0
    for requested_name in $(printf '%s' "$requested_list" | tr ',' ' '); do
        require_command_name "$requested_name"
        REQUESTED="$REQUESTED $requested_name"
        requested_count=$((requested_count + 1))
    done
    if [ "$requested_count" -eq 0 ]; then
        fail_usage 'Empty value for --commands'
    fi
}

require_command_name() {
    case "$1" in
        ''|*[!a-z0-9-]*)
            fail_usage "Unknown command: $1"
            ;;
    esac
}

target_directory() {
    case "$1" in
        opencode)
            printf '%s\n' "${XDG_CONFIG_HOME:-$HOME/.config}/opencode/commands"
            ;;
        claude)
            printf '%s\n' "$HOME/.claude/commands"
            ;;
        codex)
            printf '%s\n' "$HOME/.codex/prompts"
            ;;
        *)
            return 1
            ;;
    esac
}

while [ "$#" -gt 0 ]; do
    case "$1" in
        --commands)
            if [ "$#" -lt 2 ]; then
                fail_usage 'Missing value for --commands'
            fi
            shift
            add_requested_list "$1"
            ;;
        --commands=*)
            add_requested_list "${1#--commands=}"
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        -*)
            fail_usage "Unknown option: $1"
            ;;
        opencode|claude|codex)
            TARGETS="$TARGETS $1"
            ;;
        *)
            require_command_name "$1"
            REQUESTED="$REQUESTED $1"
            ;;
    esac
    shift
done

if [ -z "$TARGETS" ]; then
    set -- opencode
else
    set -- $TARGETS
fi

if [ -z "$REQUESTED" ]; then
    SELECTED=$DEFAULT_COMMANDS
else
    SELECTED=$REQUESTED
fi

for target in "$@"; do
    if ! destination_dir=$(target_directory "$target"); then
        usage
        exit 64
    fi

    for name in $SELECTED; do
        destination_file="$destination_dir/$name.md"
        if [ -f "$destination_file" ] && [ ! -L "$destination_file" ] && \
            grep -Fq -- "$MARKER" "$destination_file"; then
            rm -- "$destination_file"
            printf 'Removed %s command: %s\n' "$target" "$destination_file"
        fi
    done
done
