<div align="center">

<h1>Claude Cage</h1>

**Keep Miss Claude safely inside her cage, to better protect our encounters**

<img src="assets/claude-cage-character.png" alt="Claude Cage" width="320" />

[![Release](https://img.shields.io/github/v/release/Lee-xeo/Claude-Cage?include_prereleases)](https://github.com/Lee-xeo/Claude-Cage/releases) [![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

<a href="https://trendshift.io/repositories/339051#achievements"><img src="https://trendshift.io/api/badge/trendshift/repositories/339051/daily?language=Go" alt="Trendshift — Go Repository of the Day" width="250" height="55" /></a> <a href="https://trendshift.io/repositories/339051#achievements"><img src="https://trendshift.io/api/badge/trendshift/repositories/339051/weekly?language=Go" alt="Trendshift — Go Repository of the Week" width="250" height="55" /></a>

**[Homepage](https://claude-cage.com/) · [Download](https://claude-cage.com/#download) · [Plugins](https://claude-cage.com/plugins/) · [Documentation](https://claude-cage.com/docs/) · [Troubleshooting](https://claude-cage.com/docs/troubleshooting/)**

[简体中文](README.md) · [繁體中文](README.zh-TW.md) · [Русский](README.ru.md) · [العربية](README.ar.md) · [فارسی](README.fa.md) · [한국어](README.ko.md) · [Español](README.es.md) · [မြန်မာဘာသာ](README.my.md) · [Беларуская](README.be.md) · [پښتو](README.ps.md) · [دری](README.prs.md) · [አማርኛ](README.am.md) · [Soomaali](README.so.md) · [ትግርኛ](README.ti.md) · [Français](README.fr.md) · [English](README.en.md)

</div>

## Download This Custom Fork (ClaudeCage)

> The `claude-cage-custom` branch is a customized build based on upstream [Lee-xeo/Claude-Cage](https://github.com/Lee-xeo/Claude-Cage) `v0.2.5` (including startup fixes and cross-platform improvements), automatically built and published across macOS, Windows, and Linux via GitHub Actions.

**Latest Downloads**: [![Fork Release](https://img.shields.io/github/v/release/BixingWu/Claude-Cage?include_prereleases&label=ClaudeCage%20Fork&color=d97757)](https://github.com/BixingWu/Claude-Cage/releases) 👉 **[Download from GitHub Releases](https://github.com/BixingWu/Claude-Cage/releases/latest)**

### Highlights vs. Upstream `v0.2.4`
- **Unified Claude Terracotta Theme & Pixel Clawd Icon**: Warm charcoal + terracotta accent (`#D97757` / `#C6613F`) by default, keeping semantic green (`#4EAD7B`) for healthy runtime status.
- **Sidebar Update Center**: Auto-hides when up to date; surfaces 1-click updates for in-VM **Claude Desktop**, **Claude Code CLI**, and guest tools, plus dismissible notifications for upstream Cage releases.
- **Monochrome 16px Icons & Anti-Misclick `...` Row Menus**: Unified monochrome sidebar micro-icons and compact `...` overflow popovers on Desktop instances and project sessions to prevent accidental stop/delete clicks.
- **Customizable Sidebar Navigation & Clean macOS Titlebar**: Toggle `SSH Host` (hidden by default), `Browser`, `Plugins`, and `Tailscale` in **Settings → Appearance**; hides redundant titlebar text next to macOS traffic lights.
- **Full English UI & Crisp HiDPI Lossless VNC**: Complete `en` locale support, even-dimension HiDPI framebuffer, lossless local VNC, scaled cursors, and crisp guest fonts.

### Quick Install (Community Unsigned Builds)
- **macOS (Apple Silicon / Intel)**: Open the `.dmg`, drag `ClaudeCage.app` to `Applications`, then clear the download quarantine attribute once in Terminal before first launch:
  ```bash
  xattr -dr com.apple.quarantine /Applications/ClaudeCage.app
  ```
- **Windows (x64)**: Run `ClaudeCage-*-windows-amd64-setup.exe` (click **More info → Run anyway** if SmartScreen prompts).
- **Linux (Ubuntu 22.04/24.04, Debian 12 amd64)**: `sudo apt install ./ClaudeCage-*-linux-amd64.deb`

---

## Design Philosophy

1. **Claude itself is safe, but its runtime harness and surrounding apps are not**—including Claude Code, Claude Desktop, and the emails, web pages, and environment signals exposed inside a browser.
2. **There are two common ways to use Claude safely: reverse proxies or remote control**—either pull Claude out of a remote server to run directly on the host, or run Claude inside a controlled environment and let it operate the host remotely. We believe the latter is safer and cleaner.
3. **Cage builds a lightweight local isolated environment for Claude and related apps, then uses standard MCP plugins to grant safe, user-approved access to host capabilities**—every call crossing out of the environment has an explicit permission boundary and confirmation prompt, making it safer than exposing host SSH.

This achieves three goals at once:

- **Keep the risky parts inside, and let useful capabilities reach out.** Claude stays safely inside Cage and reaches out only when needed—no need to rebuild an entire workstation inside a VM.
- **Collaborate with the community via an open plugin marketplace.** Through [cage-plugins](https://github.com/Lee-xeo/cage-plugins), **Plugin = MCP + Extension**: community contributors can build tools, desktop automation, and custom workbench views independently while the core team stays focused on isolation, networking, and workbench stability.
- **Compliant, safe, lightweight, local, and low-cost—one-click install and ready out of the box.** No bulky multi-OS guest VMs, no siloed workflows, and no heavy cloud overhead.

## Why Claude Cage

Tired of juggling VPS instances, anti-detect browsers, environment checks, and the constant worry of account restrictions? **Claude Cage** is an **out-of-the-box desktop workbench**: bring your own proxy node, and Cage manages a lightweight isolated environment, timezone/locale alignment, network safety checks, and MCP plugins in one place.

Claude Cage runs the official Claude Code and Claude Desktop inside a compact Debian 13 environment—identical across macOS, Windows, and Linux. Terminals, an isolated browser, an editor, official Claude Desktop, and the plugin marketplace live in one workbench with explicit per-project sharing, independent proxy management, optional VPS deployment, and mobile continuation:

- Isolated networking where Cage owns and proxies all internal guest traffic
- Isolated timezone and locale settings that automatically align with your proxy exit IP
- Full-chain support for Claude workflows (browser sign-in, OAuth callbacks, Claude Code, Claude Desktop)
- Built-in network and isolation checks that pause external traffic whenever critical checks fail or evidence is incomplete

**Environment verification results:**

| Network & Isolation Checks | Browser Environment Check (Community Reference) |
| :---: | :---: |
| <a href="assets/network-checks.png"><img src="assets/network-checks.png" alt="Network & Isolation Checks" width="400" /></a> | <a href="assets/community-browser-check.png"><img src="assets/community-browser-check-cropped.png" alt="Browser Environment Check" width="400" /></a> |

[FuckClaude](https://fuck-claude.vercel.app/) · [LinXiaoTao / GitHub](https://github.com/LinXiaoTao/FuckClaude)

**Cage Workbench:**

![Cage](www/public/workbench-2026-11.jpg)

## What You Can Do

- **Run Claude Code from your local terminal (v0.2.2+).** `cage login` opens Cage's browser for sign-in. Run `cage claude` in any project folder to share it and start a session with full native flags and pipes. Target a specific account with `cage sarah`, start the environment in the background with `cage start`, open the workbench with `cage up`, and upgrade with `cage update` (or `npm install -g claude-cage`). [Terminal commands & examples](docs/guide/workbench.md)
- **Work in one window.** Run Claude Code in terminals, review edits in the editor, and preview services or sign in using the isolated browser.
- **Extend capabilities via the Plugin Marketplace.** Install MCP tools and sandboxed workbench views from [cage-plugins](https://github.com/Lee-xeo/cage-plugins), with explicit permission declarations and confirmation dialogs for host plugins. [Plugins Guide](docs/guide/plugins.md) · [Plugin Spec](docs/plugins.md)
- **One lightweight Debian 13 environment across three platforms.** Identical tooling on macOS, Windows, and Linux. [Debian Environment](docs/guide/guest-systems.md)
- **Control what is shared.** Only the default workspace and explicitly opened project folders are shared; host Claude logins, browser profiles, and SSH keys are never imported automatically.
- **Clear network guarantees.** Built-in proxy management supports subscription import, single nodes, chained proxies, and exit checks. Traffic stays fail-closed without direct fallback when checks fail or the proxy is unavailable.
- **Pick up where you left off.** Tools, files, and login sessions persist on the virtual disk; closing the window keeps background tasks running.
- **Manage multiple Claude Code subscriptions.** Inspect 5-hour/7-day quotas, bind per-account proxy exits and Desktop instances, and hand off sessions with explicit authorization. [Accounts & Quotas](docs/guide/accounts.md)
- **Continue from mobile.** Pair Android / iPhone to follow Claude Code sessions, approve tools, or operate the browser and Claude Desktop remotely. [Mobile Guide](docs/guide/mobile.md)
- **Deploy on your own VPS.** Connect to a Linux server over SSH using rootless containers (no KVM required). [Cloud & SSH](docs/guide/cloud.md)
- **Connect private devices via Tailscale.** Join your tailnet inside Cage to reach SSH, web, and TCP services on your own machines. [Tailscale Guide](docs/guide/tailscale.md)

See the [full documentation](https://claude-cage.com/docs/) for bookmarks, incognito sessions, cookies, extensions, password vault, appearance, resources, storage, and updates.

## Download & Install

Cage supports macOS 14+ (Apple Silicon and Intel), Windows 10 22H2 / 11 x64, and Debian 12 / Ubuntu 22.04 / 24.04 x86_64. [macOS](docs/getting-started.md) · [Windows](docs/windows.md) · [Linux](docs/linux.md).

1. Open the [Download page](https://claude-cage.com/#download) and choose your platform.
2. **macOS**: Open the DMG, drag **Cage** into **Applications**, and launch it. See the [Windows](docs/windows.md) and [Linux](docs/linux.md) guides for platform-specific steps.
3. Follow the onboarding guide to import your proxy node, start the environment, and open a project.

Installers bundle the workbench and proxy core—no pre-installed Go, Node.js, Docker, or Clash is needed. Cage does not provide proxy services or Claude accounts.

On first launch, Cage preselects the interface language based on your system display language, and you can switch languages anytime under **Settings → General → Interface Language**.

Source code, release notes, and checksums are published on [GitHub Releases](https://github.com/Lee-xeo/Claude-Cage/releases). Building from source requires `uv`; see [CONTRIBUTING.md](.github/CONTRIBUTING.md).

## Three Steps to Start

### 1. Select a Proxy
Import a Clash/Mihomo YAML subscription or local node config, select a node (or configure a chained proxy), and click **Apply Proxy**. [Network & Proxy](docs/guide/network.md)

### 2. Start the Environment
Choose a storage directory on first run and click **Start Cage Environment**. Subsequent launches reuse your persistent disk.

### 3. Open a Project and Run Claude
Click **Open Project** to share a local folder, open a terminal, and run `claude` (or open **Claude Desktop**) to sign in via Cage's browser. [Getting Started](docs/getting-started.md)

## Boundaries to Know Before Using

- Edits and deletions inside a shared project apply directly to the host files, including Git operations. Use version control or backups.
- Projects in the same Cage profile share the same Debian environment, tools, and filesystem.
- Default public egress allows IPv4 TCP with DNS over the same proxy; public UDP, IPv6, ICMP, and direct host/LAN access are blocked unless Tailscale is explicitly enabled.
- Network checks report configuration and sampled evidence; they cannot guarantee immunity from platform restrictions or substitute for a full virtualization audit.

## Documentation & Contributing

Browse the [online documentation](https://claude-cage.com/docs/) or local [docs index](docs/README.md).

Core code and documentation contributions follow a `contribution` Issue review → collaborator invitation → PR review workflow. Please open a [Contribution Proposal Issue](https://github.com/Lee-xeo/Claude-Cage/issues/new?template=05-contribution.yml) first; see [CONTRIBUTING.md](.github/CONTRIBUTING.md) for details.

## License & Acknowledgments

Cage is derived from [agent-vm](https://github.com/sylvinus/agent-vm) and licensed under the [MIT License](LICENSE). Bundled components keep their respective licenses (Mihomo is distributed as a standalone binary under GPL-3.0); see [NOTICE](NOTICE), [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES), and [noVNC](ui/vendor/novnc/LICENSE.txt).

Cage is an independent community project and is not affiliated with Anthropic.
