"""Register adjacent rear locks to a continuous wind sheet on the new artwork."""

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.spatial import ConvexHull

from rig_fields import arc_coordinates, path_pixels, smooth


def sample_path(field, path):
    lengths = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    distances = np.linspace(0, lengths[-1], 33)
    x = np.interp(distances, lengths, path[:, 0])
    y = np.interp(distances, lengths, path[:, 1])
    return ndimage.map_coordinates(field, [y, x], order=1, mode="nearest").round(3).tolist()


def palette(pixels):
    rgb = pixels.astype(np.int32) // 8
    idx = (rgb[:, 0] * 32 + rgb[:, 1]) * 32 + rgb[:, 2]
    hist = np.bincount(idx, minlength=32**3).reshape(32, 32, 32).astype("f4")
    return ndimage.gaussian_filter(hist, 0.85) / max(1, len(rgb))


def complete_sheet(source, owners, starts, face, eye_distance, height):
    h, w = owners.shape
    seeds = owners > 0
    yy, xx = np.nonzero(seeds)
    slack = max(3, round(0.04 * height))
    left = max(0, xx.min() - slack)
    top = max(0, yy.min() - slack)
    right = min(w, xx.max() + slack + 1)
    bottom = min(h, yy.max() + slack + 1)
    region = owners[top:bottom, left:right]
    rr, cc = np.mgrid[top:bottom, left:right]
    ink = source[top:bottom, left:right]
    for side in (-1, 1):
        group = [i + 1 for i, s in enumerate(starts) if side * (s[0] - face[0]) >= 0]
        if not group:
            continue
        marked = np.isin(region, group)
        y, x = np.nonzero(marked)
        if len(x) < 3:
            continue
        samples = np.column_stack((x[::6], y[::6]))
        if len(samples) < 3 or np.linalg.matrix_rank(samples - samples[0]) < 2:
            continue
        hull = ConvexHull(samples)
        canvas = Image.new("L", (region.shape[1], region.shape[0]))
        ImageDraw.Draw(canvas).polygon([tuple(map(int, p)) for p in samples[hull.vertices]], fill=255)
        hull_gap = ndimage.distance_transform_edt(np.asarray(canvas) == 0)
        close_to_hull = hull_gap < 0.004 * height
        distance, nearest = ndimage.distance_transform_edt(~marked, return_indices=True)
        candidates = (region == 0) & (ink[:, :, 3] > 0) & close_to_hull & (distance < slack)
        # Keep the face, nearer eye and ear out of automated material extension.
        candidates &= (
            ((cc - face[0]) / (1.40 * eye_distance)) ** 2
            + ((rr - face[1]) / (1.20 * eye_distance)) ** 2
        ) > 1
        cy, cx = np.nonzero(candidates)
        if not len(cy):
            continue
        positives = palette(ink[:, :, :3][marked & (ink[:, :, 3] > 100)])
        outside = (
            (hull_gap > 0.005 * height)
            & (hull_gap < 0.06 * height)
            & (region == 0)
            & (ink[:, :, 3] > 100)
        )
        negatives = palette(ink[:, :, :3][outside])
        bins = (ink[cy, cx, :3].astype(np.int32) // 8).T
        p = positives[tuple(bins)]
        n = negatives[tuple(bins)]
        core = np.zeros_like(marked)
        core[cy, cx] = (p > 8e-6) & (p > 0.65 * n)
        # A cuff or an ear can share the hair palette and touch a lock. Extend
        # flat paint from the marked lock without crossing its separating ink.
        rgb = ink[:, :, :3]
        spread = ndimage.maximum_filter(rgb, size=(3, 3, 1)) - ndimage.minimum_filter(
            rgb, size=(3, 3, 1)
        )
        continuous = (spread.max(axis=2) < 48) & (ink[:, :, 3] > 110) & (core | marked)
        connected = ndimage.binary_propagation(continuous & marked, mask=continuous)
        # A loose interior curl can be separated from all marks by transparent
        # space. Recover its paint only away from solid non-hair materials.
        bins = (rgb.astype(np.int32) // 8).transpose(2, 0, 1)
        p, n = positives[tuple(bins)], negatives[tuple(bins)]
        other = (n > 2 * p) & (n > 1e-5) & ~marked & (ink[:, :, 3] > 170)
        solid = ndimage.binary_opening(other, iterations=max(2, round(0.0025 * height)))
        detached = core & (ndimage.distance_transform_edt(~solid) > 0.022 * height)
        # Carry the antialiased ink as a short fringe around recovered paint.
        close = ndimage.distance_transform_edt(~(connected | detached | marked)) < 0.003 * height
        cy, cx = np.nonzero(candidates & close)
        region[cy, cx] = region[nearest[0, cy, cx], nearest[1, cy, cx]]


def shared_wind(layers, selections, source, anchors, framing, figure_height):
    h, w = source.shape[:2]
    parts = [
        l
        for l in layers
        if l.get("behind")
        and l.get("motion", {}).get("type") == "wind"
        and not l["motion"].get("independentRoot")
    ]
    if not parts:
        return {}
    owners = np.zeros((h, w), np.int16)
    for i, l in enumerate(parts, 1):
        owners[selections[l["id"]] & (source[:, :, 3] > 0)] = i
    if not owners.any():
        return {}
    face = np.asarray(anchors["face"]) * [w, h]
    eye_span = framing.get("spans", {}).get("face")
    if eye_span is not None and np.shape(eye_span) == (2, 2):
        eyes = np.asarray(eye_span) * [w, h]
        eye_distance = np.linalg.norm(eyes[1] - eyes[0])
    else:
        eye_distance = 0.16 * np.linalg.norm((np.asarray(anchors["waist"]) - anchors["face"]) * [w, h])
    eye_distance = max(0.02 * figure_height, eye_distance)
    paths = [path_pixels(l["motion"], [w, h]) for l in parts]
    manual = owners.copy()
    complete_sheet(source, owners, [p[0] for p in paths], face, eye_distance, figure_height)
    # A finished external matte or an explicitly exact polygon is authoritative.
    for i, l in enumerate(parts, 1):
        if "mask" in l or l["motion"].get("extendMask", True) is False:
            owners[(owners == i) & (manual != i)] = 0
    # Behind layers can expand within hair, but never claim any other tagged
    # movable material (face fringe, jewelry, arm, prop or neckline).
    exclusions = np.zeros((h, w), bool)
    rear_ids = {l["id"] for l in parts}
    for l in layers:
        if l["id"] not in rear_ids:
            exclusions |= selections[l["id"]]
    owners[exclusions] = 0
    scalp = face - [0, 0.40 * eye_distance]
    radius = 1.27 * eye_distance
    common = np.zeros((h, w), dtype="f4")
    limit = 1.65 * figure_height
    speed = 0.21 * figure_height
    offsets = {}
    for i, (layer, path) in enumerate(zip(parts, paths), 1):
        active = owners == i
        if not active.any():
            continue
        y, x = np.nonzero(active)
        left, right = x.min(), x.max() + 1
        top, bottom = y.min(), y.max() + 1
        distance, length = arc_coordinates(path, [left, top, right - left, bottom - top])
        origin = max(0, float(np.linalg.norm(path[0] - scalp) - radius))
        delay = layer["motion"].get("delay", 0.12 * (2 * (i - 1) / max(1, len(parts) - 1) - 1))
        physical = origin + distance
        location = physical + delay * speed * smooth((distance / length - 0.35) / 0.60)
        local = active[top:bottom, left:right]
        common[top:bottom, left:right][local] = location[local]
        offsets[layer["id"]] = (origin, float(delay), length)
        selections[layer["id"]] = active
    if not offsets:
        return {}
    union = owners > 0
    # The field extends outside the ink so lookups from deformed upper and
    # lower contours land on the same branch that supplied the source pixel.
    nearest = ndimage.distance_transform_edt(~union, return_distances=False, return_indices=True)
    common = common[nearest[0], nearest[1]]
    common = ndimage.gaussian_filter(common, max(3, 0.014 * figure_height))
    # Restrict the vertical gradient of travel-time between neighbouring curls.
    # When two branches nearly touch, a jump would fold the inverse deformation
    # over itself at the outline. Use a two-sided Lipschitz envelope instead.
    yy = np.arange(h, dtype="f4")[:, None] * 1.1
    low = np.minimum.accumulate(common - yy, axis=0) + yy
    common = np.minimum.accumulate((low + yy)[::-1], axis=0)[::-1] - yy
    traces = {l["id"]: sample_path(common, p) for l, p in zip(parts, paths) if l["id"] in offsets}
    guide = max((trace[-1] for trace in traces.values()), default=0) / speed
    lead = next((l for l in parts if l["motion"].get("lead") and l["id"] in offsets), None)
    if lead:
        guide = traces[lead["id"]][-1] / speed
    return {
        name: (common, origin, limit, delay, guide, traces[name])
        for name, (origin, delay, length) in offsets.items()
    }
