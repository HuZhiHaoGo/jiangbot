# 匠宝 development guide

This guide covers local development, validation, patch maintenance, and target-native packaging. For the runtime design, see [Architecture](architecture.md). For formal releases, see the [release runbook](release-runbook.md).

## Prerequisites

- Node.js 22 or later
- npm
- macOS on Apple Silicon or Intel, or Windows x64

This baseline pins `@deepseek-ai/dsh@0.2.2-rc.1`. Windows packages run Harness in Electron Node mode, while macOS uses an Electron UtilityProcess. Both are independent of the Node.js version used to run development commands.

## Local setup

```bash
git clone https://github.com/dataelement/dsh-desktop.git
cd dsh-desktop
npm ci
npm run dev
```

`npm ci` runs the repository's `postinstall` hook. It reapplies the tracked `patch-package` patches, installs DSH brand assets into the pinned Harness frontend, and installs Electron.

`npm run dev` prepares the Office runtime and templates, prepares PPT, then starts the Electron shell and Host. Unpackaged launches default to `<repository>/.build/office-runtime/primary-runtime`, the output of `office:prepare`; `DSH_DESKTOP_PRIMARY_RUNTIME_DIR` is optional and only needed to test a different runtime. Installed packages always use `Resources/office-runtime/primary-runtime` and ignore that development override.

Development builds use the application name `匠宝 Dev`. On Windows, `npm run dev` defaults to `%APPDATA%\dsh-desktop`, sharing user data with the installed release. Electron allows one running instance per shared directory. Quit the running app from its tray menu before switching versions. Existing data in `%APPDATA%\dsh-desktop-dev` stays in place. Development installers and development launches on macOS and Linux default to `dsh-desktop-dev`.

To run another worktree concurrently, set a distinct `DSH_DEV_PROFILE` directory name and unused loopback ports using `DSH_DEV_HARNESS_PORT` and `DSH_DEV_MOBILE_PORT`. For example, on macOS:

```bash
DSH_DEV_PROFILE=dsh-desktop-dev-workbench DSH_DEV_HARNESS_PORT=43132 DSH_DEV_MOBILE_PORT=43133 npm run dev
```

On PowerShell, set the same names through `$env:DSH_DEV_PROFILE`, `$env:DSH_DEV_HARNESS_PORT` and `$env:DSH_DEV_MOBILE_PORT` before `npm run dev`. Set a separate profile for experiments with migrations, plugins, or recovery. The profile must be a directory name separate from `dsh-desktop`. The ports must be distinct integers from 1024 to 65535. These overrides are ignored by production builds. Development port defaults are 43130 for Harness and 43128 for mobile.

## Custom model credentials

For a provider under `llm-pi-ai.config.providers` in the active Profile's
`cordis.patch.yml`, choose one credential field. Use `apiKey: "your-api-key"`
to supply the credential directly, or `apiKeyEnv: YOUR_API_KEY` to refer to
a saved credential or an environment variable by name. To switch an existing
provider to a direct key, remove its `apiKeyEnv` field, add `apiKey`, and
restart Desktop after saving.

An inline key is stored in plaintext in the Profile patch. The Models page
shows its configured status and the patch file remains the place to edit it.
The Harness 0.2.2-rc.1 compatibility patches can be retired when the upstream
adapter, model setup check, and Models page support the same fields and
keep the key out of settings responses and credential validation errors.

## Workbench package lifecycle

Workbench Market resolves reviewed catalog targets, but delegates package installation,
updates, selection switches, removal and runtime reconciliation to Plugin Manager.
Its install records describe catalog provenance, not whether a plugin is running.
The inventory endpoint returns Plugin Manager bundle and plugin snapshots; clients
refresh them on `plugin-manager/changed` rather than treating saved sidebar entries
or installed package files as proof of activation.

