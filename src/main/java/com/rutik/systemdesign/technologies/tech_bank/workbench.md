# Developer workbench - technology bank

<!-- tech-bank tier: workbench -->

The 156 tools whose PRIMARY role, the first and best-weighted one, sits in
the **Developer workbench** tier. A tool appears in exactly one shard and carries all
of its roles here, so Redis is filed under Caching and still declares its
key-value, rate-limiting, broker and semantic-cache roles.

Record format and the full rules: [tech_bank.md](tech_bank.md).

### aider
**Short:** Open-source terminal coding agent that edits a git repo and commits its own changes.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1, workbench/version-control-and-code-hosting @2

You run it inside a git repository and add the files it may edit; aider builds a repository map so the model has structure beyond those files, asks for changes as diffs, applies them, and commits each change with a generated message -- so git history is the undo mechanism and reverting a bad edit is an ordinary revert. It can run your tests or linter and feed the failures back for another pass, and it works with whichever model you point it at through an API key. The explicit file-adding is deliberate: the context is what you chose, which keeps token cost predictable and stops it wandering through a large repository. Reach for it for surgical, well-scoped edits in code you already understand, from the terminal you are already in; a task that requires exploring many unfamiliar files is where more autonomous agents fit better.

### Alacritty
**Short:** Minimal terminal emulator that renders on the GPU.
**Kind:** tech
**Lang:** *
**Roles:** workbench/terminal-and-shell @1
**Link:** https://alacritty.org/

### Amp
**Short:** Sourcegraph coding agent for the terminal and editors.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1
**Link:** https://ampcode.com/

### Android Studio
**Short:** Google IDE for Android app development.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ide-editor-and-notebook @1
**Link:** https://developer.android.com/studio

### Antigravity CLI
**Short:** Google command-line coding agent that reads GEMINI.md, calls MCP tools and uses Google models.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1

### argparse
**Short:** Python standard-library command-line argument parser with subcommands, types and generated help.
**Kind:** api
**Lang:** python
**Roles:** workbench/terminal-and-shell @1

### Backstage
**Short:** Open-source developer portal: a plugin-based service catalog, software templates and docs for an internal platform.
**Kind:** tech
**Lang:** *
**Roles:** workbench/issue-tracking-and-docs @1, platform-delivery/ci-cd-and-release @3

Backstage is a React application you fork and build, not a product you install. Its core is the software catalog, populated from `catalog-info.yaml` files in each repository that declare entities such as components, APIs, systems and resources along with the teams that own them, which makes ownership and dependencies queryable. Software templates scaffold a new service from a skeleton and register it, TechDocs renders docs-as-code from the same repositories, and everything else is a plugin, which is how CI status, cloud cost or Kubernetes state appear on a service page.

Reach for it when enough services exist that nobody can say who owns one. Be honest about the cost: it is an application your platform team owns, upgrades and writes plugins for, and it decays the moment the catalog stops being accurate. Port and Humanitec are the commercial alternatives if you want the portal without maintaining a codebase.

### bash
**Short:** The GNU shell: interactive command environment and the scripting language most automation and container entrypoints use.
**Kind:** tech
**Lang:** *
**Roles:** workbench/terminal-and-shell @1, runtime-systems/memory-processes-and-os @3

Bash is the GNU Bourne-Again shell: a command interpreter and a full scripting language with functions, arrays, associative arrays, arithmetic evaluation, process substitution and job control layered on top of the POSIX shell. Its real job is composition — pipelines, redirection and exit statuses let you assemble programs you did not write into something new, which is why it stays the glue for CI steps, container entrypoints and operational runbooks.

The traps are word splitting and globbing on unquoted expansion, and a pipeline whose exit status is only the last command's; `set -euo pipefail` plus quoting every expansion removes most of them, and `shellcheck` finds the rest. Once a script grows past a few hundred lines or needs real data structures, move it to Python.

### Beekeeper Studio
**Short:** Cross-platform SQL editor and database manager.
**Kind:** tech
**Lang:** *
**Roles:** workbench/database-client @1
**Link:** https://www.beekeeperstudio.io/

### Bitbucket
**Short:** Atlassian's hosted Git platform: pull requests, branch permissions, Pipelines CI and first-class Jira issue linking.
**Kind:** tech
**Lang:** *
**Roles:** workbench/version-control-and-code-hosting @1, platform-delivery/ci-cd-and-release @2

The review layer is a pull request with required approvals and merge checks, sitting behind
branch permissions that decide who may push, merge or delete a branch. CI is Bitbucket
Pipelines, configured from a `bitbucket-pipelines.yml` in the repository, and a container
registry and deployment environments come with it.

What distinguishes it is the rest of Atlassian: a branch or commit naming a Jira issue key
links the two automatically and can transition the issue, and the same identity and
permissions span Jira and Confluence. Choose it when the organisation already runs those and
one vendor is the point. Against GitHub and GitLab the CI feature set, package registries and
third-party marketplace are smaller, and it is Git-only — Mercurial support was removed
years ago.

### BloomRPC
**Short:** Open-source desktop GUI gRPC client that loads `.proto` files and issues calls; the project is archived and unmaintained.
**Kind:** tech
**Lang:** *
**Roles:** workbench/api-client-and-http-debugging @1, apis-frameworks/rpc-graphql-and-streaming @2, devtools/testing-and-mocking @3

It loads a `.proto` file or a directory of them and renders one editable JSON request per
method with a response, status and metadata pane, so exploring an unfamiliar service needs no
client code at all — which is why it was widely described as the Postman of gRPC. Unary and
streaming calls both work and requests can be saved into collections.

The repository is archived and no longer developed, so it lags newer protobuf and gRPC
features and is increasingly awkward to install on current operating systems. Kreya is the
maintained successor with the same workflow, Postman has since grown native gRPC support, and
`grpcurl` remains the answer for anything that must be scripted or checked into version
control.

### Bruno
**Short:** Open-source API client that stores collections as plain files in your repo, a git-friendly Postman alternative.
**Kind:** tech
**Lang:** *
**Roles:** workbench/api-client-and-http-debugging @1, devtools/testing-and-mocking @2, apis-frameworks/data-formats-and-api-contracts @3

A collection is a directory of `.bru` files, one per request, in a plain text format that diffs and merges like source, so requests live in the repository next to the code they exercise instead of in a vendor's cloud workspace. It is an offline desktop app with no account and no sync service; environments and secrets are files you choose whether to commit, and `bru` runs a collection headlessly in CI.

Reach for it when API collections should be reviewed in pull requests and versioned with the branch that changed the endpoint. The tradeoff is ecosystem: Postman has far more integrations, importers and team features, and a large existing Postman workspace has to be converted rather than opened.

### Charles Proxy
**Short:** HTTP and HTTPS debugging proxy that records and edits requests between an app and the network.
**Kind:** tech
**Lang:** *
**Roles:** workbench/api-client-and-http-debugging @1
**Link:** https://www.charlesproxy.com/

### Claude Code
**Short:** Anthropic's terminal coding agent: autonomous file editing, subagents, prompt caching and MCP tool access.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1, llm-apps/tool-use-and-mcp @2

It runs in a terminal against a real repository — reading files, editing them, running builds and tests, and iterating on the output rather than emitting a patch blind. Project conventions come from a `CLAUDE.md` it reads each session, extra capabilities from MCP servers, and long or parallelizable work can be delegated to subagents that return a summary instead of filling the main context.

The skill in using it is scoping: it is strongest when done is checkable — a failing test, a lint error, a migration to apply — and weakest when the goal is vague. Every edit lands in your working tree, so a clean git state before a large change is the real undo button.

### CLAUDE.md
**Short:** Markdown instruction file that Claude Code loads into context from the repository and user directories.
**Kind:** spec
**Lang:** *
**Roles:** workbench/ai-coding-agent @1, llm-apps/prompting-context-and-structured-output @2

### click
**Short:** Python library for building command-line interfaces from decorators, with nested subcommands and rich help.
**Kind:** tech
**Lang:** python
**Roles:** workbench/terminal-and-shell @1

Commands are ordinary functions wearing decorators: `@click.command()`, then `@click.option`/`@click.argument` declare parameters that Click parses, type-converts and validates before your function is called, so the body receives real values rather than raw strings. `@click.group()` nests subcommands arbitrarily, help text comes from the docstring, and it handles the awkward parts — prompting, hidden password input, a `Context` object passed down the command tree, progress bars, paging and colour.

Reach for it for any CLI that has grown past a couple of flags; the stdlib `argparse` needs far more code for the same nesting. Typer wraps Click and derives the same interface from type hints, which is less boilerplate again for a modern codebase.

### Cline
**Short:** Open-source VS Code coding agent that plans, edits files and runs commands using a model you choose.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1

It works in explicit plan and act modes, and every file edit and terminal command is surfaced as a diff or a command for approval before it runs, with auto-approval opt-in per action type. You supply your own API key, so any provider works including a local model, and it consumes MCP servers for extra capability.

Reach for it when you want a capable agent inside your editor and would rather pay per token than per seat, or when policy requires seeing every change before it lands. The costs follow from the design: approval per step is safe and slow, and because it re-reads context aggressively, token spend is high and visible. Subscription products bundle inference and hide both.

### Codeium
**Short:** AI code completion and chat assistant embedded in the IDE, free for individual use.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1

