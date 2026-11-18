# Project Code Formatting Design

## Intent

Make the repository easier to read and maintain before publishing it on GitHub by applying one predictable style across its application code and text-based configuration. GitHub does not prescribe one universal code formatter, so the project will define and enforce its own rules.

## Goals

- Keep formatting consistent across the React/Vite frontend, MQTT bridge, Supabase SQL, shell scripts, and text configuration.
- Match the current TypeScript style where practical: two-space indentation, single quotes, no semicolons, and LF line endings.
- Provide root-level `format` and `format:check` commands so contributors can apply or verify the rules consistently.
- Make formatting behavior-neutral; no business logic, database behavior, credentials, or runtime configuration should change.

## Non-goals

- Reorganizing modules, renaming files, or changing runtime behavior.
- Rewriting release notes, README content, or project reports as part of this formatting pass.
- Formatting dependencies, lockfiles, build output, generated files, local environment files, Playwright artifacts, or generated reports.

## Approaches

1. Use only Prettier. It is simple, but does not cover every language used by this repository.
2. Use Prettier for its supported web and documentation formats, `shfmt` for shell, `pg_format` for SQL, and Taplo for TOML. Add a shared EditorConfig and root npm commands. This covers the repository while keeping each language on a purpose-built formatter. **Selected.**
3. Add EditorConfig guidance only. This is low-impact but does not normalize existing files or provide a reliable format check.

## Constraints and decisions

- Follow existing project conventions unless a formatter requires a consistent resolution.
- Keep formatter versions reproducible and make `format:check` fail with a clear message when a required formatter is unavailable.
- Do not include package lockfiles or generated/runtime data in the formatting command.
- Run existing tests, lint, and production builds after formatting to catch accidental edits beyond whitespace/layout.

## Remaining implementation choices

- Select and pin formatter package versions and exact CLI options based on the repository's current Node/tooling setup.
- Add the formatter configuration, ignore rules, root commands, and concise contributor usage instructions.
- Format the eligible source/configuration files and verify the result is clean on a second check run.
