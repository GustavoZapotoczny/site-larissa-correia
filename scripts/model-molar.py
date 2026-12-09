"""Build the original ICON molar. Requires NumPy, SciPy, scikit-image and Blender 4."""
import argparse
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter
from skimage.measure import marching_cubes


def radius(y, levels, values):
    curve = PchipInterpolator(levels, values, extrapolate=False)
    return np.maximum(.001, curve(np.clip(y, levels[0], levels[-1])))


def smooth_join(a, b, softness):
    blend = np.maximum(softness - np.abs(a - b), 0) / softness
    return np.minimum(a, b) - blend ** 2 * softness / 4


def build_surface():
    step = .021
    origin = np.array([-1.22, -.12, -1.06])
    x, y, z = np.ogrid[-1.22:1.22:step, -.12:3.18:step, -1.06:1.06:step]
    levels = [1.27, 1.48, 1.67, 1.85, 2.08, 2.32, 2.52, 2.70, 2.90, 3.08]
    rx = radius(y, levels, [.61, .70, .73, .82, .96, 1.01, 1.00, .95, .82, .52])
    rz = radius(y, levels, [.47, .54, .61, .71, .80, .85, .83, .78, .68, .45])
    xp = x - .045 * (y - 2.15)
    zp = z + .026 * (y - 2.1)
    theta = np.arctan2(zp, xp)
    side_fluting = .033 * np.cos(4 * theta + .28) + .016 * np.cos(5 * theta - .6)
    shoulder = (np.abs(xp / rx) ** 2.65 + np.abs(zp / rz) ** 2.65) ** (1 / 2.65)
    wall = (shoulder - 1 + side_fluting) * np.minimum(rx, rz)

    # Four asymmetric cusps and a smaller distal cusp enclose a central fossa.
    top = 2.65
    for cx, cz, height, sx, sz in [
        (-.49, .39, .43, .40, .37), (.48, .40, .38, .39, .36),
        (-.42, -.43, .36, .38, .35), (.40, -.40, .40, .39, .36),
        (.78, -.10, .20, .21, .27),
    ]:
        top += height * np.exp(-(((x - cx) / sx) ** 2 + ((z - cz) / sz) ** 2))
    top -= .13 * np.exp(-((x / .39) ** 2 + (z / .28) ** 2))
    centerline = .052 * np.sin(5 * x) + .04 * x
    top -= .067 * np.exp(-((z - centerline) / .058) ** 2 - (x / .67) ** 4)
    secondary = .055 * np.sin(6 * z) - .07 * z
    top -= .060 * np.exp(-((x - secondary) / .067) ** 2 - (z / .53) ** 4)
    top -= .034 * np.exp(-((z + .25 + .56 * x) / .057) ** 2 - ((x + .33) / .33) ** 4)
    crown = -smooth_join(-wall, -(y - top), .13)
    # Rounded cervical margin: rise toward the wall and blend into the root trunk.
    base = 1.34 + .32 * np.minimum(shoulder, 1.45) ** 2
    crown = -smooth_join(-crown, -(base - y), .17)

    def root(level, sign, front):
        levels = [level, level + .042, .20, .43, .72, 1.02, 1.27, 1.55, 1.83, 2.02]
        widths = [.001, .086, .127, .17, .226, .263, .302, .358, .37, .31]
        r = radius(y, levels, widths)
        u = np.clip(y / 1.55, 0, 1)
        cx = sign * (.39 + .13 * np.sin(np.pi * u) + .022 * u) - .06 * (1 - u) ** 2
        cz = front + (.19 if sign < 0 else -.23) * (1 - u) ** 2
        dx, dz = x - cx, z - cz
        angle = np.arctan2(dz, dx)
        section = np.hypot(dx / r, dz / (r * 1.20)) - 1
        section += .070 * np.cos(2 * angle + sign * .6) + .042 * np.cos(3 * angle)
        return np.maximum(np.maximum(section * r, level - y), y - 2.02)

    roots = smooth_join(root(.045, -1, -.075), root(0, 1, .13), .155)
    solid = smooth_join(crown, roots, .34)
    vertices, faces, _, _ = marching_cubes(gaussian_filter(solid, 1.12), level=0,
                                            spacing=(step, step, step), allow_degenerate=False)
    vertices += origin
    vertices[:, 1] -= vertices[:, 1].min()
    return vertices, faces


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', default='public/models/molar-v8.glb')
    args = parser.parse_args()
    output = Path(args.output).resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    vertices, faces = build_surface()
    with tempfile.TemporaryDirectory() as temp:
        source = Path(temp, 'molar.npz')
        np.savez(source, vertices=vertices, faces=faces)
        exporter = Path(__file__).with_name('export-molar.py').resolve()
        subprocess.run(['blender', '-b', '--python', str(exporter), '--', str(source), str(output)], check=True)


if __name__ == '__main__':
    main()
