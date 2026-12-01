# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

AWS Lambda Layer packaging `puppeteer-core` for use with [sidecar-browsershot](https://github.com/stefanzweifel/sidecar-browsershot). The layer is a ZIP file containing `node_modules/puppeteer-core` in the Lambda-expected `nodejs/` directory structure. It is published to 16 AWS regions.

Works in combination with [shelfio/chrome-aws-lambda-layer](https://github.com/shelfio/chrome-aws-lambda-layer) to run Chromium on AWS Lambda.

## Commands

```shell
npm ci                # Install dependencies (use ci, not install, for reproducible builds)
npm run build         # Build the layer ZIP → dist/sidecar-browsershot-layer.zip
npm run smoke:test    # Verify the ZIP structure and that puppeteer-core can be required
npm run canary:local  # Render a page with the layer + @sparticuz/chromium in the AWS Lambda Node 24 container image (needs Docker)
```

### AWS deployment (requires aws CLI, jq, and configured AWS credentials)

```shell
bin/canary-deploy.sh --stage test --profile <profile>   # Deploy test layer + canary Lambda to us-east-1
bin/canary-invoke.sh --stage test --profile <profile>    # Invoke canary Lambda to verify layer works
bin/publish-layer.sh --stage prod --profile <profile>    # Publish layer to all 16 regions
bin/get-layer-arns.sh --stage prod --profile <profile>   # Fetch latest ARNs from AWS
bin/update-readme-arns.sh --stage prod --profile <profile>  # Update README ARN list
```

All `bin/` scripts accept `--stage <test|prod>`, `--profile <name>`, `--regions "<list>"`, `--canary-region <region>`, and `--dry-run`. Shared configuration lives in `bin/config.sh`.

## Architecture

- **`bin/config.sh`** — Shared configuration (regions, naming conventions, argument parsing) sourced by all other scripts.
- **`bin/create-layer-zip.sh`** — Build script: strips TypeScript types, `.d.ts` files, READMEs, and other unnecessary files from `node_modules`, then creates a compressed ZIP under `dist/` with the `nodejs/node_modules/` directory structure that Lambda expects.
- **`bin/smoke-test-zip.sh`** — Extracts the ZIP to a temp directory and verifies `puppeteer-core` can be `require()`'d.
- **`bin/canary/handler.js`** — Lambda handler that loads `puppeteer-core` from this layer and `@sparticuz/chromium` from the chrome-aws-lambda layer, renders a page to PNG and PDF, and returns the versions. Used by `canary-local.sh` (Lambda container image) and by `canary-deploy.sh` / `canary-invoke.sh` (real AWS).
- **Chromium version** — `CHROMIUM_VERSION` and `CHROMIUM_LAYER_VERSION` in `bin/config.sh` must match the chrome-aws-lambda layer that sidecar-browsershot uses.
- **`bin/publish-layer.sh`** — Uploads the ZIP to per-region S3 buckets, publishes as a Lambda layer version, and optionally makes it public.

## Dependency updates

Dependabot opens PRs monthly. The `dependabot-merge` job in `ci.yml` merges minor and patch updates after `build-test` passes in the same run. There is no branch protection or ruleset on `main`. Majors are merged by hand.

## Release Process

`monthly-release.yml` runs on the 3rd of each month and creates a GitHub release (and tag) with the GitHub App token if the `puppeteer-core` version on `main` has no tag yet. Tags created with `GITHUB_TOKEN` would not start `release.yml`.

Releases are triggered by pushing a git tag matching `v*`. The GitHub Actions release workflow (`release.yml`) runs:

1. **Build** — creates artifact, runs smoke test
2. **Canary test** — deploys to `test` namespace in `us-east-1`, invokes canary Lambda (requires "testing" environment approval)
3. **Production deploy** — publishes to all regions under `prod` namespace (requires "production" environment approval)
4. **Update README** — auto-commits updated ARNs to `main`
5. **Publish release** — attaches `layer-arns.json` (`bin/layer-arns-json.sh`) to the GitHub release and sends a `layer-released` `repository_dispatch` to sidecar-browsershot, whose `update-layer-versions.yml` opens a PR updating `resources/layers.json`

Version format for tags: `v<puppeteer-version>-<date>` (e.g., `v24.37.5-2026-03-07`). Use `bin/release-version.sh` to generate the version string.

## Key Constraints

- Node.js 24 / npm 11+ (see `.nvmrc` and `package.json` engines)
- Lambda runtime: `nodejs24.x`, architecture: `x86_64`
- The sole production dependency is `puppeteer-core` — the entire purpose of this repo is to package it as a Lambda layer
- Layer naming: `sidecar-browsershot-layer` (prod) / `sidecar-browsershot-layer-test` (test)
- S3 buckets: `wnx-sidecar-layers-<region>` (prod) / `wnx-sidecar-layers-test-<region>` (test)
