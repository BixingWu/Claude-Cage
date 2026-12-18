<div align="center">

<img src="logo.png" alt="ClaudeCage" width="96" />

<h1>ClaudeCage</h1>

<p><strong>Lightweight Isolated VM Workbench for Claude Desktop &amp; Claude Code</strong></p>

<p>
  <a href="https://github.com/BixingWu/Claude-Cage/releases/latest"><img src="https://img.shields.io/github/v/release/BixingWu/Claude-Cage?label=Release&color=d97757" alt="Release" /></a>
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

## Download &amp; install

**[Get the latest ClaudeCage release →](https://github.com/BixingWu/Claude-Cage/releases/latest)**　Choose the installer for your device in the download table. First-time users need a proxy configuration and a Claude account.

| Device | Filename ending | Installation |
| --- | --- | --- |
| macOS 14+, Apple silicon (M series) | `macos-arm64.dmg` | Open the disk image and drag ClaudeCage to Applications |
| macOS 14+, Intel | `macos-amd64.dmg` | Requires VT-x and an Intel build on the release page |
| Windows 10 22H2 / 11, x64 | `windows-amd64-setup.exe` | Run the installer and keep the existing installation path when upgrading |
| Ubuntu 22.04 / 24.04 or Debian 12, x86-64 | `linux-amd64.deb` | In the download folder, run `sudo apt install --reinstall ./filename.deb` using the exact downloaded filename |

On a Mac, open Apple menu → About This Mac and look for Chip or Processor. The `Source code` links and `*-source.tar.gz` files contain source archives. `SHA256SUMS` lists checksums.

**Verify SHA-256 before installing.** The release page explains how. The macOS app uses an ad hoc signature and has no Apple notarization. The Windows installer is unsigned. If macOS blocks the app, verify the source and review [Apple’s security guidance](https://support.apple.com/en-us/102445). Stop if the checksum differs.

## Updates &amp; local builds

- **Workbench upgrades**　Save your work, stop the environment, quit the app, and back up `~/.claude-cage` and any custom storage. Replace the app at its existing path. Keep your account signed in and reuse the same data directory. If prompted to create an account, check the original data path first.
- **Guest tools**　The sidebar Updates menu updates Claude Desktop and Claude Code only. Use this fork’s release installers to upgrade ClaudeCage.
- **macOS build**　Run `bash scripts/package-macos-fork.sh` to build the app and package the DMG.

---

## License

Based on [Lee-xeo/Claude-Cage](https://github.com/Lee-xeo/Claude-Cage) under the [MIT License](LICENSE) (see [NOTICE](NOTICE) and [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES)).
