#!/usr/bin/env bash
# Package an ad-hoc signed ClaudeCage macOS .dmg for community / fork releases.
# Unlike scripts/package-macos.sh (which requires Apple Developer ID signing
# and notarization), this script builds and verifies a clean drag-to-Applications
# DMG suitable for personal forks on GitHub Releases.
set -euo pipefail
cd "$(dirname "$0")/.."

case "$(uname -s)-$(uname -m)" in
  Darwin-arm64) arch=arm64; chip='Apple Silicon (M1/M2/M3/M4)' ;;
  Darwin-x86_64) arch=amd64; chip='Intel Mac (VT-x)' ;;
  *) echo 'macOS packaging requires Apple Silicon or Intel macOS 14+.' >&2; exit 1 ;;
esac

version="$(tr -d '\n\r' < VERSION)"
tag="v${version}-custom"
app_path=""
output_dir=""

while (($# > 0)); do
  case "$1" in
    --tag)
      shift
      tag="${1:?Missing value for --tag}"
      ;;
    --app)
      shift
      app_path="${1:?Missing value for --app}"
      ;;
    --output-dir)
      shift
      output_dir="${1:?Missing value for --output-dir}"
      ;;
    *)
      echo "Usage: scripts/package-macos-fork.sh [--tag TAG] [--app /abs/path/to/ClaudeCage.app] [--output-dir DIR]" >&2
      exit 2
      ;;
  esac
  shift
done

if [[ ! "$tag" =~ ^[A-Za-z0-9._-]+$ ]]; then
  echo "Invalid tag name: $tag" >&2
  exit 2
fi

bundle="${app_path:-$PWD/_output/ClaudeCage.app}"
release="${output_dir:-$PWD/_output/fork-releases/$tag/macos-$arch}"
mkdir -p "$PWD/_output" "$release"

if [[ -z "$app_path" ]]; then
  CAGE_SIGNING_IDENTITY='-' CAGE_BUILD_OUTPUT="$bundle" bash scripts/build-app.sh
fi

[[ -d "$bundle" ]] || { echo "Missing application bundle: $bundle" >&2; exit 1; }
codesign --verify --deep --strict "$bundle"

case "$(lipo -archs "$bundle/Contents/MacOS/Cage")" in
  arm64) arch=arm64; chip='Apple Silicon (M1/M2/M3/M4)'; chip_zh='Apple Silicon Mac（M1/M2/M3/M4）' ;;
  x86_64) arch=amd64; chip='Intel Mac (VT-x)'; chip_zh='Intel 处理器的 Mac（需支持 VT-x 硬件虚拟化）' ;;
  *) echo 'Application bundle architecture must be arm64 or x86_64.' >&2; exit 1 ;;
esac

stage="$(mktemp -d "$PWD/_output/fork-dmg-stage.XXXXXX")"
mount_dir="$(mktemp -d "$PWD/_output/fork-dmg-mount.XXXXXX")"
mounted=0
cleanup() {
  if ((mounted == 1)); then
    hdiutil detach "$mount_dir" -quiet 2>/dev/null || hdiutil detach "$mount_dir" -force -quiet 2>/dev/null || true
  fi
  rm -rf "$stage" "$mount_dir"
}
trap cleanup EXIT

ditto "$bundle" "$stage/ClaudeCage.app"
ln -s /Applications "$stage/Applications"

cat > "$stage/安装说明 - Read Me.txt" <<EOF
ClaudeCage · 优化特化版（Optimized Edition — ${tag}）
================================================================

本安装包为 BixingWu/Claude-Cage 优化特化版（低延迟中文输入、60 Hz 无损 Retina、
内置 Git/GitHub 安全面板、纯净无推广）。

【中文安装与更新说明】
1. 将 ClaudeCage.app 拖入 Applications（应用程序）文件夹。
2. 由于本版本为社区特化版自签名构建（未经商业 Apple 公证），
   从浏览器下载后首次打开前请在「终端 (Terminal)」执行以下一行命令解除隔离属性：

   xattr -dr com.apple.quarantine /Applications/ClaudeCage.app

3. 从「应用程序」打开 ClaudeCage，导入你自己的代理订阅/节点并启动环境即可使用。
4. 日常更新：Claude Desktop 与 Claude Code 可直接在软件左下角「可用更新」中一键原地更新；
   客户端本体升级请前往下方特化版 Releases 下载新版覆盖安装，账号、对话与项目均完整保留。

系统要求：${chip_zh}，macOS 14 或更新版本。无需预先安装 Go、Node.js 或 Clash。

【English Installation & Update Notes】
1. Drag ClaudeCage.app into Applications.
2. Clear macOS Gatekeeper quarantine once in Terminal before first launch:

   xattr -dr com.apple.quarantine /Applications/ClaudeCage.app

3. Launch ClaudeCage from Applications, configure your proxy, and start the workspace.
4. Daily updates for Claude Desktop & Claude Code work in-place via the sidebar Updates menu.
   Download future app releases from BixingWu/Claude-Cage Releases to preserve custom optimizations.

Requires ${chip} and macOS 14+. Your own proxy and Claude account are required.

Optimized Fork Releases: https://github.com/BixingWu/Claude-Cage/releases
Source Repository:       https://github.com/BixingWu/Claude-Cage
Upstream Project:        https://github.com/Lee-xeo/Claude-Cage
EOF

artifact="ClaudeCage-${tag}-macos-${arch}.dmg"
dmg_path="$release/$artifact"
rm -f "$dmg_path"
bash scripts/create-macos-dmg.sh "$stage" -volname ClaudeCage -ov "$dmg_path"

# Mount and verify the generated DMG to ensure executables and ad-hoc signature survive packaging.
hdiutil attach "$dmg_path" -mountpoint "$mount_dir" -nobrowse -readonly -quiet
mounted=1
codesign --verify --deep --strict "$mount_dir/ClaudeCage.app"
for executable in Contents/MacOS/Cage Contents/Resources/cage Contents/Resources/mihomo; do
  test -x "$mount_dir/ClaudeCage.app/$executable"
done
hdiutil detach "$mount_dir" -quiet
mounted=0

# Include unmodified Mihomo source tarball for GPLv3 compliance.
core_version="$(node scripts/proxy-core.mjs get version)"
core_source="mihomo-${core_version}-source.tar.gz"
if [[ ! -f "$release/$core_source" ]]; then
  curl --fail --location --retry 3 --connect-timeout 15 --max-time 180 \
    "https://github.com/MetaCubeX/mihomo/archive/refs/tags/${core_version}.tar.gz" \
    -o "$release/${core_source}.part"
  mv "$release/${core_source}.part" "$release/$core_source"
fi
tar -tzf "$release/$core_source" >/dev/null

(cd "$release" && shasum -a 256 "$artifact" "$core_source" > SHA256SUMS)
printf 'Packaged verified fork DMG:\n  %s\n  %s\n' "$dmg_path" "$release/$core_source"
