#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pick } = require('../lib/picker');
const { version: VERSION } = require('../package.json');

const MARKER = 'agent-docs-commands:managed';
const AGENTS = ['opencode', 'claude', 'codex'];
const DEFAULT_AGENTS = ['opencode'];
const NAME_PATTERN = /^[a-z0-9-]+$/;

class UsageError extends Error {}

function printUsage(write = console.log) {
    write(`Usage:
  npx @franpts2/agent-commands@latest add [source] [options]
  npx @franpts2/agent-commands@latest list
  npx @franpts2/agent-commands@latest remove [options]

Install prompt commands for OpenCode, Claude Code, and Codex.

Commands:
  add      Install commands from this package or another repository
  list     List the bundled command names
  remove   Remove installed managed commands

Options:
  -a, --agent <names>      Agents to target: opencode, claude, codex
                           Comma-separated or repeatable. Default: opencode
  -c, --commands <names>   Comma-separated command names
      --all                Select every command without prompting
      --pick               Prompt even when command names are supplied
  -h, --help               Show this help
  -v, --version            Show the version

Examples:
  npx @franpts2/agent-commands@latest add
  npx @franpts2/agent-commands@latest add --agent claude --all
  npx @franpts2/agent-commands@latest add --commands read-docs,write-doc
  npx @franpts2/agent-commands@latest add franpts2/agent-docs-commands
  npx @franpts2/agent-commands@latest remove --agent opencode
`);
}

function splitList(value) {
    return value
        .split(/[\s,]+/)
        .map((item) => item.trim())
        .filter(Boolean);
}

function parseArgs(argv) {
    const result = {
        command: null,
        source: null,
        agents: [],
        commands: [],
        all: false,
        pick: false,
        help: false,
        version: false,
    };

    const args = [...argv];

    while (args.length > 0) {
        const arg = args.shift();

        if (arg === '-h' || arg === '--help') {
            result.help = true;
            continue;
        }
        if (arg === '-v' || arg === '--version') {
            result.version = true;
            continue;
        }
        if (arg === '--all') {
            result.all = true;
            continue;
        }
        if (arg === '--pick') {
            result.pick = true;
            continue;
        }
        if (arg === '--agent' || arg === '-a') {
            if (args.length === 0) {
                throw new UsageError('Missing value for --agent');
            }
            result.agents.push(...splitList(args.shift()));
            continue;
        }
        if (arg.startsWith('--agent=')) {
            result.agents.push(...splitList(arg.slice('--agent='.length)));
            continue;
        }
        if (arg === '--commands' || arg === '-c') {
            if (args.length === 0) {
                throw new UsageError('Missing value for --commands');
            }
            result.commands.push(...splitList(args.shift()));
            continue;
        }
        if (arg.startsWith('--commands=')) {
            result.commands.push(...splitList(arg.slice('--commands='.length)));
            continue;
        }
        if (arg === '--') {
            for (const rest of args.splice(0)) {
                if (!result.command) {
                    result.command = rest;
                } else if (result.command === 'add' && !result.source) {
                    result.source = rest;
                } else {
                    throw new UsageError(`Unexpected argument: ${rest}`);
                }
            }
            break;
        }
        if (arg.startsWith('-')) {
            throw new UsageError(`Unknown option: ${arg}`);
        }
        if (!result.command) {
            result.command = arg;
            continue;
        }
        if (result.command === 'add' && !result.source) {
            result.source = arg;
            continue;
        }
        throw new UsageError(`Unexpected argument: ${arg}`);
    }

    if (!result.command && !result.help && !result.version) {
        result.command = 'help';
    }

    return result;
}

function commandDir(agent, env = process.env) {
    const home = env.HOME || os.homedir();
    const config = env.XDG_CONFIG_HOME || path.join(home, '.config');

    switch (agent) {
        case 'opencode':
            return path.join(config, 'opencode', 'commands');
        case 'claude':
            return path.join(home, '.claude', 'commands');
        case 'codex':
            return path.join(home, '.codex', 'prompts');
        default:
            throw new Error(`Unknown agent: ${agent}`);
    }
}

function bundledSource() {
    return path.join(__dirname, '..', 'commands');
}

