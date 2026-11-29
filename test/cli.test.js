'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
    MARKER,
    parseArgs,
    commandDir,
    listCommands,
    installCommands,
    removeCommands,
    installedCommands,
} = require('../bin/agent-commands');

const tempDirs = [];

process.on('exit', () => {
    for (const dir of tempDirs) {
        try {
            fs.rmSync(dir, { recursive: true, force: true });
        } catch {
            // Best effort cleanup.
        }
    }
});

function tempDir(prefix) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tempDirs.push(dir);
    return dir;
}

function writeCommand(dir, name) {
    fs.writeFileSync(path.join(dir, `${name}.md`), `<!-- ${MARKER} -->\n# ${name}\n`);
}

function quietEnv(home) {
    return { HOME: home, XDG_CONFIG_HOME: path.join(home, 'config') };
}

test('listCommands returns sorted Markdown command names', () => {
    const dir = tempDir('agent-commands-list-');
    writeCommand(dir, 'write-doc');
    writeCommand(dir, 'read-docs');
    fs.writeFileSync(path.join(dir, 'ignore.txt'), 'not a command');

    assert.deepEqual(listCommands(dir), ['read-docs', 'write-doc']);
});

test('parseArgs reads add options', () => {
    const args = parseArgs([
        'add',
        '--agent',
        'claude,codex',
        '--commands',
        'read-docs,write-doc',
    ]);

    assert.equal(args.command, 'add');
    assert.deepEqual(args.agents, ['claude', 'codex']);
    assert.deepEqual(args.commands, ['read-docs', 'write-doc']);
    assert.equal(args.source, null);
});

test('parseArgs reads a source and the picker flag', () => {
    const args = parseArgs(['add', 'franpts2/agent-docs-commands', '--pick']);

    assert.equal(args.source, 'franpts2/agent-docs-commands');
    assert.equal(args.pick, true);
});

test('parseArgs defaults to help', () => {
    assert.equal(parseArgs([]).command, 'help');
});

test('parseArgs rejects unknown options', () => {
    assert.throws(() => parseArgs(['add', '--wat']), /Unknown option/);
});

test('installCommands writes only the selected commands', () => {
    const source = tempDir('agent-commands-source-');
    writeCommand(source, 'read-docs');
    writeCommand(source, 'write-doc');
    const home = tempDir('agent-commands-home-');
    const env = quietEnv(home);

    const result = installCommands({
        sourceDir: source,
        names: ['read-docs'],
        agents: ['opencode'],
        env,
        log: () => {},
    });

    assert.equal(result.installed, 1);
    assert.equal(result.refused, 0);
    assert.ok(fs.existsSync(path.join(commandDir('opencode', env), 'read-docs.md')));
    assert.ok(!fs.existsSync(path.join(commandDir('opencode', env), 'write-doc.md')));
});

test('installCommands refuses to replace an unmanaged file', () => {
    const source = tempDir('agent-commands-source-');
    writeCommand(source, 'read-docs');
    const home = tempDir('agent-commands-home-');
    const env = quietEnv(home);
    const dir = commandDir('opencode', env);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'read-docs.md'), 'user-owned\n');

    const errors = [];
    const result = installCommands({
        sourceDir: source,
        names: ['read-docs'],
        agents: ['opencode'],
        env,
        log: () => {},
        error: (message) => errors.push(message),
    });

    assert.equal(result.refused, 1);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /unmanaged file/);
    assert.equal(fs.readFileSync(path.join(dir, 'read-docs.md'), 'utf8'), 'user-owned\n');
});

test('installCommands targets multiple agents', () => {
    const source = tempDir('agent-commands-source-');
    writeCommand(source, 'make-commits');
    const home = tempDir('agent-commands-home-');
    const env = quietEnv(home);

    installCommands({
        sourceDir: source,
        names: ['make-commits'],
        agents: ['opencode', 'claude', 'codex'],
        env,
        log: () => {},
    });

    assert.ok(fs.existsSync(path.join(commandDir('opencode', env), 'make-commits.md')));
    assert.ok(fs.existsSync(path.join(commandDir('claude', env), 'make-commits.md')));
    assert.ok(fs.existsSync(path.join(commandDir('codex', env), 'make-commits.md')));
});

test('removeCommands removes managed files only', () => {
    const source = tempDir('agent-commands-source-');
    writeCommand(source, 'read-docs');
    writeCommand(source, 'write-doc');
    const home = tempDir('agent-commands-home-');
    const env = quietEnv(home);
    const dir = commandDir('opencode', env);

    installCommands({
        sourceDir: source,
        names: ['read-docs', 'write-doc'],
        agents: ['opencode'],
        env,
        log: () => {},
    });

    fs.writeFileSync(path.join(dir, 'write-doc.md'), 'user-owned\n');

    const removed = removeCommands({
        names: ['read-docs', 'write-doc'],
        agents: ['opencode'],
        env,
        log: () => {},
    });

    assert.equal(removed, 1);
    assert.ok(!fs.existsSync(path.join(dir, 'read-docs.md')));
    assert.ok(fs.existsSync(path.join(dir, 'write-doc.md')));
});

test('installedCommands lists managed commands across agents', () => {
    const source = tempDir('agent-commands-source-');
    writeCommand(source, 'read-docs');
    writeCommand(source, 'make-commits');
    const home = tempDir('agent-commands-home-');
    const env = quietEnv(home);

    installCommands({
        sourceDir: source,
        names: ['read-docs'],
        agents: ['opencode'],
        env,
        log: () => {},
    });
    installCommands({
        sourceDir: source,
        names: ['make-commits'],
        agents: ['claude'],
        env,
        log: () => {},
    });

    assert.deepEqual(installedCommands(['opencode', 'claude'], env), [
        'make-commits',
        'read-docs',
    ]);
});
