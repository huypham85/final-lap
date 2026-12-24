"""Puts the strips from crowd.py into the atlas the game loads: python pack.py STRIPS OUT.webp"""
import sys, numpy as np
from PIL import Image
A = np.zeros((2048, 4096, 4), np.uint8)
for n in range(32):
    s = np.asarray(Image.open(f'{sys.argv[1]}/{n:02d}.png')); live = n >= 24; w, h, cols, y0, i0 = (124, 186, 33, 1260, (n - 24) * 15) if live else (112, 126, 36, 0, n * 15)
    for k in range(15): i = i0 + k; x, y = i % cols * w, y0 + i // cols * h; A[y:y + h, x:x + w] = s[:, k * w:(k + 1) * w]
# fill what is empty with the average so the encoder has little to do there
Image.fromarray(A, 'RGBA').save(sys.argv[2], quality=int(sys.argv[3]) if len(sys.argv) > 3 else 82, method=6, alpha_quality=90, exact=False)
