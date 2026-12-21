# Vallalar Fast Fashion Installation and Update Guide

## Standalone Windows installation

### Requirements

- Windows 10 or Windows 11
- 64-bit Windows
- No Docker, Node.js, MySQL, or separate database installation is required

### Install using the setup file

1. Start the installer:

   `release-standalone\<version>\Vallalar Fast Fashion Setup <version>.exe`

2. Choose the installation directory.
3. Complete the installation.
4. Start **Vallalar Fast Fashion** from the Start menu or desktop shortcut.

The app starts its bundled Express backend and local SQLite database automatically.

### Portable installation

1. Copy `release-standalone\<version>\Vallalar Fast Fashion <version>.exe` to a folder or USB drive.
2. Run the executable.
3. Keep the executable in place when using the app.

Portable mode is intended for testing or temporary use. An installed version is recommended for normal use.

## First startup

At first startup, the app creates:

```text
%APPDATA%\Vallalar Fast Fashion\vallalar-fast-fashion.sqlite
```

It also creates desktop configuration in the same application data directory.

Default admin login:

```text
Email: admin@vallalar.local
Password: Admin@123
```

Change the default password after the first login.

## Updating the application

Desktop application updates are currently manual. The source does not include an Electron auto-update service or update server.

### Update an installed setup

1. Close Vallalar Fast Fashion completely.
2. Run the new setup file.
3. Accept the installation directory and complete setup.
4. Start the application.

Keep the existing installation data unless the new version explicitly requires migration.

### Update a portable executable

1. Close the existing app.
2. Replace the old executable with the new executable.
3. Start the new executable.

The existing SQLite database remains in `%APPDATA%\Vallalar Fast Fashion`.

## Existing in-app update functionality

The application already supports updates for:

- Product details and product variants
- Stock counts and inventory movements
- Staff users and passwords
- Roles and role permissions
- Masters and settings
- Barcode label settings
- Sale and billing records according to their existing permissions

These features update MySQL data in Docker mode and SQLite data in standalone desktop mode. They do not replace or reinstall the desktop application package.

## Desktop database backup

Before a major update:

1. Close the app.
2. Copy this file:

   ```text
   %APPDATA%\Vallalar Fast Fashion\vallalar-fast-fashion.sqlite
   ```

3. Store the copy outside the application installation directory.

Do not edit or open the SQLite file while the app is running.

## Docker or MySQL update

When updating the Docker-based web deployment:

```powershell
cd D:\inventory
docker compose down
npm.cmd run db:backup
docker compose up -d --build
```

Create a backup before applying migrations or updating Docker images.

Do not use `docker compose down -v` unless all existing MySQL data is intentionally to be deleted.

## Restore an existing MySQL backup

```powershell
cd D:\inventory
npm.cmd run db:restore -- -BackupFile D:\backups\inventory-20261221.sql
```

The restore command asks for the confirmation text `RESTORE`.

## Rollback

### Desktop rollback

1. Close the app.
2. Restore the previous installer.
3. Restore the saved SQLite backup only if necessary.

### Docker rollback

1. Stop the updated containers:

   ```powershell
   docker compose down
   ```

2. Restore the previous source or container tags.
3. Restore the MySQL backup if the database schema or data changed.
4. Start the Docker deployment:

   ```powershell
   docker compose up -d --build
   ```

## Uninstall

Use Windows **Settings > Apps > Installed apps** and remove **Vallalar Fast Fashion**.

Uninstalling normally removes program files but does not remove application data. Remove the SQLite database only if all local inventory and billing data should be deleted.
