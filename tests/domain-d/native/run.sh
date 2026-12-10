#!/usr/bin/env bash
set -euo pipefail
collect() {
  adb logcat -d > android-evidence/logcat.txt || true
  adb exec-out screencap -p > android-evidence/last-screen.png || true
  adb shell uiautomator dump /sdcard/window.xml >/dev/null 2>&1 || true
  adb pull /sdcard/window.xml android-evidence/window.xml >/dev/null 2>&1 || true
  if [ -d "$HOME/.maestro/tests" ]; then cp -R "$HOME/.maestro/tests" android-evidence/maestro; fi
}
trap collect EXIT
adb install /tmp/dressipe-preview.apk
maestro test --format junit --output android-evidence/results.xml --test-output-dir android-evidence/flows tests/domain-d/native/smoke.yaml
