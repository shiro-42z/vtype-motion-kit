"""Recover background rows and grain from a locally imported reference."""
import subprocess

import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, gaussian_filter1d, maximum_filter


def decode(path):
    command = ["ffmpeg", "-v", "error", "-i", str(path), "-an", "-frames:v", "277",
               "-vf", "fps=30,scale=480:852", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"]
    raw = subprocess.check_output(command)
    return np.frombuffer(raw, dtype=np.uint8).reshape(-1, 852, 480, 3)


def profile(frame, guess):
    pixels = frame[:, ::4].astype(np.float32)
    distances = np.max(np.abs(pixels - guess[:, None]), axis=2)
    # One exposed edge is often all that survives a close-up. Limit the
    # estimator's distance from the unobstructed row in the establishing shot.
    limit = np.minimum(22, np.quantile(distances, .12, axis=1) + 3)
    weights = distances < limit[:, None]
    count = weights.sum(axis=1)
    estimate = (pixels * weights[..., None]).sum(axis=1) / np.maximum(1, count[:, None])
    blend = np.minimum(1, count / 12)[:, None]
    return estimate * blend + guess * (1 - blend)


def build(video, target):
    frames = decode(video)
    target.mkdir(parents=True, exist_ok=True)
    opening = np.median(frames[0, :, ::3], axis=1)
    stops = [0, 80, 145, 215, 290, 330, 500, 820, 851]
    colors = np.array([[215,144,250],[217,149,250],[226,179,250],[241,216,254],
                       [251,245,255],[253,252,255],[254,253,255],[253,252,255],[252,251,255]])
    card_guess = np.stack([np.interp(np.arange(852), stops, c) for c in colors.T], axis=1)
    card = profile(frames[215], card_guess)
    flash = np.median(frames[151, :, 10:110], axis=1)
    profiles = []
    for i, frame in enumerate(frames):
        base = opening if i < 150 else card
        if i == 151:
            base = flash
        # Estimate exposure from upper edge regions that remain pink in this frame.
        samples = frame[:80, ::3].astype(float)
        chroma = (samples[..., 2] > samples[..., 0] + 12) & (samples[..., 0] > samples[..., 1] + 25)
        if chroma.sum() > 110:
            delta = np.median(samples[chroma] - np.broadcast_to(base[:80, None], samples.shape)[chroma], axis=0)
            base = base + np.clip(delta, -39, 23)
        estimate = profile(frame, base)
        # Hold the broad hue through occlusions while retaining the reference's scanlines.
        delta = gaussian_filter1d(estimate-base, 4.5, axis=0)
        row = base + .76*delta + .24*(estimate-base)
        profiles.append(row.clip(0, 255).astype(np.uint8))
    Image.fromarray(np.stack(profiles, axis=1)).save(target / "background-rows.png")
    texture = frames[0,:,0:192].astype(float) - opening[:,None]
    texture = np.tile(texture,(1,3,1))[:,:480]
    texture = np.mean(np.clip(texture,-5,5),axis=2)
    plate = np.full((852,480,4),255,dtype=np.uint8)
    plate[:,:,:3]=np.where(texture[...,None]<0,0,255)
    plate[:,:,3]=np.round(np.abs(texture)*2.5).astype(np.uint8)
    Image.fromarray(plate).save(target/"background-grain.png")


def ending(video, target):
    """Restore the moving scanline plate in the top margin, as in the V07 ending."""
    width, height, count = 480, 852, 169
    raw = subprocess.check_output([
        "ffmpeg", "-v", "error", "-nostdin", "-i", str(video), "-an", "-vf",
        "fps=30,trim=start_frame=277:end_frame=446,scale=480:852", "-frames:v", str(count),
        "-pix_fmt", "yuv420p", "-f", "rawvideo", "pipe:1"])
    frames = np.frombuffer(raw, np.uint8).copy().reshape(count, width * height * 3 // 2)
    luma = frames[:, :width*height].reshape(count, height, width)
    mask = np.zeros((height, width), bool)
    mask[12:49, 277:470] = np.median(luma[10:64, 12:49, 277:470], axis=0) > 34
    mask = binary_dilation(mask, iterations=4)
    chroma = frames[:, width*height:].reshape(count, 2, height//2, width//2)
    small = maximum_filter(mask, size=3)[::2, ::2]
    for plane, marked in ((luma, mask), (chroma[:, 0], small), (chroma[:, 1], small)):
        grid = np.arange(plane.shape[2])
        for y in np.flatnonzero(marked.any(axis=1)):
            selected = marked[y]
            for row in plane[:, y]:
                row[selected] = np.interp(grid[selected], grid[~selected], row[~selected]).round()
    target.mkdir(exist_ok=True)
    subprocess.run([
        "ffmpeg", "-v", "error", "-nostdin", "-f", "rawvideo", "-pix_fmt", "yuv420p",
        "-s", "480x852", "-r", "30", "-i", "pipe:0", "-frames:v", str(count),
        "-start_number", "0", str(target / "%03d.png")], input=frames.tobytes(), check=True)
