# CLAUDE.md

## Overview

This repo is the **Conjur Azure DevOps Extension**: an Azure DevOps Pipelines task ("Batch Secret Retrieval") that
fetches secrets in bulk from a CyberArk Conjur Secrets Manager (OSS, Enterprise, or Conjur Cloud) and injects them
as pipeline/environment variables. It supports three authentication mechanisms configured via an Azure DevOps
Service Connection: API key, JWT (including Azure workload federated identity), and certificate (mTLS/X.509).
The extension is packaged as a VSIX and published to the Azure DevOps Marketplace.

## Tech Stack

- TypeScript / Node.js
- `azure-pipelines-task-lib` and `azure-devops-node-api` (Azure DevOps task SDK)
- `node-forge` (certificate/mTLS validation), `node-fetch`, `https-proxy-agent`
- Mocha for tests
- `tfx-cli` for packaging the VSIX extension
- Docker / docker-compose for integration testing against real Conjur servers

## Build Commands

Run from repo root (`package.json` scripts):

- `npm run build` — compiles TypeScript via `tsc -p secretBatchRetrievalConnector/tsconfig.json` (output is emitted
  alongside the `.ts` sources, no `outDir` configured).
- `npm run package` — packages the production VSIX with `tfx extension create --manifest-globs vss-extension.json`
  (requires `$COLLECTION_VERSION` env var).
- `npm run package-dev` — same, but using `vss-extension-dev.json` (dev/test extension manifest).
- `sh secretBatchRetrievalConnector/bin/build` — full Dockerized build+package flow used in CI (produces the VSIX
  via `Dockerfile.build`; requires Docker and a `VERSION` file at repo root).

## Test / Lint Commands

- `npm test` — runs Mocha against **compiled JS** (`secretBatchRetrievalConnector/test/_suite.js`), so `npm run build`
  must be run first.
- `npm run ts-coverage` — TypeScript type-coverage report.
- `sh secretBatchRetrievalConnector/bin/test [oss|enterprise|cloud]` — full integration test suite; spins up real
  Conjur containers via docker-compose (`docker-compose.oss.yml` / `docker-compose.enterprise.yml` / `docker-compose.yml`),
  loads test policies, and runs the connector against them. Requires Docker; enterprise target needs access to
  CyberArk's internal registry. Not something to run casually in a sandboxed environment.
- No separate lint script is defined in `package.json`.

## Repo Structure

- `secretBatchRetrievalConnector/` — the task implementation.
  - `index.ts` — main task entrypoint (auth flows, secret retrieval, telemetry header, cert validation).
  - `token-generator.ts` — JWT / Azure federated workload identity token acquisition.
  - `task.json` — Azure DevOps task definition (UI inputs: `authntype` = `api`|`jwt`|`cert`, service connection refs, version block).
  - `tsconfig.json`, `docker-compose*.yml`, `Dockerfile.test`, `bin/` (build, test, publish, changelog helper shell scripts).
  - `test/` — Mocha suite (`_suite.ts`) plus scenario tests (success/failure/cert-failure/invalid-var/comment-support) and fixture policies/secrets YAML.
- `files/test-secrets.yml`, `secrets.yml`, `secrets_publish.yml` — sample secret-mapping files consumed by the task,
  using the `NAME: !var <conjur-variable-path>` YAML syntax.
- `vss-extension.json` / `vss-extension-dev.json` — Azure DevOps Marketplace extension manifests (prod vs. dev builds).
- `overview.md` — Marketplace-facing extension description (mirrors `README.md`).
- `Dockerfile.build` — image used by `bin/build` to compile and package the VSIX.
- `Jenkinsfile` — internal CyberArk CI pipeline definition.
- `.aegisignore.yml`, `.trivyignore` — security-scanner suppression configs; treat changes here carefully.
- `CHANGELOG.md` — Keep a Changelog format; update when making user-facing changes.

## Notable Conventions / Gotchas

- `CONTRIBUTING.md` references Go and a Go build step — this is **stale/inaccurate**; the actual codebase is
  TypeScript/Node.js. Trust `package.json` scripts and `secretBatchRetrievalConnector/bin/*` over `CONTRIBUTING.md`.
- Version numbers must be kept in sync across several files when releasing: `package.json` (`version`),
  `secretBatchRetrievalConnector/task.json` (`version.Major/Minor/Patch`), `vss-extension.json` /
  `vss-extension-dev.json`, the `integrationVersion` string in `index.ts`, and `CHANGELOG.md`.
- `test/https_config/` and `test/policies/` contain fixture certs/keys and Conjur policy YAML used only by the
  local Docker test environment — not real secrets, but avoid casually modifying/exporting them.
- The extension supports three distinct auth code paths (`api`, `jwt`, `cert`) in `index.ts`/`task.json`; changes
  to one auth type should be checked against the others since input visibility rules in `task.json` gate the UI.
