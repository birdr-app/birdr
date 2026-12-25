#!/bin/sh
# Xcode Cloud runs this after clone, from the ci_scripts directory.
# Pods/ is gitignored; Expo Podfile also needs node_modules before pod install.
set -eu

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
# Prefer Apple's env; fall back when this script lives at mobile/ios/ci_scripts.
REPO_ROOT="${CI_PRIMARY_REPOSITORY_PATH:-$(cd "$SCRIPT_DIR/../../.." && pwd)}"
MOBILE_DIR="$REPO_ROOT/mobile"
IOS_DIR="$MOBILE_DIR/ios"

echo "▸ CI_PRIMARY_REPOSITORY_PATH=${CI_PRIMARY_REPOSITORY_PATH:-unset}"
echo "▸ REPO_ROOT=$REPO_ROOT"
echo "▸ Installing Node / CocoaPods deps for Birdr"

export HOMEBREW_NO_AUTO_UPDATE=1
export HOMEBREW_NO_INSTALL_CLEANUP=1

# Node comes straight from nodejs.org: Homebrew's node@22, installed without an auto-update,
# can end up linked against libraries the runner doesn't have, and then aborts (exit 134).
NODE_HOME="$HOME/node22"

ensure_node_22() {
  case "$(uname -m)" in
    arm64) arch=arm64 ;;
    *) arch=x64 ;;
  esac
  base="https://nodejs.org/dist/latest-v22.x"
  tmp="$(mktemp -d)"
  curl -fsSL --retry 3 "$base/SHASUMS256.txt" -o "$tmp/SHASUMS256.txt"
  line="$(grep "node-v22[0-9.]*-darwin-$arch.tar.gz\$" "$tmp/SHASUMS256.txt")"
  file="${line##* }"
  echo "▸ Downloading $file"
  curl -fsSL --retry 3 "$base/$file" -o "$tmp/$file"
  (cd "$tmp" && echo "$line" | shasum -a 256 -c -)
  mkdir -p "$NODE_HOME"
  tar -xzf "$tmp/$file" -C "$NODE_HOME" --strip-components 1
  export PATH="$NODE_HOME/bin:${PATH}"
  echo "▸ node $(node --version)"
}

ensure_node_22

if ! command -v pod >/dev/null 2>&1; then
  echo "▸ Installing CocoaPods via Homebrew"
  brew install cocoapods
fi
echo "▸ pod $(pod --version)"

cd "$MOBILE_DIR"
echo "▸ npm ci in $MOBILE_DIR"
npm ci

cd "$IOS_DIR"
echo "▸ pod install in $IOS_DIR"
pod install

test -f "Pods/Target Support Files/Pods-Birdr/Pods-Birdr.release.xcconfig"

# Xcode's script phases don't inherit this shell's PATH: tell them where node is.
echo "export NODE_BINARY=\"$NODE_HOME/bin/node\"" > "$IOS_DIR/.xcode.env.local"
echo "▸ Pods ready"
