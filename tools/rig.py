"""Build a portable RGBA puppet from an illustration and an agent-authored rig."""
import argparse
import json
import re
import shutil
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageOps
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
RESAMPLE = Image.Resampling.LANCZOS


def write_json(path, obj):
    path.write_text(json.dumps(obj, indent=2, ensure_ascii=False) + "\n", encoding="utf8")


def read_json(path):
    return json.loads(path.read_text(encoding="utf8"))


def isolate(image, matte=None):
    art = ImageOps.exif_transpose(image).convert("RGBA")
    if matte:
        with Image.open(matte) as m:
            alpha = ImageOps.exif_transpose(m).convert("L")
            if alpha.size != art.size:
                raise ValueError("The character and matte must have the same dimensions.")
            art.putalpha(alpha)
    elif art.getchannel("A").getextrema()[0] == 255:
        # Flood only border-connected, nearly uniform background. For mixed
        # scenery the agent can supply a grayscale foreground matte instead.
        small = art.copy()
        small.thumbnail((640, 640), RESAMPLE)
        rgb = np.asarray(small, dtype=float)[:,:,:3]
        border = np.concatenate((rgb[0], rgb[-1], rgb[:,0], rgb[:,-1]))
        bg = np.median(border, axis=0)
        if np.mean(np.linalg.norm(border-bg, axis=1) < 32) < .80:
            raise ValueError("Illustrated background detected. Segment the same input into a matte and pass --matte.")
        candidates = np.linalg.norm(rgb-bg, axis=2) < 35
        seed = np.zeros(candidates.shape, bool)
        seed[[0,-1],:] = candidates[[0,-1],:]
        seed[:,[0,-1]] = candidates[:,[0,-1]]
        clear = ndimage.binary_propagation(seed, mask=candidates)
        art.putalpha(Image.fromarray(np.uint8(~clear)*255).resize(art.size, RESAMPLE))
    box = art.getchannel("A").point(lambda v: 255 if v > 12 else 0).getbbox()
    if not box:
        raise ValueError("Empty character silhouette.")
    art = art.crop(box)
    art.thumbnail((1600,1800), RESAMPLE)
    return art


def init(project, character, midground, matte):
    project.mkdir(parents=True, exist_ok=True)
    if any((project / n).exists() for n in ("inputs","project.json","rig.json","generated")):
        raise ValueError("Choose an empty project or edit the existing inputs and rig.")
    with Image.open(character) as image:
        art = isolate(image, matte)
    with Image.open(midground) as image:
        mid = ImageOps.exif_transpose(image).convert("RGBA")
    mid.thumbnail((1920,1920), RESAMPLE)
    folder = project/"inputs"
    folder.mkdir()
    art.save(folder/"character.png")
    mid.save(folder/"midground.png")
    for name in ("project.json","rig.json"):
        shutil.copyfile(ROOT/"template"/name, project/name)
    prepare(project)
    guide(project)


def polygon_mask(size, points):
    if not isinstance(points,list) or len(points)<3 or any(not valid_uv(p) for p in points):
        raise ValueError(f"Expected at least three normalized polygon points: {points}")
    w,h = size
    mask=Image.new("L",(2*w,2*h))
    ImageDraw.Draw(mask).polygon([(round(2*x*w),round(2*y*h)) for x,y in points],fill=255)
    return np.asarray(mask.resize(size, Image.Resampling.BOX),dtype=np.float32)/255


def valid_uv(point):
    return isinstance(point,list) and len(point)==2 and all(isinstance(v,(int,float)) and 0<=v<=1 for v in point)


def local_image(project, relative):
    path = (project / relative).resolve()
    path.relative_to(project.resolve())
    return path


