"""Bake one screen-vertical settling response on LULU's upper-body entrance."""
import argparse
import json
import math
import sys
from pathlib import Path

import numpy as np

import perform
from prepare_lulu_interlock_torso import build


def lens(shot, source_frame):
    """Same Hermite sampling and artwork registration as curve-camera.js/pose()."""
    rows = np.asarray(shot["curve"])
    at = np.clip(source_frame-shot["curveStart"], 0, len(rows)-1)
    i = int(at)
    u = at-i
    a, b = rows[i], rows[min(i+1, len(rows)-1)]
    x, y, log_zoom, angle = ((2*u**3-3*u*u+1)*a[:4] + (u**3-2*u*u+u)*a[4:]
                             + (3*u*u-2*u**3)*b[:4] + (u**3-u*u)*b[4:])
    size = math.exp(log_zoom)*shot["anchorSize"]
    du,dv = np.asarray(shot["uv"])-.5
    c,s = size*math.cos(angle),size*math.sin(angle)
    return x-c*du+s*dv, y-s*du-c*dv, size, angle


def single_rebound(body_y, fps):
    duration = len(body_y) - 1
    phase = np.arange(duration + 1) / duration
    envelope = np.exp(-2.58 * phase) * np.sin(2 * math.pi * phase)

    def smooth(x):
        x = np.clip(x, 0, 1)
        return x * x * (3 - 2 * x)

    envelope *= smooth(phase / .065) * smooth((1 - phase) / .12)
    heading = math.copysign(1, np.mean(np.diff(body_y[:5])))
    return heading * 12 * envelope / max(envelope)


def entrance_track(project, response=single_rebound, seconds=.5):
    data = json.loads((project/"data/reference-curves/cameras.json").read_text(encoding="utf8"))
    setup = data["editions"]["v05"]
    closeup = next(s for s in setup["shots"] if s["id"]=="v05-5")
    fps = data["fps"]
    first = math.ceil(2*(closeup["range"][0]-setup["audioLeadFrames"]))
    track = perform.performance("v05")
    count = len(track)
    duration = round(fps*seconds)
    local = np.zeros((count,2))
    screen = np.zeros(count)
    body_y, roll, gain = [], [], []
    for frame in range(first,first+duration+1):
        _, cam_y, size, yaw = lens(closeup, frame/2+setup["audioLeadFrames"])
        flight,_,_,_ = track[frame]
        dx,dy,bank = flight[:3]
        bank = math.radians(bank)
        # edition.js/point() projects the marked skin-and-trim centre about the saddle.
        ox = 826+dx+(868-826)*math.cos(bank)-(542-916)*math.sin(bank)-800
        oy = 916+dy+(868-826)*math.sin(bank)+(542-916)*math.cos(bank)-800
        body_y.append((cam_y+size/1600*(ox*math.sin(yaw)+oy*math.cos(yaw)))*1920/852)
        roll.append(yaw+bank)
        gain.append(size/1600*1920/852)
    # As the framing brakes, the material briefly carries on in the entry direction.
    screen[first:first+duration+1] = response(np.asarray(body_y), fps)
    for step, (angle,scale) in enumerate(zip(roll,gain)):
        frame = first+step
        d = screen[frame]/scale
        local[frame] = [math.sin(angle)*d,math.cos(angle)*d]
    report = {
        "fps":fps, "screenRaster":[1080,1920], "entranceFrame":first,
        "releasedFrame":first+duration, "units":"screen pixels, positive down",
        "entryAnchorYPx":np.round(body_y,3).tolist(),
        "offsetYPxRelativeToWholeBreath":np.round(screen,5).tolist(),
        "offsetXYArtwork":np.round(local,6).tolist(),
    }
    return local, report


def prepare(revision, track_function, description):
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument("project",type=Path)
    parser.add_argument("--opencv",type=Path)
    parser.add_argument("--destination",type=Path)
    parser.add_argument("--whole-breath-only",action="store_true",help="Render a reference for pixel verification")
    parser.add_argument("--report",type=Path)
    opts=parser.parse_args()
    if opts.opencv:
        sys.path.insert(0,str(opts.opencv.resolve()))
    import cv2
    cv2.setNumThreads(1)
    local,report=track_function(opts.project)
    if opts.whole_breath_only:
        if opts.destination is None:
            parser.error("--whole-breath-only requires its own --destination")
        local=np.zeros_like(local)
    if opts.report:
        opts.report.parent.mkdir(parents=True,exist_ok=True)
        opts.report.write_text(json.dumps(report,separators=(",",":")),encoding="utf8")
    destination=opts.destination or opts.project/"assets/rig"/revision
    build(opts.project,destination,cv2,entry_only=local)


if __name__=="__main__":
    prepare("lulu-damped", entrance_track, __doc__)
