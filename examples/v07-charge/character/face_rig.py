"""Render the prepared local expression layers before applying the character's body deformation."""
from functools import lru_cache
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image


def _ease(value):
    value = max(0.0, min(1.0, value))
    return value * value * (3.0 - 2.0 * value)


def face_motion(t, schedule):
    blink = 0.0
    samples = schedule["blinkAmount"]
    for start in schedule["blinkStartFrames"]:
        phase = t*schedule["frameRate"]-start
        if 0 <= phase < len(samples)-1:
            index = int(phase)
            blink = max(blink, samples[index]+(samples[index+1]-samples[index])*(phase-index))
    ear = 0.0
    for kick in schedule["earFlicks"]:
        u = t - kick
        if 0 <= u < .82:
            ear += .90 * math.exp(-5.0 * u) * math.sin(19.0 * u) * _ease(u / .035)
    smile = .42 * (.5 - .5 * math.cos(2*math.pi*t / schedule["smilePeriod"]))
    return {"blink": blink, "ear": max(-1.0,min(1.0,ear)), "smile": smile}


@lru_cache(maxsize=8)
def _load(directory, frame_width):
    info = json.loads((Path(directory) / "rig.json").read_text(encoding="utf-8"))
    slots = {}
    scale = frame_width / info["canvas"]
    for name, spec in info["slots"].items():
        left, top, right, bottom = [round(v * scale) for v in spec["box"]]
        w, h = spec["cell"]
        states = []
        with Image.open(Path(directory) / spec["atlas"]) as img:
            img.load()
            for i in range(spec["count"]):
                x, y = i % spec["columns"] * w, i // spec["columns"] * h
                patch = img.crop((x,y,x+w,y+h)).resize((right-left,bottom-top), Image.Resampling.LANCZOS)
                states.append(np.asarray(patch,dtype=np.int16))
        # Source-space boxes have fractional pixel edges after camera-resolution scaling.
        # The common two-pixel perimeter absorbs that sampling difference during animation.
        yy,xx = np.indices((bottom-top,right-left))
        edge = np.minimum(np.minimum(yy+.5,(bottom-top)-yy-.5),
                          np.minimum(xx+.5,(right-left)-xx-.5))
        feather = np.clip(edge / max(1,scale*1.3),0,1)[...,None]
        slots[name] = (np.s_[top:bottom,left:right],spec,states,feather)
    return info["schedule"],slots


def apply_face(frame, t, motion=None, *, asset_dir=None):
    """Apply expressions to a square straight-RGBA uint8 frame in original source coordinates.

    asset_dir or motion["face_assets"] identifies the prepared rig. Each explicitly supplied
    blink/ear/smile control replaces its default animation. A zero control preserves the base.
    """
    motion = motion or {}
    asset_dir = asset_dir if asset_dir is not None else motion.get("face_assets")
    if asset_dir is None:
        raise ValueError("Pass the project face rig directory as asset_dir or motion['face_assets'].")
    if frame.dtype != np.uint8 or frame.ndim != 3 or frame.shape[2] != 4 or frame.shape[0] != frame.shape[1]:
        raise ValueError("The face rig expects a square RGBA uint8 array in source coordinates.")
    schedule,slots = _load(str(Path(asset_dir).resolve()), frame.shape[1])
    values = face_motion(float(t),schedule)
    values.update({k:float(motion[k]) for k in values if k in motion})
    result = frame
    for name,(region,spec,states,feather) in slots.items():
        value = values["blink"] if name.endswith("-eye") else values[name]
        value = max(spec["min"],min(spec["max"],value))
        if abs(value) < 1e-5:
            continue
        phase = (value-spec["min"])/(spec["max"]-spec["min"])*(len(states)-1)
        a = int(phase)
        b = min(a+1,len(states)-1)
        f = phase-a
        target = states[a] + np.rint((states[b]-states[a])*f).astype(np.int16)
        # Use target colours for moving details; adding a colour difference directly to the
        # master would preserve false lash and iris outlines at subpixel registration edges.
        amount = min(1, abs(value)*12) * feather
        if result is frame:
            result=frame.copy()
        source = result[region].astype(np.int16)
        result[region] = np.rint(source+(target-source)*amount).astype(np.uint8)
    return result
