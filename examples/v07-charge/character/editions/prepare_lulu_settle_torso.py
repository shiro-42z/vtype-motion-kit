"""Bake the garment and skin's underdamped response to the single upper-shot brake."""
import math

import numpy as np

from prepare_lulu_damped_torso import entrance_track, prepare


def brake_response(body_y, fps):
    """Drive a soft attachment with the deceleration of the registered neckline."""
    substeps = 4
    ticks = np.arange((len(body_y) - 1) * substeps + 1) / (fps * substeps)
    # The initial braking impulse lasts about 0.18 s. The drift of the whole
    # person and the outgoing whip continue independently in the camera track.
    head = body_y[:round(.20 * fps) + 1]
    heading = math.copysign(1, head[1] - head[0])
    braking = np.maximum(0, -heading * np.diff(head, n=2)) * fps**2
    if not np.any(braking):
        return np.zeros_like(body_y)
    acceleration = np.r_[0, braking, 0]
    force = np.interp(ticks, np.arange(len(acceleration)) / fps, acceleration, right=0)

    # Causal second-order response. The costume's support limits the travel;
    # the same measured departure supplies all the subsequent free rebounds.
    natural = 2 * math.pi * 2.95
    damping_ratio = .19
    damped = natural * math.sqrt(1 - damping_ratio**2)
    impulse = np.exp(-damping_ratio * natural * ticks) * np.sin(damped * ticks) / damped
    excursion = np.convolve(force, impulse)[:len(ticks)] / (fps * substeps)
    # Fade only the final subpixel residual before the next shot begins.
    release = np.clip((ticks[-1] - ticks) / .085, 0, 1)
    excursion = (excursion * release**2 * (3 - 2 * release))[::substeps]
    return heading * 13.5 * excursion / max(excursion)


def settle_track(project):
    return entrance_track(project, response=brake_response, seconds=.90)


if __name__ == "__main__":
    prepare("lulu-settle", settle_track, __doc__)
