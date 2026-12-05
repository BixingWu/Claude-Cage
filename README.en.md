<div align="center">

<img src="logo.png" alt="ClaudeCage" width="96" />

<h1>ClaudeCage · Optimized Edition</h1>

<p><strong>A Streamlined, Low-Latency Isolated VM Workbench for Claude Desktop &amp; Claude Code</strong><br />Zero-Lag Native IME · 60 Hz Lossless Retina · Verified Proxy Egress · Built-in Git Guardrails · Bloat-Free</p>

<p>
  <a href="https://github.com/BixingWu/Claude-Cage/releases"><img src="https://img.shields.io/github/v/release/BixingWu/Claude-Cage?include_prereleases&label=Release&color=d97757" alt="Release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT License" /></a>
</p>

[简体中文](README.md) · [English](README.en.md)

</div>

---

## About This Edition

This repository maintains the **Optimized Edition** of [Lee-xeo/Claude-Cage](https://github.com/Lee-xeo/Claude-Cage).

While preserving the core security model—hardware-backed Linux VM isolation, strict kill-switch proxy egress, per-account isolated environments, and explicit per-project folder mounts—this edition adds end-to-end **input latency optimizations, lossless 2× Retina polish, built-in Git/GitHub safety controls, and a clean, promotion-free codebase** ready for daily research and engineering teams.

---

## Key Optimizations &amp; Enhancements

### 1. Ultra-Low-Latency Typing &amp; 60 Hz Rendering
- **Direct WebSocket Input Stream**: Adds `/api/claude-desktop/input` with a persistent Unix socket relay, bypassing multi-hop HTTP + `sudo` dispatch on the main Claude Desktop view.
- **In-Process XTest Probing**: Replaces per-keystroke `xdotool` process forks and fixed `15ms` timer sleeps with persistent `Xlib`/`XTest` key injection, immediate GLib wakeup, fresh-context fast paths, and single-shot atomic `insert` commits.
- **Coalesced IME Preedit &amp; 60 Hz Activity Wakeup**: Runs VNC `clientFence` alignment only once on composition start, coalesces superseded intermediate preedit frames, wakes `display-governor` to **60 Hz** on IME activity (extending active hold from `3s` to `30s`), and uses local lossless Tight `compressionLevel = 0` to eliminate `Xtigervnc` zlib CPU stalls.

### 2. Native Desktop Polish &amp; Crisp 2× Retina Display
- **Pixel-Exact HiDPI**: Even-dimension 2× Retina framebuffer snapping, tuned guest CJK/Latin font hinting, and scaled X11 cursors.
- **macOS Native Refinements**: Eliminates dark-mode startup white flash, adds `⌃⌘F` native fullscreen shortcut, and supports multi-hop `relay` proxy-group dial failure diagnostics.
- **Focused Bilingual UI**: Cohesive Claude terracotta palette and pixel Clawd icon, streamlined to **Simplified Chinese (`zh-CN`)** and **English (`en`)**.

### 3. Built-in Git &amp; GitHub Panel with Push Guardrails
- **Keyless GitHub Auth**: Configure guest-only Git commit identity and sign in via GitHub CLI (`gh`) device flow directly from **Settings → Git &amp; GitHub** without copying host SSH private keys into the VM.
- **Transparent URL Rewriting &amp; Safety Hooks**: Transparently maps `git@github.com:` remotes to HTTPS inside the guest and optionally blocks direct pushes to `main`/`master`, `--force` pushes, and remote branch deletions while chaining repository hooks.

### 4. Clean, Promotion-Free Repository
- Stripped of promotional QR codes, marketing website assets, support bots, legacy icons, and unused translation bundles.

---

## Download &amp; Installation

Grab the latest installer for your platform from **[GitHub Releases](https://github.com/BixingWu/Claude-Cage/releases)** (bring your own proxy subscription/endpoint and Claude account):

### macOS (Apple Silicon M1–M4 / Intel, macOS 14+)
1. Open the `.dmg` and drag **`ClaudeCage.app`** into `/Applications`.
2. Because community fork builds use ad-hoc code signing rather than commercial Apple notarization, clear the download quarantine attribute once in Terminal before first launch:
   ```bash
   xattr -dr com.apple.quarantine /Applications/ClaudeCage.app
   ```
3. Launch `ClaudeCage` from Applications, import your proxy configuration, and start the workspace.

### Windows (x64, Windows 10/11 with virtualization enabled)
- Run `-windows-amd64-setup.exe` (if Windows SmartScreen appears, choose **More info → Run anyway**).

### Linux (Ubuntu 22.04/24.04, Debian 12 amd64)
```bash
sudo apt install ./ClaudeCage-*-linux-amd64.deb
```

---

## How Updates Work

This edition separates **daily Claude tool updates** from **ClaudeCage app upgrades** so your optimizations are never overwritten by upstream binaries:

1. **Claude Desktop &amp; Claude Code Updates (One-Click In-App)**
   - Whenever Anthropic ships a new version of **Claude Desktop** or **Claude Code**, a badge appears in the bottom-left **Updates** popover.
   - Click **Update** to upgrade in place inside the VM via your configured proxy—all accounts, chat history, mounted projects, and custom optimizations stay intact.
2. **ClaudeCage App Upgrades**
   - Automatic replacement with upstream binaries is disabled so custom optimizations are preserved.
   - When new releases are published to **[BixingWu/Claude-Cage Releases](https://github.com/BixingWu/Claude-Cage/releases)**, simply replace the application with the new installer; existing VM disks, accounts, and settings are preserved (click **Sync** if prompted to refresh guest helper scripts).

---

## Building from Source &amp; Maintainer Sync

```bash
# 1. Build frontend and host binary
make cage

# 2. Build and package an ad-hoc signed macOS DMG (_output/fork-releases/)
bash scripts/package-macos-fork.sh --tag v0.2.5-custom.4

# 3. Run UI and Go test suites
npm --prefix ui test
go test ./internal/uilocale ./internal/cage ./internal/workbench
```

<details>
<summary><strong>Syncing Upstream Releases (Maintainer Guide)</strong></summary>

```bash
git fetch origin
git checkout local-custom-all
git merge origin/main

git push fork local-custom-all:claude-cage-custom
bash scripts/package-macos-fork.sh --tag v<version>-custom.1
```
</details>

---

## Credits &amp; License

Built upon [Lee-xeo/Claude-Cage](https://github.com/Lee-xeo/Claude-Cage) and distributed under the [MIT License](LICENSE) (see [NOTICE](NOTICE) and [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES) for third-party components).
