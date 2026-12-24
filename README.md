<div align="center">

<img src="icon.png" alt="DataWorker logo" height="180" />

# DataWorker

**A simple, local database for macOS — inspired by Bento.**

[Download](https://github.com/BennoCrafter/DataWorker/releases) ·
[Report an Issue](https://github.com/BennoCrafter/DataWorker/issues)

</div>

**DataWorker** is a modern replacement for **Bento**, the discontinued personal database app by FileMaker/Claris.

---

## Preview

|                  Library                 |            Detail view            |
| :--------------------------------------: | :------------------------------: |
| ![Library overview](preview/preview-library.png) | ![Detail view](preview/preview-detail.png) |
|     Create and manage your libraries     |     Edit and organize records    |

## Features

Bento made it easy to create small, flexible databases without a complicated setup. DataWorker follows the same idea:

* Create a **library** for anything you want to organize
* Add your own fields
* Enter and edit records directly in a table
* Sort and search your data, even with typos
* Import existing Bento CSV exports
* Export your libraries back to CSV
* Keep everything **local on your Mac**

## Getting Started

### Download

Download the latest version from the **[Releases page](https://github.com/BennoCrafter/DataWorker/releases)**.

### Build from source

DataWorker is a [Tauri v2](https://tauri.app/) app: a Rust backend with a SolidJS + Vite frontend. You need [Node 22+](https://nodejs.org/) with [pnpm](https://pnpm.io/) and [Rust](https://rustup.rs/) (plus the [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your platform).

```sh
pnpm install
pnpm desktop        # run DataWorker in its own window with hot reload
pnpm desktop:build  # build the app bundle into src-tauri/target/release/bundle/
```

### Import a Bento library

If you have an old Bento CSV export you can import it into DataWorker with ease.

You can also import CSV files that weren't originally created by Bento, as long as they contain a suitable tabular structure with the delimiter of ";".

## Data Storage

DataWorker stores everything locally. Each library is stored as a separate JSON file in the app data folder, on macOS:

```text
~/Library/Application Support/de.bennowo.dataworker/libraries/
```

Because the data is stored as plain JSON, it is also straightforward to back up your libraries manually.

## Project Structure

| Path         | Description                                              |
| ------------ | -------------------------------------------------------- |
| `src/`       | SolidJS frontend: sidebar, table, and modals             |
| `src-tauri/` | Rust backend: libraries, JSON storage, CSV import/export |
| `scripts/`   | Version bump, release and signing-secret helpers         |

## Commands

| Command              | Description                                                      |
| -------------------- | ---------------------------------------------------------------- |
| `pnpm desktop`       | Run DataWorker in its native window (dev mode)                   |
| `pnpm build`         | Type-check and build the frontend into `dist/`                   |
| `pnpm desktop:build` | Build the installable app for the current platform               |
| `pnpm bump`          | Raise the version (`patch`, `minor`, `major` or `1.2.3`)         |
| `pnpm release`       | Bump, commit, tag and push to `main`; CI builds and publishes it |

## Releasing

```sh
pnpm release          # patch; or: pnpm release minor | major | 1.2.3
```

This bumps the version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml` (and `Cargo.lock`), commits it, tags `vX.Y.Z` and pushes the branch to `main` together with the tag. The tag starts the [Release workflow](.github/workflows/release.yml), which builds macOS (universal, signed and notarized), Linux and Windows and publishes a GitHub release with the `latest.json` the in-app updater reads.

### One-time setup

macOS signing and notarization secrets (needs `gh auth login`, the Developer ID certificate in your keychain and its exported `.p12`; passwords are asked for hidden by `gh`):

```sh
node scripts/apple-secrets.mjs path/to/cert.p12
```

Updater signing key (press Enter at the password prompts: the workflow expects an empty password); put the printed public key into `plugins.updater.pubkey` in `src-tauri/tauri.conf.json`:

```sh
npx @tauri-apps/cli signer generate -w ~/.tauri/dataworker.key
gh secret set TAURI_SIGNING_PRIVATE_KEY -R BennoCrafter/DataWorker < ~/.tauri/dataworker.key
```

Keep `~/.tauri/dataworker.key` safe: without it, installed copies can no longer be updated.

## Requirements

* macOS, Windows or Linux
* Node 22+, pnpm and Rust for building from source
* An Apple Developer ID for signed and notarized macOS releases

## License

See the repository for license information.
