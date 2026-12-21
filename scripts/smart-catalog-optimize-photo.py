#!/usr/bin/env python3
"""Offline preparation of an already approved photograph. No network or upload.
Requires Pillow with WebP support. Original rights/attribution remain mandatory.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path
from PIL import Image, ImageOps

WIDTH, TARGET, MAX = 480, 40_000, 60_000
MAX_INPUT = 20_000_000
Image.MAX_IMAGE_PIXELS = 35_000_000

def optimize(source: Path, destination: Path):
    if source.stat().st_size > MAX_INPUT:
        raise ValueError("input exceeds byte limit")
    with Image.open(source) as original:
        if original.format not in {'JPEG','PNG','WEBP'} or getattr(original,'n_frames',1)!=1:
            raise ValueError("only single-frame photographs accepted")
        if original.width*original.height > Image.MAX_IMAGE_PIXELS:
            raise ValueError("input exceeds pixel limit")
        image=ImageOps.exif_transpose(original)
        if image.width < 330:
            raise ValueError("image too small")
        image.thumbnail((WIDTH, WIDTH), Image.Resampling.LANCZOS)
        if 'A' in image.getbands() or 'transparency' in image.info:
            raise ValueError("transparency requires independent review")
        image=image.convert('RGB')
        # Preserve the whole photograph; CSS can letterbox/crop visually.
        chosen=None
        for quality in (82,76,70,64,58,52):
            buf=io.BytesIO()
            image.save(buf,format='WEBP',quality=quality,method=6)
            binary=buf.getvalue()
            if len(binary)<=MAX and chosen is None:
                chosen=(binary,quality)
            if len(binary)<=TARGET:
                chosen=(binary,quality)
                break
        if chosen is None:
            raise ValueError("cannot meet photo limit without further review")
        data,quality=chosen
        digest=hashlib.sha256(data).hexdigest()
        destination.mkdir(parents=True,exist_ok=True)
        path=destination/(digest+'.webp')
        if path.exists():
            if path.read_bytes()!=data: raise ValueError("hash conflict")
        else:
            with path.open('xb') as f: f.write(data)
        return {'path':str(path),'sha256':digest,'format':'webp','bytes':len(data),'width':image.width,'height':image.height,'quality':quality,'modifications':'resized and re-encoded; EXIF omitted','status':'quality_review'}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('destination',type=Path)
    args=parser.parse_args()
    print(json.dumps(optimize(args.source,args.destination)))
