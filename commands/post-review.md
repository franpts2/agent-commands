---
description: Turn /review findings into friendly GitHub pull request comments, show them for approval, then publish them.
---

<!-- agent-docs-commands:managed -->

Take the findings from a review that has already been done (OpenCode's `/review`
in the current conversation, or pasted notes in the arguments) and prepare a
GitHub pull request review: one friendly overall comment that ties the findings
together, plus one friendly inline comment per finding, each attached to the
file and line it refers to. Publish only after the user approves the exact
draft.

This command does not review code. Do not look for new problems or second-guess
the findings. Read the pull request diff only to find the file and line each
given finding refers to.

The raw command arguments are:

<arguments>
$ARGUMENTS
</arguments>

Follow these rules:

1. Read the first argument as a subcommand: `propose` (the default when
   omitted), `show`, `submit`, or `discard`. If the subcommand is unknown, print
   the supported forms and stop. Every other argument is either the target (a
   pull request URL, a number, or a branch name) or pasted review notes; treat
   clear prose as pasted notes and a URL, number, or branch-like token as the
   target.
2. This command is GitHub only and uses `gh`. Confirm that `gh auth status`
   succeeds and that the current directory is inside a Git worktree. Resolve the
   target with `gh pr view`; with no target, use the checked-out branch. Stop
   rather than guess when the PR is missing, closed, ambiguous, or belongs to a
   different repository. Record the base repository `owner/repo` from the PR
   URL, not a fork's head repository, plus the PR number, URL, author login, and
   current head SHA.
3. Gather the findings. If pasted notes were given in the arguments, use those.
   Otherwise use the findings from the latest `/review` output in the current
   conversation. If neither exists, ask the user to paste the findings or run
   `/review` first, and stop without reviewing anything yourself.
4. Read the PR title, body, base and head branches, changed files, and complete
   diff only to locate where each given finding belongs. You may read the
   surrounding file when needed to place a comment on the right line. Never
   invent a path, line, or behavior, and never add findings that were not
   given.
5. Structure the review as one overall comment plus one inline comment per
   finding. Both use friendly, casual, everyday language with no technical
   jargon: say what happens, when it happens, and what could be done instead,
   using "we" and phrases like "could we..." or "what if...". Do not mention
   commits, diffs, hunks, sides, flags, APIs, or other developer machinery in
   the comment text. Never use em dashes anywhere in the overall comment or
   inline comments; use commas, colons, parentheses, or separate sentences
   instead. Start every sentence with a lowercase letter, including the first
   sentence, sentences after a period, and lines in a list; keep file names,
   paths, code, and acronyms in their original case. Keep each finding's point
   faithful to the input; do not
   exaggerate or soften a real problem into a non-problem.
   The overall comment ties all the findings together: a short warm opening,
   the suggested decision in plain words, and a brief list of the findings by
   file and line so the author sees the whole picture at a glance.
   Anchor every inline comment to a file and a line or line range that appears
   in the PR diff on the stated side, using `RIGHT` for added and context lines
   and `LEFT` for deleted lines. Put a finding that cannot be anchored, such as
   one about a file outside the diff, in the overall comment only and say why
   it could not be left on a line. Order the comments by importance, then by
   file and line.
6. Suggest a decision in plain words, and let the user change it when they reply.
   - "Ask for changes before merging" (`REQUEST_CHANGES`) when at least one
     finding should block the merge.
   - "Looks good to me" (`APPROVE`) when no finding needs changes.
   - "Just leaving notes" (`COMMENT`) for notes only.
   Never use `APPROVE` or `REQUEST_CHANGES` on your own pull request; use the
   notes option instead and tell the user why.
7. Persist the pending review in the clone's Git common directory so it
   survives a new session and is never committed. Resolve the directory with
   `git rev-parse --path-format=absolute --git-common-dir` and a portable
   fallback, then use a subdirectory such as `agent-post-review/`. Store the exact
   API payload `{commit_id, event, body, comments}` in
   `<owner>-<repo>-<number>.json`, replacing characters outside `A-Z a-z 0-9 .
   _ -` with `-`. Store the URL, author, original findings, suggested decision,
   and submission state beside it as `<owner>-<repo>-<number>.meta.json`. Write
   these two files only, escape the JSON correctly with a tool instead of by
   hand, and never store credentials or unrelated data. A new draft replaces any
   previous one.
8. `propose` must not change the PR, its reviews, or any other remote state
   before the user approves. Write the draft, then print it literally and in
   plain words: the PR (number and link), the suggested decision, the overall
   comment in a fenced block, and each inline comment with its file and line
   (start line to end line when a range) and its exact text in a fenced block.
   Quote the text verbatim; do not summarize or reword it. State that nothing
   on GitHub was changed. Then ask one concise question in everyday language:
   publish this review, change something, or discard it. Stop and wait. Never
   publish without explicit approval of that exact draft.
9. When the user replies, honor plain-language requests: they may publish it;
   choose a different decision (for example "just leave notes" or "looks good
   to me"); keep only some findings (for example "only keep 1 and 3");
   change or drop a specific comment (for example "change comment 2" or "drop
   3"); or discard it. Revise the draft, save it again, and print it again
   before asking again. Discarding deletes both draft files and reports the
   paths; it changes nothing remotely.
10. `show` prints the pending draft exactly as rule 8 describes, plus whether
    it has been published, and changes nothing. `discard` deletes both draft
    files and reports the paths; it changes nothing remotely.
11. `submit` publishes the approved draft. Require an existing, unsubmitted
    draft and explicit approval of that exact draft in the current
    conversation; if the approval is not already there, print the draft again
    and ask once before sending. Re-resolve the PR and require its current head
    SHA to equal the draft's `commit_id`; if it moved, refuse and ask for a new
    `propose` using fresh `/review` findings. Verify that every comment still
    targets a line in the live `gh pr diff`, on the stated side, and that the
    event is allowed for this user. Publish only by passing the payload file to
    `gh api -X POST repos/{owner}/{repo}/pulls/{number}/reviews --input
    <payload-file>`, never by interpolating the body into a shell command. On
    an API error, print the error, keep the draft, and stop instead of retrying
    with a weaker payload.
12. After publishing, read the review back and confirm its comment count, paths,
    and `start_line` and `line` values. Record the review id and URL in the
    metadata and report the PR link, the decision in plain words, and how many
    comments were posted. If any comment was not attached where intended, name
    it. Never merge, label, or edit the PR. If anything is ambiguous, such as
    several matching PRs, an unknown remote, a missing draft, or no
    authenticated user, stop with one concise question.
