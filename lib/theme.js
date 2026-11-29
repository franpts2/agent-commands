'use strict';

const useColor =
    Boolean(process.stdout.isTTY) && !process.env.NO_COLOR && process.env.TERM !== 'dumb';
const truecolor = /truecolor|24bit/i.test(process.env.COLORTERM || '');
const ansi256 = /256color/i.test(process.env.TERM || '');

// A softened version of the portfolio accent (#f25c2a): #d97757.
const accent = truecolor ? '38;2;217;119;87' : ansi256 ? '38;5;173' : '33';
const accentBg = truecolor ? '48;2;217;119;87' : ansi256 ? '48;5;173' : '43';

function paint(code, text) {
    return useColor ? `\x1b[${code}m${text}\x1b[0m` : text;
}

module.exports = { accent, accentBg, paint, useColor };
