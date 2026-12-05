<div align="center">

<img src="logo.png" alt="ClaudeCage" width="96" />

<h1>ClaudeCage</h1>

<p><strong>轻量本地隔离虚拟机工作台 · 安全流畅运行 Claude Desktop 与 Claude Code</strong></p>

<p>
  <a href="https://github.com/BixingWu/Claude-Cage/releases/latest"><img src="https://img.shields.io/github/v/release/BixingWu/Claude-Cage?include_prereleases&label=ClaudeCage&color=d97757" alt="Release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT License" /></a>
</p>

[简体中文](README.md) · [English](README.en.md)

</div>

---

## 简介

**ClaudeCage** 基于上游开源项目 [Lee-xeo/Claude-Cage](https://github.com/Lee-xeo/Claude-Cage) 深度精简与打磨，提供面向科研与日常开发的定制桌面体验：

- **本地虚拟化隔离 + VPS 专属出口闭环**：Claude Desktop、Claude Code 与内置浏览器运行在轻量 Linux 虚拟机中，统一走经过校验的代理出口，项目目录按需授权挂载。
- **低延迟原生输入与 60 Hz 无损 HiDPI 画面**：macOS / Windows / Linux 原生输入法直通（WebSocket 持久中继 + XTest 零进程开销光标同步 + 组合输入合并），保持 2× Retina 无损清晰度与顺滑打字响应。
- **内置 Git 与 GitHub 管理面板**：一键通过 GitHub CLI 设备码登录、SSH 自动重写为 HTTPS、主分支与防强推护栏，无需将宿主机 SSH 私钥拷入虚拟机。
- **统一 Claude 陶土橙视觉与像素 Clawd 图标**：精简为简体中文 / English 双语界面，配备侧栏更新中心、16px 单色微图标与防误触菜单。

---

## 下载与安装

前往 **[GitHub Releases](https://github.com/BixingWu/Claude-Cage/releases/latest)** 下载对应平台安装包：

- **macOS（Apple Silicon / Intel）**：打开 `.dmg` 并将 `ClaudeCage.app` 拖入 `/Applications`（或 `~/Applications`）。由于个人构建未进行商业公证，首次启动前在终端执行：
  ```bash
  xattr -dr com.apple.quarantine /Applications/ClaudeCage.app
  ```
- **Windows（x64）**：运行 `-windows-amd64-setup.exe`（若出现 SmartScreen 提示，选择「更多信息 → 仍要运行」）。
- **Linux（Ubuntu 22.04/24.04、Debian 12 amd64）**：
  ```bash
  sudo apt install ./ClaudeCage-*-linux-amd64.deb
  ```

---

## 本地开发与打包

```bash
# 构建前端与本机二进制
make cage

# 打包 macOS 定制版 DMG
bash scripts/package-macos-fork.sh

# 运行检查与单元测试
npm --prefix ui test
go test ./internal/uilocale ./internal/cage ./internal/workbench
```

---

## 致谢与许可

本项目基于 [Lee-xeo/Claude-Cage](https://github.com/Lee-xeo/Claude-Cage) 开发，遵循 [MIT License](LICENSE)（第三方组件许可详见 [NOTICE](NOTICE) 与 [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES)）。
