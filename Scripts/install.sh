#!/bin/sh

set -eu

MARKER='agent-docs-commands:managed'
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
COMMANDS_DIR="$ROOT/commands"

ESC=$(printf '\033')
CR=$(printf '\r')
NL='
'
BOLD=$(printf '\033[1m')
DIM=$(printf '\033[2m')
RESET=$(printf '\033[0m')
GREEN=$(printf '\033[32m')

case "${COLORTERM:-}" in
    truecolor|24bit)
        ACCENT=$(printf '\033[38;2;217;119;87m')
        CURSOR=$(printf '\033[1;30;48;2;217;119;87m')
        ;;
    *)
        case "${TERM:-}" in
            *256color*)
                ACCENT=$(printf '\033[38;5;173m')
                CURSOR=$(printf '\033[1;30;48;5;173m')
                ;;
            *)
                ACCENT=$(printf '\033[33m')
                CURSOR=$(printf '\033[1;30;43m')
                ;;
        esac
        ;;
esac
BOLD_ACCENT="${BOLD}${ACCENT}"

CLEAR_LINE=$(printf '\r\033[K')
CLEAR_SCREEN=$(printf '\033[2J')
HOME_CURSOR=$(printf '\033[H')
ALT_ON=$(printf '\033[?1049h')
ALT_OFF=$(printf '\033[?1049l')

if [ -n "${NO_COLOR:-}" ] || [ "${TERM:-}" = dumb ]; then
    BOLD=''
    DIM=''
    RESET=''
    GREEN=''
    ACCENT=''
    BOLD_ACCENT=''
    CURSOR=''
fi

TARGETS=''
REQUESTED=''
PICK=0
SHOW_LIST=0
AVAILABLE=''
TOTAL=0
SELECTED_INDICES=''
SELECTED_TOTAL=0
SELECTED=''
BYTE=''

DOCUMENTATION_COMMANDS='link-docs read-docs write-doc'

is_documentation_command() {
    case " $DOCUMENTATION_COMMANDS " in
        *" $1 "*) return 0 ;;
    esac
    return 1
}

usage() {
    cat >&2 <<'EOF'
Usage: install.sh [options] [agent...] [command...]

Agents: opencode (default), claude, codex
Commands: any name printed by --list

Options:
  --pick, -i         choose commands interactively
  --commands LIST    comma-separated command names
  --list             print available command names
  -h, --help         show this help

Examples:
  install.sh                                  all commands, opencode
  install.sh claude make-commits              one command, claude
  install.sh opencode --commands read-docs,write-doc
  install.sh codex --pick
EOF
}

fail_usage() {
    printf '%s\n' "$1" >&2
    usage
    exit 64
}

available_commands() {
    for available_file in "$COMMANDS_DIR"/*.md; do
        [ -f "$available_file" ] || continue
        available_name=${available_file##*/}
        printf '%s\n' "${available_name%.md}"
    done
}

load_available() {
    AVAILABLE=$(available_commands)
    if [ -n "$AVAILABLE" ]; then
        TOTAL=$(printf '%s\n' "$AVAILABLE" | wc -l | tr -d ' ')
    else
        TOTAL=0
    fi
}

command_at() {
    printf '%s\n' "$AVAILABLE" | sed -n "${1}p"
}

command_description() {
    awk '
        { sub(/\r$/, "") }
        NR == 1 && $0 == "---" { in_front = 1; next }
        in_front && $0 == "---" { exit }
        in_front && sub(/^description:[[:space:]]*/, "") { print; exit }
    ' "$COMMANDS_DIR/$1.md"
}

require_known_command() {
    case "$1" in
        ''|*[!a-z0-9-]*)
            fail_usage "Unknown command: $1"
            ;;
    esac
    if [ ! -f "$COMMANDS_DIR/$1.md" ]; then
        fail_usage "Unknown command: $1"
    fi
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
        require_known_command "$requested_name"
        REQUESTED="$REQUESTED $requested_name"
        requested_count=$((requested_count + 1))
    done
    if [ "$requested_count" -eq 0 ]; then
        fail_usage 'Empty value for --commands'
    fi
}

