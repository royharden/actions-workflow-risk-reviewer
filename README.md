# GitHub Actions workflow risk reviewer

Maintainers reviewing a workflow PR need to tell new policy issues from old findings. This local CLI reconstructs one changed workflow, cites the rule and added line, and lets a reviewer decide which comments reach a temporary local sink. No workflows execute and no comments go to GitHub.

## Try it

Use Node 24 and npm. From this directory run `npm ci --ignore-scripts && npm run pr:demo`. The simulated reviewer approves the permissions comment on line 2 and skips the unpinned action on line 7. The sink should contain exactly one comment.

For a human decision, run `npm run pr:review -- fixtures/pr.json`. Check the displayed head, path, line 7 and policy against [the sample](fixtures/pr.json). Enter `approve` to post locally or press Enter to skip. Editing the PR before approval invalidates the decision. Use only synthetic files.

## How it works

1. [Diff reconstruction](src/pr/diff.ts) accepts a positive PR number, distinct 40-character lowercase hexadecimal base and head IDs, a workflow path, complete before text and a unified patch. Headers must match the path. Context and removed lines must match exactly. Use LF with final newlines. New files may use /dev/null. Each workflow is limited to 256 KiB. Multi-file patches, rename metadata and repository discovery are outside the contract.
2. The [six existing rules](src/core/rules/index.ts) scan complete YAML. [Written standards and the approval gate](src/pr/review.ts) map each rule ID to a fixed comment. The first line of its evidence span must be added. The reviewer sees no source snippets in the sink. A newly relevant finding on untouched code, unresolved provenance, annotated gate or incomplete scan holds the review. An old single-line finding on an unchanged line stays off the diff.
3. A trusted caller owns an in-memory reviewer capability. Only the exact frozen draft can be approved. Approval and posting independently reread the PR. A changed snapshot fails closed and repeat posting of the same draft returns duplicate. Local input and the host process are trusted. The tool cannot authenticate a remote user, prove a commit exists, or coordinate concurrent writers. All decisions expire when the process exits.

The optional browser workbench retains whole-file scans, patch previews, cited explanations and [ruling replay](src/core/rulings.ts). A saved ruling cannot authorize a PR post. The CLI reuses the project's MIT-licensed scanner and synthetic fixtures. See [license](LICENSE) and [fixture provenance](fixtures/THIRD-PARTY.md).

## Measured results

Measured on Windows with Node 24.22.1 and npm 11.19.1 on 30 December 2026. Run `npm run pr:eval` for the [nine synthetic PR cases](scripts/pr-cases.ts). A match pairs the same rule and case once. Line accuracy checks matched findings separately.

| Method | TP / FP / FN | Precision | Recall | Exact lines |
| --- | --- | --- | --- | --- |
| Whole-file scanner on PR labels | 8 / 1 / 0 | 8/9 | 8/8 | 8/8 |
| Added-line review | 8 / 0 / 0 | 8/8 | 8/8 | 8/8 |

The baseline included a pre-existing action outside the change. All six rules appeared. The CLI gate rejected 8/8 stale attempts, allowed 0/8 unapproved posts and recorded 8 approved comments once each despite retries. All four ambiguity cases went to review. These fixtures also drive unit tests. The targets were at least 90% precision and recall, exact lines and zero unauthorized or stale posts.

Run `npm run pr:coverage` for a separate check of the frozen whole-workflow set. Across 24 held-out files with 65 labels, the rules produced 31 true positives, 7 false positives and 1 miss (81.6% precision and 96.9% recall). Four false positives involved privileged checkout, two template injection and one secret exposure. The missed step output and its development counterpart both triggered manual review. Detection remains incomplete. See [limits](docs/LIMITATIONS.md) and [validation scope](docs/DEFERRED-VALIDATION.md).

No model or external API participates in PR review. Model cost and latency per request are inapplicable. Local compute time was not benchmarked.

## Operator notes

Run `npm run typecheck`, `npm run lint`, `npm run check:manifest`, `npm test -- --maxWorkers=3 --minWorkers=1` and `npm run build`. The verified run passed 446 tests in 27 files. Vite warns about a large browser bundle.

Exit 1 means input or source failure. Reload a consistent fixture and review again. Exit 2 means manual review is required. Check the whole workflow and resolve the uncertainty before retrying. Restarting clears the local sink. To extend policy, add a versioned rule, its written standard, positive and negative cases, then rerun both evaluations. To roll back, restore the prior release and its lockfile and reinstall with npm ci. No persistent PR storage needs migration.
