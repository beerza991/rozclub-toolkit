#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
EXT_SRC="$SCRIPT_DIR/roz-bot-hud-ext"

TARGET_DIR="$HOME/Applications"
BRAVE_COUNT=3
PIN_DOCK=0

usage() {
  cat <<EOF
Usage: $(basename "$0") [options]
  --dir <path>     Directory to create .app bundles (default: \$HOME/Applications)
  --count <N>      Number of Brave multi-window apps to create (default: 3)
  --dock           Register apps and pin them to macOS Dock
  -h, --help       Show help
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --dir)
      TARGET_DIR="$2"
      shift 2
      ;;
    --count)
      BRAVE_COUNT="$2"
      shift 2
      ;;
    --dock)
      PIN_DOCK=1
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

if ! [[ "$BRAVE_COUNT" =~ ^[1-9][0-9]*$ ]]; then
  echo "Error: --count must be a positive integer" >&2
  exit 1
fi

mkdir -p "$TARGET_DIR"
WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

cat > "$WORK_DIR/make_icon.js" <<'EOF'
ObjC.import('AppKit');

function run(argv) {
    var outPath = argv[0];
    var subText = argv[1];
    var theme = argv[2]; // "chrome" or "brave"

    var rep = $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(
        null, 1024, 1024, 8, 4, true, false, $.NSCalibratedRGBColorSpace, 0, 0
    );
    rep.setSize($.NSMakeSize(1024, 1024));

    var ctx = $.NSGraphicsContext.graphicsContextWithBitmapImageRep(rep);
    $.NSGraphicsContext.saveGraphicsState;
    $.NSGraphicsContext.setCurrentContext(ctx);

    var rect = $.NSMakeRect(84, 84, 856, 856);
    var path = $.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius(rect, 192, 192);

    var colors = $.NSMutableArray.alloc.init;
    if (theme === "chrome") {
        colors.addObject($.NSColor.colorWithCalibratedRedGreenBlueAlpha(0.09, 0.08, 0.22, 1.0));
        colors.addObject($.NSColor.colorWithCalibratedRedGreenBlueAlpha(0.24, 0.12, 0.44, 1.0));
        colors.addObject($.NSColor.colorWithCalibratedRedGreenBlueAlpha(0.45, 0.16, 0.36, 1.0));
    } else {
        colors.addObject($.NSColor.colorWithCalibratedRedGreenBlueAlpha(0.28, 0.06, 0.08, 1.0));
        colors.addObject($.NSColor.colorWithCalibratedRedGreenBlueAlpha(0.68, 0.16, 0.10, 1.0));
        colors.addObject($.NSColor.colorWithCalibratedRedGreenBlueAlpha(0.95, 0.40, 0.12, 1.0));
    }

    var grad = $.NSGradient.alloc.initWithColors(colors);
    grad.drawInBezierPathAngle(path, -45.0);

    path.setLineWidth(18.0);
    $.NSColor.colorWithCalibratedRedGreenBlueAlpha(0.98, 0.82, 0.36, 0.94).setStroke;
    path.stroke;

    var titleAttrs = $.NSMutableDictionary.alloc.init;
    titleAttrs.setObjectForKey($.NSFont.systemFontOfSizeWeight(250, 0.65), $.NSFontAttributeName);
    titleAttrs.setObjectForKey($.NSColor.colorWithCalibratedRedGreenBlueAlpha(1.0, 0.92, 0.56, 1.0), $.NSForegroundColorAttributeName);

    var title = $("ROZ");
    var tSize = title.sizeWithAttributes(titleAttrs);
    title.drawAtPointWithAttributes($.NSMakePoint((1024 - tSize.width) / 2.0, 475), titleAttrs);

    var subAttrs = $.NSMutableDictionary.alloc.init;
    subAttrs.setObjectForKey($.NSFont.systemFontOfSizeWeight(112, 0.55), $.NSFontAttributeName);
    subAttrs.setObjectForKey($.NSColor.colorWithCalibratedRedGreenBlueAlpha(1.0, 0.98, 0.95, 0.98), $.NSForegroundColorAttributeName);
    subAttrs.setObjectForKey($(8.0), $.NSKernAttributeName);

    var sub = $(subText);
    var sSize = sub.sizeWithAttributes(subAttrs);
    sub.drawAtPointWithAttributes($.NSMakePoint((1024 - sSize.width) / 2.0 + 4.0, 295), subAttrs);

    $.NSGraphicsContext.restoreGraphicsState;

    var png = rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $.NSDictionary.dictionary);
    png.writeToFileAtomically($(outPath), true);
    return "OK";
}
EOF

cat > "$WORK_DIR/pack_icns.pl" <<'EOF'
use strict;
use warnings;

my $iconset = $ARGV[0];
my $out = $ARGV[1];

my @entries = (
    ['icp4', 'icon_16x16.png'],
    ['ic11', 'icon_16x16@2x.png'],
    ['icp5', 'icon_32x32.png'],
    ['ic12', 'icon_32x32@2x.png'],
    ['ic07', 'icon_128x128.png'],
    ['ic13', 'icon_128x128@2x.png'],
    ['ic08', 'icon_256x256.png'],
    ['ic14', 'icon_256x256@2x.png'],
    ['ic09', 'icon_512x512.png'],
    ['ic10', 'icon_512x512@2x.png'],
);

