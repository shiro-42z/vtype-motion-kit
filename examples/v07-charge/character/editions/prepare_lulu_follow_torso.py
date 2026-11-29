"""Bake projected local soft-body motion inside the original princess bodice."""
import argparse
import json
import sys
from pathlib import Path

import numpy as np
from scipy.ndimage import distance_transform_edt

from prepare_lulu_interlock_torso import BOX, build, ease
from prepare_lulu_settle_torso import settle_track


# Centres and support radii measured in the unpadded 1600 px master. The
# princess is turned three-quarters, so the far volume has a smaller projection.
VOLUMES = (
    ((820, 542), (84, 67), 10),
    ((946, 557), (63, 56), -14),
)


class BodiceProjection:
    def __init__(self, matte, motion):
        x0, y0, x1, y1 = BOX
        y, x = np.mgrid[y0:y1, x0:x1].astype("f4")
        # No movement on the actual cut seam. The outer fastening takes load
        # over several pixels rather than acting as a hard clip.
        attachment = ease((distance_transform_edt(matte >= 128) - 3) / 16)
        self.weights = []
        self.spread = []
        for (cx, cy), (rx, ry), degrees in VOLUMES:
            angle = np.deg2rad(degrees)
            u = ((x-cx)*np.cos(angle) + (y-cy)*np.sin(angle)) / rx
            v = ((y-cy)*np.cos(angle) - (x-cx)*np.sin(angle)) / ry
            radius_squared = u*u + v*v
            weight = np.maximum(0, 1-radius_squared)**2 * attachment
            self.weights.append(weight.astype("f4"))
            # Slight lateral expansion where the projected material compresses;
            # zero both on the central landmark and on the edge of each support.
            self.spread.append((.32*u*v*weight).astype("f4"))

        # A fraction of a frame of local lag across the angled costume. Both
        # sides take energy from the same entrance impulse and settle together.
        previous = np.vstack((motion[:1], motion[:-1]))
        far_motion = .90*(.55*motion + .45*previous)
        far_motion[~motion.any(axis=1)] = 0
        self.motion = (motion, far_motion)
        self.material = np.stack((self.weights[0], self.weights[1],
                                  np.maximum(*self.weights)), axis=2)

    def offsets(self, frame):
        if not self.motion[0][frame].any():
            return None
        dx = np.zeros_like(self.weights[0])
        dy = np.zeros_like(dx)
        for weight, spread, motion in zip(self.weights, self.spread, self.motion):
            along_x, along_y = motion[frame]
            dx += weight*along_x + spread*along_y
            dy += weight*along_y
        return dx, dy


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project", type=Path)
    parser.add_argument("--opencv", type=Path)
    parser.add_argument("--destination", type=Path)
    parser.add_argument("--report", type=Path)
    options = parser.parse_args()
    if options.opencv:
        sys.path.insert(0, str(options.opencv.resolve()))
    import cv2
    cv2.setNumThreads(1)
    local, report = settle_track(options.project)
    target = options.destination or options.project/"assets/rig/lulu-follow"
    build(options.project, target, cv2, entry_only=local,
          entry_shape=lambda matte: BodiceProjection(matte, local))
    if options.report:
        report["projectedVolumes"] = VOLUMES
        options.report.parent.mkdir(parents=True, exist_ok=True)
        options.report.write_text(json.dumps(report, separators=(",", ":")), encoding="utf8")


if __name__ == "__main__":
    main()