It made its name by offering in-editor completion and chat free for individuals, running its own models rather than reselling a frontier API, which is also what let it offer a self-hosted deployment for teams that could not send code to a vendor. Editor plugins covered a wide range of IDEs, with repository context feeding completions beyond the current file.

The product line was subsequently rebranded to Windsurf, whose editor is its successor, so material under the old name may not match what ships today -- check the current product before relying on a feature. As a category, a free completion plugin is the low-commitment entry point; a full agentic editor is the tier above, and self-hosting is the reason to choose this branch of the family.

### CODEOWNERS
**Short:** Repository file format that maps paths to required reviewers on GitHub and GitLab.
**Kind:** spec
**Lang:** *
**Roles:** workbench/version-control-and-code-hosting @1, platform-delivery/ci-cd-and-release @3

### CoderPad
**Short:** Browser-based collaborative coding environment used for live technical interviews.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ide-editor-and-notebook @1

### CodeSignal
**Short:** Technical assessment platform with coding tests and live interview environments.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ide-editor-and-notebook @1

### Codex CLI
**Short:** OpenAI open-source coding agent that runs in the terminal.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1
**Link:** https://github.com/openai/codex

### Confluence
**Short:** Atlassian's team wiki, and the usual home for the runbooks and diagnosis guides an alert links to.
**Kind:** tech
**Lang:** *
**Roles:** workbench/issue-tracking-and-docs @1, observability/alerting-and-incident-response @2

In the incident path its job is narrow: hold the page an alert links to, addressably, so the on-call opens one URL and finds what this alert means, what to check first, which dashboard and query to open, and the mitigation with its blast radius. Search, page hierarchy and permissions are what make it the default over a folder of documents.

The cost is drift. A runbook describing a system two rewrites ago is worse than none, and a wiki has no build that fails when it goes stale -- which is the argument for keeping whatever must track the code as runbooks-as-code in Git beside the alert rule, and leaving here the material that is genuinely prose.

### Continue
**Short:** Open-source, model-agnostic coding agent extension for VS Code and JetBrains.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1

Configuration is the product: a single file declares a model per role -- chat, inline completion, embeddings, reranking -- so you can pair a hosted frontier model for conversation with a small local model for tab completion. Context providers pull in files, the indexed codebase, terminal output or documentation on demand, and rules and prompt templates live in the repository beside the code.

Reach for it when you want to choose your own models, or mix hosted and local, rather than accept a vendor's bundle. The cost is setup and ownership: you pick the models, hold the keys, and inherit whatever completion quality your choice delivers, which is usually below a tuned commercial product until you have spent time on it.

### Continue.dev
**Short:** Open-source IDE coding-assistant plugin that can point at self-hosted or local models for privacy-sensitive codebases.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1, workbench/ide-editor-and-notebook @2

Because every role in its configuration is just a model endpoint, pointing the chat and completion models at a local runtime or an internal inference server keeps source code inside the network -- the extension itself carries no vendor dependency. Teams share a single configuration so everyone gets the same models, context providers and rules without each developer wiring it up.

Reach for it when code cannot leave the perimeter and a hosted assistant is therefore off the table. Two costs: local completion models are noticeably weaker than hosted frontier ones, so expectations set by a commercial product will not be met, and you now own GPU capacity, model updates and the latency budget that inline completion is unforgiving about.

### Conventional Commits
**Short:** Commit-message convention (feat:, fix:, BREAKING CHANGE) that drives automated semantic versioning and changelogs.
**Kind:** spec
**Lang:** *
**Roles:** workbench/version-control-and-code-hosting @1, platform-delivery/ci-cd-and-release @3

The format is a structured first line — a type, an optional scope, an optional `!`, then a description — followed by an optional body and footers. Types such as `feat`, `fix`, `docs`, `refactor`, `chore` and `perf` are the parseable part, and `!` or a `BREAKING CHANGE:` footer marks an incompatible change. Because the subject is machine-readable, a release tool derives the next semantic version from the commits since the last tag, generates a grouped changelog, and tags and publishes without anyone deciding a number.

Adopt it by enforcing the format in a commit-msg hook, since it degrades the moment half the commits are freeform. It says nothing about whether the message is informative — a `fix: bug` still passes the linter.

### Copilot coding agent
**Short:** GitHub's PR-native coding agent that takes an assigned issue and opens a pull request with the change.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1, workbench/version-control-and-code-hosting @2

You assign an issue to it and the work happens on GitHub's infrastructure: an ephemeral environment defined by an Actions workflow clones the repository, the agent explores, makes commits on a branch, and opens a draft pull request. Progress is visible in the pull request timeline, and you steer by leaving review comments, which it answers with further commits.

Reach for it for well-scoped, test-covered issues where the review surface -- a pull request -- is already the team's workflow, since nothing leaves that surface. The limits are the environment, which is only as capable as the workflow you configured, and the task shape: it does mechanical and localised changes well and architecture badly. It requires a paid plan and repository configuration.

### Crowdin
**Short:** Translation management service that syncs string files with translators and returns localized files to the repository.
**Kind:** tech
**Lang:** *
**Roles:** workbench/issue-tracking-and-docs @1, frontend/browser-platform-apis @3

### Cursor IDE
**Short:** AI-native code editor with inline edit, composer and background agents, and a built-in MCP client.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1, workbench/ide-editor-and-notebook @2, llm-apps/tool-use-and-mcp @3

It is a VS Code fork, so extensions, keybindings and settings mostly carry over, and the additions are the point: multi-line predictive completion, inline edit on a selection, and a chat/agent surface that plans and applies changes across several files at once. It indexes the repository so the model retrieves related files rather than seeing only the buffer you have open, which is what makes whole-codebase questions and refactors work.

Being an MCP client means you can attach your own servers - an issue tracker, a database, internal docs - and have the agent call them as tools. Reach for it when the work is editing an existing codebase in place; a chat window is a poor fit for changes that span files, and a terminal agent is a better fit when the loop is build-test-fix rather than reading code.

### DataGrip
**Short:** JetBrains database IDE for browsing schemas, writing SQL and reviewing generated migration diffs before merge.
**Kind:** tech
**Lang:** *
**Roles:** workbench/database-client @1, data-access/schema-and-migration @2

It builds a live model of the connected database — tables, columns, keys, routines — and uses it the way an IDE uses a compiled project: completion knows which columns exist in scope, a rename refactors the references, and it flags a query against a column that is not there before you run it. One window connects to PostgreSQL, MySQL, Oracle, SQL Server, Snowflake, BigQuery and more through JDBC, with a diff tool that compares two schemas and generates the migration script between them.

Reach for it when you work across several engines and want real static analysis of SQL. It is a paid JetBrains product bundled into IntelliJ Ultimate; DBeaver is the free cross-database alternative, with weaker completion and refactoring.

### DataStax Studio
**Short:** Notebook-style GUI for developing and profiling CQL against Cassandra/DataStax clusters.
**Kind:** tech
**Lang:** *
**Roles:** workbench/database-client @1, data-stores/wide-column @2

### DBeaver
**Short:** Cross-database GUI client for browsing schemas, running SQL and reviewing generated migration or changelog diffs.
**Kind:** tech
**Lang:** *
**Roles:** workbench/database-client @1, data-access/schema-and-migration @2, data-stores/relational @3

A Java desktop client that speaks to anything with a JDBC driver, plus native support for the major NoSQL and cloud warehouses in the commercial edition. Beyond browsing and editing, it gives you an ER diagram generated from the live catalog, a data editor that writes back through generated DML, visual query plans, CSV and JSON import/export, and a schema compare that produces the DDL to reconcile two databases.

It is the pragmatic default when a team touches several engines and nobody wants a licence per person: Community Edition is free and open source. The tradeoff against DataGrip is polish — completion and SQL refactoring are noticeably weaker, and the Eclipse-based UI is heavy on a large schema.

### delve
**Short:** Debugger for Go that understands goroutines, channels and Go runtime data structures.
**Kind:** tech
**Lang:** go
**Roles:** workbench/ide-editor-and-notebook @1, observability/profiling-and-performance @3

### Dev Containers
**Short:** Specification for container-based development environments.
**Kind:** spec
**Lang:** *
**Roles:** workbench/ide-editor-and-notebook @1
**Link:** https://containers.dev/

### Devin
**Short:** Commercial autonomous software-engineering agent that runs long sessions in its own VM with a plan UI.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1

It takes a task rather than a keystroke: given an issue, it plans, then works inside its own sandboxed VM with a shell, an editor, and a browser, running tests and iterating over a session that can last hours before opening a pull request. The plan is visible and steerable, so you can correct a wrong assumption partway rather than only judging the final diff.

Reach for it when the work is well-scoped and machine-verifiable — a failing test to fix, a mechanical migration across many files, a dependency upgrade — because a test suite is what makes autonomous iteration converge. It is a commercial product billed by consumption rather than per seat, so a long autonomous session has a real cost, and reviewing what it produces is still your job.

### diff2html
**Short:** JavaScript library that renders a unified git diff as side-by-side or inline HTML.
**Kind:** tech
**Lang:** js
**Roles:** workbench/version-control-and-code-hosting @1

