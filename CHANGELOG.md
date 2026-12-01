# Changelog
All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/)
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.3.9]
### Added
- Certificate authentication (`authn-cert`): new authentication type that uses mutual TLS (mTLS) to authenticate workloads to Conjur using X.509 client certificates.
### Changed
- Bump the task version in `task.json` to 1.3.8 (was 1.3.1 since 1.3.4), so Azure DevOps updates the task for existing users.
### Security
- Upgrade node-forge to v1.4.4 (certificate chain validation, TLS and ReDoS fixes).
- Pin follow-redirects to v1.16.3, qs to v6.17.1 and serialize-javascript to v7.1.3+ via npm overrides.
- Upgrade the node base image to 26.13.0-alpine in Dockerfile.build and Dockerfile.test.
- Upgrade azure-pipelines-task-lib to v5.283.3 and typescript-coverage-report (dev) to v2.1.2.

## [1.3.7]
### Added
-  Support for adding comments to secret.yml file

## [1.3.6]
### Updated
-  Upgrade node-forge to v1.3.3

## [1.3.5]
### Changed
-   Enabled automatic publishing.

## [1.3.4]
### Changed
-   Enabled public release of sources.

## [1.3.3]
### Changed
-   Enabled public release.

## [1.3.2]
### Added
- Minor documentation changes.

## [1.3.1]
### Added
- Addressed security vulnerability CVE-2025-7783 by upgrading form-data to a version greater than 2.5.4.
- Telemetry support: Added x-cybr-telemetry HTTP header to all outgoing API requests to identify integration metadata including integration name, version, type, and vendor details.

### Added
## [1.3.0]
- Support for JWT authentication using Workload Federation

### Added
## [1.2.4]
- Fix task and extension version to same version number

### Added
## [1.2.3]
- Fix missing node_modules directory

## [1.2.2]
- Addressed issue with extension package upload

### Added
## [1.2.1]
- Added overview.md to the extension package

### Added
## [1.2.0]
- Node version upgrade

### Added
## [1.1.0]
- Extension now supports for the agent to run behind a web proxy

### Added
## [1.0.0]
- Extension now supports to Fetch Bulk secrets from Conjur Vault

[1.3.9]: https://github.com/cyberark/conjur-azure-devops-extension/releases/tag/v1.3.9
[1.3.7]: https://github.com/cyberark/conjur-azure-devops-extension/releases/tag/v1.3.7
[1.3.6]: https://github.com/cyberark/conjur-azure-devops-extension/releases/tag/v1.3.6
[1.3.5]: https://github.com/cyberark/conjur-azure-devops-extension/releases/tag/v1.3.5
[1.3.4]: https://github.com/cyberark/conjur-azure-devops-extension/releases/tag/v1.3.4
[1.3.3]: https://github.com/cyberark/conjur-azure-devops-extension/releases/tag/v1.3.3