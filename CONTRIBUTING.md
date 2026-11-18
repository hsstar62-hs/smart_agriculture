# Contributing

## Code formatting

Formatting is behavior-neutral and enforced from the repository root. Install Node dependencies with `npm ci`, then install the pinned external formatters:

```bash
install -d "$HOME/.local/bin"
GOBIN="$HOME/.local/bin" go install mvdan.cc/sh/v3/cmd/shfmt@v3.14.1
pgformatter_tmp="$(mktemp -d)"
curl --fail --location https://codeload.github.com/darold/pgFormatter/tar.gz/refs/tags/v5.11 \
  | tar -xz -C "$pgformatter_tmp"
install -d "$HOME/.local/bin/lib"
install -m 755 "$pgformatter_tmp/pgFormatter-5.11/pg_format" "$HOME/.local/bin/pg_format"
cp -R "$pgformatter_tmp/pgFormatter-5.11/lib/pgFormatter" "$HOME/.local/bin/lib/"
rm -rf "$pgformatter_tmp"
export PATH="$HOME/.local/bin:$PATH"
```

Then run:

```bash
npm run format
npm run format:check
```

Prettier handles TypeScript/JavaScript, CSS, HTML, JSON, YAML, and README/CONTRIBUTING Markdown. `shfmt` handles Shell, `pg_format` handles PostgreSQL SQL, and Taplo handles TOML. Lockfiles, dependencies, build output, generated files, local environment files, internal planning documents, Playwright artifacts, reports, and binary assets are excluded.