It parses a unified diff — the output of `git diff`, or a patch file — into a structured model and renders it as HTML with per-file summaries, line-level intra-word highlighting, and a choice of side-by-side or inline layout. It ships as a browser and Node library plus a `diff2html-cli` that turns a commit range into a standalone page, so nothing about it requires a hosting platform.

Reach for it when a diff has to be readable outside a code-review tool: an emailed release note, a CI artifact showing what a codegen step changed, a report page. It only renders — computing the diff, resolving renames and applying syntax highlighting are your job or another library's.

### draw.io
**Short:** Free browser and desktop diagram editor, also named diagrams.net.
**Kind:** tech
**Lang:** *
**Roles:** workbench/issue-tracking-and-docs @1

### DuckDB UI
**Short:** Local notebook interface for DuckDB, started from the DuckDB CLI.
**Kind:** tech
**Lang:** *
**Roles:** workbench/database-client @1
**Link:** https://duckdb.org/docs/stable/core_extensions/ui

### Eclipse
**Short:** Java IDE with refactoring, its own incremental compiler and generators for equals/hashCode/toString.
**Kind:** tech
**Lang:** java
**Roles:** workbench/ide-editor-and-notebook @1, devtools/compiler-toolchain-and-codegen @3

Eclipse's distinguishing piece is that it does not use `javac`: the JDT ships its own incremental compiler that keeps a resolved model of the workspace and recompiles only the affected compilation units on save, which is what allows running code that still has errors elsewhere in the project. That model also drives its refactorings, quick fixes and the generators for constructors, `equals`/`hashCode` and delegate methods.

It is free, open source and extensible through OSGi plugins, and it remains the base for vendor tooling in enterprise and embedded work. For everyday Java the momentum is with IntelliJ IDEA and VS Code — inspections and framework support are stronger there, and the Eclipse Compiler for Java occasionally accepts or rejects code differently from `javac`, so build with the JDK compiler in CI.

### Eclipse IDE
**Short:** Open-source IDE for Java with a plugin system.
**Kind:** tech
**Lang:** java
**Roles:** workbench/ide-editor-and-notebook @1
**Link:** https://eclipseide.org/

### Eclipse JDT
**Short:** Eclipse Java tooling with an incremental compiler, AST and automated refactorings such as Extract Method and Move.
**Kind:** tech
**Lang:** java
**Roles:** workbench/ide-editor-and-notebook @1, devtools/compiler-toolchain-and-codegen @2

### Emacs
**Short:** Extensible text editor that you program in Emacs Lisp.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ide-editor-and-notebook @1
**Link:** https://www.gnu.org/software/emacs/

### evans
**Short:** Interactive gRPC client with a REPL that discovers services via reflection and calls methods by hand.
**Kind:** tech
**Lang:** *
**Roles:** workbench/api-client-and-http-debugging @1, apis-frameworks/rpc-graphql-and-streaming @2, devtools/testing-and-mocking @3

The distinguishing feature is the REPL. You `show service`, `desc` a message, `service` to
select one and then `call` a method, and Evans prompts field by field for the request, so
exploring an unfamiliar API is a conversation rather than a hand-built JSON blob. It discovers
the schema by reflection or from `.proto` files, and a headless mode runs a single call for
scripting.

Reach for it when poking at a service interactively from a terminal, especially with deeply
nested request messages where the prompting saves real effort. The costs are that the
interactive session is not a reproducible artifact and that repeated-field and oneof prompting
gets tedious for large messages. For anything you want to keep, save a `grpcurl` invocation
instead.

### Excalidraw
**Short:** Browser whiteboard for hand-drawn style diagrams.
**Kind:** tech
**Lang:** js
**Roles:** workbench/issue-tracking-and-docs @1

### Fiddler
**Short:** Telerik web debugging proxy that captures, inspects and changes HTTP and HTTPS traffic between a client and servers.
**Kind:** tech
**Lang:** *
**Roles:** workbench/api-client-and-http-debugging @1
**Link:** https://www.telerik.com/fiddler

### fish
**Short:** Interactive shell with autosuggestions and syntax highlighting.
**Kind:** tech
**Lang:** *
**Roles:** workbench/terminal-and-shell @1
**Link:** https://fishshell.com/

### fzf
**Short:** Command-line fuzzy finder for files, history and any list.
**Kind:** tech
**Lang:** *
**Roles:** workbench/terminal-and-shell @1
**Link:** https://github.com/junegunn/fzf

### Gemini CLI
**Short:** Open source command-line coding agent from Google that reads GEMINI.md, calls MCP tools and uses Gemini models.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1

### GEMINI.md
**Short:** Markdown instruction file that Gemini CLI loads into context from the project and user directories.
**Kind:** spec
**Lang:** *
**Roles:** workbench/ai-coding-agent @1, llm-apps/prompting-context-and-structured-output @2

### Ghostty
**Short:** Native terminal emulator that renders on the GPU.
**Kind:** tech
**Lang:** *
**Roles:** workbench/terminal-and-shell @1
**Link:** https://ghostty.org/

### git
**Short:** The distributed version control system - branching, history and the baseline for versioning code, config and prompts.
**Kind:** tech
**Lang:** *
**Roles:** workbench/version-control-and-code-hosting @1

Every clone holds the entire object database and history, so commit, branch, diff, blame and log are local operations and the network appears only at fetch, pull and push. That model is why branching is cheap enough to be the default unit of work, and why history can be rewritten freely before it is shared and only with care afterwards. Beyond code it is the honest baseline for versioning anything textual, including prompts, Terraform, Kubernetes manifests and config, which get review, blame and rollback for free; GitOps is built on exactly that observation. Large binaries are its weak spot, which is what LFS exists to patch.

### git bisect
**Short:** Binary search over commit history: mark one good and one bad commit and git walks you to the one that broke it.
**Kind:** tech
**Lang:** *
**Roles:** workbench/version-control-and-code-hosting @1

You give it a known-bad and a known-good revision and it checks out the midpoint, you report the result, and it halves the remaining range each time - so a thousand-commit window is about ten tests. `git bisect run <cmd>` automates the loop entirely: any command whose exit status distinguishes good from bad turns the whole search into one invocation.

Reach for it whenever a regression has a cheap reproducible test and the introducing commit is not obvious from the diff, which is most performance regressions and most flaky-behaviour changes. It needs a history that builds at every step - a broken intermediate commit forces `git bisect skip` and widens the answer to a range. Unrelated to Python's `bisect` module, which shares only the name.

### git filter-repo
**Short:** Fast git history rewriter that purges leaked secrets or large blobs from every commit; replaces filter-branch.
**Kind:** tech
**Lang:** *
**Roles:** workbench/version-control-and-code-hosting @1, security/secrets-and-cryptography @2

It streams the repository through `fast-export`, rewrites the object stream according to your path, blob and message filters, and imports the result into a fresh object database — which is why it runs in one pass, orders of magnitude faster than `filter-branch`, and why it refuses by default to operate on anything but a fresh clone. It also rewrites tags and refs consistently and can strip blobs by size or replace secret strings in file contents.

Use it to purge a leaked credential or a checked-in multi-gigabyte binary from history. Understand the consequence: every commit hash after the rewrite point changes, so every clone must be re-cloned, open pull requests break, and a leaked secret must still be rotated — the old objects survive in forks and caches.

### Git LFS
**Short:** Git extension storing large binaries outside the repo and leaving pointer files under version control.
**Kind:** tech
**Lang:** *
**Roles:** workbench/version-control-and-code-hosting @1, ml-lifecycle/experiment-tracking-and-tuning @3, data-movement/data-quality-and-lineage @3

A tracked pattern is intercepted by a clean filter on commit: the real bytes are uploaded to an LFS server and what lands in the git object database is a small pointer file naming the object's SHA-256 and size. On checkout the smudge filter fetches the real content back. History therefore stores pointers, so a clone downloads only the versions of the large files the checked-out commits actually need rather than every revision ever committed.

It is the standard answer to a repository choked by binaries — model weights, media, test fixtures. The costs are real: an extra server with its own auth and storage quota, a clone that fails oddly when LFS is not installed, and rewriting existing history to move files into LFS after the fact.

### git reflog
**Short:** Git's local log of where HEAD and branch tips pointed; the recovery path after a bad reset or rebase.
**Kind:** api
**Lang:** *
**Roles:** workbench/version-control-and-code-hosting @1

### git refs migrate
**Short:** Git command that converts a repository between files and reftable ref storage.
**Kind:** api
**Lang:** *
**Roles:** workbench/version-control-and-code-hosting @1

### git worktree
**Short:** Git command that makes extra checkouts of one repository, such as one per agent session.
**Kind:** api
**Lang:** *
**Roles:** workbench/version-control-and-code-hosting @1, llm-apps/agentic-environments @3

### Gitea
**Short:** Lightweight self-hosted Git service with pull requests, issues and CI.
**Kind:** tech
**Lang:** *
**Roles:** workbench/version-control-and-code-hosting @1
**Link:** https://about.gitea.com/

### GitHub
**Short:** The dominant hosted Git platform: pull requests, protected branches, CODEOWNERS, Actions CI and OIDC tokens for keyless deploys.
**Kind:** tech
**Lang:** *
**Roles:** workbench/version-control-and-code-hosting @1, platform-delivery/ci-cd-and-release @2