is_selected_index() {
    case " $SELECTED_INDICES " in
        *" $1 "*) return 0 ;;
    esac
    return 1
}

clear_selection() {
    SELECTED_INDICES=''
    SELECTED_TOTAL=0
}

toggle_index() {
    if is_selected_index "$1"; then
        kept=''
        for selected_index in $SELECTED_INDICES; do
            [ "$selected_index" -eq "$1" ] || kept="$kept $selected_index"
        done
        SELECTED_INDICES=$kept
        SELECTED_TOTAL=$((SELECTED_TOTAL - 1))
    else
        SELECTED_INDICES="$SELECTED_INDICES $1"
        SELECTED_TOTAL=$((SELECTED_TOTAL + 1))
    fi
}

select_all_indices() {
    SELECTED_INDICES=''
    SELECTED_TOTAL=$TOTAL
    selection_index=1
    while [ "$selection_index" -le "$TOTAL" ]; do
        SELECTED_INDICES="$SELECTED_INDICES $selection_index"
        selection_index=$((selection_index + 1))
    done
}

preselect_requested() {
    SELECTED_INDICES=''
    SELECTED_TOTAL=0
    for requested_name in $REQUESTED; do
        selection_index=1
        while [ "$selection_index" -le "$TOTAL" ]; do
            if [ "$(command_at "$selection_index")" = "$requested_name" ]; then
                SELECTED_INDICES="$SELECTED_INDICES $selection_index"
                SELECTED_TOTAL=$((SELECTED_TOTAL + 1))
                break
            fi
            selection_index=$((selection_index + 1))
        done
    done
}

collect_selected() {
    SELECTED=''
    selection_index=1
    while [ "$selection_index" -le "$TOTAL" ]; do
        if is_selected_index "$selection_index"; then
            SELECTED="$SELECTED $(command_at "$selection_index")"
        fi
        selection_index=$((selection_index + 1))
    done
}

read_byte() {
    raw_byte=$(dd bs=1 count=1 2>/dev/null; printf x)
    BYTE=${raw_byte%x}
}

render_frame() {
    printf '%s%s' "$CLEAR_SCREEN" "$HOME_CURSOR"
    printf '%s\n' "${BOLD_ACCENT}Agent Commands${RESET}"
    printf '%s%s\n' \
        "${DIM}Select commands to install${RESET}                    " \
        "${GREEN}${SELECTED_TOTAL}/${TOTAL}${RESET}"
    printf '%s\n' "${DIM}↑/↓ or j/k move · space toggle · a all · n none · enter confirm · q cancel${RESET}"
    printf '%s\n' "${DIM}${ACCENT}────────────────────────────────────────────────────${RESET}"

    if [ "$SELECTED_TOTAL" -eq "$TOTAL" ] && [ "$TOTAL" -gt 0 ]; then
        all_mark='x'
    else
        all_mark=' '
    fi
    if [ "$cursor" -eq 0 ]; then
        printf '%s> [%s] Select all (%s/%s)%s\n' \
            "$CURSOR" "$all_mark" "$SELECTED_TOTAL" "$TOTAL" "$RESET"
    else
        if [ "$all_mark" = 'x' ]; then
            all_mark_display="${GREEN}[x]${RESET}"
        else
            all_mark_display="${DIM}[ ]${RESET}"
        fi
        printf '  %s Select all (%s/%s)\n' "$all_mark_display" "$SELECTED_TOTAL" "$TOTAL"
    fi

    selection_index=1
    while [ "$selection_index" -le "$TOTAL" ]; do
        if is_selected_index "$selection_index"; then
            mark='x'
        else
            mark=' '
        fi
        selected_name=$(command_at "$selection_index")
        if [ "$selection_index" -eq "$cursor" ]; then
            printf '%s> [%s] %s%s\n' "$CURSOR" "$mark" "$selected_name" "$RESET"
        else
            if [ "$mark" = 'x' ]; then
                mark_display="${GREEN}[x]${RESET}"
            else
                mark_display="${DIM}[ ]${RESET}"
            fi
            printf '  %s %s\n' "$mark_display" "$selected_name"
        fi
        selection_index=$((selection_index + 1))
    done

    printf '%s\n' "${DIM}${ACCENT}────────────────────────────────────────────────────${RESET}"
    printf '\n%s\n' "${BOLD_ACCENT}Description${RESET}"

    description_width=${COLUMNS:-80}
    case "$description_width" in
        ''|*[!0-9]*) description_width=80 ;;
    esac

    if [ "$cursor" -gt 0 ]; then
        hovered_name=$(command_at "$cursor")
        hovered_description=$(command_description "$hovered_name")
        if [ -n "$hovered_description" ]; then
            printf '%s\n' "$hovered_description" | \
                fold -s -w "$description_width" | \
                sed 's/[[:space:]]*$//'
        else
            printf '%s\n' "${DIM}No description.${RESET}"
        fi
        if is_documentation_command "$hovered_name"; then
            printf '%s\n' "${ACCENT}Part of the documentation set: link-docs, read-docs, write-doc.${RESET}"
        fi
    else
        printf '%s\n' "Install every available command."
    fi
}

