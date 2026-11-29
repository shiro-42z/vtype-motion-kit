"""Render the layered side-saddle character on a transparent, square stage."""
import argparse
import json
import math
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

from face_rig import apply_face


CONTROL_FPS = 30


def sample_controls(track, t):
    """Interpolate a measured control track in time, independently of render cadence."""
    sample = min(max(t*CONTROL_FPS,0),len(track)-1)
    lower = int(sample)
    upper = min(lower+1,len(track)-1)
    u = sample-lower
    first,following = track[lower],track[upper]
    return {key:(1-u)*value+u*following.get(key,value) for key,value in first.items()}


def smooth(value):
    value = np.clip(value, 0, 1)
    return value * value * (3 - 2 * value)


def flight_pose(t, settings):
    """Group translation and clockwise roll around the rider's seat, in original 1600 px."""
    phase = math.tau * (t-settings["phaseOriginSeconds"]) / settings["periodSeconds"]
    start,end = settings["wideTransition"]
    gain = settings["closeupStrength"] + (1-settings["closeupStrength"])*float(smooth((t-start)/(end-start)))
    # The staff pitches up a beat before reaching the crest. Slight second harmonics
    # give the rise and settling different durations while keeping velocity continuous.
    lift = math.sin(phase) + .12*math.sin(2*phase+.37)
    bank = math.sin(phase+.69) + .09*math.sin(2*phase+.52)
    drift = .85*math.cos(phase-.12) + .27*math.sin(.53*phase+.85)
    return (gain*settings["travelPixels"]*drift, -gain*settings["liftPixels"]*lift,
            gain*settings["pitchDegrees"]*bank)


def fly(frame, t, settings):
    """Apply one rigid affine after all expression and limb deformers, adding bleed."""
    dx,dy,angle = flight_pose(t, settings)
    px,py = settings["pivot"]
    pad = settings["padding"]
    to_x,to_y = px+pad+dx, py+pad+dy
    cosine,sine = math.cos(math.radians(angle)),math.sin(math.radians(angle))
    inverse = (cosine,sine, px-cosine*to_x-sine*to_y,
               -sine,cosine, py+sine*to_x-cosine*to_y)
    return frame.transform((frame.width+2*pad,frame.height+2*pad),
                           Image.Transform.AFFINE,inverse,resample=Image.Resampling.BICUBIC)


class WarpGrid:
    """A shared-vertex inverse texture mesh in the coordinate system of the approved art."""

    def __init__(self, size, origin, scale, step):
        width, height = size
        x_edges = np.r_[np.arange(0, width, step), width]
        y_edges = np.r_[np.arange(0, height, step), height]
        self.xy = np.stack(np.meshgrid(x_edges, y_edges), axis=-1).astype(float)
        self.x, self.y = ((self.xy + origin) / scale).transpose(2, 0, 1)
        self.scale = scale
        self.boxes = [
            (int(left), int(top), int(right), int(bottom))
            for top, bottom in zip(y_edges[:-1], y_edges[1:])
            for left, right in zip(x_edges[:-1], x_edges[1:])
        ]

    def render(self, image, dx, dy):
        vertices = self.xy - np.stack((dx, dy), axis=-1) * self.scale
        points = np.concatenate((vertices[:-1,:-1], vertices[1:,:-1],
                                 vertices[1:,1:], vertices[:-1,1:]), axis=2)
        mesh = list(zip(self.boxes, points.reshape(-1,8).tolist()))
        return image.transform(image.size, Image.Transform.MESH, mesh,
                               resample=Image.Resampling.BICUBIC)