What it adds on top of git is policy the server enforces rather than the team agreeing to: a
pull request as a first-class object with review threads and required approvals, branch
protection and rulesets that forbid force pushes and direct commits to the default branch, a
`CODEOWNERS` file mapping paths to the reviewers who must sign off, and required status checks
that block a merge until CI is green. Around that sit Actions for CI, the package and
container registries, Dependabot and code scanning, and a short-lived OIDC token so a workflow
can authenticate to a cloud account with no long-lived secret stored anywhere.

That combination is what makes trunk-based development and GitOps workable at all. The cost is
lock-in in everything except the git history itself: issues, workflow syntax, permissions and
the Actions ecosystem do not port to another platform.

### GitHub Codespaces
**Short:** Cloud development environments that GitHub builds from a devcontainer.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ide-editor-and-notebook @1
**Link:** https://github.com/features/codespaces

### GitHub Copilot
**Short:** The most widely used IDE code-completion and chat assistant, sold as a per-seat subscription.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1, workbench/ide-editor-and-notebook @2

It began as inline completion trained on public code and is now a suite: ghost-text suggestions, chat with repository and file context, multi-file edits, code review, and an agent that opens pull requests -- available across the major IDEs and the GitHub web interface, with a model picker so the underlying model is not fixed. Distribution through the editor is its real advantage.

Reach for it when predictable per-seat pricing and enterprise administration matter more than control over the loop. That is also the limit: you cannot see or shape how context is assembled, so behaviour is what the vendor ships. The settings that matter before a rollout are the public-code filter, indexing scope and telemetry, not the model choice.

### GitLab
**Short:** Hosted and fully self-manageable Git platform: merge requests, protected branches, GitLab CI/CD and a built-in registry.
**Kind:** tech
**Lang:** *
**Roles:** workbench/version-control-and-code-hosting @1, platform-delivery/ci-cd-and-release @2

The review object is a merge request with approval rules and CODEOWNERS, guarded by protected
branches that decide who may push or merge. CI is defined in `.gitlab-ci.yml` and executed by
GitLab-hosted or self-registered runners, with stages, `needs` for a job DAG, `rules` for
conditional jobs, child pipelines and reusable includes. Container and package registries,
environments and review apps are parts of the same product rather than add-ons.

Its distinguishing property is that all of that is self-hostable, CI and registries and
security scanning included, which is why it turns up wherever source and builds must stay
inside a network boundary. That is also the cost: a self-managed instance plus its runners is
real infrastructure with its own upgrade cadence, and the largest features sit in the paid
tiers.

### go doc
**Short:** Go command that prints documentation for a package, symbol or method in the terminal.
**Kind:** tech
**Lang:** go
**Roles:** workbench/issue-tracking-and-docs @1, workbench/terminal-and-shell @2

### GoLand
**Short:** JetBrains IDE for Go, with a debugger and refactoring.
**Kind:** tech
**Lang:** go
**Roles:** workbench/ide-editor-and-notebook @1
**Link:** https://www.jetbrains.com/go/

### Google Colab
**Short:** Hosted Jupyter notebooks with free GPU access.
**Kind:** tech
**Lang:** python
**Roles:** workbench/ide-editor-and-notebook @1
**Link:** https://colab.research.google.com/

### gopls
**Short:** Official Go language server that gives editors completion, navigation, rename and diagnostics.
**Kind:** tech
**Lang:** go
**Roles:** workbench/ide-editor-and-notebook @1, devtools/static-analysis-and-linting @3

### gpg.ssh.allowedSignersFile
**Short:** Git config key that points to the file of trusted SSH public keys used to verify SSH-signed commits and tags.
**Kind:** api
**Lang:** *
**Roles:** workbench/version-control-and-code-hosting @1, security/secrets-and-cryptography @2

### GraphiQL
**Short:** In-browser GraphQL IDE for exploring a schema, autocompleting and running queries against any GraphQL endpoint.
**Kind:** tech
**Lang:** *
**Roles:** workbench/api-client-and-http-debugging @1, apis-frameworks/rpc-graphql-and-streaming @2

It loads the schema by introspection and gives you autocompletion, a documentation pane, a variables and headers editor, and a run button, so exploring an unfamiliar GraphQL API needs no client code. Most GraphQL servers, including Spring for GraphQL, can serve it at a path in development.

Reach for it while designing or learning a schema and for reproducing a query a client reported. Introspection is normally disabled in production for the same reason you would not expose a schema browser, so treat it as a development and staging tool.

### Graphite
**Short:** Tool for stacked pull requests and code review on GitHub.
**Kind:** tech
**Lang:** *
**Roles:** workbench/version-control-and-code-hosting @1
**Link:** https://graphite.dev/

### GraphQL Playground
**Short:** Browser IDE for GraphQL: schema docs, autocomplete and an interactive query console.
**Kind:** tech
**Lang:** *
**Roles:** workbench/api-client-and-http-debugging @1, apis-frameworks/rpc-graphql-and-streaming @2

It was the fork of GraphiQL that most GraphQL servers embedded for a while, adding tabs, a
persisted history, editable HTTP headers and a dark theme, all driven by an introspection
query against the endpoint. It is no longer maintained: the project was retired and its
improvements were folded back into GraphiQL 2, with Apollo Sandbox as the other successor.

Treat it as a legacy dependency to remove rather than something to add. If you find it wired
into a server, the replacement is GraphiQL or Apollo Sandbox, both of which do the same job
with current dependencies. The reason to care beyond tidiness is that any embedded IDE
requires introspection to be enabled on the endpoint it points at, which is not something you
want left switched on in production.

### Graphviz
**Short:** Graph drawing tool that go tool pprof needs to render its graph view.
**Kind:** tech
**Lang:** *
**Roles:** workbench/issue-tracking-and-docs @1, observability/profiling-and-performance @3

### grpcui
**Short:** Web UI for exploring and calling gRPC services via reflection; the gRPC analogue of a REST client.
**Kind:** tech
**Lang:** *
**Roles:** workbench/api-client-and-http-debugging @1, apis-frameworks/rpc-graphql-and-streaming @2

It starts a local web server that fetches the service catalogue by reflection, or from a
descriptor set you pass, and renders a form per method: fields become inputs typed by the
protobuf schema, so you fill in a request without writing JSON and see the response, the
status code and the metadata rendered structurally. Streaming methods are supported, with
successive messages shown as they arrive.

Reach for it when handing a service to someone who does not want to learn the schema — QA, a
front-end developer, a support engineer — since the form is self-documenting in a way a
command line is not. The costs are that it needs reflection enabled or a descriptor file on
hand, and that it is an interactive tool with nothing to commit: for anything repeatable,
`grpcurl` in a script is the better artifact.

### grpcurl
**Short:** Command-line gRPC client; calls services from a .proto file or server reflection, the curl of gRPC.
**Kind:** tech
**Lang:** *
**Roles:** workbench/api-client-and-http-debugging @1, apis-frameworks/rpc-graphql-and-streaming @2, devtools/testing-and-mocking @3

It calls a gRPC service from the shell: `list` enumerates services, `describe` prints a method's message types, and `-d` sends a request body as JSON which grpcurl converts to protobuf and back. It gets the schema either from the server's reflection service or, when reflection is disabled, from `.proto` files or a compiled descriptor set passed with `-proto` or `-protoset` -- which is the first thing to check when it cannot find your method. Because gRPC is binary over HTTP/2, curl is not a usable substitute, so this is the tool for confirming a service is up, reproducing a bad request, or checking TLS and metadata handling from outside the application. Reach for it during development and incident debugging, and enable reflection in non-production environments to make it far more pleasant to use.

### HackerRank
**Short:** Technical assessment platform with coding tests and live interview environments.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ide-editor-and-notebook @1

### Hoppscotch
**Short:** Open-source web client for REST, GraphQL and WebSocket APIs.
**Kind:** tech
**Lang:** *
**Roles:** workbench/api-client-and-http-debugging @1
**Link:** https://hoppscotch.io/

### httpie
**Short:** Human-friendly CLI HTTP client with JSON formatting and TLS/handshake inspection, used to poke endpoints by hand.
**Kind:** tech
**Lang:** *
**Roles:** workbench/api-client-and-http-debugging @1, apis-frameworks/web-framework-and-http-client @2, devtools/testing-and-mocking @3, runtime-systems/io-networking-and-syscalls @3

The point of `httpie` is that the common case is short: `http POST api.example.com/users name=ada role=admin` builds a JSON body, sets the content type, and pretty-prints and colorizes the response, where the curl equivalent needs several flags and a hand-written body. `--verbose` prints the full request alongside the response so you can see exactly which headers went out, and sessions persist cookies and auth between invocations. Reach for it when exploring or debugging an API by hand; keep `curl` for scripts and containers, since it is present everywhere and its flags are what every runbook already assumes.

### Husky
**Short:** Node.js git hook manager that wires lint, format and test commands into commit and push hooks.
**Kind:** tech
**Lang:** js
**Roles:** workbench/version-control-and-code-hosting @1, devtools/static-analysis-and-linting @2

Husky writes git's `core.hooksPath` to a checked-in directory, so hooks are versioned with the repository and installed for everyone by an ordinary `npm install` rather than by each developer copying scripts into `.git/hooks`. A hook is just a shell script in that directory, usually invoking `lint-staged` so formatters and linters run against staged files only, or `commitlint` to reject a commit message that breaks the Conventional Commits format.

