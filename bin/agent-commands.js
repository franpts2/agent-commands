#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pick, CancelledError } = require('../lib/picker');
const { active, detail, failure, info, step } = require('../lib/ui');
const { version: VERSION, name: PACKAGE_NAME } = require('../package.json');

const MARKER = 'agent-docs-commands:managed';
const AGENTS = ['opencode', 'claude', 'codex'];
const DEFAULT_AGENTS = ['opencode'];
const NAME_PATTERN = /^[a-z0-9-]+$/;

class UsageError extends Error {}

function printUsage(write = console.log) {
    write(`Usage:
  npx ${PACKAGE_NAME}@latest add [source] [options]
  npx ${PACKAGE_NAME}@latest list
  npx ${PACKAGE_NAME}@latest remove [options]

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
  npx ${PACKAGE_NAME}@latest add
  npx ${PACKAGE_NAME}@latest add --agent claude --all
  npx ${PACKAGE_NAME}@latest add --commands read-docs,write-doc
  npx ${PACKAGE_NAME}@latest add franpts2/agent-docs-commands
  npx ${PACKAGE_NAME}@latest remove --agent opencode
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

function readDescription(file) {
    let text;
    try {
        text = fs.readFileSync(file, 'utf8');
    } catch {
        return '';
    }

    const frontMatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
    if (!frontMatter) {
        return '';
    }

    for (const line of frontMatter[1].split(/\r?\n/)) {
        if (/^description\s*:/.test(line)) {
            return line
                .replace(/^description\s*:/, '')
                .trim()
                .replace(/^["']|["']$/g, '');
        }
    }

    return '';
}

function commandCatalog(sourceDir) {
    return listCommands(sourceDir).map((name) => ({
        name,
        description: readDescription(path.join(sourceDir, `${name}.md`)),
    }));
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

function installCommands({ sourceDir, names, agents, env = process.env, error = console.error }) {
    let installed = 0;
    let refused = 0;
    const byAgent = {};

    for (const agent of agents) {
        const dir = commandDir(agent, env);
        fs.mkdirSync(dir, { recursive: true });
        let agentInstalled = 0;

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
            agentInstalled += 1;
            installed += 1;
        }

        byAgent[agent] = agentInstalled;
    }

    return { installed, refused, byAgent };
}

function removeCommands({ names, agents, env = process.env }) {
    let removed = 0;
    const byAgent = {};

    for (const agent of agents) {
        const dir = commandDir(agent, env);
        let agentRemoved = 0;

        for (const name of names) {
            const file = path.join(dir, `${name}.md`);
            const stat = lstatOrNull(file);

            if (!stat || stat.isSymbolicLink() || !stat.isFile() || !isManaged(file)) {
                continue;
            }

            fs.unlinkSync(file);
            agentRemoved += 1;
            removed += 1;
        }

        byAgent[agent] = agentRemoved;
    }

    return { removed, byAgent };
}

function installedCatalog(agents, env = process.env) {
    const files = new Map();

    for (const agent of agents) {
        const dir = commandDir(agent, env);
        if (!fs.existsSync(dir)) {
            continue;
        }

        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (!entry.isFile() || !entry.name.endsWith('.md')) {
                continue;
            }
            const name = entry.name.slice(0, -3);
            const file = path.join(dir, entry.name);
            if (!files.has(name) && isManaged(file)) {
                files.set(name, file);
            }
        }
    }

    return [...files.entries()]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([name, file]) => ({ name, description: readDescription(file) }));
}

function installedCommands(agents, env = process.env) {
    return installedCatalog(agents, env).map((item) => item.name);
}

function sourceLabel(source) {
    if (!source) {
        return `bundled ${PACKAGE_NAME}`;
    }
    const local = path.resolve(source);
    if (fs.existsSync(local)) {
        return local;
    }
    if (/^[\w.-]+\/[\w.-]+$/.test(source)) {
        return `https://github.com/${source}.git`;
    }
    return source;
}

