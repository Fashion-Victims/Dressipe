#!/usr/bin/env bash
set -euo pipefail
collect() {
  adb logcat -d > android-evidence/logcat.txt || true
  adb exec-out screencap -p > android-evidence/last-screen.png || true
  adb shell uiautomator dump /sdcard/window.xml >/dev/null 2>&1 || true
  adb pull /sdcard/window.xml android-evidence/window.xml >/dev/null 2>&1 || true
  adb shell content query --uri content://media/external/images/media --projection _display_name:_size > android-evidence/gallery.txt || true
  if [ -d "$HOME/.maestro/tests" ]; then cp -R "$HOME/.maestro/tests" android-evidence/maestro; fi
}
trap collect EXIT
mkdir -p tests/domain-d/native/media
cp assets/domain-d/inspiration.png tests/domain-d/native/media/inspiration.png
adb wait-for-device
adb install /tmp/dressipe-preview.apk
adb wait-for-device
maestro test --format junit --output android-evidence/results.xml --test-output-dir android-evidence/flows tests/domain-d/native
python3 tests/domain-d/native/check-targets.py