def prepare(project):
    rig = read_json(project/"rig.json")
    if any(not valid_uv(rig["anchors"].get(n)) for n in ("face","waist","feet","detail","body")):
        raise ValueError("Set all five focus anchors to normalized image coordinates.")
    with Image.open(project/"inputs/character.png") as image:
        source=np.array(image.convert("RGBA"))
    h,w=source.shape[:2]
    out=project/"generated"
    out.mkdir(exist_ok=True)
    claimed=np.zeros((h,w),bool)
    fills=np.zeros((h,w),bool)
    entries=[]
    ids=set()
    for layer in reversed(rig["layers"]):
        name=layer["id"]
        if not re.fullmatch(r"[a-z][a-z0-9-]*",name) or name in ids or name=="base":
            raise ValueError(f"Invalid or duplicate layer id: {name}")
        ids.add(name)
        if not valid_uv(layer["pivot"]):
            raise ValueError(f"Invalid pivot on {name}")
        motion = layer.get("motion", {})
        if motion.get("type","sway") not in ("sway","wave","spring","blink","pendulum","fixed","soft"):
            raise ValueError(f"Unknown motion on {name}")
        if motion.get("type") == "soft":
            radius = motion.get("radius", [.27, .34])
            if not valid_uv(radius) or min(radius) <= 0 or not all(valid_uv(c) for c in motion.get("centres", [])):
                raise ValueError(f"Invalid normalized soft deformation centre or radius: {name}")
        gains = layer.get("motion", {}).get("gain", [])
        if (any(not isinstance(key, list) or len(key) != 2 or not isinstance(key[0], int)
                or not isinstance(key[1], (float, int)) or not 0 <= key[1] <= 1 for key in gains)
                or any(a[0] >= b[0] for a, b in zip(gains, gains[1:]))):
            raise ValueError(f"Gain keys must be ordered [frame, 0..1] pairs: {name}")
        if "mask" in layer:
            with Image.open(local_image(project,layer["mask"])) as image:
                if image.size!=(w,h): raise ValueError(f"Mask must match inputs/character.png: {name}")
                selected=np.asarray(image.convert("L"))>=128
        else:
            selected=polygon_mask((w,h),layer["points"])>=.5
        owned=selected & ~claimed & (source[:,:,3]>0)
        if not owned.any(): raise ValueError(f"Layer selects no visible pixels: {name}")
        claimed|=owned
        for polygon in layer.get("fill",[]):
            fills|=(polygon_mask((w,h),polygon)>=.5) & owned
        yy,xx=np.nonzero(owned)
        x,y=int(xx.min()),int(yy.min())
        crop=source[y:yy.max()+1,x:xx.max()+1].copy()
        crop[:,:,3]*=owned[y:yy.max()+1,x:xx.max()+1]
        Image.fromarray(crop).save(out/f"{name}.png")
        entries.append({"id":name,"src":f"{name}.png","box":[x,y,crop.shape[1],crop.shape[0]],
                        "pivot":layer["pivot"],"parent":layer.get("parent"),"behind":bool(layer.get("behind",False)),
                        "motion":layer.get("motion",{})})
    parents={entry["id"]:entry["parent"] for entry in entries}
    for name in parents:
        chain=set()
        cursor=name
        while cursor is not None:
            if cursor in chain or cursor not in parents:
                raise ValueError(f"Invalid joint hierarchy at {name}: {cursor}")
            chain.add(cursor)
            cursor=parents[cursor]
    base=source.copy()
    base[:,:,3][claimed]=0
    if "underpaint" in rig:
        with Image.open(local_image(project,rig["underpaint"])) as under:
            if under.size!=(w,h): raise ValueError("underpaint must match the normalized input.")
            base=np.array(Image.alpha_composite(under.convert("RGBA"),Image.fromarray(base)))
    elif fills.any():
        solid=base[:,:,3]>180
        if solid.any():
            distance,nearest=ndimage.distance_transform_edt(~solid,return_indices=True)
            use=fills & (distance<max(w,h)*.035)
            base[use]=source[nearest[0][use],nearest[1][use]]
    Image.fromarray(base).save(out/"base.png")
    write_json(out/"atlas.json",{"size":[w,h],"anchors":rig["anchors"],"layers":list(reversed(entries))})


def guide(project):
    with Image.open(project/"inputs/character.png") as source:
        art=source.convert("RGBA")
    art.thumbnail((670,830),RESAMPLE)
    sheet=Image.new("RGB",art.size,"#b5c5ca")
    sheet.paste(art,mask=art.getchannel("A"))
    draw=ImageDraw.Draw(sheet)
    for i in range(1,10):
        x=round(sheet.width*i/10);y=round(sheet.height*i/10)
        draw.line((x,0,x,sheet.height),fill="#467783");draw.text((x+2,3),str(i/10),fill="black")
        draw.line((0,y,sheet.width,y),fill="#467783");draw.text((2,y+2),str(i/10),fill="black")
    sheet.save(project/"generated/guide.jpg",quality=94)


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    cmds=p.add_subparsers(dest="command",required=True)
    start=cmds.add_parser("init")
    start.add_argument("project",type=Path)
    start.add_argument("--character",required=True,type=Path)
    start.add_argument("--midground",required=True,type=Path)
    start.add_argument("--matte",type=Path)
    for cmd in ("prepare","guide"):
        cmds.add_parser(cmd).add_argument("project",type=Path)
    args=p.parse_args()
    if args.command=="init": init(args.project,args.character,args.midground,args.matte)
    elif args.command=="prepare": prepare(args.project)
    else: guide(args.project)
