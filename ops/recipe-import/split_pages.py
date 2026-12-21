"""Split the output of `ocr` into one text file per page.

Usage: split_pages.py <ocr.txt> <out-dir>
Writes <out-dir>/p<N>.txt. Uses the PDF text layer when it has more than 200
characters, else the Vision OCR text. Prints the first lines of every page so
you can list the recipes and spot duplicates.
"""
import os
import re
import sys

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
text = open(src, encoding='utf-8').read()
for n, layer_len, body in re.findall(r'^--- page (\d+) textlayer=(\d+)\n(.*?)(?=^--- page|\Z)', text, flags=re.M | re.S):
    layer, ocr = body.split('[OCR]\n', 1)
    page = layer.strip() if int(layer_len) > 200 else ocr.strip()
    with open(os.path.join(out, f'p{n}.txt'), 'w', encoding='utf-8') as f:
        f.write(page)
    head = ' / '.join(page.splitlines()[:3])[:150]
    print(f'{n:>3} {len(page):>5} chars | {head}')
