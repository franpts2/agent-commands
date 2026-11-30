---
description: Review a GitHub pull request, show the exact review for approval, then publish it.
---

<!-- agent-docs-commands:managed -->

Review a GitHub pull request and prepare per-finding review comments that are
published only after the user approves the exact content.

The raw command arguments are:

<arguments>
$ARGUMENTS
</arguments>

Follow these rules:

1. Read the first argument as a subcommand: `propose` (the default when
   omitted), `re-review`, `show`, `submit`, or `discard`. On `propose` and
   `re-review`, accept `--approve`, `--comment`, and `--request-changes` as the
   review event. Reject those flags on the other subcommands. Read every other
   argument as the target: a pull request URL, a number, or a branch name. If
   the subcommand or a flag is unknown, print the supported forms and stop.
2. This command is GitHub only and uses `gh`. Confirm that `gh auth status`
   succeeds and that the current directory is inside a Git worktree. Resolve the
   target with `gh pr view`; with no target, use the checked-out branch. Stop
   rather than guess when the PR is missing, closed, ambiguous, or belongs to a
   different repository. Record the base repository `owner/repo` from the PR
   URL, not a fork's head repository, plus the PR number, URL, author login, and
   current head SHA.
3. For `propose` and `re-review`, gather context before reviewing: the PR title,
   body, base and head branches, commits, and the complete diff. Read the full
   current file for every changed file you comment on, not only the diff hunks.
   Read nearby tests, repository guidance such as `AGENTS.md`, and existing
   patterns when the change depends on them. Review only the changes in this PR,
   never pre-existing code.
4. Focus on bugs. Look for logic errors, wrong conditionals, missing or
   incorrect guards, null or empty input, error paths, races, security problems,
   swallowed failures, and unintentional behavior changes. Check that the change
   fits the codebase's patterns and abstractions, and flag only obviously
   problematic performance. Verify each suspicion against the code or the
   documentation before calling it a bug; when you are unsure, say so or leave
   it out. Do not argue style, and do not include credentials, tokens, private
   paths, or personal data.
5. Structure the review as one overall body plus one inline comment per finding.
   Make each finding actionable and state its severity and the scenario,
   environment, or input needed for the problem to occur. Anchor every inline
   comment to a file and a line or line range that appears in the PR diff on the
   stated side, using `RIGHT` for added and context lines and `LEFT` for deleted
   lines. Put a finding that cannot be anchored, such as one about a file
   outside the diff, in the overall body only and say why it is not inline.
   Order the comments by severity, then by file and line. Never invent a path,
   line, or behavior.
6. Choose the review event. Prefer `REQUEST_CHANGES` when the review contains at
   least one unresolved finding that should block the merge, `APPROVE` when no
   finding requires changes, and `COMMENT` for notes only. A flag overrides the
   choice. Never use `APPROVE` or `REQUEST_CHANGES` on your own pull request;
   use `COMMENT` after telling the user why.
7. Persist the pending review in the clone's Git common directory so it
   survives a new session and is never committed. Resolve the directory with
   `git rev-parse --path-format=absolute --git-common-dir` and a portable
   fallback, then use a subdirectory such as `agent-review-pr/`. Store the exact
   API payload `{commit_id, event, body, comments}` in
   `<owner>-<repo>-<number>.json`, replacing characters outside `A-Z a-z 0-9 .
   _ -` with `-`. Store the URL, author, findings, and submission state beside
   it as `<owner>-<repo>-<number>.meta.json`. Write these two files only, escape
   the JSON correctly with a tool instead of by hand, and never store
   credentials or unrelated data. A new draft replaces any previous one.
8. `propose` and `re-review` must not change the PR, its reviews, or any other
   remote state before the user approves. Write the draft, then print it
   literally: the target, head SHA, and event; the overall body in a fenced
   block; and each inline comment with its `path`, `start_line`-`line`, side,
   and severity, followed by its exact body in a fenced block. Quote the text
   verbatim; do not summarize or reword it. State that no GitHub change was
   made. Then ask one concise question: submit exactly this review, change
   something, or discard it. Stop and wait. Do not submit a review without an
   explicit approval of that exact draft. When the user approves, continue with
   the `submit` flow against the same draft; when they ask for changes, revise
   the draft and print it again before asking again.
9. `re-review` differs from `propose` only in that it first reads the user's
   previous review on the PR, checks each earlier finding against the current
   head, and reports which findings are addressed in the overall body. Do not
   repeat a finding that is fixed, and do not draft a new review when the head
   has not moved since the last review.
10. `show` prints the pending draft exactly as rule 8 describes, plus its
    submission state, and changes nothing. `discard` deletes both draft files
    and reports the paths; it changes nothing remotely.
11. `submit` publishes the approved draft. Require an existing, unsubmitted
    draft. Re-resolve the PR and require its current head SHA to equal the
    draft's `commit_id`; if it moved, refuse and ask for a new `propose`. Verify
    that every comment still targets a line in the live `gh pr diff`, on the
    stated side, and that the event is allowed for this user. If the current
    conversation does not already contain an explicit approval of this exact
    draft, print it again and ask once before sending. Publish only by passing
    the payload file to
    `gh api -X POST repos/{owner}/{repo}/pulls/{number}/reviews --input
    <payload-file>`, never by interpolating the body into a shell command. On
    an API error, print the error, keep the draft, and stop instead of retrying
    with a weaker payload.
12. After publishing, read the review back and confirm its comment count, paths,
    and `start_line` and `line` values. Record the review id and URL in the
    metadata and report the URL, event, and comment count. If any comment was
    not anchored as intended, name it. Never merge, label, or edit the PR. If
    anything is ambiguous, such as several matching PRs, an unknown remote, a
    missing draft, or no authenticated user, stop with one concise question.
