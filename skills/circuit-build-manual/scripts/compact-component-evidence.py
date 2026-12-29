"""Keep review-sized WebPs; archive full PNG captures in ignored .work."""
from pathlib import Path
from PIL import Image, ImageDraw
import shutil

root = Path(__file__).resolve().parents[2]
folder = root / 'shots/components-3d'
archive = root / '.work/components-evidence-full'
parts = ['IC1', 'U1', 'R1', 'LED1', 'C1', 'C2', 'J1', 'J2', 'Q1', 'U3', 'ZIF', 'SW1', 'J3']
names = [f'1440-dark-zoo-{part}' for part in parts]
names += [f'1440-dark-555-{step}' for step in ['step-1', 'step-12', 'step-17', 'solder']]
for width in [1440, 390]:
    names += [f'{width}-dark-{view}' for view in ['assembly-0', 'assembly-3', 'motion-manual-0', 'motion-manual-3']]
for phase in ['before', 'after']:
    source = folder / phase
    saved = archive / phase
    saved.mkdir(parents=True, exist_ok=True)
    for file in source.glob('*.png'):
        shutil.move(str(file), saved / file.name)
    for name in names + (['1440-dark-zoo-BAT'] if phase == 'after' else []):
        image = Image.open(saved / f'{name}.png').convert('RGB')
        image.thumbnail((1020, 900))
        image.save(source / f'{name}.webp', quality=84, method=6)
    extra = sorted(p for p in saved.glob('1440-dark-zoo-*.png') if p.stem.split('-zoo-')[1] not in parts + ['BAT'])
    sheet = Image.new('RGB', (1200, ((len(extra) + 3) // 4) * 285), '#151e24')
    draw = ImageDraw.Draw(sheet)
    for i, file in enumerate(extra):
        image = Image.open(file).convert('RGB'); image.thumbnail((300, 260))
        x, y = (i % 4) * 300, (i // 4) * 285
        sheet.paste(image, (x, y)); draw.text((x + 8, y + 262), file.stem.split('-zoo-')[1], fill='white')
    sheet.save(source / 'remaining-part-types.webp', quality=84, method=6)
print(sum(p.stat().st_size for p in folder.rglob('*') if p.is_file()), 'bytes retained')
