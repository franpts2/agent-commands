'use strict';

const readline = require('node:readline');

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';
const REV = '\x1b[7m';
const CLEAR = '\x1b[2J\x1b[H';
const ALT_ON = '\x1b[?1049h';
const ALT_OFF = '\x1b[?1049l';

const DOCUMENTATION = new Set(['link-docs', 'read-docs', 'write-doc']);

function pick(items, preselected = [], label = 'Select commands to install', showGroupHint = true) {
    return new Promise((resolve, reject) => {
        const { stdin, stdout } = process;
        if (!stdin.isTTY || !stdout.isTTY) {
            reject(new Error('The interactive picker requires a terminal. Pass --all or --commands.'));
            return;
        }

        const selected = new Set(preselected.filter((name) => items.includes(name)));
        let cursor = 0;
        let settled = false;

        const render = () => {
            const total = items.length;
            const count = selected.size;
            const lines = [];

            lines.push(`${BOLD}Agent Commands${RESET}`);
            lines.push(
                `${DIM}${label}${RESET}                    ${BOLD}${count}/${total}${RESET}`
            );
            lines.push(
                `${DIM}↑/↓ or j/k move · space toggle · a all · n none · enter confirm · q cancel${RESET}`
            );
            lines.push(`${DIM}────────────────────────────────────────────────────${RESET}`);

            const allMark = total > 0 && count === total ? 'x' : ' ';
            const allLabel = `Select all (${count}/${total})`;
            if (cursor === 0) {
                lines.push(`${REV}> [${allMark}] ${allLabel}${RESET}`);
            } else {
                lines.push(`  [${allMark}] ${allLabel}`);
            }

            items.forEach((name, index) => {
                const mark = selected.has(name) ? 'x' : ' ';
                if (cursor === index + 1) {
                    lines.push(`${REV}> [${mark}] ${name}${RESET}`);
                } else {
                    lines.push(`  [${mark}] ${name}`);
                }
            });

            lines.push(`${DIM}────────────────────────────────────────────────────${RESET}`);

            if (showGroupHint && cursor > 0 && DOCUMENTATION.has(items[cursor - 1])) {
                lines.push('');
                lines.push(
                    `${DIM}Tip: link-docs, read-docs, and write-doc work together as the documentation set.${RESET}`
                );
            }

            stdout.write(CLEAR + lines.join('\n') + '\n');
        };

        const onExit = () => {
            try {
                stdin.setRawMode(false);
            } catch {
                // The terminal may already be gone.
            }
            stdout.write(ALT_OFF);
        };

        const cleanup = () => {
            if (settled) {
                return;
            }
            settled = true;
            stdin.removeListener('keypress', onKeypress);
            process.removeListener('SIGINT', onInterrupt);
            process.removeListener('exit', onExit);
            try {
                stdin.setRawMode(false);
            } catch {
                // Ignore a terminal that already closed.
            }
            stdin.pause();
            stdout.write(ALT_OFF);
        };

        const cancel = () => {
            cleanup();
            const error = new Error('Cancelled.');
            error.exitCode = 130;
            reject(error);
        };

        const finish = () => {
            cleanup();
            resolve(items.filter((name) => selected.has(name)));
        };

        const toggleAll = () => {
            if (items.length > 0 && selected.size === items.length) {
                selected.clear();
            } else {
                items.forEach((name) => selected.add(name));
            }
        };

        const move = (delta) => {
            cursor = Math.max(0, Math.min(items.length, cursor + delta));
        };

        const onInterrupt = () => cancel();

        const onKeypress = (str, key) => {
            if (!key) {
                return;
            }
            if (key.ctrl && key.name === 'c') {
                cancel();
                return;
            }

            switch (key.name) {
                case 'up':
                case 'k':
                    move(-1);
                    break;
                case 'down':
                case 'j':
                    move(1);
                    break;
                case 'home':
                    cursor = 0;
                    break;
                case 'end':
                    cursor = items.length;
                    break;
                case 'space':
                case 'x':
                    if (cursor === 0) {
                        toggleAll();
                    } else if (selected.has(items[cursor - 1])) {
                        selected.delete(items[cursor - 1]);
                    } else {
                        selected.add(items[cursor - 1]);
                    }
                    break;
                case 'a':
                    items.forEach((name) => selected.add(name));
                    break;
                case 'n':
                    selected.clear();
                    break;
                case 'return':
                case 'enter':
                    finish();
                    return;
                case 'q':
                case 'escape':
                    cancel();
                    return;
                default:
                    break;
            }

            render();
        };

        stdin.setRawMode(true);
        stdin.resume();
        readline.emitKeypressEvents(stdin);
        stdin.on('keypress', onKeypress);
        process.on('SIGINT', onInterrupt);
        process.on('exit', onExit);
        stdout.write(ALT_ON);
        render();
    });
}

module.exports = { pick, DOCUMENTATION };