It is the JavaScript ecosystem's answer to the problem; `pre-commit` is the language-agnostic one and manages tool installation as well. Either way the local hook is a convenience, not a gate — `--no-verify` bypasses it — so the same checks must run in CI.

### Insomnia
**Short:** Desktop API client for composing and replaying HTTP, GraphQL and gRPC requests against a running service.
**Kind:** tech
**Lang:** *
**Roles:** workbench/api-client-and-http-debugging @1, devtools/testing-and-mocking @2, apis-frameworks/web-framework-and-http-client @3

A desktop client organised around workspaces, environments and request chaining: a response can be templated into a later request through a tag, so an auth token captured from a login flows into subsequent calls without manual copying, and OAuth 2, JWT and client-certificate auth are built in. Beyond REST it speaks GraphQL with schema-driven completion, gRPC from a `.proto` or reflection, WebSocket and SSE, and it can generate config for Kong from an OpenAPI spec.

Reach for it as a lighter, less account-driven alternative to Postman for exploring an API. If keeping collections in git and reviewing them in pull requests matters more than the GUI, Bruno stores everything as plain files by design.

### IntelliJ IDEA
**Short:** JetBrains IDE with code generation, refactoring, inspections and debuggers including a stream-stage trace debugger.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ide-editor-and-notebook @1, devtools/static-analysis-and-linting @3, observability/profiling-and-performance @3

The IDE builds a resolved index of the project, so navigation, find-usages, and refactorings like rename, extract method and change signature operate on the type graph rather than on text — which is why they are safe across a large codebase in a way that search-and-replace is not. Inspections flag likely bugs as you type, and generation covers the boilerplate that is easy to get subtly wrong, notably `equals`/`hashCode`/`toString` from selected fields.

Its debugger is the part worth learning deliberately: conditional and field-watch breakpoints, expression evaluation in a paused frame, and the stream trace view, which shows the elements entering and leaving each stage of a Stream pipeline — the fastest way to find which `filter` or `flatMap` dropped what you expected. Community Edition covers Java and Kotlin; Ultimate adds the Spring, JPA, HTTP client and database tooling.

### IntelliJ Stream Trace Debugger
**Short:** IntelliJ debugger view that shows the elements entering and leaving each stage of a Java Stream pipeline.
**Kind:** tech
**Lang:** java
**Roles:** workbench/ide-editor-and-notebook @1, observability/profiling-and-performance @3

Pause on a line containing a stream pipeline, open the trace view, and the IDE re-evaluates the pipeline while recording what each stage received and emitted, then draws the elements as columns with lines linking an input to the output it produced. A `filter` that dropped everything, a `flatMap` that fanned out more than expected, a `distinct` collapsing on the wrong `equals` — each is visible as a stage where the column empties or changes shape.

It exists because a stream is a single expression with no intermediate variables to inspect, so the usual debugger technique of stepping and watching does not apply. Note that it re-runs the pipeline to collect the trace, so a stream over a consumed source or with side-effecting stages will not behave identically.

### IntelliJ structural replace
**Short:** IntelliJ feature matching and rewriting code by AST pattern, e.g. finding == comparisons on reference types.
**Kind:** tech
**Lang:** java
**Roles:** workbench/ide-editor-and-notebook @1, devtools/static-analysis-and-linting @2

Structural search matches on the parsed syntax tree rather than on characters: a template such as `$a$ == $b$` with a filter constraining `$a$` to a reference type finds every reference comparison regardless of spacing, comments or line breaks, and structural replace rewrites each match to a supplied template. Variables can be constrained by type, name regex, occurrence count and whether they are read or written.

That is the difference from a regex sweep, which cannot tell a match inside a string literal or a comment from real code and cannot reason about types at all. Reach for it for a mechanical migration across a large codebase — a deprecated API, an idiom the team has abandoned — and always review the preview list before applying, because a too-loose template matches more than you meant.

### IPython autoawait
**Short:** IPython/Jupyter feature allowing top-level await in a cell because the notebook already runs an event loop.
**Kind:** api
**Lang:** python
**Roles:** workbench/ide-editor-and-notebook @1, runtime-systems/concurrency-and-async @2

### iTerm2
**Short:** Terminal emulator for macOS with split panes, profiles and shell integration.
**Kind:** tech
**Lang:** *
**Roles:** workbench/terminal-and-shell @1
**Link:** https://iterm2.com/

### JetBrains Junie
**Short:** JetBrains coding agent that runs inside its IDEs.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1
**Link:** https://www.jetbrains.com/junie/

### JGit
**Short:** Pure-Java Git implementation; Spring Cloud Config Server uses it to clone and pull the config repository.
**Kind:** tech
**Lang:** java
**Roles:** workbench/version-control-and-code-hosting @1

A pure-Java reimplementation of git — object database, packfiles, refs, index, merge and rebase, and the HTTP and SSH transports — exposed both as a low-level object API and as a fluent porcelain layer where `Git.cloneRepository()` or `git.pull().call()` mirrors the command line. Because it runs in-process there is no forked binary, no shell quoting, and no git installation required on the host.

That is why it underpins Eclipse's git support, Gerrit, and Spring Cloud Config Server, which clones and pulls a configuration repository at run time. It lags the C implementation on newer features and on raw performance for very large repositories, so a build tool that can simply shell out to `git` usually should.

### Jira
**Short:** Atlassian issue tracker; in ops workflows it is where postmortem action items are filed and chased to done.
**Kind:** tech
**Lang:** *
**Roles:** workbench/issue-tracking-and-docs @1, observability/alerting-and-incident-response @2

Its role in an operations workflow is narrow and specific: the retrospective produces action items, and each becomes an issue with an owner, a priority and a due date in the team's ordinary backlog, so remediation competes for planning attention alongside feature work instead of living in a document nobody reopens. Incident tooling generally creates these issues automatically and links them back to the incident record.

Reach for it because incident processes fail at follow-through far more often than at response, and a tracker with a review cadence is the only durable fix. Label incident-derived items so completion rate stays measurable, since otherwise they disappear into a large backlog. Any tracker the team already uses does this job equally well, and Linear is the common alternative; reviewing the list matters more than the product.

### jshell
**Short:** The JDK's REPL for evaluating Java snippets interactively without a build.
**Kind:** tech
**Lang:** java
**Roles:** workbench/terminal-and-shell @1

Typing `jshell` opens a REPL that evaluates Java snippets — expressions, statements, declarations — with no class, no `main` and no build; it prints the value and inferred type of each expression, keeps history, and lets you redefine a method and carry on. `/env --class-path` puts a jar on the path so you can poke at a real library, and `/save` and `/open` move a session to and from a file.

It is the fastest way to settle a small question with certainty instead of a guess: what a `Cipher` transformation string actually accepts, how a regex behaves on an edge case, whether `LocalDate` rounds the way you assumed. It is not a testbed for anything concurrent or long-running — that still belongs in a real project.

### Jujutsu
**Short:** Version control system that works on Git repositories and treats every change as an editable commit.
**Kind:** tech
**Lang:** *
**Roles:** workbench/version-control-and-code-hosting @1
**Link:** https://jj-vcs.github.io/jj/

### Kiro
**Short:** AWS agentic IDE that builds code from written specs.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1
**Link:** https://kiro.dev/

### Kreya
**Short:** Desktop GUI gRPC client that builds requests from a .proto file or server reflection.
**Kind:** tech
**Lang:** *
**Roles:** workbench/api-client-and-http-debugging @1, apis-frameworks/rpc-graphql-and-streaming @2

It builds the request form from the schema — a `.proto` file, a compiled descriptor set, or
server reflection — and adds the things a repeated workflow needs: environments with
variables, saved request collections, scripted pre-request steps for fetching a token, and
gRPC streaming support alongside REST and OpenAPI in the same workspace.

Reach for it when someone works against a gRPC API all day and wants stored requests and
environment switching rather than reconstructing a command line each time. The costs are that
collections are a parallel artifact that can drift from the schema, that team collaboration
features sit behind the paid tier, and that a desktop tool contributes nothing to CI. Pair it
with `grpcurl` for anything that must be reproducible or automated.

### lazygit
**Short:** Terminal UI for git.
**Kind:** tech
**Lang:** *
**Roles:** workbench/version-control-and-code-hosting @1
**Link:** https://github.com/jesseduffield/lazygit

### Linear
**Short:** Issue tracker used to carry postmortem action items and engineering work to completion.
**Kind:** tech
**Lang:** *
**Roles:** workbench/issue-tracking-and-docs @1, observability/alerting-and-incident-response @2

Its part in an operations workflow is the same as any tracker's: retrospective action items become issues with owners, created automatically by the incident tool so nothing depends on someone remembering. What differs is deliberate constraint, since cycles, a triage inbox and enforced states mean remediation work gets scheduled into an iteration rather than accumulating in an unbounded backlog nobody grooms.

Reach for it because incident processes fail at follow-through far more often than at response, and the durable fix is putting the work where the team already plans. Keep a label or project for incident-derived items so completion rate stays visible, otherwise they vanish among feature tickets. Jira does the same job, and which one you use matters far less than actually reviewing the list.

### lldb
**Short:** LLVM native debugger for C, C++ and Swift, used to read a core dump when a crash is in C code.
**Kind:** tech
**Lang:** cpp
**Roles:** workbench/ide-editor-and-notebook @1, observability/profiling-and-performance @3

