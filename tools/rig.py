"""Build a portable RGBA puppet from an illustration and an agent-authored rig."""
import argparse
import json
import re
import shutil
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageOps
from scipy import ndimage
from rig_fields import binding_map, build_field, checks, cropped_mask
from hair_sheet import shared_wind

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


def paint_patches(project, spec, source, owners, numbers, backing=None):
    """Build missing material in neutral coordinates before cropping or animation."""
    size=source.size
    if "underpaint" in spec:
        with Image.open(local_image(project,spec["underpaint"])) as image:
            if image.size!=size:
                raise ValueError("underpaint must match inputs/character.png")
            backing=image.convert("RGBA")
    elif backing is None:
        backing=Image.new("RGBA",size)
    for patch in spec.get("patches",[]):
        src,dst=patch.get("from"),patch.get("to")
        if not all(isinstance(ps,list) and len(ps)==3 and all(valid_uv(p) for p in ps) for ps in (src,dst)):
            raise ValueError("Patch from/to require three corresponding normalized points")
        src=np.array(src)*size
        dst=np.array(dst)*size
        if any(abs(np.linalg.det((a[1:]-a[0])))<1 for a in (src,dst)):
            raise ValueError("Patch triples must form triangles of at least half an artwork pixel in area")
        # Pillow samples output back into input. Solve that affine map in artwork pixels.
        affine=np.linalg.solve(np.column_stack((dst,np.ones(3))),src).T
        mask=polygon_mask(size,patch["clip"])
        covered=patch.get("coveredBy")
        if covered is not None:
            if not isinstance(covered,list) or not covered or any(n not in numbers for n in covered):
                raise ValueError("Patch coveredBy must list visible source layer ids")
            mask*=np.isin(owners,[numbers[n] for n in covered])
        matte=Image.fromarray(np.uint8(mask*255+.5))
        rect=matte.getbbox()
        if rect is None:
            raise ValueError("A patch clip contains no pixels under the specified occluders")
        x,y,r,b=rect
        affine[:,2]+=affine[:,:2]@[x,y]
        donor=source
        if "fromLayer" in patch:
            selected=patch["fromLayer"]
            if selected!="base" and selected not in numbers:
                raise ValueError("Patch fromLayer must name a visible source layer or base")
            alpha=np.asarray(source.getchannel("A"))*(owners==numbers.get(selected,0))
            donor=source.copy()
            donor.putalpha(Image.fromarray(alpha))
        tile=donor.transform((r-x,b-y),Image.Transform.AFFINE,affine.ravel(),Image.Resampling.BICUBIC)
        alpha=np.asarray(tile.getchannel("A"),dtype="f4")*np.asarray(matte.crop(rect))/255
        tile.putalpha(Image.fromarray(np.uint8(alpha+.5)))
        backing.alpha_composite(tile,(x,y))
    return backing