my $chunks = '';
for my $e (@entries) {
    my ($type, $fname) = @$e;
    open my $fh, '<:raw', "$iconset/$fname" or die "Cannot read $fname: $!";
    local $/;
    my $data = <$fh>;
    close $fh;
    $chunks .= $type . pack('N', 8 + length($data)) . $data;
}

open my $out_fh, '>:raw', $out or die "Cannot write $out: $!";
print $out_fh 'icns' . pack('N', 8 + length($chunks)) . $chunks;
close $out_fh;
EOF

build_icns() {
  local SUBTEXT="$1"
  local THEME="$2"
  local OUT_ICNS="$3"
  local PNG="$WORK_DIR/icon_1024.png"
  local ICONSET="$WORK_DIR/AppIcon.iconset"

  rm -rf "$ICONSET"
  mkdir -p "$ICONSET"

  /usr/bin/osascript -l JavaScript "$WORK_DIR/make_icon.js" "$PNG" "$SUBTEXT" "$THEME" >/dev/null
  /usr/bin/sips -z 16 16     "$PNG" --out "$ICONSET/icon_16x16.png" >/dev/null
  /usr/bin/sips -z 32 32     "$PNG" --out "$ICONSET/icon_16x16@2x.png" >/dev/null
  /usr/bin/sips -z 32 32     "$PNG" --out "$ICONSET/icon_32x32.png" >/dev/null
  /usr/bin/sips -z 64 64     "$PNG" --out "$ICONSET/icon_32x32@2x.png" >/dev/null
  /usr/bin/sips -z 128 128   "$PNG" --out "$ICONSET/icon_128x128.png" >/dev/null
  /usr/bin/sips -z 256 256   "$PNG" --out "$ICONSET/icon_128x128@2x.png" >/dev/null
  /usr/bin/sips -z 256 256   "$PNG" --out "$ICONSET/icon_256x256.png" >/dev/null
  /usr/bin/sips -z 512 512   "$PNG" --out "$ICONSET/icon_256x256@2x.png" >/dev/null
  /usr/bin/sips -z 512 512   "$PNG" --out "$ICONSET/icon_512x512.png" >/dev/null
  /usr/bin/sips -z 1024 1024 "$PNG" --out "$ICONSET/icon_512x512@2x.png" >/dev/null

  /usr/bin/perl "$WORK_DIR/pack_icns.pl" "$ICONSET" "$OUT_ICNS"
}

write_plist() {
  local PLIST_PATH="$1"
  local APP_NAME="$2"
  local EXEC_NAME="$3"
  local BUNDLE_ID="$4"

  cat > "$PLIST_PATH" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleDisplayName</key>
    <string>$APP_NAME</string>
    <key>CFBundleExecutable</key>
    <string>$EXEC_NAME</string>
    <key>CFBundleIconFile</key>
    <string>AppIcon</string>
    <key>CFBundleIdentifier</key>
    <string>$BUNDLE_ID</string>
    <key>CFBundleInfoDictionaryVersion</key>
    <string>6.0</string>
    <key>CFBundleName</key>
    <string>$APP_NAME</string>
    <key>CFBundlePackageType</key>
    <string>APPL</string>
    <key>CFBundleShortVersionString</key>
    <string>1.0</string>
    <key>CFBundleVersion</key>
    <string>1.0</string>
    <key>NSHighResolutionCapable</key>
    <true/>
</dict>
</plist>
EOF
}

badge_for_num() {
  case "$1" in
    1) echo "1️⃣" ;;
    2) echo "2️⃣" ;;
    3) echo "3️⃣" ;;
    4) echo "4️⃣" ;;
    5) echo "5️⃣" ;;
    6) echo "6️⃣" ;;
    7) echo "7️⃣" ;;
    8) echo "8️⃣" ;;
    9) echo "9️⃣" ;;
    *) echo "#$1" ;;
  esac
}

pin_to_dock() {
  local APP_PATH="$1"
  local LABEL="$2"
  local LSREG="/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"

  "$LSREG" -f "$APP_PATH" >/dev/null 2>&1 || true

  local FILE_URL
  FILE_URL="$(/usr/bin/python3 -c 'import sys, urllib.parse; print("file://" + urllib.parse.quote(sys.argv[1].rstrip("/")) + "/")' "$APP_PATH")"

  if ! defaults read com.apple.dock persistent-apps 2>/dev/null | grep -Fq "$FILE_URL"; then
    defaults write com.apple.dock persistent-apps -array-add "<dict><key>tile-data</key><dict><key>file-label</key><string>${LABEL}</string><key>file-data</key><dict><key>_CFURLString</key><string>${FILE_URL}</string><key>_CFURLStringType</key><integer>15</integer></dict></dict><key>tile-type</key><string>file-tile</string></dict>"
  fi
}