Catalog installation requires the generation backend verified-install capability.
The backend checks expected package name/version and registry integrity before
publication; Release downloads retain SHA-256 validation. An unsupported backend
refuses verified installation instead of falling back to unverified pnpm. Updates
replace only the expected package and retain manager protections and rollback.

Actual application results determine the next action: `applied`, `restart-required`,
`failed`, `cancelled` or `overridden`. No static client/server package classifier
drives these routes. The packaged HMR fallback reports `module-comparison` rather
than claiming module replacement. This does not add unpublished local workbench
identity support; registration and a mounted panel are separate acceptance stages.

## Validation

Run the core checks before submitting a change:

```bash
npm test
npm run typecheck
npm run build
```

Static checks are not a substitute for runtime verification. Changes that affect startup, profiles, plugins, native dialogs, updates, mobile access, or packaging should also be exercised through the corresponding real application flow.

To exercise the Cloudflare-to-Pinggy fallback without disrupting the machine's network, start the development app with Cloudflare failure simulation enabled:

```bash
DSH_TUNNEL_FORCE_PINGGY=1 npm run dev
```

Then enable the temporary public tunnel from the phone connection screen. The tunnel status should report `pinggy`, and the generated URL should use a Pinggy hostname. This variable affects only the process started from that command; omit it on the next launch to restore the normal Cloudflare-first behavior.

Automatic fallback still happens only when Cloudflare fails to start. If a Cloudflare pairing link is already showing but the phone cannot open it, use **扫码打不开？换一条线路** / **Can't open? Try another link** on the pairing page to switch to Pinggy.

## Project map

```text
src/main/shell/           Official Electron main process
src/host/                 Harness child process, spawned with ELECTRON_RUN_AS_NODE
src/main/profile/         Profile copy, generation projection, and plugin maintenance
src/main/recovery/        Fatal reports, Safe Mode profile, and repair state
src/main/mobile/          Paired phone bridge and optional Cloudflare tunnel
src/main/update/          Installed-build update state and lifecycle
src/preload/app.ts        Packaged preload
src/shared/               Shared contracts and desktop menu definitions
packages/                 Bundled desktop support packages
patches/                  Reproducible patches for the pinned Harness packages
build/                    Packaged HTML, icons, Office CLI, and pnpm invocation
scripts/release/          Packaging, signing, notarization, and release assets
scripts/ppt/              PPT runtime and template generation
scripts/verify/           Target, package, and smoke checks
test/                     Unit and source-contract regression coverage
.github/workflows/        Native CI, signing, release, and publication workflows
```

## Maintaining upstream patches

The desktop product intentionally reuses the upstream Harness UI. Desktop-specific provider onboarding, preset transfer, model selection, workspace, branding, and layout changes are captured under `patches/` rather than stored as untracked edits in `node_modules`.

