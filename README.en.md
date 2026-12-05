<div align="center">

<img src="logo.png" alt="ClaudeCage" width="96" />

<h1>ClaudeCage</h1>

<p><strong>Lightweight Isolated VM Workbench for Claude Desktop &amp; Claude Code</strong></p>

<p>
  <a href="https://github.com/BixingWu/Claude-Cage/releases/latest"><img src="https://img.shields.io/github/v/release/BixingWu/Claude-Cage?include_prereleases&label=ClaudeCage&color=d97757" alt="Release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT License" /></a>
</p>

[简体中文](README.md) · [English](README.en.md)

</div>

---

## Overview

**ClaudeCage** is a streamlined personal fork of [Lee-xeo/Claude-Cage](https://github.com/Lee-xeo/Claude-Cage), tailored for fast, distraction-free daily research and software engineering:

- **Local VM Isolation + Verified Proxy Egress**: Runs Claude Desktop, Claude Code, and the built-in browser inside a lightweight Linux VM routed exclusively through your verified proxy endpoint, with explicit per-project folder mounts.
- **Low-Latency Native IME &amp; 60 Hz Lossless HiDPI Display**: Direct WebSocket IME relay, in-process XTest caret probing, coalesced Pinyin preedit updates, and lossless 2× Retina rendering for crisp text and responsive typing.
- **Built-in Git &amp; GitHub Panel**: One-click GitHub CLI device-flow sign-in, transparent SSH-to-HTTPS URL rewriting, and main-branch / force-push guardrails without exposing host SSH keys.
- **Cohesive Claude Terracotta UI &amp; Pixel Clawd Icon**: Streamlined to Simplified Chinese (`zh-CN`) and English (`en`), with a unified sidebar Update Center, monochrome icons, and overflow action menus.

---

## Download &amp; Install

Download the latest build from **[GitHub Releases](https://github.com/BixingWu/Claude-Cage/releases/latest)**:

- **macOS (Apple Silicon / Intel)**: Open the `.dmg` and drag `ClaudeCage.app` into `/Applications` (or `~/Applications`). Clear quarantine before first launch:
  ```bash
  xattr -dr com.apple.quarantine /Applications/ClaudeCage.app
  ```
- **Windows (x64)**: Run `-windows-amd64-setup.exe` (if SmartScreen prompts, click **More info → Run anyway**).
- **Linux (Ubuntu 22.04/24.04, Debian 12 amd64)**:
  ```bash
  sudo apt install ./ClaudeCage-*-linux-amd64.deb
  ```

---

## Local Build &amp; Tests

```bash
make cage
bash scripts/package-macos-fork.sh
npm --prefix ui test
go test ./internal/uilocale ./internal/cage ./internal/workbench
```

---

## License

Based on [Lee-xeo/Claude-Cage](https://github.com/Lee-xeo/Claude-Cage) under the [MIT License](LICENSE) (see [NOTICE](NOTICE) and [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES)).
