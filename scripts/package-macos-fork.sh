#!/usr/bin/env bash
# Package an ad-hoc signed ClaudeCage macOS .dmg for community / fork releases.
# Unlike scripts/package-macos.sh (which requires Apple Developer ID signing
# and notarization), this script builds and verifies a clean drag-to-Applications
# DMG suitable for personal forks on GitHub Releases.
set -euo pipefail
cd "$(dirname "$0")/.."

case "$(uname -s)-$(uname -m)" in
  Darwin-arm64) arch=arm64; chip='Apple Silicon (M series)' ;;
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
  if [[ "$tag" =~ -custom\.([0-9]+)$ ]]; then
    export CAGE_BUILD_NUMBER="${BASH_REMATCH[1]}"
  fi
  CAGE_SIGNING_IDENTITY='-' CAGE_BUILD_OUTPUT="$bundle" bash scripts/build-app.sh
fi

[[ -d "$bundle" ]] || { echo "Missing application bundle: $bundle" >&2; exit 1; }
codesign --verify --deep --strict "$bundle"

case "$(lipo -archs "$bundle/Contents/MacOS/Cage")" in
  arm64) arch=arm64; chip='Apple Silicon (M series)'; chip_zh='Apple Silicon Mac（M 系列）' ;;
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
ClaudeCage ${tag}  ·  ${chip}
============================================================

中文  |  ${chip_zh}，macOS 14 或更新版本

首次安装
  1. 在苹果菜单 → 关于本机确认机型。用同一发布页的 SHA256SUMS 核对 DMG。
  2. 将 ClaudeCage.app 拖入“应用程序”，推出磁盘映像后从应用程序目录打开。
  3. 使用自己的代理配置和账号。首次启动会下载并准备虚拟机，请留出时间和磁盘空间。

升级已有安装
  保存任务，停止环境并退出应用，备份 ~/.claude-cage 和自定义存储目录。
  将新应用放回原来的位置（包括 ~/Applications），避免同时保留两个运行版本。
  保留原有账号和虚拟磁盘。若出现新建账号提示，先核实数据目录，勿初始化。

本包使用临时签名，未经 Apple 公证。请先确认来源和校验值。
若系统拦截，请参阅 https://support.apple.com/zh-cn/102445

English  |  ${chip}, macOS 14 or later

First install
  1. Check Apple menu → About This Mac. Verify the DMG against SHA256SUMS from this release.
  2. Drag ClaudeCage.app to Applications, eject the image and open the installed copy.
  3. Provide your own proxy configuration and account. Initial VM setup needs time and disk space.

Upgrading
  Save work, stop the environment, quit the app and back up ~/.claude-cage and any custom storage.
  Replace the app in its original folder, including ~/Applications if used. Keep the original VM.
  If asked to create an account, check the data location before continuing.

The app is ad hoc signed and has no Apple notarization. Verify its origin and checksum.
Apple security guidance  https://support.apple.com/en-us/102445

https://github.com/BixingWu/Claude-Cage/releases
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
pinned_source="$(node scripts/proxy-core.mjs get source)"
IFS=$'\t' read -r core_source source_url source_checksum <<< "$pinned_source"
node scripts/fetch-build-artifact.mjs "$source_url" "$source_checksum" "$release/$core_source"
tar -tzf "$release/$core_source" >/dev/null

(cd "$release" && shasum -a 256 "$artifact" "$core_source" > SHA256SUMS)
printf 'Packaged verified fork DMG:\n  %s\n  %s\n' "$dmg_path" "$release/$core_source"