The `@deepseek-ai/dsh-host-open-in-app@0.2.1-rc.3` patch carries forward the V0.12.2 adaptation of [PR #709](https://github.com/dataelement/dsh-desktop/pull/709) for [#686](https://github.com/dataelement/dsh-desktop/issues/686), originally targeting `0.2.0-rc.2`. Detached external app launches remove inherited `ELECTRON_RUN_AS_NODE` names case-insensitively before merging the adapter's explicit environment. GitHub Desktop's Windows CLI adapter keeps its explicit Node mode; the shared subprocess scrub and internal runners remain unchanged. `test/open-in-app-environment.test.ts` exercises the installed bundle, emitted resolver, and host route; set `DSH_TEST_OPEN_IN_ELECTRON=1` to include native Electron checks with disposable data directories and no application window. Run these tests with standalone Node, not Electron in Node mode, because their Node child fixtures use `process.execPath`. Remove the patch when the pinned upstream package provides equivalent behavior in both artifacts. Validate native Windows Open In when replaying or retiring it.

When upgrading Harness:

1. Install the intended upstream version.
2. Verify the current Settings, Credentials, Provider Directory, workspace, and preset contracts.
3. Reapply or rewrite each desktop customization.
4. Regenerate the relevant `patch-package` patches.
5. Run the full automated suite.
6. Start the real app and exercise every affected user flow.

The `node-pty@1.2.0-beta.15` helper-path patch retains the #615/#646 correction alongside the external-helper support: only complete `app.asar` and `node_modules.asar` path segments map to their unpacked siblings, and already-unpacked paths remain unchanged. Keep the resolution order (explicit `DSH_NODE_PTY_SPAWN_HELPER`, executable sibling, default module-relative helper). Remove this part of the patch only when the pinned upstream version preserves these behaviors and passes both `test/node-pty-helper-path.test.ts` (actual module evaluation with a recorded native call) and `test/node-pty-asar-layout.test.ts` (real macOS PTY in archived and already-unpacked layouts, with default and external helpers). The path tests do not replace the native or installed-application checks.

## Packaging

Harness includes architecture-specific native dependencies. Build each installer on the operating system and architecture where it will run.

```bash
# macOS Apple Silicon, on an Apple Silicon Mac or runner
npm run package:mac:arm64

# macOS Intel, on an Intel Mac or runner
npm run package:mac:x64

# Windows x64 NSIS installer, on a Windows x64 machine or runner
npm run package:win

# UOS V20 x86_64 / Linux x64 deb, on the target Linux machine
npm run package:linux:x64
# Separate development identity and profile
npm run package:dev:linux:x64
```

Do not invoke `electron-builder --win` from macOS or Linux for a distributable Windows package. The target verification scripts intentionally reject host/target mismatches.

`npm run package:win` embeds the `dshDesktopHideSidebarManagement` flag in the application's package metadata. The shipped sidebar shows Plugins and hides Workbenches and Plugin Market. The left sidebar, conversation tab row, and right guide More menus omit Browse other plugins and Create your plugin. Folded conversation tabs and other menu contributions remain available. The conversation menu trigger is omitted when it has no rows. The Settings navigation hides Built-in Plugins, Plugin Market, and Branding. Models remains available. Development launches and other packaging commands retain these entries.

Harness 0.2.2-rc.1 menu patches keep the existing slot declarations and contributions from other plugins. Better Sidebar 0.32.0 owns its right guide menu, so the web frontend patch filters the two data rows and their separator only for its `data-guide-more` anchor. Reorder and folded guide cards use the original menu handlers. Recheck that marker and the item IDs when updating Better Sidebar. Replace these patches when upstream exposes equivalent per-entry visibility controls.

Safe Mode can display the text branding from `dsh-brand.json` in the active Desktop data directory. The main process validates and passes only the mark, headline, badge, and introduction to the recovery window. The bundled Desktop UI fills the optional full hero-brand slot. The normal mark and title seats remain the fallback, including when the file is missing or unreadable. Safe Mode does not load the market branding plugin or resolve image references. Revisit the patch when Harness offers a full hero-brand slot.

In the expanded Windows-style sidebar, the name above New Session uses `sidebar.brand.name`. Desktop supplies `匠宝` by default. The optional `dsh-brand` plugin can override it with `name` in `$DSH_HOME/dsh-brand.json`. With no `logoUrl`, setting `logoText` to `AI` keeps the conversation Hero mark separate from the sidebar name. Set `useDshVersion` to the string `"false"` if the plugin should omit the automatic version badge.

The adjacent `sidebar.brand.badge` slot displays the text `badge` from the same `dsh-brand` configuration as the conversation Hero. The sidebar reads the plugin's config endpoint and refreshes when the plugin replaces its Hero contribution after a save. The slot stays empty without a text badge or an active brand plugin. Remove the local slot declaration and outlet when Harness provides an equivalent seat beside the sidebar name.

The Windows release installs as 匠宝 with `JiangBot.exe` and produces `dist/JiangBot-windows-x64-setup.exe`. The development installer uses `JiangBotDev.exe` and produces `dist-dev/JiangBot-dev-windows-x64-setup.exe`. The Windows application IDs and the `dsh-desktop` user data directory are retained for upgrades. A registered upgrade in the same install directory replaces the legacy executable and its desktop and Start menu shortcuts.

For local unsigned development packages, use the corresponding `package:dev:*` command. Packages run Host and package commands through the packaged Electron runtime (the Helper in Node mode on macOS, the executable in Node mode on Windows); no standalone `node_modules/node` may be present under `app.asar.unpacked`. Verify the packaged native-module, pnpm and Harness smokes, then the final signed installer's separate installed-app smoke before handoff. Office preparation is included in dev, build and test: it fetches hash-locked native Python and wheels into `.build/office-runtime`, outside ASAR, and ships no second Node runtime. See [Office runtime](office-runtime.md). The locked Electron 44.7.0 must remain compatible with the native loader: `scripts/verify/verify-target.mjs` fails packaging when Electron in Node mode cannot load it, and changing Electron still requires a new Windows package qualification. Before packaging, `node scripts/verify/probe-electron-node-runtime.mjs` boots Harness from the repository through Electron Node mode with a disposable `DSH_HOME` and checks an authenticated HTTP response; the Windows CI job runs it on every build.

Linux packaging is currently a local, target-native qualification path, not part of the macOS/Windows release workflow. UOS V20 must allow the downloaded build tools and locally built ELF files to execute under its application policy. Keep Chromium sandboxing enabled; do not use `--no-sandbox` or disable system-wide security to get a passing build. If a verified tool exits before initialization, collect read-only mapping evidence with `python3 scripts/verify/probe-linux-exec-policy.py /path/to/tool /bin/ls`. A successful read mapping paired with an executable mapping returning `EPERM`, while a trusted system ELF succeeds, indicates an execution-policy boundary; it does not identify the rejecting policy by itself. Ask the administrator to approve the toolchain using the organization's supported process and retain the audit evidence. Do not copy integrity attributes from trusted programs or alter ELF verification settings.

For a VM without a working GLES context, run the opt-in navigation qualification with `DISPLAY=:0 DSH_NAVIGATION_SOFTWARE_RENDERING=1 node scripts/verify/verify-desktop-navigation.mjs` under the desktop session authority. This adds only `--disable-gpu`, retains renderer sandboxing, and qualifies software rendering rather than the default GPU path. A failed default GPU probe must still be reported.

Linux uses the same 40 DIP caption, native window-control overlay and 应用 / 编辑 menus as Windows, with manual deb upgrades; automatic update/application rollback remains unsupported. The locked LibreOfficeKit uses its bundled WASM engine on Linux when no compatible native engine is installed. Qualification must execute the same packaged Harness, terminal, PPT and Office afterPack gates, then install and launch the deb in a disposable test environment. A generated deb alone is not evidence of successful UI activation or model requests.

Formal release artifacts are built, signed, and published by the tag workflow. A local build or pull-request check is not formal release evidence.

## Contribution hygiene

- Never include real API keys in issues, logs, screenshots, fixtures, or test data.
- Preserve unrelated worktree changes.
- Keep temporary research, local reports, and internal working documents under the ignored `doc/` directory.
- Update all localized README files when changing user-visible facts.

### Optional workbench shell audit

The `@deepseek-ai/dsh-web-frontend@0.2.1-rc.3` patch carries forward #762: the shell audit exempts only manifest-declared optional workbench entries present in the recorded failure snapshot. Required and unknown entries remain fatal, and failure diagnostics remain available. The rc.3 shell still performs the conflicting audit, so the rc.2 patch is ported to its current asset rather than retired. `test/client-shell-failure-isolation.test.ts` executes the pinned shell boot, audit and mount functions with their real Cordis dependency closure. Remove this patch when upstream provides equivalent isolation and required-entry handling.
