"""Check real Android accessibility bounds, not the declared React Native styles."""
import json
import re
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path

out = Path('android-evidence')
density_text = subprocess.check_output(['adb', 'shell', 'wm', 'density'], text=True)
densities = re.findall(r'(?:Physical|Override) density: (\d+)', density_text)
assert densities, 'No Android display density reported'
scale = int(densities[-1]) / 160
subprocess.run(['adb', 'shell', 'uiautomator', 'dump', '/sdcard/targets.xml'], check=True)
subprocess.run(['adb', 'pull', '/sdcard/targets.xml', str(out / 'targets.xml')], check=True)
nodes = ET.parse(out / 'targets.xml').getroot().iter('node')
labels = {'Crear mi versión', 'Subir una captura', 'Cambiar captura seleccionada'}
measured = []
for node in nodes:
    label = node.get('content-desc')
    if label not in labels:
        continue
    x1, y1, x2, y2 = map(int, re.findall(r'\d+', node.get('bounds', '')))
    measured.append({'label': label, 'widthDp': (x2-x1)/scale, 'heightDp': (y2-y1)/scale})
assert len(measured) == 2, f'Expected both visible inspiration actions: {measured}'
(out / 'touch-targets.json').write_text(json.dumps(measured, ensure_ascii=False, indent=2))
for item in measured:
    assert min(item['heightDp'], item['widthDp']) >= 48, f'Touch target below 48 dp: {item}'
print('Native touch targets meet 48 dp:', measured)
