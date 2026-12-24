"""Check real Android accessibility bounds, not the declared React Native styles."""
import json
import re
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path

MIN_DP = 48
MAX_SCROLLS = 6
# The capture button changes its label once an image is selected: either one counts as the same action.
ACTIONS = {
    'Subir una captura': 'capture',
    'Cambiar captura seleccionada': 'capture',
    'Recortar una prenda': 'crop',
    'Crear mi versión': 'create',
}

out = Path('android-evidence')


def adb(*args):
    return subprocess.check_output(['adb', *args], text=True)


def last_match(pattern, text, what):
    found = re.findall(pattern, text)
    assert found, f'No Android display {what} reported'
    return found[-1]


scale = int(last_match(r'(?:Physical|Override) density: (\d+)', adb('shell', 'wm', 'density'), 'density')) / 160
width, height = map(int, last_match(r'(?:Physical|Override) size: (\d+)x(\d+)', adb('shell', 'wm', 'size'), 'size'))


def visible_actions(position):
    name = f'targets-{position}.xml'
    adb('shell', 'uiautomator', 'dump', '/sdcard/targets.xml')
    adb('pull', '/sdcard/targets.xml', str(out / name))
    for node in ET.parse(out / name).getroot().iter('node'):
        label = node.get('content-desc')
        if label in ACTIONS:
            x1, y1, x2, y2 = map(int, re.findall(r'\d+', node.get('bounds', '')))
            yield {'label': label, 'widthDp': (x2 - x1) / scale, 'heightDp': (y2 - y1) / scale}


def smallest_side(item):
    return min(item['widthDp'], item['heightDp'])


# The actions do not fit on one screen once the preview is shown, so scroll back up from the end of
# the form. Bounds are clipped at the screen edge: keep the largest measurement of each action.
measured = {}
for position in range(MAX_SCROLLS + 1):
    for item in visible_actions(position):
        action = ACTIONS[item['label']]
        if action not in measured or smallest_side(item) > smallest_side(measured[action]):
            measured[action] = item
    if set(measured) == set(ACTIONS.values()) and all(smallest_side(item) >= MIN_DP for item in measured.values()):
        break
    if position < MAX_SCROLLS:
        adb('shell', 'input', 'swipe', str(width // 2), str(int(height * 0.4)), str(width // 2), str(int(height * 0.6)), '800')

results = list(measured.values())
(out / 'touch-targets.json').write_text(json.dumps(results, ensure_ascii=False, indent=2))
missing = set(ACTIONS.values()) - set(measured)
assert not missing, f'Inspiration actions not found {sorted(missing)}: {results}'
for item in results:
    assert smallest_side(item) >= MIN_DP, f'Touch target below {MIN_DP} dp: {item}'
print(f'Native touch targets meet {MIN_DP} dp:', results)
