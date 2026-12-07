# Publication validation

Checked on 8 December 2026 on Windows with Node.js 26.13.1.

| Check | Result |
| --- | --- |
| Dependency installation | npm ci completed from the lockfile with lifecycle scripts disabled. |
| Automated tests | All 30 existing Node tests passed through npm run release. |
| JavaScript syntax | All 42 JavaScript and module files passed node --check. |
| Production build | Passed. |
| Static artifact verification | Passed: release 59e6efa22b620e25494a441f, 19 files. |
| Documentation links | Local Markdown link destinations were checked. |

The project pins Node.js 24.21.0 in .node-version for development and GitHub Actions. This local run used the installed newer runtime; the CI workflow is the pinned-runtime check.

Vite reported a large Phaser chunk. The build and integrity checks still passed. This publication check did not include a new browser playthrough, offline service-worker session, or mobile-device test.
