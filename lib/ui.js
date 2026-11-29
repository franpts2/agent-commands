'use strict';

const { accent, paint } = require('./theme');

const useUnicode = process.env.AGENT_COMMANDS_ASCII !== '1';

const SYMBOLS = useUnicode
    ? { done: '◇', active: '◆', fail: '▲' }
    : { done: 'o', active: '*', fail: 'x' };

function step(message) {
    console.log(`${paint('32', SYMBOLS.done)} ${message}`);
}

function active(message) {
    console.log(`${paint(`1;${accent}`, SYMBOLS.active)} ${message}`);
}

function failure(message) {
    console.log(`${paint('31', SYMBOLS.fail)} ${message}`);
}

function detail(message) {
    console.log(paint('2', `  ${message}`));
}

function info(message) {
    console.log(`${paint(accent, '→')} ${message}`);
}

module.exports = { active, detail, failure, info, paint, step };