restore_and_leave() {
    stty "$saved_stty" 2>/dev/null || true
    printf '%s' "$ALT_OFF"
}

tui_select() {
    if ! stty -g >/dev/null 2>&1; then
        line_select
        return
    fi

    saved_stty=$(stty -g)
    cancelled=0
    cursor=0

    printf '%s' "$ALT_ON"
    stty -icanon -echo -icrnl min 0 time 1
    trap 'restore_and_leave; exit 130' HUP INT TERM
    trap 'restore_and_leave' EXIT

    render_frame

    while :; do
        read_byte
        if [ -z "$BYTE" ]; then
            continue
        fi

        if [ "$BYTE" = "$CR" ] || [ "$BYTE" = "$NL" ]; then
            break
        fi

        case "$BYTE" in
            ' '|'x'|'X')
                if [ "$cursor" -eq 0 ]; then
                    if [ "$SELECTED_TOTAL" -eq "$TOTAL" ]; then
                        clear_selection
                    else
                        select_all_indices
                    fi
                else
                    toggle_index "$cursor"
                fi
                ;;
            'a'|'A')
                select_all_indices
                ;;
            'n'|'N')
                clear_selection
                ;;
            'j')
                if [ "$cursor" -lt "$TOTAL" ]; then
                    cursor=$((cursor + 1))
                fi
                ;;
            'k')
                if [ "$cursor" -gt 0 ]; then
                    cursor=$((cursor - 1))
                fi
                ;;
            'q'|'Q')
                cancelled=1
                break
                ;;
            "$ESC")
                read_byte
                if [ -z "$BYTE" ]; then
                    cancelled=1
                    break
                fi
                case "$BYTE" in
                    '['|'O')
                        read_byte
                        if [ -z "$BYTE" ]; then
                            continue
                        fi
                        case "$BYTE" in
                            'A')
                                if [ "$cursor" -gt 0 ]; then
                                    cursor=$((cursor - 1))
                                fi
                                ;;
                            'B')
                                if [ "$cursor" -lt "$TOTAL" ]; then
                                    cursor=$((cursor + 1))
                                fi
                                ;;
                            'H')
                                cursor=0
                                ;;
                            'F')
                                cursor=$TOTAL
                                ;;
                        esac
                        ;;
                esac
                ;;
        esac

        render_frame
    done

    restore_and_leave
    trap - EXIT HUP INT TERM

    if [ "$cancelled" -eq 1 ]; then
        printf 'Install cancelled.\n'
        exit 130
    fi

    printf 'Selected %s of %s commands.\n' "$SELECTED_TOTAL" "$TOTAL"
}

