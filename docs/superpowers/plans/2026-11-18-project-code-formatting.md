# Project Code Formatting Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply consistent, behavior-neutral formatting across the project's source code and add one root-level format/check workflow.

**Architecture:** Use Prettier for web, TypeScript, JSON, HTML, Markdown, and YAML files; use `shfmt`, `pg_format`, and Taplo for Shell, PostgreSQL SQL, and TOML. A root shell runner will invoke only project files, explain missing formatter prerequisites, and support both write and check modes.

**Tech Stack:** Node.js/npm, Prettier, `shfmt` v3.14.1, pgFormatter v5.11, Taplo CLI, EditorConfig, existing Vitest/Oxlint/TypeScript/Vite/Supabase tooling.

**Spec:** `docs/superpowers/specs/2026-11-18-project-code-formatting-design.md`

## Global Constraints

- Formatting must not change business logic, database behavior, credentials, or runtime configuration.
- Use two-space indentation and LF line endings; keep the current TypeScript style of single quotes and no semicolons.
- Exclude lockfiles, dependencies, build output, generated files, local environment files, Playwright artifacts, output reports, and binary assets.
- Pin npm formatter dependencies through the root package manifest and lockfile; document exact external formatter versions and installation steps.

## Review Focus

- Paths containing spaces or non-ASCII characters must be passed safely; cover with a runner fixture that includes such a filename.
- Local secret/environment files and generated/output directories must remain untouched; cover with sentinel fixture files and assert unchanged contents.
- Missing external formatters must fail before modifying files and print their install instructions; cover with a PATH containing only test stubs.
- PostgreSQL migrations and seed/test SQL must use the PostgreSQL dialect and remain unchanged after a second format check; verify `format:check` twice and run Supabase SQL tests when local Supabase is available.
- A completed formatting pass must leave all supported files clean; verify the root check command after formatting.

---

### Task 1: Add the formatter toolchain and safe root commands

**Files:**
- Create: `.editorconfig`
- Create: `.prettierrc.json`
- Create: `.prettierignore`
- Create: `scripts/format-project.sh`
- Create: `scripts/test-format-project.sh`
- Create: `CONTRIBUTING.md`
- Modify: `package.json`
- Modify: `package-lock.json`

**Interfaces:**
- Consumes: the existing root npm package and its `scripts/` directory.
- Produces: `npm run format` and `npm run format:check`; `scripts/format-project.sh write|check [target-root]` must format or check only eligible files below the target root (defaults to the repository root) and exit nonzero with actionable guidance when required tools are missing.

- [x] **Step 1: Write runner tests** in `scripts/test-format-project.sh` using a temporary project fixture passed through the runner's optional target-root argument. Assert paths with spaces/non-ASCII are handled, excluded secret/generated files remain unchanged, check mode returns nonzero for an unformatted eligible file, and missing formatter commands are reported before any fixture file is changed.
- [x] **Step 2: Run the runner tests and verify they fail** because the formatter runner does not exist yet.
- [x] **Step 3: Add root formatter dependencies and rules.** Pin Prettier and Taplo in root `package.json`; configure Prettier with `semi: false`, `singleQuote: true`, `tabWidth: 2`, `printWidth: 100`, `trailingComma: all`, and `endOfLine: lf`. Add EditorConfig rules and ignore lockfiles, dependencies, build output, local environment files, reports, generated files, and binaries.
- [x] **Step 4: Implement `scripts/format-project.sh write|check [target-root]`.** Use null-delimited file enumeration; use Prettier for supported frontend/README/config files, `shfmt -i 2 -ci -sr` for Shell, `pg_format -u 1 -s 2` for lowercase PostgreSQL SQL with two-space indentation, and `taplo fmt --option indent_string='  '` for TOML. Check mode must not modify files; SQL check mode compares formatter output to each input. Pin required external CLI versions in `CONTRIBUTING.md` and report how to install a missing tool.
- [x] **Step 5: Add root npm scripts and contributor instructions.** Set `format` to invoke the runner in write mode and `format:check` in check mode. Document the supported file types, excluded files, formatter prerequisites, and commands in `CONTRIBUTING.md`.
- [x] **Step 6: Run the runner tests and verify they pass.** Run `bash scripts/test-format-project.sh`; expected output reports all fixture cases passed.

### Task 2: Format project sources and verify the repository

**Files:**
- Format eligible source/configuration files under `web/`, `services/mqtt-bridge/`, `supabase/`, `infra/`, `scripts/`, and the root, while honoring `.prettierignore` and the explicit exclusions in the design.

**Interfaces:**
- Consumes: `npm run format` and `npm run format:check` from Task 1.
- Produces: all eligible project files formatted once, with a repeatable clean check and no behavior changes.

- [x] **Step 1: Capture baseline verification** by running `npm --prefix web test`, `npm --prefix web run lint`, `npm --prefix web run build`, `npm --prefix services/mqtt-bridge test`, and `npm --prefix services/mqtt-bridge run build`; record any pre-existing failures without changing unrelated code.
- [x] **Step 2: Run `npm run format`** and review the file list to ensure only eligible source/config files changed; do not stage or commit unrelated user files.
- [x] **Step 3: Run `npm run format:check` twice** and `git diff --check`; expected result is a clean formatting check and no whitespace errors.
- [x] **Step 4: Re-run all baseline tests, lint, and builds.** When the local Supabase database is already available, also run `npx supabase test db`; do not start or mutate remote Supabase as part of formatting verification.
- [x] **Step 5: Review `git status --short` and report the eligible file count and any unrelated pre-existing failures.** Most project source files were untracked at baseline, so Git cannot isolate a formatter-only changed-file count.

Verification note: Web tests (85), lint, build, MQTT Bridge tests (27; 1 local integration test skipped), and build passed both before and after formatting. Local `npx supabase test db` ran, but two assertions failed because the local database has 102 readings where test fixtures expect 100; all test files wrap their data changes in a transaction and roll back. No remote Supabase operation was performed.

Formatting coverage: 108 eligible files are covered by the root formatter. The first pass also reformatted two generated JSON state files (`web/test-results/.last-run.json` and `supabase/.temp/linked-project.json`) before their directories were added to the exclusion rules; both directories are now excluded and protected by runner fixtures.

Final review: an independent read-only review found no remaining Critical, Important, or Minor issues after guardrail fixes.
