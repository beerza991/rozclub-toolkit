#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HUD_ZIP="$SCRIPT_DIR/ROZ-Bot-HUD-Android.zip"

ADB_BIN="${ADB_BIN:-adb}"
SERIAL=""
SCALE_SIZE=""
SCALE_DENSITY=""
RESET_DISPLAY=0

usage() {
  cat <<EOF
Usage: $(basename "$0") [options]
  --serial <id>           Target ADB device serial (default: auto-detect single device)
  --scale <WxH> <DPI>     Scale display resolution & density (e.g. --scale 750x1200 150)
  --reset-display         Reset display size & density back to factory default
  -h, --help              Show help
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --serial)
      SERIAL="$2"
      shift 2
      ;;
    --scale)
      SCALE_SIZE="$2"
      SCALE_DENSITY="$3"
      shift 3
      ;;
    --reset-display)
      RESET_DISPLAY=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage
      exit 1
      ;;
  esac
done

ADB_ARGS=()
if [ -n "$SERIAL" ]; then
  ADB_ARGS=(-s "$SERIAL")
fi

"$ADB_BIN" "${ADB_ARGS[@]}" get-state >/dev/null

if [ "$RESET_DISPLAY" -eq 1 ]; then
  "$ADB_BIN" "${ADB_ARGS[@]}" shell wm size reset
  "$ADB_BIN" "${ADB_ARGS[@]}" shell wm density reset
  echo "Display size and density reset to default."
  exit 0
fi

if [ -n "$SCALE_SIZE" ] && [ -n "$SCALE_DENSITY" ]; then
  "$ADB_BIN" "${ADB_ARGS[@]}" shell wm size "$SCALE_SIZE"
  "$ADB_BIN" "${ADB_ARGS[@]}" shell wm density "$SCALE_DENSITY"
  echo "Display scaled to $SCALE_SIZE @ ${SCALE_DENSITY}dpi."
fi

# Disable system UI animations for faster transitions
"$ADB_BIN" "${ADB_ARGS[@]}" shell settings put global window_animation_scale 0
"$ADB_BIN" "${ADB_ARGS[@]}" shell settings put global transition_animation_scale 0
"$ADB_BIN" "${ADB_ARGS[@]}" shell settings put global animator_duration_scale 0

# Disable Samsung Game Optimizing Service (GOS) if present
if "$ADB_BIN" "${ADB_ARGS[@]}" shell pm list packages | grep -q "com.samsung.android.game.gos"; then
  "$ADB_BIN" "${ADB_ARGS[@]}" shell pm disable-user --user 0 com.samsung.android.game.gos || true
fi

# Whitelist Lemur / Mises browsers from Doze & standby throttling if installed
for BROWSER_PKG in com.lemurbrowser.exts site.mises.browser; do
  if "$ADB_BIN" "${ADB_ARGS[@]}" shell pm list packages | grep -q "$BROWSER_PKG"; then
    "$ADB_BIN" "${ADB_ARGS[@]}" shell dumpsys deviceidle whitelist +"$BROWSER_PKG" >/dev/null 2>&1 || true
    "$ADB_BIN" "${ADB_ARGS[@]}" shell am set-standby-bucket "$BROWSER_PKG" active >/dev/null 2>&1 || true
    echo "Whitelisted browser: $BROWSER_PKG"
  fi
done

if [ -f "$HUD_ZIP" ]; then
  "$ADB_BIN" "${ADB_ARGS[@]}" push "$HUD_ZIP" /sdcard/Download/ROZ-Bot-HUD-Android.zip
fi

"$ADB_BIN" "${ADB_ARGS[@]}" shell am kill-all || true
echo "Android optimization complete."