### Lokalise
**Short:** Translation management service that syncs app string files with translators and returns localized files.
**Kind:** tech
**Lang:** *
**Roles:** workbench/issue-tracking-and-docs @1, frontend/browser-platform-apis @3

### Lovable
**Short:** Builder that turns a prompt into a full-stack web app.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1
**Link:** https://lovable.dev/

### marimo
**Short:** Reactive Python notebook stored as a plain .py file.
**Kind:** tech
**Lang:** python
**Roles:** workbench/ide-editor-and-notebook @1
**Link:** https://marimo.io/

### Mermaid
**Short:** Text-based diagram language that GitHub renders in Markdown.
**Kind:** tech
**Lang:** js
**Roles:** workbench/issue-tracking-and-docs @1

### Microsoft Teams
**Short:** Chat platform used as the incident war room and notification channel, with bots wiring alerts into threads.
**Kind:** tech
**Lang:** *
**Roles:** workbench/issue-tracking-and-docs @1, observability/alerting-and-incident-response @2

In an incident process the useful property is that a channel is both the coordination surface and the record: declaring an incident opens a dedicated channel, responders work there, and the timestamped transcript becomes the raw material for the postmortem timeline instead of somebody reconstructing it from memory. Alerting tools reach it through incoming webhooks or a bot, so a Grafana or PagerDuty notification lands as a card in the right channel with links back to the dashboard, and a meeting attached to the channel gives you a voice bridge without leaving the tool. The failure mode is routing everything into one channel until people mute it -- keep the urgent page on a pager and leave chat for the informational stream and the coordination. Reach for it when the organisation already runs on Teams; the value comes from the discipline of channel-per-incident, not from the product.

### mini-swe-agent
**Short:** Minimal software engineering agent from the SWE-agent team that runs only bash commands, used as a harness for evals and RL.
**Kind:** tech
**Lang:** python
**Roles:** workbench/ai-coding-agent @1, llm-apps/agentic-environments @2

### Mintlify
**Short:** Hosted platform that builds developer documentation from Markdown.
**Kind:** tech
**Lang:** *
**Roles:** workbench/issue-tracking-and-docs @1
**Link:** https://www.mintlify.com/

### Miro
**Short:** Online collaborative whiteboard; in this repo it is the canvas a distributed team runs an event storming session on.
**Kind:** tech
**Lang:** *
**Roles:** workbench/issue-tracking-and-docs @1

An effectively unbounded shared canvas with sticky notes, frames, connectors and live multi-user cursors. Event storming needs very little more than that: enough wall to hold a domain's worth of notes, a colour convention everyone can see being applied in real time, and an artifact that still exists after the session, which a physical wall does not give you without someone photographing it.

Reach for it when the people modelling a domain are not in the same room. The costs are the ones any remote board has -- it loses the everyone-standing-at-the-wall quality co-located teams prefer, and a board becomes unreadable once the note count grows unless someone is disciplined about frames and naming.

### mitmproxy
**Short:** Interactive TLS-intercepting proxy for inspecting, replaying and rewriting HTTP traffic while debugging a client.
**Kind:** tech
**Lang:** *
**Roles:** workbench/api-client-and-http-debugging @1, traffic-edge/proxy-and-load-balancer @2, runtime-systems/io-networking-and-syscalls @2, devtools/testing-and-mocking @3

It sits between client and server and generates a certificate per host on the fly from its own certificate authority, so once that authority is trusted by the client the session is decrypted, inspected and re-encrypted onwards, making every request and response visible. It runs as an interactive terminal application, a web interface or a headless runner, and its addon API lets Python hooks rewrite headers, inject faults, delay or replay traffic, which turns it from a viewer into a test harness.

Reach for it when the client is not yours to instrument, such as a mobile app or a vendor SDK, and you need to see exactly what it sends, or to fake a backend response. Two constraints decide whether it works at all: certificate pinning defeats interception by design, and it is a debugging tool rather than a production proxy. Treat any capture as containing credentials, because it usually does.

### MkDocs
**Short:** Static site generator that builds project documentation from Markdown.
**Kind:** tech
**Lang:** python
**Roles:** workbench/issue-tracking-and-docs @1
**Link:** https://www.mkdocs.org/

### MongoDB Compass
**Short:** Official MongoDB GUI for browsing collections, building queries, analyzing schemas and reading explain plans.
**Kind:** tech
**Lang:** *
**Roles:** workbench/database-client @1, data-stores/document @2, observability/profiling-and-performance @2

Connect with a URI and you get collection browsing, an aggregation-pipeline builder that previews each stage's output, index listing and creation, and a schema view that samples documents to show which fields exist, their types and how often. The explain plan view is the payoff: it shows whether a query used an index or fell back to a collection scan, and how many documents it examined versus returned.

Reach for it when diagnosing a slow query, meeting an undocumented collection, or checking an index actually gets used before shipping. Routine and scripted work still belongs in `mongosh` or the driver.

### mongosh
**Short:** MongoDB's official shell: query, explain() plan inspection, index and schema analysis.
**Kind:** tech
**Lang:** *
**Roles:** workbench/database-client @1, data-stores/document @2, observability/profiling-and-performance @2

The modern shell is a Node.js REPL with the full JavaScript language available, so a query, a loop over its cursor and a bulk write can be one script, and the same file runs non-interactively from CI. It replaced the legacy shell and adds syntax highlighting, completion and better error messages while keeping the same collection API the drivers mirror.

The reason to know it well is diagnosis. Running a query with execution statistics shows whether it used an index and how many documents were examined against how many were returned, the current-operation view finds what is blocking everything else, and index statistics reveal indexes that exist but are never used. Keep destructive one-liners out of production sessions: there is no undo, and an update without a filter reaches every document.

### MURAL
**Short:** Online collaborative whiteboard in the same category as Miro, distinguished by facilitation features for running a workshop.
**Kind:** tech
**Lang:** *
**Roles:** workbench/issue-tracking-and-docs @1

Same shape as Miro -- an infinite canvas of sticky notes, frames and connectors edited by many people at once -- with the product's emphasis on the person running the session rather than the artifact: a private mode so participants write their own notes before seeing anyone else's, timers to box an activity, and voting to converge on what matters.

That emphasis is the reason to pick it over the alternative for a structured workshop such as event storming, where the order of divergence and convergence is the method rather than an accident. For a board that mostly gets drawn on and referred to later the two are interchangeable, and the real decision is usually which one the organisation already licenses.

### MySQL Workbench
**Short:** MySQL's GUI client for schema design, query editing and visual EXPLAIN plans against a live server.
**Kind:** tech
**Lang:** *
**Roles:** workbench/database-client @1, observability/profiling-and-performance @2, data-stores/relational @3

Oracle's official desktop client, and its distinguishing features are the modelling and administration halves rather than the SQL editor. It reverse-engineers a live schema into an EER diagram, lets you edit the model, and forward-engineers the ALTER script to reconcile the two; the admin side exposes users and privileges, server variables, and a performance dashboard reading `performance_schema` and `sys`.

For query work the visual explain is what you open it for: it renders the plan as a diagram with cost and row estimates per node, and a full table scan or a missing index is visible without parsing `EXPLAIN FORMAT=JSON` by eye. It is MySQL-only and can be slow on very large schemas; DBeaver or DataGrip are the multi-engine alternatives.

### Neo4j Browser
**Short:** Neo4j's web workbench for running Cypher and visualizing the returned subgraph.
**Kind:** tech
**Lang:** *
**Roles:** workbench/database-client @1, data-stores/graph-db @2

The browser is a web application served by the database itself: you connect over Bolt, type Cypher into a command bar, and results come back as a rendered subgraph you can expand node by node, or as a table, or as raw JSON. Labels get colours and captions you set in the UI, and built-in commands report indexes, constraints and store statistics, which makes it the usual medium for teaching a graph model to someone new.

Reach for it to explore a graph, sanity-check a model, or profile a query — `PROFILE` returns the operator tree with database hits, which is how you find a traversal that scanned every node because a label index was missing. It renders exactly what you return, so a query without a limit on a large graph buries the canvas, and non-technical exploration is better served by a purpose-built visualisation tool.

### Neovim
**Short:** Vim-based terminal editor with Lua scripting and a built-in LSP client.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ide-editor-and-notebook @1
**Link:** https://neovim.io/

### Notion
**Short:** Workspace for docs, wikis and databases.
**Kind:** tech
**Lang:** *
**Roles:** workbench/issue-tracking-and-docs @1
**Link:** https://www.notion.com/

### OpenAI Codex
**Short:** OpenAI coding agent that runs as a CLI and as cloud tasks, editing and testing code in a sandbox.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1

### OpenAI Codex CLI
**Short:** OpenAI command-line coding agent in Rust that edits and runs code locally under configurable sandbox modes.
**Kind:** tech
**Lang:** rust
**Roles:** workbench/ai-coding-agent @1

### OpenCode
**Short:** Open-source terminal coding agent that works with many model providers.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1
**Link:** https://opencode.ai/

### OpenHands
**Short:** Open-source coding-agent platform you self-host: sandboxed shell, editor and browser for an agent to work in.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1, llm-apps/agent-framework @2