function listCommands(sourceDir) {
    if (!fs.existsSync(sourceDir) || !fs.statSync(sourceDir).isDirectory()) {
        throw new Error(`Command directory not found: ${sourceDir}`);
    }

    return fs
        .readdirSync(sourceDir, { withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
        .map((entry) => entry.name.slice(0, -3))
        .filter((name) => NAME_PATTERN.test(name))
        .sort();
}

function lstatOrNull(file) {
    try {
        return fs.lstatSync(file);
    } catch (error) {
        if (error.code === 'ENOENT') {
            return null;
        }
        throw error;
    }
}

function isManaged(file) {
    try {
        return fs.readFileSync(file, 'utf8').includes(MARKER);
    } catch {
        return false;
    }
}

function installCommands({ sourceDir, names, agents, env = process.env, log = console.log, error = console.error }) {
    let installed = 0;
    let refused = 0;

    for (const agent of agents) {
        const dir = commandDir(agent, env);
        fs.mkdirSync(dir, { recursive: true });

        for (const name of names) {
            const source = path.join(sourceDir, `${name}.md`);
            const destination = path.join(dir, `${name}.md`);
            const stat = lstatOrNull(destination);

            if (!fs.existsSync(source)) {
                throw new Error(`Missing command file: ${source}`);
            }
            if (stat && stat.isSymbolicLink()) {
                error(`Refusing to replace symlink: ${destination}`);
                refused += 1;
                continue;
            }
            if (stat && !isManaged(destination)) {
                error(`Refusing to replace unmanaged file: ${destination}`);
                refused += 1;
                continue;
            }

            fs.copyFileSync(source, destination);
            fs.chmodSync(destination, 0o644);
            log(`Installed ${agent} command: ${destination}`);
            installed += 1;
        }
    }

    return { installed, refused };
}

function removeCommands({ names, agents, env = process.env, log = console.log }) {
    let removed = 0;

    for (const agent of agents) {
        const dir = commandDir(agent, env);

        for (const name of names) {
            const file = path.join(dir, `${name}.md`);
            const stat = lstatOrNull(file);

            if (!stat || stat.isSymbolicLink() || !stat.isFile() || !isManaged(file)) {
                continue;
            }

            fs.unlinkSync(file);
            log(`Removed ${agent} command: ${file}`);
            removed += 1;
        }
    }

    return removed;
}

function installedCommands(agents, env = process.env) {
    const names = new Set();

    for (const agent of agents) {
        const dir = commandDir(agent, env);
        if (!fs.existsSync(dir)) {
            continue;
        }

        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (!entry.isFile() || !entry.name.endsWith('.md')) {
                continue;
            }
            const file = path.join(dir, entry.name);
            if (isManaged(file)) {
                names.add(entry.name.slice(0, -3));
            }
        }
    }

    return [...names].sort();
}

function resolveSource(source, tempDirs) {
    if (!source) {
        return bundledSource();
    }

    const local = path.resolve(source);
    if (fs.existsSync(local) && fs.statSync(local).isDirectory()) {
        const nested = path.join(local, 'commands');
        if (fs.existsSync(nested) && fs.statSync(nested).isDirectory()) {
            return nested;
        }
        return local;
    }

    let url;
    if (/^[\w.-]+\/[\w.-]+$/.test(source)) {
        url = `https://github.com/${source}.git`;
    } else if (/^(https?:\/\/|git@)/.test(source)) {
        url = source;
    } else {
        throw new Error(`Cannot resolve source: ${source}`);
    }

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-commands-'));
    tempDirs.push(dir);

    const result = spawnSync('git', ['clone', '--depth', '1', url, dir], { stdio: 'inherit' });
    if (result.error) {
        throw new Error(`Could not run git: ${result.error.message}`);
    }
    if (result.status !== 0) {
        throw new Error(`git clone failed: ${url}`);
    }

    const commandsDir = path.join(dir, 'commands');
    if (!fs.existsSync(commandsDir)) {
        throw new Error(`No commands/ directory in ${source}`);
    }

    return commandsDir;
}

function cleanupTempDirs(tempDirs) {
    for (const dir of tempDirs) {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

function isInteractive() {
    return Boolean(process.stdin.isTTY && process.stdout.isTTY);
}

function resolveAgents(requested) {
    const agents = requested.length > 0 ? [...new Set(requested)] : [...DEFAULT_AGENTS];

    for (const agent of agents) {
        if (!AGENTS.includes(agent)) {
            throw new UsageError(`Unknown agent: ${agent}`);
        }
    }

    return agents;
}

function validateCommandNames(names) {
    for (const name of names) {
        if (!NAME_PATTERN.test(name)) {
            throw new UsageError(`Invalid command name: ${name}`);
        }
    }
}

async function runAdd(args) {
    const agents = resolveAgents(args.agents);
    const tempDirs = [];

    try {
        const sourceDir = resolveSource(args.source, tempDirs);
        const available = listCommands(sourceDir);

        if (available.length === 0) {
            throw new Error(`No commands found in ${sourceDir}`);
        }

        let names;
        if (args.commands.length > 0) {
            validateCommandNames(args.commands);
            const unknown = args.commands.filter((name) => !available.includes(name));
            if (unknown.length > 0) {
                throw new UsageError(`Unknown command: ${[...new Set(unknown)].join(', ')}`);
            }
            if (args.pick) {
                names = await pick(available, args.commands, 'Select commands to install');
            } else {
                names = [...new Set(args.commands)];
            }
        } else if (args.all) {
            names = available;
        } else if (isInteractive()) {
            names = await pick(available);
        } else {
            throw new UsageError('Pass --all or --commands when not running in a terminal.');
        }

        if (names.length === 0) {
            console.log('No commands selected; nothing to install.');
            return 0;
        }

        const { refused } = installCommands({ sourceDir, names, agents });
        return refused > 0 ? 1 : 0;
    } finally {
        cleanupTempDirs(tempDirs);
    }
}

async function runRemove(args) {
    const agents = resolveAgents(args.agents);
    const installed = installedCommands(agents);

    let names;
    if (args.commands.length > 0) {
        validateCommandNames(args.commands);
        if (args.pick) {
            names = await pick(installed, args.commands, 'Select commands to remove', false);
        } else {
            names = [...new Set(args.commands)];
        }
    } else if (args.all) {
        names = installed;
    } else if (isInteractive()) {
        if (installed.length === 0) {
            console.log('No managed commands are installed.');
            return 0;
        }
        names = await pick(installed, [], 'Select commands to remove', false);
    } else {
        throw new UsageError('Pass --all or --commands when not running in a terminal.');
    }

    if (names.length === 0) {
        console.log('No commands selected; nothing to remove.');
        return 0;
    }

    removeCommands({ names, agents });
    return 0;
}

function runList() {
    for (const name of listCommands(bundledSource())) {
        console.log(name);
    }
    return 0;
}

async function main(argv = process.argv.slice(2)) {
    const args = parseArgs(argv);

    if (args.version) {
        console.log(VERSION);
        return 0;
    }
    if (args.help || args.command === 'help') {
        printUsage();
        return 0;
    }
    if (args.all && args.pick) {
        throw new UsageError('--all and --pick cannot be combined.');
    }
    if (args.all && args.commands.length > 0) {
        throw new UsageError('--all and --commands cannot be combined.');
    }

    switch (args.command) {
        case 'add':
            return runAdd(args);
        case 'list':
            return runList(args);
        case 'remove':
            return runRemove(args);
        default:
            throw new UsageError(`Unknown command: ${args.command}`);
    }
}

if (require.main === module) {
    main()
        .then((code) => {
            process.exitCode = code;
        })
        .catch((error) => {
            if (error.exitCode) {
                if (error.message) {
                    console.error(error.message);
                }
                process.exitCode = error.exitCode;
                return;
            }
            if (error instanceof UsageError) {
                console.error(error.message);
                console.error('');
                printUsage(console.error);
                process.exitCode = 64;
                return;
            }
            console.error(error.message);
            process.exitCode = 1;
        });
}

module.exports = {
    AGENTS,
    MARKER,
    UsageError,
    bundledSource,
    cleanupTempDirs,
    commandDir,
    installCommands,
    installedCommands,
    isManaged,
    listCommands,
    main,
    parseArgs,
    removeCommands,
    resolveSource,
};