# 1) Build Chrome launcher: ROZ Club.app
CHROME_APP="$TARGET_DIR/ROZ Club.app"
mkdir -p "$CHROME_APP/Contents/MacOS" "$CHROME_APP/Contents/Resources/title-ext"
cp -R "$EXT_SRC/"* "$CHROME_APP/Contents/Resources/title-ext/"
cat > "$CHROME_APP/Contents/Resources/title-ext/config.js" <<'EOF'
window.__ROZ_HUD_CONFIG = {
  num: "C",
  badge: "🟣"
};
EOF

write_plist "$CHROME_APP/Contents/Info.plist" "ROZ Club" "ROZClub" "com.local.rozclub.launcher"
cat > "$CHROME_APP/Contents/MacOS/ROZClub" <<'EOF'
#!/bin/bash

APP_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
EXT_DIR="$APP_ROOT/Resources/title-ext"
UA="Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36"

/usr/bin/open -na "Google Chrome" --args \
  --user-data-dir="$HOME/ChromeGameMain" \
  --user-agent="$UA" \
  --window-name="🟣 ROZ Club (Chrome)" \
  --load-extension="$EXT_DIR" \
  --touch-events=enabled \
  --blink-settings=primaryPointerType=2,availablePointerTypes=2,primaryHoverType=1,availableHoverTypes=1,fullscreenSupported=false \
  --window-size=1024,768 \
  --use-angle=metal \
  --enable-gpu-rasterization \
  --ignore-gpu-blocklist \
  --disable-background-timer-throttling \
  --disable-backgrounding-occluded-windows \
  --disable-renderer-backgrounding \
  --app="https://play.rozclub.com/"
EOF
chmod 755 "$CHROME_APP/Contents/MacOS/ROZClub"
build_icns "CLUB" "chrome" "$CHROME_APP/Contents/Resources/AppIcon.icns"
/usr/bin/codesign --force --deep -s - "$CHROME_APP" >/dev/null 2>&1 || true
echo "Created $CHROME_APP"

if [ "$PIN_DOCK" -eq 1 ]; then
  pin_to_dock "$CHROME_APP" "ROZ Club"
fi

# 2) Build Brave multi-instance launchers: ROZ Brave 1..N.app
for ((i=1; i<=BRAVE_COUNT; i++)); do
  APP_NAME="ROZ Brave $i"
  EXEC_NAME="ROZBrave$i"
  BUNDLE_ID="com.local.rozclub.brave${i}.launcher"
  PROFILE_DIR="BraveGame${i}"
  BADGE="$(badge_for_num "$i")"
  WIN_TITLE="${BADGE} [จอ ${i}] ROZ Brave ${i}"
  APP_PATH="$TARGET_DIR/$APP_NAME.app"

  mkdir -p "$APP_PATH/Contents/MacOS" "$APP_PATH/Contents/Resources/title-ext"
  cp -R "$EXT_SRC/"* "$APP_PATH/Contents/Resources/title-ext/"
  cat > "$APP_PATH/Contents/Resources/title-ext/config.js" <<EOF
window.__ROZ_HUD_CONFIG = {
  num: "$i",
  badge: "$BADGE"
};
EOF

  write_plist "$APP_PATH/Contents/Info.plist" "$APP_NAME" "$EXEC_NAME" "$BUNDLE_ID"
  cat > "$APP_PATH/Contents/MacOS/$EXEC_NAME" <<EOF
#!/bin/bash

APP_ROOT="\$(cd "\$(dirname "\$0")/.." && pwd)"
EXT_DIR="\$APP_ROOT/Resources/title-ext"
UA="Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36"

/usr/bin/open -na "Brave Browser" --args \\
  --user-data-dir="\$HOME/$PROFILE_DIR" \\
  --user-agent="\$UA" \\
  --window-name="$WIN_TITLE" \\
  --load-extension="\$EXT_DIR" \\
  --touch-events=enabled \\
  --blink-settings=primaryPointerType=2,availablePointerTypes=2,primaryHoverType=1,availableHoverTypes=1,fullscreenSupported=false \\
  --window-size=1024,768 \\
  --use-angle=metal \\
  --enable-gpu-rasterization \\
  --ignore-gpu-blocklist \\
  --disable-background-timer-throttling \\
  --disable-backgrounding-occluded-windows \\
  --disable-renderer-backgrounding \\
  --app="https://play.rozclub.com/"
EOF
  chmod 755 "$APP_PATH/Contents/MacOS/$EXEC_NAME"
  build_icns "BRAVE $i" "brave" "$APP_PATH/Contents/Resources/AppIcon.icns"
  /usr/bin/codesign --force --deep -s - "$APP_PATH" >/dev/null 2>&1 || true
  echo "Created $APP_PATH (profile: ~/$PROFILE_DIR)"

  if [ "$PIN_DOCK" -eq 1 ]; then
    pin_to_dock "$APP_PATH" "$APP_NAME"
  fi
done

if [ "$PIN_DOCK" -eq 1 ]; then
  killall Dock || true
  echo "Pinned all apps to Dock."
fi