line_select() {
    printf 'Select commands to install:\n' >&2
    line_index=1
    while [ "$line_index" -le "$TOTAL" ]; do
        printf '  %2d) %s\n' "$line_index" "$(command_at "$line_index")" >&2
        line_index=$((line_index + 1))
    done
    if [ "$SELECTED_TOTAL" -gt 0 ]; then
        printf 'Numbers separated by spaces, or "all" or "none" [current]: ' >&2
    else
        printf 'Numbers separated by spaces, or "all" or "none" [all]: ' >&2
    fi

    line_answer=''
    IFS= read -r line_answer || true

    case "$line_answer" in
        '')
            if [ "$SELECTED_TOTAL" -eq 0 ]; then
                select_all_indices
            fi
            return
            ;;
        all|ALL|a|A)
            select_all_indices
            return
            ;;
        none|NONE|n|N)
            clear_selection
            return
            ;;
    esac

    SELECTED_INDICES=''
    SELECTED_TOTAL=0
    for line_token in $(printf '%s' "$line_answer" | tr ',' ' '); do
        case "$line_token" in
            ''|*[!0-9]*)
                printf 'Invalid selection: %s\n' "$line_answer" >&2
                exit 64
                ;;
        esac
        if [ "$line_token" -lt 1 ] || [ "$line_token" -gt "$TOTAL" ]; then
            printf 'Selection out of range: %s\n' "$line_token" >&2
            exit 64
        fi
        SELECTED_INDICES="$SELECTED_INDICES $line_token"
        SELECTED_TOTAL=$((SELECTED_TOTAL + 1))
    done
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
        --pick|-i)
            PICK=1
            ;;
        --list)
            SHOW_LIST=1
            ;;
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
            require_known_command "$1"
            REQUESTED="$REQUESTED $1"
            ;;
    esac
    shift
done

load_available

if [ "$SHOW_LIST" -eq 1 ]; then
    if [ -n "$AVAILABLE" ]; then
        printf '%s\n' "$AVAILABLE"
    fi
    exit 0
fi

if [ "$TOTAL" -eq 0 ]; then
    printf 'No command definitions found in %s\n' "$COMMANDS_DIR" >&2
    exit 1
fi

if [ "$PICK" -eq 1 ]; then
    preselect_requested
    if [ -t 0 ] && [ -t 1 ]; then
        tui_select
    else
        line_select
    fi
    collect_selected
else
    if [ -n "$REQUESTED" ]; then
        SELECTED=$REQUESTED
    else
        SELECTED=$AVAILABLE
    fi
fi

if [ -z "$SELECTED" ]; then
    printf 'No commands selected; nothing to install.\n'
    exit 0
fi

if [ -z "$TARGETS" ]; then
    set -- opencode
else
    set -- $TARGETS
fi

result=0
for target in "$@"; do
    if ! destination_dir=$(target_directory "$target"); then
        usage
        exit 64
    fi

    mkdir -p -- "$destination_dir"
    for selected_name in $SELECTED; do
        source_file="$COMMANDS_DIR/$selected_name.md"
        destination_file="$destination_dir/$selected_name.md"

        if [ -L "$destination_file" ]; then
            printf 'Refusing to replace symlink: %s\n' "$destination_file" >&2
            result=1
            continue
        fi

        if [ -e "$destination_file" ] && ! grep -Fq -- "$MARKER" "$destination_file"; then
            printf 'Refusing to replace unmanaged file: %s\n' "$destination_file" >&2
            result=1
            continue
        fi

        install -m 0644 "$source_file" "$destination_file"
        printf 'Installed %s command: %s\n' "$target" "$destination_file"
    done
done

exit "$result"
