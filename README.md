<div align="center">

<img src="logo.png" alt="ClaudeCage" width="96" />

<h1>ClaudeCage</h1>

<p><strong>轻量隔离虚拟机工作台 · 安全流畅运行 Claude Desktop 与 Claude Code</strong></p>

<p>
  <a href="https://github.com/BixingWu/Claude-Cage/releases"><img src="https://img.shields.io/github/v/release/BixingWu/Claude-Cage?include_prereleases&label=Release&color=d97757" alt="Release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT License" /></a>
</p>

[简体中文](README.md) · [English](README.en.md)

</div>

---

## 简介

**ClaudeCage** 将 Claude Desktop、Claude Code 与内置浏览器运行在独立的轻量 Linux 虚拟机中：

- **专属代理闭环**：强制所有流量经由已校验的代理出口，彻底杜绝本机环境与网络泄露，项目文件夹按需挂载。
- **原生流畅体验**：低延迟原生输入法直通、60 Hz 无损 2× Retina 显示与顺滑触控板滚动。
- **内置多账号与 Git 管理**：支持多账号独立运行，内置免私钥 GitHub CLI 登录、SSH 转 HTTPS 与主分支防强推保护。

---

## 下载与安装

前往 **[Releases](https://github.com/BixingWu/Claude-Cage/releases)** 下载对应系统安装包（自备可用代理配置与 Claude 账号）：

- **macOS（Apple Silicon / Intel，macOS 14+）**：打开 `.dmg`，将 `ClaudeCage.app` 拖入 `/Applications`，首次启动前在终端执行一次：
  ```bash
  xattr -dr com.apple.quarantine /Applications/ClaudeCage.app
  ```
- **Windows（x64）**：运行 `-windows-amd64-setup.exe`（若弹出 SmartScreen 提示，选择「更多信息 → 仍要运行」）。
- **Linux（Ubuntu 22.04/24.04、Debian 12 amd64）**：
  ```bash
  sudo apt install ./ClaudeCage-*-linux-amd64.deb
  ```

---

## 日常更新与构建

- **日常更新**：当 **Claude Desktop** 或 **Claude Code** 有新版本时，直接在左下角「可用更新」中点击一键原地升级，账号与会话完整保留；客户端本体有新版时从 [Releases](https://github.com/BixingWu/Claude-Cage/releases) 下载覆盖即可。
- **源码构建**：
  ```bash
  make cage
  bash scripts/package-macos-fork.sh
  ```

---

## 许可

基于 [Lee-xeo/Claude-Cage](https://github.com/Lee-xeo/Claude-Cage) 构建，遵循 [MIT License](LICENSE)（第三方许可详见 [NOTICE](NOTICE) 与 [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES)）。
