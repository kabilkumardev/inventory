# Changelog

## [0.0.1] - 2026-12-21


### Added

- Desktop build artifacts generated in `release-standalone/0.0.1/`.
- Installer and portable executable use version 0.0.1.

# Changelog

## 2026-12-21 - Desktop structure and branding readiness

### Added

- Root orchestration scripts for frontend, backend, and desktop commands.
- `desktop/` package with Electron main, preload, configuration, and Electron Builder settings.
- A context-isolated desktop preload bridge.
- `ARCHITECTURE.md`.
- Incremental frontend feature folders and backend `middlewares/` naming.
- Non-destructive MySQL backup and restore PowerShell scripts.

### Changed

- Electron runtime code was moved from `frontend/electron/` to `desktop/src/`.
- Electron dependencies and package scripts are separated from the frontend package.
- Desktop build output is intended for `release-standalone/` at repository root.
- Desktop database storage uses Electron user-data storage rather than the installation directory.

### Preserved

- Existing React routes and application behavior.
- Existing Express modules and API endpoints.
- Existing MySQL models, migrations, seeders, Docker Compose, and Dockerfiles.