class CharacterRig:
    """Return straight RGBA before camera framing, lighting and foreground graphics."""

    def __init__(self, project_dir, face=True, staff_depth=None, control_override=None):
        self.project = Path(project_dir)
        spec = json.loads((self.project / "data/body-motion.json").read_text(encoding="utf-8"))
        self.flight = spec["flight"]
        self.controls = json.loads((self.project / spec["controls"]).read_text(encoding="utf-8"))
        self.control_override = control_override
        directory = self.project / "assets/rig/body"
        layers = json.loads((directory / "layers.json").read_text(encoding="utf-8"))
        self.size = layers["canvas"]
        self.face = self.project / "assets/rig/face" if face else None
        scale = self.size / spec["sourceSize"]
        self.base = Image.new("RGBA", (self.size, self.size))
        for name in ("back-hair", "under-skirt", "body-and-staff"):
            self.base.alpha_composite(Image.open(directory / (name + ".png")),
                                      tuple(layers["bounds"][name][:2]))
        self.grid = WarpGrid(self.base.size, (0,0), scale, 32)
        x, y = self.grid.x, self.grid.y
        shaft_y = np.interp(x,[0,175,300,390,535,770,863,1063,1220,1254],
                            [541,605,650,671,706,759,777,825,866,875])
        self.staff_free = smooth((np.abs(y-shaft_y)-52)/59)
        staff_head = (1-smooth((x-312)/49))*(1-smooth((y-761)/52))
        self.staff_free *= 1-staff_head
        self.staff_free *= 1-smooth((x-995)/29)*smooth((y-657)/67)
        self.depth_lock = None
        if staff_depth is not None:
            directory_depth = Path(staff_depth)
            with Image.open(directory_depth/"replacement.png") as replacement, \
                 Image.open(directory_depth/"replacement-mask.png") as mask:
                if replacement.size != self.base.size or mask.size != self.base.size:
                    raise ValueError("The replacement and its mask must use the 1600 px rest canvas.")
                matte = mask.convert("L")
                self.base.paste(replacement.convert("RGBA"), (0,0), matte)
            with Image.open(directory_depth/"staff-rigid.png") as staff:
                if staff.size != self.base.size or "A" not in staff.getbands():
                    raise ValueError("Use a registered, transparent full staff to bind the rigid mesh.")
                quarter = self.size//4
                alpha = staff.getchannel("A").resize((quarter,quarter),Image.Resampling.BOX)
                distances = distance_transform_edt(np.asarray(alpha)<3)
            weight = 1-smooth((distances*4-7)/14)
            lock = Image.fromarray(np.rint(255*weight).astype(np.uint8)).resize(
                self.base.size,Image.Resampling.BILINEAR)
            # The changed staff stays rigid. Its small occlusion border alone is pinned,
            # so the original hair, skirt and torso keep their identical deformation.
            self.depth_lock = Image.fromarray(np.minimum(np.asarray(matte),np.asarray(lock)))
        self.base_array = np.asarray(self.base)
        self.upper = smooth((shaft_y - y - 29) / 155) * smooth((x - 347) / 86)
        self.head = self.upper * smooth((446 - y) / 165) * smooth((x - 445) / 83)
        self.hair = self.upper * smooth((x - 755) / 307) * smooth((579 - y) / 90)
        self.left_hair = self.upper * np.exp(-(((x-452)/58)**2 + ((y-375)/88)**2))
        self.chest = self.upper * np.exp(-(((x-681)/89)**2 + ((y-426)/68)**2))
        self.skirt = (smooth((y - shaft_y - 22) / 160)
                      * smooth((y - 702) / 105) * smooth((x - 198) / 61))
        knee_root = np.exp(-(((x-687)/132)**4 + ((y-788)/49)**4))
        self.skirt *= 1-knee_root
        self.left_hem = self.skirt * smooth((720 - x) / 270)
        self.right_hem = self.skirt * smooth((x - 610) / 277)
        self.legs = spec["legMotion"]
        left, top, right, bottom = layers["bounds"]["touching-legs"]
        pad = round(scale*59)
        self.leg_origin = (max(0,left-pad), max(0,top-pad))
        size = (min(self.size, right+pad)-self.leg_origin[0],
                min(self.size, bottom+pad)-self.leg_origin[1])
        self.leg_canvas = Image.new("RGBA", size)
        self.leg_canvas.paste(Image.open(directory/"touching-legs.png"),
                              (left-self.leg_origin[0],top-self.leg_origin[1]))
        self.leg_grid = WarpGrid(size, self.leg_origin, scale, 16)
        gx, gy = self.leg_grid.x, self.leg_grid.y
        self.knee_blend = smooth((gy - 785)/86)
        splits = np.array(spec["curves"]["nearRight"])
        seam = spec["skirtCrop"][0] + np.interp(
            gy, splits[:,0] + spec["skirtCrop"][1],splits[:,1])
        contact = .72*smooth((gy-1050)/94)
        self.near_blend = .5 + (.5-smooth((gx-seam+16)/32))*(1-contact)

    def render(self, t, motion=None):
        return np.asarray(self.render_image(t, motion))

    def render_image(self, t, motion=None):
        return fly(self.render_local_image(t,motion),t,self.flight)

    def render_local_image(self, t, motion=None):
        controls = sample_controls(self.controls,t)
        if self.control_override is not None:
            controls.update(sample_controls(self.control_override,t))
        controls.update(motion or {})
        frame = self.base
        if self.face is not None:
            frame = Image.fromarray(apply_face(self.base_array, t, controls, asset_dir=self.face))
        sin, tau = math.sin, math.tau
        breath_phase = tau*t/2.64
        breath = controls.get("breath", sin(breath_phase))
        chest = controls.get("chest", sin(breath_phase - .46))
        roll = controls.get("head", sin(tau*t/3.31-.25))
        wind_phase = tau*t/2.13
        wind = controls.get("hair", .82*sin(wind_phase-.48) + .18*sin(1.8*wind_phase-.72))
        hem_l = controls.get("skirt", .75*sin(tau*t/2.8-.72) + .25*sin(wind_phase-.51))
        hem_r = .78*sin(tau*t/2.8-1.13) + .22*sin(wind_phase-.86)
        x, y = self.grid.x, self.grid.y
        dx = (self.upper*(1.95*breath) - self.head*(y-446)*.0069*roll
              + self.hair*(7.9*wind + .45*(x-906)/46*breath) + self.left_hair*2.5*wind
              + self.chest*(x-680)*.024*chest + self.left_hem*5.4*hem_l
              + self.right_hem*6.8*hem_r + self.skirt*1.8*breath)
        dy = (self.upper*(-4.15*breath) + self.head*(x-660)*.0069*roll
              + self.chest*(-3.3*chest) + self.hair*(11.8*wind)
              + self.left_hair*2.2*wind + self.left_hem*3.8*hem_l
              - self.right_hem*6.6*hem_r + self.skirt*2.0*sin(breath_phase-.83))
        frame = self.grid.render(frame, dx*self.staff_free, dy*self.staff_free)
        if self.depth_lock is not None:
            frame.paste(self.base,(0,0),self.depth_lock)
        gx, gy = self.leg_grid.x, self.leg_grid.y
        dx, dy = np.zeros_like(gx), np.zeros_like(gy)
        for leg in self.legs:
            phase = tau*t/3.06 + leg["phase"]
            swing = controls.get(leg["name"], .83*sin(phase)+.17*sin(2*phase-.54))
            theta = math.radians(leg["degrees"]*swing)
            px, py = leg["pivot"]
            vx, vy = gx-px, gy-py
            c, s = math.cos(theta)-1, sin(theta)
            weight = self.near_blend if leg["name"] == "near-leg" else 1-self.near_blend
            dx += weight*(c*vx-s*vy)
            dy += weight*(s*vx+c*vy)
        warped = self.leg_grid.render(self.leg_canvas,self.knee_blend*dx,self.knee_blend*dy)
        frame.alpha_composite(warped, self.leg_origin)
        return frame


