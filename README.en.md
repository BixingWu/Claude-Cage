<div align="center">

<img src="logo.png" alt="ClaudeCage" width="96" />

<h1>ClaudeCage</h1>

<p><strong>Lightweight Isolated VM Workbench for Claude Desktop &amp; Claude Code</strong></p>

<p>
  <a href="https://github.com/BixingWu/Claude-Cage/releases"><img src="https://img.shields.io/github/v/release/BixingWu/Claude-Cage?include_prereleases&label=Release&color=d97757" alt="Release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT License" /></a>
</p>

[简体中文](README.md) · [English](README.en.md)

</div>

---

## Overview

**ClaudeCage** runs Claude Desktop, Claude Code, and a built-in browser inside a lightweight isolated Linux VM:

- **Verified Proxy Egress**: Routes all guest traffic strictly through your verified proxy endpoint with explicit per-project folder mounts.
- **Responsive Native UX**: Low-latency native IME bridge, lossless 60 Hz 2× Retina display, and responsive trackpad scrolling.
- **Multi-Account &amp; Git Ready**: Isolated multi-account instances, keyless GitHub CLI sign-in, transparent SSH-to-HTTPS mapping, and main-branch push guardrails.

---

## Download &amp; Install

Download the installer for your platform from **[Releases](https://github.com/BixingWu/Claude-Cage/releases)** (bring your own proxy configuration and Claude account):

- **macOS (Apple Silicon / Intel, macOS 14+)**: Drag `ClaudeCage.app` into `/Applications`, then run once in Terminal before first launch:
  ```bash
  xattr -dr com.apple.quarantine /Applications/ClaudeCage.app
  ```
- **Windows (x64)**: Run `-windows-amd64-setup.exe` (if SmartScreen prompts, choose **More info → Run anyway**).
- **Linux (Ubuntu 22.04/24.04, Debian 12 amd64)**:
  ```bash
  sudo apt install ./ClaudeCage-*-linux-amd64.deb
  ```

---

## Updates &amp; Local Build

- **Updates**: Update **Claude Desktop** and **Claude Code** in place directly from the bottom-left **Updates** menu (accounts and chats stay intact). For app upgrades, download the latest installer from [Releases](https://github.com/BixingWu/Claude-Cage/releases).
- **Build from Source**:
  ```bash
  make cage
  bash scripts/package-macos-fork.sh
  ```

---

## License

Based on [Lee-xeo/Claude-Cage](https://github.com/Lee-xeo/Claude-Cage) under the [MIT License](LICENSE) (see [NOTICE](NOTICE) and [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES)).