The agent acts through a small event interface -- run a command, edit a file, browse, message the user -- and those actions execute inside a sandboxed container that holds the workspace, while a web interface shows the terminal, the editor, the browser and the event stream as it happens. It is model-agnostic, so you point it at whichever provider or local model you have.

Reach for it when an autonomous coding agent must run on your own infrastructure, with your own model, and you can operate the container layer. The honest comparison is against commercial coding agents: capability depends heavily on the model you choose, and the polish gap is real -- what you get in exchange is inspectable code and no data leaving your environment.

### pgAdmin
**Short:** Open-source administration and query tool for PostgreSQL.
**Kind:** tech
**Lang:** *
**Roles:** workbench/database-client @1
**Link:** https://www.pgadmin.org/

### pgcli
**Short:** Postgres command-line client with autocompletion and syntax highlighting.
**Kind:** tech
**Lang:** *
**Roles:** workbench/database-client @1
**Link:** https://www.pgcli.com/

### pkg.go.dev
**Short:** Go package documentation site that indexes tagged module versions.
**Kind:** tech
**Lang:** go
**Roles:** workbench/issue-tracking-and-docs @1

### Plandex
**Short:** Terminal coding agent that plans a change set first and checkpoints work so edits can be reviewed or rolled back.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1, llm-apps/agent-framework @2

Work is organised as a version-controlled plan: files are added to context explicitly, proposed changes accumulate in a sandbox separate from your working tree, and you review, apply or roll back at plan granularity, with branches and history over the plan itself. Long tasks are decomposed into subtasks it works through, and it can execute commands and iterate on failures.

Reach for it for large multi-file changes where you want a reviewable, revertible change set before anything touches your tree. The sandbox and plan machinery is ceremony for a one-file edit, so the smaller the change the less it earns; a terminal agent that commits directly to git gives the same undo with less structure.

### PlantUML
**Short:** Text-based UML tool that draws every UML diagram type.
**Kind:** tech
**Lang:** java
**Roles:** workbench/issue-tracking-and-docs @1

### Port
**Short:** Commercial internal developer portal: a service catalog, scorecards and self-service actions for platform teams.
**Kind:** tech
**Lang:** *
**Roles:** workbench/issue-tracking-and-docs @1, platform-delivery/ci-cd-and-release @2

Port is a hosted internal developer portal built around a data model you define: you declare blueprints such as service, environment, deployment and cloud resource together with their relations, then ingest real state into them from Kubernetes, cloud providers, Git, CI and incident tools. On top of that graph sit scorecards, which grade every entity against rules such as having an owner, a readme, alerting and a recent deploy, and self-service actions, which expose a form that triggers a backend workflow like scaffolding a service or provisioning a database.

Reach for it when you want a catalogue and self-service without maintaining an application, which is the main difference from Backstage, since the model is configured rather than coded and stands up in days rather than a quarter. What you accept is a commercial dependency, a vendor-defined extension model, and the failure mode every portal shares: an ingestion pipeline nobody maintains produces a catalogue nobody trusts.

### POSIX sh
**Short:** The POSIX-standard shell language; the interpreter available in minimal container images where bash is absent.
**Kind:** spec
**Lang:** *
**Roles:** workbench/terminal-and-shell @1

The POSIX shell command language is the intersection every conforming shell implements: parameter expansion, command substitution, pipelines, `test`, functions and positional parameters, without bash's arrays, `[[ ]]`, `local`, process substitution or `${var,,}`. On Debian and Ubuntu `/bin/sh` is dash and on Alpine it is BusyBox ash, so a script whose shebang says `#!/bin/sh` gets that reduced language regardless of whether bash exists on the machine.

That is the practical trap: a script developed on macOS or in a Debian container where `/bin/sh` happens to behave, then failing in a distroless or Alpine image on a bashism. Either commit to POSIX and check with `shellcheck -s sh`, or declare `#!/usr/bin/env bash` and make sure the image contains it.

### Postico
**Short:** PostgreSQL client for macOS.
**Kind:** tech
**Lang:** *
**Roles:** workbench/database-client @1
**Link:** https://eggerapps.at/postico2/

### Postman
**Short:** GUI client for exercising REST and gRPC APIs, with saved collections, environments and scripted assertions.
**Kind:** tech
**Lang:** *
**Roles:** workbench/api-client-and-http-debugging @1, devtools/testing-and-mocking @2, apis-frameworks/data-formats-and-api-contracts @3

Requests are saved into collections with folders, variables and per-environment values, so the same call runs against local, staging and production by switching an environment instead of editing URLs. Pre-request and test scripts run JavaScript around each call -- capture a token from a login response into a variable, assert a status code and response shape afterwards -- and a whole collection can be executed headlessly by Newman, which is how those assertions become a CI smoke test. It imports and generates OpenAPI, and speaks gRPC (building a request from a `.proto` file or from server reflection), GraphQL and WebSocket, not only REST. Reach for it to explore and share an API and to keep a runnable example of every endpoint; treat it as a client and a light test harness, not as your API documentation or your load-testing tool.

### PowerShell
**Short:** Cross-platform shell that passes objects between commands.
**Kind:** tech
**Lang:** *
**Roles:** workbench/terminal-and-shell @1
**Link:** https://learn.microsoft.com/powershell/

### Proxyman
**Short:** Native macOS proxy that captures and edits HTTP and HTTPS traffic.
**Kind:** tech
**Lang:** *
**Roles:** workbench/api-client-and-http-debugging @1
**Link:** https://proxyman.com/

### PyCharm
**Short:** JetBrains IDE for Python, with a debugger, refactoring and notebook support.
**Kind:** tech
**Lang:** python
**Roles:** workbench/ide-editor-and-notebook @1
**Link:** https://www.jetbrains.com/pycharm/

### redis-cli
**Short:** Redis command-line client for key inspection, MONITOR, latency checks and memory analysis.
**Kind:** tech
**Lang:** *
**Roles:** workbench/database-client @1, data-stores/key-value-and-embedded @2, caching/distributed-cache @2, observability/profiling-and-performance @3

Beyond running commands interactively, redis-cli carries the diagnostics you reach for when a cache misbehaves: sampling modes that find the one key holding a gigabyte or the type consuming the memory, latency measurement from where you are standing, a scan mode that iterates keys without the blocking `KEYS` command, and `INFO` for memory, eviction, persistence and replication state. `MONITOR` streams every command the server executes, which is the fastest way to see what an application is genuinely sending — and a real throughput cost, so use it briefly.

The rule tying all of that together is that Redis executes commands on a single thread: anything you run by hand that touches many keys stalls every other client, which is exactly why the sampling variants exist.

### RedisInsight
**Short:** Official Redis GUI for browsing the keyspace and running the profiler, slowlog and memory analysis.
**Kind:** tech
**Lang:** *
**Roles:** workbench/database-client @1, data-stores/key-value-and-embedded @2, observability/profiling-and-performance @3

RedisInsight connects to a standalone, Cluster or Sentinel deployment and gives you a keyspace browser that walks keys with `SCAN` rather than `KEYS`, plus type-aware editors for hashes, sorted sets, streams and JSON, so inspecting a value does not require composing the right command first. Its Workbench runs commands with inline documentation, the profiler is a UI over `MONITOR`, the slowlog view surfaces commands that exceeded the configured threshold, and memory analysis breaks the keyspace down by prefix and type -- the fastest way to find which key pattern is eating the instance. Reach for it when debugging or exploring an instance by hand rather than for anything automated. Note that `MONITOR` streams every command the server executes and costs real throughput, so profile briefly and never leave it running against a busy production node.

### Replit Agent
**Short:** Agent that builds and deploys apps inside Replit.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1
**Link:** https://replit.com/ai

### rust-analyzer
**Short:** Rust language server for editors: completion, inline type hints, go-to-definition and refactors.
**Kind:** tech
**Lang:** rust
**Roles:** workbench/ide-editor-and-notebook @1, devtools/static-analysis-and-linting @2

### RustRover
**Short:** JetBrains IDE for Rust.
**Kind:** tech
**Lang:** rust
**Roles:** workbench/ide-editor-and-notebook @1
**Link:** https://www.jetbrains.com/rust/

### Slack
**Short:** Team chat used as the incident war room and the channel alert bots and non-urgent notifications land in.
**Kind:** tech
**Lang:** *
**Roles:** workbench/issue-tracking-and-docs @1, observability/alerting-and-incident-response @2

In an operations context it plays two roles: the destination alerting systems route non-urgent notifications to, and the place an incident is coordinated. The practice that makes the second useful is a dedicated channel per incident, which keeps the discussion out of the general channels and leaves a timestamped record to build the postmortem from, with bots posting alert context, deploy events and runbook links into the same channel.

What it is not is an alerting system. Grouping, deduplication, escalation and the guarantee that someone acknowledged the page belong in Alertmanager and a paging tool; a message in a channel can be muted, missed or scrolled past, so treat chat alone as insufficient for anything that must wake a human.

### Sourcegraph
**Short:** Code search and navigation across many repositories.
**Kind:** tech
**Lang:** *
**Roles:** workbench/version-control-and-code-hosting @1
**Link:** https://sourcegraph.com/

### Sphinx
**Short:** Documentation generator that builds HTML and PDF from reStructuredText and Markdown.
**Kind:** tech
**Lang:** python
**Roles:** workbench/issue-tracking-and-docs @1
**Link:** https://www.sphinx-doc.org/

