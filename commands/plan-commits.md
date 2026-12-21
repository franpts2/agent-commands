---
description: Plan and implement an issue or task as a series of small conventional commits, one step at a time.
---

<!-- agent-docs-commands:managed -->

Break an issue or task into a commit-by-commit implementation plan, then build
it one commit at a time on user request. The agent never commits; the user
commits each step manually off-chat.

The raw command arguments are:

<arguments>
$ARGUMENTS
</arguments>

Recognized modes:

- `/plan-commits <task or issue description>`: analyze the task and produce a
  step-by-step plan. Each step maps to one minimal conventional commit that
  still delivers one coherent, meaningful change. Do not implement yet.
- `/plan-commits start`: implement the first planned commit.
- `/plan-commits next`: implement the next planned commit.
- `/plan-commits status`: show the current plan, the last completed step, and
  the next pending step. End with a one-line pointer to `/plan-commits show`
  for the full numbered list.
- `/plan-commits show`: re-display the full plan as a compact numbered list,
  one line per commit: the conventional commit message and a short one-sentence
  goal. Omit files, areas, and check commands.

Follow these rules:

1. Maintain the plan and the current step in your working memory across turns.
   If the user invokes `start`, `next`, `status`, or `show` and you cannot
   locate a plan in the recent conversation, ask them to run
   `/plan-commits <task>` first. If all steps are already done and the user asks
   for `start` or `next`, report that and stop.

2. When creating the plan, first understand the repository: read `AGENTS.md`,
   `README.md`, contribution guidance, recent commit history (`git log --oneline
   -30`), and any files relevant to the task. Then produce a numbered list of
   commits. For each commit state:
   - the conventional commit message, in the form `<type>(<scope>): <subject>`
     or `<type>: <subject>`;
   - the goal of the commit in one sentence;
   - the files or areas expected to change;
   - any tests, lint, or type checks that should pass before moving on.
   Make each commit the smallest change that is still meaningful on its own:
   it does one logical thing, can be reviewed and reverted in isolation, and
   does not bundle unrelated edits, refactors, docs, or formatting. Split a
   step whenever it mixes concerns, spans unrelated areas, or needs a large
   diff to explain. Prefer several tiny coherent commits over one broad commit,
   but do not split so far that a commit cannot stand alone or leaves the
   project broken. Order commits so each builds on the previous one and the
   project stays in a working state after each commit. Do not implement
   anything while producing the plan. When the user later runs
   `show`, render the same plan in compact form: a numbered list with one line
   per commit and no files or checks.

3. When implementing a step (`start` or `next`):
   - Make only the changes defined for that commit. Keep the diff limited to
     its single logical change; leave anything for a later step out.
   - Do not run Git commands: do not stage, commit, amend, rebase, merge, push,
     branch, or change remote state. The user will commit manually.
   - Run the project's relevant checks for the changed code (for example
     `npm run lint`, `npm run typecheck`, and any targeted tests). Adapt to the
     project's actual tooling. If a check fails, fix the problem within the
     current step and re-run.
   - At the end, give a concise overview of what changed, why, and how. Include
     the exact conventional commit message the user should use when committing
     this step manually. Do not add the commit yourself.

4. Conventional commit guidance:
   - Use types such as `build`, `chore`, `ci`, `docs`, `feat`, `fix`, `perf`,
     `refactor`, `revert`, `style`, and `test`.
   - Use a scope only when the repository consistently uses scopes; otherwise
     omit it.
   - Keep the subject imperative, lowercase after the colon, without a trailing
     period, and within about 72 characters.
   - Do not add bodies, footers, or `Co-authored-by` trailers to the suggested
     messages.

5. After each implemented step, remind the user of the exact manual commit
   command to run, for example:

   ```sh
   git add <paths>
   git commit -m "feat(scope): concise subject"
   ```

6. If a step's implementation reveals that the remaining plan no longer makes
   sense, stop after the current step, explain what changed, and ask the user
   whether to revise the plan before continuing.
