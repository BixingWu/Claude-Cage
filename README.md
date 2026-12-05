<div align="center">

<img src="logo.png" alt="ClaudeCage" width="96" />

<h1>ClaudeCage · 优化特化版</h1>

<p><strong>为 Claude Desktop 与 Claude Code 深度打磨的轻量隔离虚拟机工作台</strong><br />零延迟原生输入 · 60 Hz 无损 Retina 画面 · 专属代理闭环 · 内置 Git 护栏 · 纯净无推广</p>

<p>
  <a href="https://github.com/BixingWu/Claude-Cage/releases"><img src="https://img.shields.io/github/v/release/BixingWu/Claude-Cage?include_prereleases&label=Release&color=d97757" alt="Release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT License" /></a>
</p>

[简体中文](README.md) · [English](README.en.md)

</div>

---

## 版本定位

本仓库是基于上游开源项目 [Lee-xeo/Claude-Cage](https://github.com/Lee-xeo/Claude-Cage) 持续维护的**优化特化版（Optimized Edition）**。

在完整保留「硬件级轻量 Linux 虚拟机隔离 + 专属代理出口防泄露 + 多账号独立环境 + 项目目录按需挂载」核心架构的基础上，本版本针对**高频打字流畅度、Retina 显示清晰度、日常 Git 协作与界面纯净度**做了系统级重构与精简，适合科研与工程团队直接开箱使用。

---

## 核心特化与优化亮点

### 1. 极致输入与高刷渲染优化（告别打字卡顿）
- **主桌面 WebSocket 直连输入通道**：新增 `/api/claude-desktop/input` 持久流与 Unix Socket 长连接复用，绕过原版多跳 HTTP / `sudo` 转发开销。
- **进程内 XTest 零延迟探测**：使用常驻 `Xlib` + `XTest` 替代每次按键 `fork` 子进程（`xdotool`）与固定 `15ms` 轮询等待，支持同焦点快速直通与单次原子上屏（`insert`）。
- **拼音预编辑自动合并 + 60 Hz 实时唤醒**：前端仅在组合输入起始时对齐一次 VNC 栅栏，自动合并积压的中间拼音帧；同时打通 IBus 活动信号实时唤醒 `display-governor` **60 Hz** 高刷（保持时长由 `3s` 延长至 `30s`），配合本地 Tight 无损零压缩（`compressionLevel = 0`），兼顾流畅度与清晰度。

### 2. 原生桌面体验与 2× Retina 视觉打磨
- **像素级无损 HiDPI**：2× Retina 偶数帧缓冲对齐、客机中英文字体抗锯齿调优与光标尺寸自适应缩放。
- **macOS 原生细节完善**：修复深色模式启动白闪、支持 `⌃⌘F` 原生全屏快捷键、补齐 Mihomo `relay` 链式代理组逐跳故障诊断。
- **清爽双语界面**：统一 Claude 陶土橙配色与像素 Clawd 图标，仅保留**简体中文 / English** 双语，剔除繁杂多语种资源。

### 3. 内置 Git & GitHub 面板与安全护栏
- **免拷私钥安全登录**：在「设置 → Git & GitHub」中即可配置客机 Git 提交身份，一键拉起内置浏览器完成 GitHub CLI（`gh`）设备码授权。
- **透明重写与防误推保护**：支持在客机内将 `git@github.com:` 透明映射为 HTTPS，并提供保护 `main` / `master` 分支、拦截 `--force` 强推与远端删分支的开关（兼容仓库原有 Hooks）。

### 4. 纯净无冗余代码库
- 彻底移除所有推广社群二维码、营销官网工程、旧版图标及无关工作流，只保留运行、测试与打包真正需要的文件。

---

## 下载与安装

前往本仓库 **[GitHub Releases](https://github.com/BixingWu/Claude-Cage/releases)** 下载对应系统的安装包（准备自己的可用代理订阅/节点与 Claude 账号即可）：

### macOS（Apple Silicon M1–M4 / Intel，macOS 14+）
1. 打开下载的 `.dmg`，将 **`ClaudeCage.app`** 拖入 `/Applications`（应用程序）文件夹。
2. 由于本特化版采用社区自签名打包（未经过商业 Apple 公证），首次打开前请在「终端（Terminal）」执行一行命令解除下载隔离属性：
   ```bash
   xattr -dr com.apple.quarantine /Applications/ClaudeCage.app
   ```
3. 从「应用程序」启动 `ClaudeCage`，按向导导入代理配置并启动环境即可使用。

### Windows（x64，Windows 10/11 需开启虚拟化）
- 运行 `-windows-amd64-setup.exe` 完成安装（若弹出 SmartScreen 提示，点击「更多信息 → 仍要运行」）。

### Linux（Ubuntu 22.04/24.04、Debian 12 amd64）
```bash
sudo apt install ./ClaudeCage-*-linux-amd64.deb
```

---

## 日常更新说明

本特化版将**「Claude 工具链日常更新」**与**「客户端本体升级」**解耦，确保日常升级绝不会覆盖特化优化：

1. **Claude Desktop 与 Claude Code 更新（直接在应用内一键完成）**
   - 当官方发布新版 Claude Desktop 或 Claude Code 时，左下角侧边栏会出现 **「可用更新」** 提示。
   - 直接点击对应的 **「更新」** 按钮即可通过代理在虚拟机内原地升级，**账号登录态、对话历史、项目挂载与所有输入/显示优化均完整保留**。
2. **ClaudeCage 特化版客户端升级**
   - 客户端已禁用自动拉取原版覆盖安装（避免冲掉本仓库的性能与界面优化）。
   - 当本仓库合并上游重要新特性或发布新优化时，只需从 **[Releases](https://github.com/BixingWu/Claude-Cage/releases)** 下载新版安装包覆盖应用程序即可；已有虚拟机磁盘、账号和配置全部保留（若提示「环境组件」待同步，点一次「同步」即可无损更新客机脚本）。

---

## 从源码构建与维护者指南

```bash
# 1. 编译前端与本机核心二进制
make cage

# 2. 一键编译并打包 macOS 特化版 DMG（输出至 _output/fork-releases/）
bash scripts/package-macos-fork.sh --tag v0.2.5-custom.4

# 3. 运行前端与后端测试
npm --prefix ui test
go test ./internal/uilocale ./internal/cage ./internal/workbench
```

<details>
<summary><strong>维护者同步上游更新流程（Maintainer Sync）</strong></summary>

```bash
# 拉取上游 Lee-xeo/Claude-Cage 最新提交并合并到特化分支
git fetch origin
git checkout local-custom-all
git merge origin/main

# 验证通过后推送到特化版默认分支并打包发布
git push fork local-custom-all:claude-cage-custom
bash scripts/package-macos-fork.sh --tag v<版本号>-custom.1
```
</details>

---

## 致谢与开源许可

本特化版基于上游项目 [Lee-xeo/Claude-Cage](https://github.com/Lee-xeo/Claude-Cage) 构建与优化，遵循 [MIT License](LICENSE)（第三方组件许可详见 [NOTICE](NOTICE) 与 [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES)）。
