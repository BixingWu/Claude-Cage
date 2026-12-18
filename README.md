<div align="center">

<img src="logo.png" alt="ClaudeCage" width="96" />

<h1>ClaudeCage</h1>

<p><strong>轻量隔离虚拟机工作台 · 安全流畅运行 Claude Desktop 与 Claude Code</strong></p>

<p>
  <a href="https://github.com/BixingWu/Claude-Cage/releases/latest"><img src="https://img.shields.io/github/v/release/BixingWu/Claude-Cage?label=Release&color=d97757" alt="Release" /></a>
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

**[下载最新的 ClaudeCage →](https://github.com/BixingWu/Claude-Cage/releases/latest)**　打开发布页，在下载表中点对应系统的安装包。首次使用需自备代理配置和 Claude 账号。

| 我的设备 | 选择哪个文件 | 安装方式 |
| --- | --- | --- |
| macOS 14+，Apple 芯片（M 系列） | `macos-arm64.dmg` | 打开磁盘映像，将 ClaudeCage 拖入“应用程序” |
| macOS 14+，Intel 处理器 | `macos-amd64.dmg` | 仅在发布页提供 Intel 包时下载，需要 VT-x |
| Windows 10 22H2 / 11，x64 | `windows-amd64-setup.exe` | 运行安装程序，升级时沿用原目录 |
| Ubuntu 22.04 / 24.04、Debian 12，x86-64 | `linux-amd64.deb` | 在下载目录运行 `sudo apt install --reinstall ./完整文件名.deb`，将文件名替换为实际下载的名称 |

不确定 Mac 型号时，打开苹果菜单 → 关于本机，查看“芯片”或“处理器”。`Source code` 和 `*-source.tar.gz` 是源码，`SHA256SUMS` 是校验清单。

**安装前建议核对 SHA-256。** 发布页提供各平台校验方法。Mac 包使用临时签名，未经 Apple 公证，Windows 包未签名。若系统拦截，请先确认来源并阅读 [Apple 的安全提示](https://support.apple.com/zh-cn/102445)。校验不符时请勿安装。

## 升级与本地构建

- **升级工作台**　先保存任务，停止环境并退出应用，备份 `~/.claude-cage` 和自定义存储目录。安装到原位置，保留原配置，勿退出账号或重建环境。若看到新建账号提示，先检查是否使用了原数据目录。详见[维护说明](docs/guide/maintenance.md)。
- **更新环境内工具**　左下角「可用更新」只更新 Claude Desktop 和 Claude Code。定制版工作台使用上方发布页的安装包。
- **本地构建 macOS 安装包**　运行 `bash scripts/package-macos-fork.sh`，脚本会先构建应用再生成 DMG。

---

## 许可

基于 [Lee-xeo/Claude-Cage](https://github.com/Lee-xeo/Claude-Cage) 构建，遵循 [MIT License](LICENSE)（第三方许可详见 [NOTICE](NOTICE) 与 [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES)）。
