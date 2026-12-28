"""Copie le personnage choisi du pack Quaternius (CC0) dans public/characters/,
avec des textures allégées. Usage : python3 -I scripts/prepare-characters.py <dossier du pack>"""
import json
import shutil
import sys
from pathlib import Path

from PIL import Image

pack = Path(sys.argv[1])
body = pack / 'Base Characters' / 'Godot - UE'
hair = pack / 'Hairstyles' / 'Origin at 0' / 'glTF (Godot)'
out = Path(__file__).resolve().parent.parent / 'public' / 'characters'
out.mkdir(parents=True, exist_ok=True)

def texture(folder, uri, size):
    source = folder / uri
    if not source.exists():  # le pack référence des noms en « _png » absents
        source = folder / uri.replace('_png.png', '.png')
    name = source.stem + '.jpg'
    image = Image.open(source).convert('RGB')
    image.thumbnail((size, size), Image.LANCZOS)
    image.save(out / name, quality=88)
    return name

def convert(folder, name):
    gltf = json.loads((folder / f'{name}.gltf').read_text())
    for material in gltf['materials']:  # relief et rugosité : trop lourds pour le gain
        material.pop('normalTexture', None)
        pbr = material.setdefault('pbrMetallicRoughness', {})
        pbr.pop('metallicRoughnessTexture', None)
        pbr.update(metallicFactor=0, roughnessFactor=0.75)
    used = [m['pbrMetallicRoughness']['baseColorTexture'] for m in gltf['materials'] if 'baseColorTexture' in m['pbrMetallicRoughness']]
    images, textures = [], []
    for reference in used:
        old = gltf['textures'][reference['index']]
        uri = texture(folder, gltf['images'][old['source']]['uri'], 1024)
        reference['index'] = len(textures)
        textures.append({**old, 'source': len(images)})
        images.append({'uri': uri})
    gltf['images'], gltf['textures'] = images, textures
    for buffer in gltf['buffers']:
        shutil.copy(folder / buffer['uri'], out / buffer['uri'])
    (out / f'{name}.gltf').write_text(json.dumps(gltf, separators=(',', ':')))

convert(body, 'Superhero_Male_FullBody')
convert(hair, 'Hair_Buzzed')
shutil.copy(pack / 'License_Standard.txt', out / 'LICENSE.txt')
print(sum(f.stat().st_size for f in out.iterdir()) // 1000, 'ko dans', out)