def initialize(project, face, staff_depth, controls):
    global worker_rig
    worker_rig = CharacterRig(project,face=face,staff_depth=staff_depth,control_override=controls)


def write_frame(index, output, fps):
    image = worker_rig.render_image(index/fps)
    final = output / f"{index:04}.png"
    temporary = final.with_suffix(".part")
    image.save(temporary, format="PNG", compress_level=1)
    temporary.replace(final)
    return index


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--frames", type=int, help="Frame count, defaulting to the rest of the character shot")
    parser.add_argument("--start", type=int, default=0)
    parser.add_argument("--fps", type=float, help="Output cadence, defaulting to the project format")
    parser.add_argument("--workers", type=int, default=3)
    parser.add_argument("--no-face", action="store_true")
    parser.add_argument("--motion", type=Path, help="JSON array of optional control overrides on the measured 30 fps grid")
    parser.add_argument("--staff-depth", type=Path, help="Registered replacement, matte, and rigid full staff")
    args = parser.parse_args()
    args.output.mkdir(exist_ok=True, parents=True)
    manifest = json.loads((args.project/"project.json").read_text(encoding="utf-8"))
    spec = json.loads((args.project/"data/body-motion.json").read_text(encoding="utf-8"))
    base_track = json.loads((args.project/spec["controls"]).read_text(encoding="utf-8"))
    fps = args.fps if args.fps is not None else manifest.get("format",{}).get("fps",CONTROL_FPS)
    length = args.frames if args.frames is not None else round(len(base_track)*fps/CONTROL_FPS)-args.start
    if not math.isfinite(fps) or fps<=0 or args.start<0 or length<1:
        parser.error("Use a positive frame rate and a nonempty frame range.")
    motion = json.loads(args.motion.read_text(encoding="utf-8")) if args.motion else None
    items = range(args.start,args.start+length)
    write = partial(write_frame,output=args.output,fps=fps)
    with ProcessPoolExecutor(args.workers, initializer=initialize,
                             initargs=(args.project,not args.no_face,args.staff_depth,motion)) as pool:
        for last in pool.map(write, items, chunksize=3):
            if (last+1) % 30 == 0:
                print(f"{last+1} frames", flush=True)


if __name__ == "__main__":
    main()
