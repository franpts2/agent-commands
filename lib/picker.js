'use strict';

const readline = require('node:readline');
const { accent, accentBg, paint } = require('./theme');

const CLEAR = '\x1b[2J\x1b[H';
const ALT_ON = '\x1b[?1049h';
const ALT_OFF = '\x1b[?1049l';

const SEPARATOR = '─'.repeat(52);
const DOCUMENTATION = new Set(['link-docs', 'read-docs', 'write-doc']);

class CancelledError extends Error {
    constructor() {
        super('Cancelled.');
        this.exitCode = 130;
    }
}

function wrapText(text, width) {
    const words = String(text).split(/\s+/).filter(Boolean);
    const lines = [];
    let line = '';

    for (const word of words) {
        if (!line) {
            line = word;
        } else if (line.length + 1 + word.length <= width) {
            line += ` ${word}`;
        } else {
            lines.push(line);
            line = word;
        }
    }

    if (line) {
        lines.push(line);
    }

    return lines;
}

function markText(mark) {
    return mark === 'x' ? paint('32', '[x]') : paint('2', '[ ]');
}

function pick(items, preselected = [], label = 'Select commands to install', showGroupHint = true) {
    return new Promise((resolve, reject) => {
        const { stdin, stdout } = process;
        if (!stdin.isTTY || !stdout.isTTY) {
            reject(new Error('The interactive picker requires a terminal. Pass --all or --commands.'));
            return;
        }

        const known = new Set(items.map((item) => item.name));
        const selected = new Set(preselected.filter((name) => known.has(name)));
        let cursor = 0;
        let settled = false;

        const render = () => {
            const total = items.length;
            const count = selected.size;
            const width = Math.max(40, (stdout.columns || 80) - 2);
            const lines = [];

            lines.push(paint(`1;${accent}`, 'Agent Commands'));
            lines.push(
                `${paint('2', label)}                    ${paint('1;32', `${count}/${total}`)}`
            );
            lines.push(
                paint('2', '↑/↓ or j/k move · space toggle · a all · n none · enter confirm · q cancel')
            );
            lines.push(paint(`2;${accent}`, SEPARATOR));

            const allMark = total > 0 && count === total ? 'x' : ' ';
            const allLabel = `Select all (${count}/${total})`;
            if (cursor === 0) {
                lines.push(paint(`1;30;${accentBg}`, `> [${allMark}] ${allLabel}`));
            } else {
                lines.push(`  ${markText(allMark)} ${allLabel}`);
            }

            items.forEach((item, index) => {
                const mark = selected.has(item.name) ? 'x' : ' ';
                if (cursor === index + 1) {
                    lines.push(paint(`1;30;${accentBg}`, `> [${mark}] ${item.name}`));
                } else {
                    lines.push(`  ${markText(mark)} ${item.name}`);
                }
            });

            lines.push(paint(`2;${accent}`, SEPARATOR));
            lines.push('');
            lines.push(paint(`1;${accent}`, 'Description'));

            const hovered = cursor > 0 ? items[cursor - 1] : null;
            const description = hovered
                ? hovered.description || 'No description.'
                : 'Install every available command.';
            for (const line of wrapText(description, width)) {
                lines.push(line);
            }

            if (showGroupHint && hovered && DOCUMENTATION.has(hovered.name)) {
                lines.push(
                    paint(accent, 'Part of the documentation set: link-docs, read-docs, write-doc.')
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
            reject(new CancelledError());
        };

        const finish = () => {
            cleanup();
            resolve(items.filter((item) => selected.has(item.name)).map((item) => item.name));
        };

        const toggleAll = () => {
            if (items.length > 0 && selected.size === items.length) {
                selected.clear();
            } else {
                items.forEach((item) => selected.add(item.name));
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
                    } else if (selected.has(items[cursor - 1].name)) {
                        selected.delete(items[cursor - 1].name);
                    } else {
                        selected.add(items[cursor - 1].name);
                    }
                    break;
                case 'a':
                    items.forEach((item) => selected.add(item.name));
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

module.exports = { CancelledError, DOCUMENTATION, pick, wrapText };