def prepare(project):
    rig = read_json(project/"rig.json")
    if any(not valid_uv(rig["anchors"].get(n)) for n in ("face","waist","feet","detail","body")):
        raise ValueError("Set all five focus anchors to normalized image coordinates.")
    with Image.open(project/"inputs/character.png") as image:
        source=np.array(image.convert("RGBA"))
    h,w=source.shape[:2]
    framing=rig.get("framing",{})
    bounds=framing.get("figureBounds") or [0,0,1,1]
    if (len(bounds)!=4 or not valid_uv(bounds[:2]) or not valid_uv(bounds[2:])
            or bounds[0]>=bounds[2] or bounds[1]>=bounds[3]):
        raise ValueError("figureBounds should be [left,top,right,bottom] in normalized artwork coordinates.")
    figure_height=(bounds[3]-bounds[1])*h
    out=project/"generated"
    out.mkdir(exist_ok=True)
    claimed=np.zeros((h,w),bool)
    fills=np.zeros((h,w),bool)
    repair=np.zeros((h,w),bool)
    entries=[]
    ids=set()
    selections={}
    for layer in rig["layers"]:
        name=layer["id"]
        if "mask" in layer:
            with Image.open(local_image(project,layer["mask"])) as image:
                if image.size!=(w,h): raise ValueError(f"Mask must match inputs/character.png: {name}")
                selected=np.asarray(image.convert("L"))>=128
        elif "points" in layer:
            selected=polygon_mask((w,h),layer["points"])>=.5
        elif layer.get("motion",{}).get("type")=="wind":
            selected=cropped_mask(layer,(w,h))
        else:
            raise ValueError(f"{name}: supply an outline (points) or a grayscale mask")
        selections[name]=selected
    shared=shared_wind(rig["layers"],selections,source,rig["anchors"],framing,figure_height)
    art=Image.fromarray(source)
    numbers={l["id"]:i for i,l in enumerate(rig["layers"],1)}
    owners=np.zeros((h,w),dtype=np.int16)
    for name,number in numbers.items():
        owners[selections[name] & (source[:,:,3]>0)]=number
    for layer in reversed(rig["layers"]):
        name=layer["id"]
        if not re.fullmatch(r"[a-z][a-z0-9-]*",name) or name in ids or name=="base":
            raise ValueError(f"Invalid or duplicate layer id: {name}")
        ids.add(name)
        if not valid_uv(layer["pivot"]):
            raise ValueError(f"Invalid pivot on {name}")
        motion = layer.get("motion", {})
        kind=motion.get("type","sway")
        if kind not in ("sway","wave","spring","blink","pendulum","fixed","soft","wind","recoil","seatedKick"):
            raise ValueError(f"Unknown motion on {name}")
        if kind=="seatedKick" and (motion.get("joint") not in ("thigh","shin") or motion.get("side") not in ("near","far")):
            raise ValueError(f"{name}: seatedKick requires joint thigh/shin and side near/far")
        if motion.get("type") == "soft":
            radius = motion.get("radius", [.27, .34])
            if not valid_uv(radius) or min(radius) <= 0 or not all(valid_uv(c) for c in motion.get("centres", [])):
                raise ValueError(f"Invalid normalized soft deformation centre or radius: {name}")
        gains = layer.get("motion", {}).get("gain", [])
        if (any(not isinstance(key, list) or len(key) != 2 or not isinstance(key[0], int)
                or not isinstance(key[1], (float, int)) or not 0 <= key[1] <= 1 for key in gains)
                or any(a[0] >= b[0] for a, b in zip(gains, gains[1:]))):
            raise ValueError(f"Gain keys must be ordered [frame, 0..1] pairs: {name}")
        owned=selections[name] & ~claimed & (source[:,:,3]>0)
        if not owned.any(): raise ValueError(f"Layer selects no visible pixels: {name}")
        claimed|=owned
        for polygon in layer.get("fill",[]):
            fills|=(polygon_mask((w,h),polygon)>=.5) & owned
        material=source
        painted=owned
        if "underpaint" in layer or layer.get("patches"):
            backing=paint_patches(project,layer,art,owners,numbers)
            original=source.copy()
            original[:,:,3]*=owned
            backing.alpha_composite(Image.fromarray(original))
            material=np.array(backing)
            painted=material[:,:,3]>0
        extra={}
        if kind in ("wind","recoil"):
            rect,crop,field=build_field(layer,material,painted,figure_height,out,shared.get(name))
            extra["field"]=field
            repair|=owned
        else:
            yy,xx=np.nonzero(painted)
            x,y=int(xx.min()),int(yy.min())
            crop=material[y:yy.max()+1,x:xx.max()+1].copy()
            crop[:,:,3]*=painted[y:yy.max()+1,x:xx.max()+1]
            rect=[x,y,crop.shape[1],crop.shape[0]]
        Image.fromarray(crop).save(out/f"{name}.png")
        entries.append({"id":name,"src":f"{name}.png","box":rect,"role":layer.get("role"),
                        "pivot":layer["pivot"],"parent":layer.get("parent"),"behind":bool(layer.get("behind",False)),
                        "motion":motion,**extra})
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
    underlay=np.zeros_like(base)
    if "underpaint" not in rig and (fills.any() or repair.any()):
        solid=base[:,:,3]>180
        if solid.any():
            distance,nearest=ndimage.distance_transform_edt(~solid,return_indices=True)
            use=fills & (distance<max(w,h)*.035)
            if repair.any():
                silhouette=ndimage.distance_transform_edt(source[:,:,3]>120)
                # Behind an internal seam, extend the adjacent uncovered material.
                # At an outer contour the appropriate backing is transparency.
                use|=repair & (distance<.055*figure_height) & (distance<silhouette)
            underlay[use]=source[nearest[0][use],nearest[1][use]]
    paint_patches(project,rig,art,owners,numbers,Image.fromarray(underlay)).save(out/"underlay.png")
    Image.fromarray(base).save(out/"base.png")
    write_json(out/"atlas.json",{"size":[w,h],"anchors":rig["anchors"],"framing":framing,
                                "underlay":"underlay.png","layers":list(reversed(entries))})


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
    for cmd in ("prepare","guide","check"):
        cmds.add_parser(cmd).add_argument("project",type=Path)
    args=p.parse_args()
    if args.command=="init": init(args.project,args.character,args.midground,args.matte)
    elif args.command=="prepare": prepare(args.project)
    elif args.command=="guide": guide(args.project)
    else:
        prepare(args.project)
        rig=read_json(args.project/"rig.json")
        atlas=read_json(args.project/"generated/atlas.json")
        issues=checks(args.project,rig,atlas,read_json(args.project/"project.json"))
        binding_map(args.project,rig,atlas)
        if issues: p.exit(1,"\n".join(issues)+"\n")
        print("Character framing, detail insert and enabled wind/recoil bindings checked.")