### SQL Server Management Studio
**Short:** Microsoft tool to administer and query SQL Server.
**Kind:** tech
**Lang:** *
**Roles:** workbench/database-client @1
**Link:** https://learn.microsoft.com/ssms/

### Starship
**Short:** Prompt for any shell, written in Rust.
**Kind:** tech
**Lang:** *
**Roles:** workbench/terminal-and-shell @1
**Link:** https://starship.rs/

### Structurizr
**Short:** Tool that builds C4 model diagrams from code.
**Kind:** tech
**Lang:** java
**Roles:** workbench/issue-tracking-and-docs @1

### Tabby
**Short:** Self-hosted open-source coding assistant: an on-prem Copilot serving completions from models you control.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1, inference/model-server @2

It is a self-hosted completion server: a single binary serving a code model, with a repository indexer that supplies cross-file context and IDE extensions that talk to your endpoint instead of a vendor's. It runs on CUDA, ROCm or Apple hardware, and can also proxy to a hosted model when you want the deployment shape without local weights.

Reach for it when code cannot leave the network and a hosted assistant is therefore ruled out. The costs are the usual self-hosting trade: completion quality tracks whatever model you can afford to run, which is below the frontier, and a GPU plus the upgrade and monitoring burden is the price of the privacy guarantee.

### TablePlus
**Short:** Native GUI client for relational and NoSQL databases.
**Kind:** tech
**Lang:** *
**Roles:** workbench/database-client @1
**Link:** https://tableplus.com/

### techdocs-cli
**Short:** Backstage CLI that builds and publishes TechDocs.
**Kind:** tech
**Lang:** js
**Roles:** workbench/issue-tracking-and-docs @1

### trunk-based development
**Short:** Branching model where everyone merges small changes to one trunk daily, keeping releases continuous and cheap.
**Kind:** concept
**Lang:** *
**Roles:** workbench/version-control-and-code-hosting @1, platform-delivery/ci-cd-and-release @2

Everyone commits to a single shared branch at least daily, and the branches that exist are short-lived — hours to a day or two — so merge conflicts stay small and integration happens continuously instead of at a painful merge at the end. Because trunk must always be releasable, unfinished work ships disabled behind a feature flag rather than waiting on a branch, which decouples deploying code from releasing behaviour.

The prerequisites are what make or break it: a fast reliable test suite, small reviewable changes, and branch protection so trunk cannot go red. Without them, continuous integration into one branch just distributes the breakage. Release branches are cut from trunk for versioned products and only cherry-picked into, never developed on — that is the difference from GitFlow, whose long-lived branches this model exists to avoid.

### v0
**Short:** Vercel agent that generates React and Next.js apps from prompts.
**Kind:** tech
**Lang:** js
**Roles:** workbench/ai-coding-agent @1
**Link:** https://v0.app/

### valkey-cli
**Short:** Valkey's command-line client and benchmark tool, command-compatible with redis-cli and redis-benchmark.
**Kind:** tech
**Lang:** *
**Roles:** workbench/database-client @1, data-stores/key-value-and-embedded @2, caching/distributed-cache @2

It is the fork's copy of the familiar command-line client, so the interface is the one you already know: interactive command entry, a scan mode that iterates keys without the blocking `KEYS` command, sampling modes that find the single key or the type eating memory, a latency mode that measures round-trip time from where you are standing, and an option to pull a snapshot. A benchmark tool ships alongside it.

Because the protocol is unchanged, the Redis client works against a Valkey server and vice versa, so the choice is mostly about which package your image already has. The same discipline applies as always: `MONITOR` streams every command the server executes and costs real throughput, and any command that touches many keys stalls every other client, because the command loop still runs them one at a time.

### Visual Studio
**Short:** Microsoft IDE for .NET and C++.
**Kind:** tech
**Lang:** csharp,cpp
**Roles:** workbench/ide-editor-and-notebook @1
**Link:** https://visualstudio.microsoft.com/

### Visual Studio Code
**Short:** Microsoft's editor; also a first-class MCP client and coding-agent host through GitHub Copilot chat.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ide-editor-and-notebook @1, workbench/ai-coding-agent @2, llm-apps/tool-use-and-mcp @3

An Electron editor whose architecture is the reason for its reach: language intelligence is not built in but supplied by external servers speaking the Language Server Protocol, and debugging by the Debug Adapter Protocol, so a language gets first-class support by implementing a protocol rather than by anyone writing an editor plugin. Extensions run in a separate host process, and Remote Development runs that host inside a container, a WSL distribution or over SSH while the UI stays local.

It is also where much of the current agentic tooling lands first: Copilot Chat hosts coding agents in the editor, and it acts as an MCP client so an agent can reach external tools. For deep Java or Kotlin refactoring, a full IDE's resolved project model still does more than a language server can.

### Warp
**Short:** Terminal that groups output into blocks and has built-in AI agents.
**Kind:** tech
**Lang:** *
**Roles:** workbench/terminal-and-shell @1
**Link:** https://www.warp.dev/

### WebSocket King
**Short:** Browser client for hand-testing WebSocket endpoints: connect, send frames and watch the traffic.
**Kind:** tech
**Lang:** *
**Roles:** workbench/api-client-and-http-debugging @1, devtools/testing-and-mocking @2, apis-frameworks/rpc-graphql-and-streaming @2

A browser-based client for hand-testing a WebSocket endpoint: enter a `ws://` or `wss://` URL and any headers or subprotocol, connect, then send frames — saved as reusable messages — and watch the full bidirectional traffic log with timestamps and direction. Because the connection originates from the browser, the same origin, cookie and TLS rules your real client faces apply, so it also exposes handshake failures a command-line tool would not reproduce.

Use it for exploration and for reproducing a reported problem interactively: confirming the upgrade handshake succeeds, checking what the server pushes after a subscribe frame, watching ping and pong behaviour. It is manual, so anything repeatable belongs in an automated test — a `WebSocketClient` in the service's own suite, or `websocat` in a script.

### WebStorm
**Short:** JetBrains IDE for JavaScript and TypeScript.
**Kind:** tech
**Lang:** js
**Roles:** workbench/ide-editor-and-notebook @1
**Link:** https://www.jetbrains.com/webstorm/

### WezTerm
**Short:** Cross-platform terminal that renders on the GPU and is configured in Lua.
**Kind:** tech
**Lang:** *
**Roles:** workbench/terminal-and-shell @1
**Link:** https://wezterm.org/

### Windows Terminal
**Short:** Microsoft tabbed terminal for Windows that hosts PowerShell, cmd and WSL.
**Kind:** tech
**Lang:** *
**Roles:** workbench/terminal-and-shell @1
**Link:** https://github.com/microsoft/terminal

### Windsurf
**Short:** Agentic IDE with the Cascade agent, renamed Devin Desktop.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ai-coding-agent @1
**Link:** https://devin.ai/desktop

### wscat
**Short:** Command-line WebSocket client for connecting to and poking a raw WebSocket endpoint by hand.
**Kind:** tech
**Lang:** *
**Roles:** workbench/api-client-and-http-debugging @1, apis-frameworks/rpc-graphql-and-streaming @2, devtools/testing-and-mocking @3

Installed from npm, it opens a WebSocket connection from the terminal with `wscat -c ws://host/path` and gives you a prompt: what you type is sent as a frame, whatever arrives is printed, and `-H` adds headers such as an `Authorization` token used during the handshake. That is enough to answer the questions that come first in any WebSocket problem -- does the upgrade succeed, is the token accepted, does the server push anything unprompted, and is the connection being closed with which code. It also has a listen mode that runs a trivial server, useful when you need something that definitely works to point a client at. Reach for it to poke a raw endpoint by hand; if your server speaks a subprotocol such as STOMP or socket.io, wscat shows only the raw frames, so anything past the handshake needs a protocol-aware client.

### xargs
**Short:** Shell tool building command lines from stdin, with -P to run the resulting commands in parallel.
**Kind:** tech
**Lang:** *
**Roles:** workbench/terminal-and-shell @1, runtime-systems/memory-processes-and-os @3

It reads whitespace- or newline-separated items from stdin and appends them as arguments to a command, batching as many as fit within the system's argument-length limit and re-invoking as needed — which is precisely what a naive `cmd $(find ...)` cannot do, since that fails outright with an argument list too long. `-P N` runs the batches concurrently, turning a serial loop into N-way parallelism with no job-control code.

The correctness rule is one pairing: `find -print0` with `xargs -0`, using NUL as the separator, because the default splits on whitespace and mangles any filename containing a space or a quote. Also use `-r` so an empty input does not run the command with no arguments, and `-n` to control how many items go into each invocation.

### Zed
**Short:** Code editor written in Rust, with real-time collaboration.
**Kind:** tech
**Lang:** *
**Roles:** workbench/ide-editor-and-notebook @1
**Link:** https://zed.dev/

### Zellij
**Short:** Terminal workspace and multiplexer with layouts and plugins.
**Kind:** tech
**Lang:** *
**Roles:** workbench/terminal-and-shell @1
**Link:** https://zellij.dev/

### zsh
**Short:** Unix shell with completion and plugins, the default on macOS.
**Kind:** tech
**Lang:** *
**Roles:** workbench/terminal-and-shell @1
**Link:** https://www.zsh.org/
