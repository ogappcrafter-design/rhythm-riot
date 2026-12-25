#!/usr/bin/env bash
# Smoke test for the Android build, run by .github/workflows/android-release.yml on an emulator.
# Installs the debug APK, starts the game, walks into the menu and takes screenshots on a phone and
# on a landscape tablet-sized screen. Fails if the app crashes or the web view reports a JS error.
set -u
APK="$1"
OUT="$2"
PKG=com.rhythmriot.game
mkdir -p "$OUT"

shot() { adb exec-out screencap -p > "$OUT/$1.png"; echo "screenshot $1"; }
tap_pct() { # tap at a percentage of the current screen size
  local size w h
  size=$(adb shell wm size | tail -1 | grep -oE '[0-9]+x[0-9]+')
  w=${size%x*}; h=${size#*x}
  adb shell input tap $(( w * $1 / 100 )) $(( h * $2 / 100 ))
}

adb install -r "$APK" || exit 1
adb logcat -c
adb shell am start -W -n "$PKG/.MainActivity" || exit 1
sleep 6;  shot 01-phone-intro
tap_pct 50 50; sleep 4; shot 02-phone-after-tap
tap_pct 50 50; sleep 3; shot 03-phone-next

# Settings > Privacy row lives below the fold on some screens; just record the menu state here.
adb shell dumpsys window windows | grep -iE "mCurrentFocus|insets" | head -20 > "$OUT/window.txt" || true

# Large screen: Android 16 ignores the portrait lock at >= 600dp, so check the centered column.
adb shell wm size 2560x1600
adb shell wm density 320
sleep 6; shot 04-tablet-landscape
adb shell wm size reset
adb shell wm density reset
sleep 3

adb logcat -d > "$OUT/logcat.txt"
grep -E "Capacitor/Console|chromium" "$OUT/logcat.txt" > "$OUT/console.txt" || true

if ! adb shell pidof "$PKG" > /dev/null; then
  echo "::error title=Smoke test::Rhythm Riot is not running (crashed?)"; exit 1
fi
if grep -E "FATAL EXCEPTION|AndroidRuntime: Process: $PKG" "$OUT/logcat.txt"; then
  echo "::error title=Smoke test::Crash in logcat"; exit 1
fi
if grep -iE "Uncaught|TypeError|ReferenceError" "$OUT/console.txt"; then
  echo "::error title=Smoke test::JavaScript error in the web view"; exit 1
fi
echo "Smoke test passed"