function resolveSource(source, tempDirs) {
    if (!source) {
        return { dir: bundledSource(), cloned: false };
    }

    const local = path.resolve(source);
    if (fs.existsSync(local) && fs.statSync(local).isDirectory()) {
        const nested = path.join(local, 'commands');
        const dir = fs.existsSync(nested) && fs.statSync(nested).isDirectory() ? nested : local;
        return { dir, cloned: false };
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

    const result = spawnSync('git', ['clone', '--depth', '1', url, dir], { encoding: 'utf8' });
    if (result.error) {
        throw new Error(`Could not run git: ${result.error.message}`);
    }
    if (result.status !== 0) {
        const detail = (result.stderr || '').trim();
        throw new Error(detail ? `git clone failed: ${detail}` : `git clone failed: ${url}`);
    }

    const commandsDir = path.join(dir, 'commands');
    if (!fs.existsSync(commandsDir)) {
        throw new Error(`No commands/ directory in ${source}`);
    }

    return { dir: commandsDir, cloned: true };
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

function plural(count, singular, pluralForm) {
    return count === 1 ? singular : pluralForm;
}

function printReloadHint(agents, verb) {
    if (agents.includes('opencode')) {
        info('OpenCode reloads commands automatically.');
    }

    const others = agents.filter((agent) => agent !== 'opencode');
    if (others.length > 0) {
        info(`Restart ${others.join(', ')} to ${verb} commands.`);
    }
}

async function runAdd(args) {
    const agents = resolveAgents(args.agents);
    const tempDirs = [];

    try {
        step(`Source: ${sourceLabel(args.source)}`);
        const source = resolveSource(args.source, tempDirs);
        if (source.cloned) {
            step('Repository cloned');
        }

        const catalog = commandCatalog(source.dir);
        const available = catalog.map((item) => item.name);
        if (available.length === 0) {
            throw new Error(`No commands found in ${source.dir}`);
        }
        step(`Found ${available.length} ${plural(available.length, 'command', 'commands')}`);

        const choose = async (preselected) => {
            active('Select commands to install');
            try {
                return await pick(catalog, preselected, 'Select commands to install');
            } catch (error) {
                if (error instanceof CancelledError) {
                    failure('Installation cancelled.');
                    return null;
                }
                throw error;
            }
        };

        let names;
        if (args.commands.length > 0) {
            validateCommandNames(args.commands);
            const unknown = args.commands.filter((name) => !available.includes(name));
            if (unknown.length > 0) {
                throw new UsageError(`Unknown command: ${[...new Set(unknown)].join(', ')}`);
            }
            if (args.pick) {
                names = await choose(args.commands);
                if (names === null) {
                    return 130;
                }
            } else {
                names = [...new Set(args.commands)];
            }
        } else if (args.all) {
            names = available;
        } else if (isInteractive()) {
            names = await choose([]);
            if (names === null) {
                return 130;
            }
        } else {
            throw new UsageError('Pass --all or --commands when not running in a terminal.');
        }

        if (names.length === 0) {
            failure('No commands selected; nothing to install.');
            return 0;
        }

        step(`Selected ${names.length} of ${available.length} commands`);

        const result = installCommands({ sourceDir: source.dir, names, agents });
        for (const agent of agents) {
            const count = result.byAgent[agent] || 0;
            if (count > 0) {
                step(`Installed ${count} ${plural(count, 'command', 'commands')} for ${agent}`);
                detail(commandDir(agent));
            }
        }
        if (result.refused > 0) {
            failure(
                `${result.refused} ${plural(result.refused, 'file was', 'files were')} left unchanged.`
            );
            return 1;
        }
        if (result.installed > 0) {
            printReloadHint(agents, 'reload');
        }

        return 0;
    } finally {
        cleanupTempDirs(tempDirs);
    }
}

async function runRemove(args) {
    const agents = resolveAgents(args.agents);
    const catalog = installedCatalog(agents);
    const installed = catalog.map((item) => item.name);
    step(`Found ${installed.length} installed ${plural(installed.length, 'command', 'commands')}`);

    const choose = async (preselected) => {
        active('Select commands to remove');
        try {
            return await pick(catalog, preselected, 'Select commands to remove', false);
        } catch (error) {
            if (error instanceof CancelledError) {
                failure('Removal cancelled.');
                return null;
            }
            throw error;
        }
    };

    let names;
    if (args.commands.length > 0) {
        validateCommandNames(args.commands);
        if (args.pick) {
            names = await choose(args.commands);
            if (names === null) {
                return 130;
            }
        } else {
            names = [...new Set(args.commands)];
        }
    } else if (args.all) {
        names = installed;
    } else if (isInteractive()) {
        if (installed.length === 0) {
            step('No managed commands are installed.');
            return 0;
        }
        names = await choose([]);
        if (names === null) {
            return 130;
        }
    } else {
        throw new UsageError('Pass --all or --commands when not running in a terminal.');
    }

    if (names.length === 0) {
        failure('No commands selected; nothing to remove.');
        return 0;
    }

    const result = removeCommands({ names, agents });
    for (const agent of agents) {
        const count = result.byAgent[agent] || 0;
        if (count > 0) {
            step(`Removed ${count} ${plural(count, 'command', 'commands')} for ${agent}`);
            detail(commandDir(agent));
        }
    }
    if (result.removed > 0) {
        printReloadHint(agents, 'drop the removed');
    }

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
    commandCatalog,
    commandDir,
    installCommands,
    installedCatalog,
    installedCommands,
    isManaged,
    listCommands,
    main,
    parseArgs,
    readDescription,
    removeCommands,
    resolveSource,
    sourceLabel,
};
