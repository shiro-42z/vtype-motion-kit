"""Verify the source timebase and install the authored, subject-independent camera score."""
import json
import shutil
import subprocess
from pathlib import Path

import numpy as np

SCORE = Path(__file__).resolve().parents[1] / "storyboard/camera-score.json"
# Low-frequency visual hashes locate the source edit across DASH renditions.
LANDMARKS = {
    16: "3583a47776c19331", 86: "8b06686c0d2d60c1", 130: "a02375792cc93127",
    189: "e0e8e94103274c0e", 250: "47a2c68633590d18", 287: "47a3d2c327490c18",
}


def fit_camera(local_video, destination):
    selector = "+".join(f"eq(n,{frame})" for frame in LANDMARKS)
    raw = subprocess.check_output([
        "ffmpeg", "-v", "error", "-nostdin", "-i", str(local_video), "-map", "0:v:0", "-an",
        "-vf", f"fps=30,select='{selector}',scale=9:8:flags=area,format=gray",
        "-frames:v", str(len(LANDMARKS)), "-fps_mode", "passthrough",
        "-pix_fmt", "gray", "-f", "rawvideo", "pipe:1"])
    if len(raw) != 72 * len(LANDMARKS):
        raise ValueError("Incomplete camera reference. Use the complete Lulu clip from frame zero.")
    frames = np.frombuffer(raw, np.uint8).reshape(-1, 8, 9)
    distances = []
    for frame, signature in zip(frames, LANDMARKS.values()):
        bits = np.packbits(frame[:, 1:] > frame[:, :-1]).tobytes()
        distances.append((int.from_bytes(bits, "big") ^ int(signature, 16)).bit_count())
    if sum(distances) > 85 or max(distances) > 24:
        raise ValueError("Camera landmark frames do not match BV1jLsE6GEty. Check the source and start time.")
    with SCORE.open(encoding="utf8") as score:
        if json.load(score)["version"] != 2:
            raise ValueError("Unsupported camera choreography.")
    temporary = destination / "camera.part.json"
    shutil.copyfile(SCORE, temporary)
    temporary.replace(destination / "camera.json")
