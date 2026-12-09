"""Sculpt the V8.1 ICON molar and export a closed glTF mesh with Blender 4."""
import argparse
from pathlib import Path
import subprocess
import tempfile

import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter
from skimage.measure import marching_cubes


def profile(y, levels, values):
    spline = PchipInterpolator(levels, values)
    return spline(np.clip(y, levels[0], levels[-1])).astype(np.float32)


def join(a, b, width):
    shoulder = np.maximum(0, 1 - np.abs(a - b) / width)
    return np.minimum(a, b) - width * shoulder**2 / 4


def fissure(x, z, path, width, depth):
    """Curved groove with thinner ends and a shallower emerging branch."""
    distance = np.full(np.broadcast_shapes(x.shape, z.shape), np.inf, dtype=np.float32)
    location = np.zeros_like(distance)
    for i, ((ax, az), (bx, bz)) in enumerate(zip(path, path[1:])):
        dx, dz = bx - ax, bz - az
        t = np.clip(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1)
        candidate = (x - ax - t * dx)**2 + (z - az - t * dz)**2
        closer = candidate < distance
        location = np.where(closer, (i + t) / (len(path) - 1), location)
        distance = np.minimum(candidate, distance)
    taper = .28 + .72 * np.maximum(0, np.sin(np.pi * location))**.75
    return depth * taper * np.exp(-distance / (width * (.65 + .35 * taper))**2)


def surface():
    spacing = .0135
    origin = np.array([-1.24, -.10, -1.18], dtype=np.float32)
    x, y, z = (axis.astype(np.float32) for axis in
               np.ogrid[-1.24:1.24:spacing, -.10:3.32:spacing, -1.18:1.18:spacing])
    heights = [1.18, 1.38, 1.61, 1.82, 2.04, 2.24, 2.49, 2.69, 2.92, 3.15, 3.3]
    rx = profile(y, heights, [.47, .61, .72, .83, .94, 1.0, 1.015, .98, .90, .68, .47])
    rz = profile(y, heights, [.43, .55, .66, .74, .82, .89, .92, .90, .79, .58, .44])
    xp = x - .043 * (y - 2) + .025 * z
    zp = z + .065 * (y - 2.2) - .028 * x
    angle = np.arctan2(zp / rz, xp / rx)
    norm = (np.abs(xp / rx)**2.58 + np.abs(zp / rz)**2.58)**(1 / 2.58)
    lobes = .039 * np.cos(4 * angle + .45) + .023 * np.cos(3 * angle - .6) + .017 * np.sin(5 * angle)
    wall = (norm - 1 + lobes) * np.minimum(rx, rz)

    # Broad, differently oriented triangular ridges feed the central and distal fossae.
    table = 2.44 - .057 * z + .020 * x
    for cx, cz, height, along, across, theta in (
        (-.54, .30, .55, .54, .29, -.46),
        (.45, .39, .59, .48, .32, .64),
        (-.43, -.43, .72, .58, .33, .57),
        (.35, -.48, .59, .53, .27, -.86),
        (.77, -.06, .29, .34, .23, .23),
    ):
        dx, dz = x - cx, z - cz
        a = (dx * np.cos(theta) + dz * np.sin(theta)) / along
        b = (-dx * np.sin(theta) + dz * np.cos(theta)) / across
        table += height * np.exp(-(a**2 + b**2))
    table -= .13 * np.exp(-((x + .08) / .24)**2 - ((z + .04) / .20)**2)
    table -= .061 * np.exp(-((x - .54) / .18)**2 - ((z + .10) / .17)**2)
    table -= fissure(x, z, [(-.94, .10), (-.54, .02), (-.26, -.09),
                           (-.08, -.045), (.15, .045), (.37, .005), (.64, -.11), (.94, -.04)], .061, .155)
    table -= fissure(x, z, [(-.34, -.84), (-.27, -.52), (-.19, -.30), (-.08, -.045),
                           (-.07, .16), (.02, .35), (-.10, .74)], .060, .13)
    table -= fissure(x, z, [(.37, .005), (.51, .22), (.55, .48), (.64, .69)], .045, .079)
    table -= fissure(x, z, [(-.25, -.09), (-.40, .19), (-.52, .27)], .036, .055)
    table -= fissure(x, z, [(.64, -.11), (.64, -.31), (.73, -.52)], .041, .075)
    crown = -join(-wall, -(y - table), .14)
    neck = 1.23 + .34 * np.minimum(norm, 1.34)**2 + .068 * z - .035 * x
    crown = -join(-crown, -(neck - y), .17)

    # Two buccal roots and a posterior palatal root, with unequal lengths and curved axes.
    def root(tip, points, widths, ellipse, turn):
        levels = [tip-.035, tip+.025, tip+.16, tip+.43, tip+.80, 1.24, 1.66, 1.94]
        r = np.maximum(.001, profile(y, levels, widths))
        cx = profile(y, [tip, .59, 1.13, 1.94], [p[0] for p in points])
        cz = profile(y, [tip, .59, 1.13, 1.94], [p[1] for p in points])
        dx, dz = x - cx, z - cz
        a = dx * np.cos(turn) + dz * np.sin(turn)
        b = -dx * np.sin(turn) + dz * np.cos(turn)
        phi = np.arctan2(b, a)
        indent = .081 * np.cos(2 * phi + turn) + .051 * np.cos(3 * phi - .37)
        radial = (np.hypot(a / r, b / (r * ellipse)) - 1 + indent) * r
        return -join(-radial, -np.maximum(tip - y, y - 1.94), .056)

    roots = root(.025, [(-.48, .36), (-.59, .34), (-.45, .24), (-.27, .14)],
                 [.001, .082, .137, .185, .242, .304, .375, .29], 1.22, -.51)
    roots = join(roots, root(0, [(.43, .39), (.50, .43), (.41, .32), (.28, .14)],
                      [.001, .095, .147, .198, .248, .307, .366, .30], 1.16, .38), .13)
    roots = join(roots, root(.14, [(.15, -.59), (.04, -.66), (-.03, -.53), (-.02, -.24)],
                      [.001, .093, .153, .207, .269, .313, .382, .32], 1.18, .65), .135)
    field = gaussian_filter(join(crown, roots, .25), .91)
    vertices, faces, _, _ = marching_cubes(field, level=0, spacing=(spacing,) * 3, allow_degenerate=False)
    vertices += origin
    vertices[:, 1] -= vertices[:, 1].min()
    return vertices, faces


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', default='public/models/molar.glb')
    parser.add_argument('--triangles', type=int, default=28000,
                        help='Target triangle count after review. Use 0 for the sculpting mesh.')
    opts = parser.parse_args()
    output = Path(opts.output).resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    vertices, faces = surface()
    with tempfile.TemporaryDirectory() as temp:
        data = Path(temp, 'molar.npz')
        np.savez(data, vertices=vertices, faces=faces)
        exporter = Path(__file__).with_name('export-molar.py').resolve()
        subprocess.run(['blender', '-b', '--python-exit-code', '1', '--python', str(exporter),
                        '--', str(data), str(output), str(opts.triangles), 'v81'], check=True)


if __name__ == '__main__':
    main()
