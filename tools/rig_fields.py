"""Build deformation fields from character-specific centre lines and supported volumes."""
import math

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage


def point(p):
    return (isinstance(p, list) and len(p) == 2
            and all(isinstance(n, (int, float)) and 0 <= n <= 1 for n in p))


def smooth(x):
    t = np.clip(x, 0, 1)
    return t*t*(3-2*t)


def path_pixels(motion, size):
    path = motion.get("path", [])
    if len(path) < 3 or not all(point(p) for p in path):
        raise ValueError("wind requires motion.path with three or more root-to-tip [u,v] points")
    vertices = np.asarray(path, dtype=np.float64) * size
    if np.min(np.linalg.norm(np.diff(vertices, axis=0), axis=1)) < 1:
        raise ValueError("Adjacent wind path points must be at least one artwork pixel apart")
    return vertices


def cropped_mask(layer, size):
    """Optional authoring shortcut: a variable-width ribbon following the ink centre line."""
    motion = layer["motion"]
    vertices = path_pixels(motion, size)
    widths = layer.get("widths", [])
    if (not isinstance(widths, list) or len(widths) != len(vertices)
            or not all(isinstance(n,(int,float)) and 0 < n <= .25 for n in widths)):
        raise ValueError(f"{layer['id']}: supply a mask, polygon, or one ribbon half-width per path point")
    width = np.asarray(widths) * min(size)
    mask = Image.new("L", size)
    ink = ImageDraw.Draw(mask)
    for i in range(1,len(vertices)):
        a, b = vertices[i-1], vertices[i]
        tangent = (b-a)/np.linalg.norm(b-a)
        normal = np.array([-tangent[1],tangent[0]])
        corners = (a-normal*width[i-1], b-normal*width[i], b+normal*width[i], a+normal*width[i-1])
        ink.polygon([tuple(p) for p in corners],fill=255)
    for (x,y), radius in zip(vertices,width):
        ink.ellipse([x-radius,y-radius,x+radius,y+radius],fill=255)
    return np.asarray(mask) > 0


def field_crop(source, owned, pad):
    yy, xx = np.nonzero(owned)
    x, y = int(xx.min()), int(yy.min())
    right, bottom = int(xx.max())+1, int(yy.max())+1
    original = source[y:bottom,x:right].copy()
    original[:,:,3] *= owned[y:bottom,x:right]
    tile = np.pad(original,((pad,pad),(pad,pad),(0,0)))
    return [x-pad,y-pad,tile.shape[1],tile.shape[0]], tile


def arc_coordinates(vertices, rect):
    x,y,w,h = rect
    yy,xx = np.mgrid[y:y+h,x:x+w].astype("f4")
    distance = np.full((h,w),np.inf,dtype="f4")
    arc = np.zeros_like(distance)
    length = 0
    for a,b in zip(vertices,vertices[1:]):
        dx,dy = b-a
        segment = math.hypot(dx,dy)
        q = np.clip(((xx-a[0])*dx+(yy-a[1])*dy)/segment**2,0,1)
        separation = (xx-a[0]-q*dx)**2+(yy-a[1]-q*dy)**2
        inside = separation < distance
        arc[inside] = (length + segment*q)[inside]
        distance = np.minimum(distance,separation)
        length += segment
    return arc,length


def wind_field(layer, size, rect, subject_height, shared=None):
    motion = layer["motion"]
    vertices = path_pixels(motion,size)
    arc,length=arc_coordinates(vertices,rect)
    if shared is not None:
        x,y,w,h=rect
        world, origin, span, phase, guide, trace=shared
        sx,sy=max(0,x),max(0,y)
        ex,ey=min(size[0],x+w),min(size[1],y+h)
        # Extend the registration into the transparent matte padding; inverse
        # sampling starts there when a free contour swings outside the original silhouette.
        arc=np.pad(world[sy:ey,sx:ex],((sy-y,y+h-ey),(sx-x,x+w-ex)),mode="edge")
        arc=np.uint16(np.clip(arc/span,0,1)*65535+.5)
        rgb=np.stack((arc>>8,arc&255,np.zeros_like(arc)),axis=-1).astype("uint8")
        return rgb, {"length":round(length,3),"height":round(subject_height,3),"reach":round(.024*subject_height,3),
                     "origin":round(origin,3),"span":round(span,3),"phase":phase,"guide":guide,"trace":trace}
    # Encode 16-bit arc length, independent of orientation or a returning tip.
    arc = np.uint16(np.clip(arc / length,0,1)*65535+.5)
    rgb = np.stack((arc >> 8, arc & 255, np.zeros_like(arc)),axis=-1).astype("uint8")
    default_reach = min(.024*subject_height, .085*length)
    reach = motion.get("reach")
    if reach is not None and (not isinstance(reach,(int,float)) or not 0<=reach<=.09):
        raise ValueError(f"{layer['id']}: reach must be between 0 and .09 of the figure height")
    return rgb, {"length":round(length,3),"height":round(subject_height,3),
                 "reach":round(reach*subject_height if reach is not None else default_reach,3)}


def torso_field(layer, size, rect, tile):
    motion = layer["motion"]
    volumes = motion.get("volumes",[])
    if len(volumes) not in (1,2):
        raise ValueError(f"{layer['id']}: define the visible near/far supported volumes (one or two)")
    x,y,w,h = rect
    yy,xx = np.mgrid[y:y+h,x:x+w].astype("f4")
    support = smooth((ndimage.distance_transform_edt(tile[:,:,3]>48)-1)/max(2,min(w,h)*.026))
    coef = []
    for vol in volumes:
        if not point(vol.get("center")) or not point(vol.get("radii")) or min(vol["radii"]) <= 0:
            raise ValueError("Each volume needs a normalized center and positive pair of radii in artwork space")
        cx,cy = np.array(vol["center"])*size
        rx,ry = np.array(vol["radii"])*size
        sample_x, sample_y = round(cx-x), round(cy-y)
        if not (0<=sample_x<w and 0<=sample_y<h and tile[sample_y,sample_x,3]>48):
            raise ValueError(f"{layer['id']}: a volume center falls outside its visible material")
        angle = math.radians(vol.get("angle",0))
        u = ((xx-cx)*math.cos(angle)+(yy-cy)*math.sin(angle))/rx
        v = ((yy-cy)*math.cos(angle)-(xx-cx)*math.sin(angle))/ry
        r = np.hypot(u,v)
        # A drawn centre estimates the projected soft mass, while measured line
        # features can lie a third of a radius away. A broad supported core
        # carries the material together, with a smooth drop to zero at the seam.
        weight = np.maximum(0,1-r**5)**2 * support
        # As in the original rebound, the silhouette fans out sideways then
        # compresses at the upper/lower arcs. Collar and cut seams stay anchored.
        band = smooth((r-.25)/.46)*smooth((1.19-r)/.40)*support
        spread = .32*u*v*weight + .34*u*band
        vertical = (.08-.40*v)*band
        coef.append(np.uint8(np.clip(np.stack((weight*255,128+127*spread,128+127*vertical),axis=-1),0,255)+.49))
    if len(coef)==1:
        empty=np.zeros_like(coef[0])
        empty[:,:,1:]=128
        coef.append(empty)
    return np.concatenate(coef,axis=1), {}


def build_field(layer, source, owned, subject_height, out, shared=None):
    kind = layer.get("motion",{}).get("type")
    is_wind = kind == "wind"
    size = [source.shape[1],source.shape[0]]
    padding = math.ceil(.065*subject_height)+2 if is_wind else math.ceil(.018*subject_height)+2
    rect,tile = field_crop(source, owned, padding)
    if is_wind:
        rgb, data = wind_field(layer, size, rect, subject_height,shared)
    else:
        rgb, data = torso_field(layer, size, rect, tile)
    name = layer["id"]+"-field.png"
    Image.fromarray(rgb).save(out/name,compress_level=3)
    return rect, tile, {**data,"src":name}


def checks(project, rig, atlas, cfg):
    """Return actionable issues for a finished performance. The draft can still be previewed."""
    issues=[]
    bounds=rig.get("framing",{}).get("figureBounds")
    if not isinstance(bounds,list) or len(bounds)!=4 or not point(bounds[:2]) or not point(bounds[2:]):
        issues.append("Mark framing.figureBounds around the character, excluding detached props.")
    elif bounds[0]>=bounds[2] or bounds[1]>=bounds[3]:
        issues.append("figureBounds must have positive width and height.")
    perf=cfg.get("performance",{})
    exempt=rig.get("omissions",{})
    for kind,setting in (("wind","hairWind"),("recoil","torsoRecoil")):
        layers=[l for l in atlas["layers"] if l["motion"].get("type")==kind]
        if perf.get(setting,True) and not layers and not str(exempt.get(setting,"")).strip():
            issues.append(f"{setting} is enabled: bind {kind} material, or record the anatomical reason in rig.omissions.{setting}")
        for layer in layers:
            if not (project/"generated"/layer["field"]["src"]).is_file():
                issues.append(f"Missing deformation field for {layer['id']}; run prepare.")
    if not any(l.get("role") in ("prop","detail") for l in atlas["layers"]):
        issues.append("Assign role prop/detail to at least one traced representative feature for the insert.")
    return issues


def hair_coverage(project, art, atlas):
    """Show original paint and the final, occlusion-resolved wind cutouts side by side."""
    mask = Image.new("L", art.size)
    for layer in atlas["layers"]:
        if layer["motion"].get("type") != "wind":
            continue
        x, y, _, _ = layer["box"]
        with Image.open(project/"generated"/layer["src"]) as image:
            alpha = image.getchannel("A")
            mask.paste(255, (x, y, x + image.width, y + image.height), alpha)
    region = mask.getbbox()
    if region is None:
        return
    margin = round(.03*max(art.size))
    left, top, right, bottom = region
    region = (max(0, left-margin), max(0, top-margin), min(art.width, right+margin), min(art.height, bottom+margin))
    original = Image.new("RGB", art.size, "#b1afb4")
    original.paste(art, mask=art.getchannel("A"))
    original = original.crop(region)
    marked = Image.composite(Image.blend(original, Image.new("RGB", original.size, "#0bdccc"), .46),
                             original.convert("L").convert("RGB"), mask.crop(region))
    original.thumbnail((760,760), Image.Resampling.LANCZOS)
    marked = marked.resize(original.size, Image.Resampling.LANCZOS)
    sheet = Image.new("RGB", (2*original.width,original.height+24), "#302e37")
    for i, (label, picture) in enumerate((("Source", original), ("Pixels bound to wind", marked))):
        sheet.paste(picture, (i*original.width,24))
        ImageDraw.Draw(sheet).text((i*original.width+6,5), label, fill="white")
    sheet.save(project/"generated/hair-coverage.jpg",quality=94)


def binding_map(project, rig, atlas):
    with Image.open(project/"inputs/character.png") as opened:
        art=opened.convert("RGBA")
    hair_coverage(project, art, atlas)
    art.thumbnail((900,1000),Image.Resampling.LANCZOS)
    w,h=art.size
    image=Image.new("RGB",art.size,"#94989d")
    image.paste(art,mask=art.getchannel("A"))
    d=ImageDraw.Draw(image)
    def xy(uv): return (round(uv[0]*w),round(uv[1]*h))
    bbox=rig.get("framing",{}).get("figureBounds")
    if bbox: d.rectangle([xy(bbox[:2]),xy(bbox[2:])],outline="#00ff9f",width=2)
    for name,uv in rig["anchors"].items():
        x,y=xy(uv)
        d.ellipse((x-4,y-4,x+4,y+4),fill="#ffec67",outline="#111")
        d.text((x+6,y),name,fill="#ffffdb",stroke_width=2,stroke_fill="#292b30")
    for layer in rig["layers"]:
        m=layer.get("motion",{})
        if m.get("type")=="wind":
            path=[xy(p) for p in m["path"]]
            d.line(path,fill="#41d5ff",width=2)
            for i,(x,y) in enumerate((path[0],path[-1])):
                d.ellipse((x-3,y-3,x+3,y+3),fill="#ff6542" if i==0 else "#6bffb5")
            d.text(path[-1],layer["id"],fill="white",stroke_width=1,stroke_fill="black")
        if m.get("type")=="recoil":
            for volume in m["volumes"]:
                x,y=xy(volume["center"]);rx,ry=xy(volume["radii"])
                d.ellipse((x-rx,y-ry,x+rx,y+ry),outline="#ffb032",width=2)
                d.ellipse((x-3,y-3,x+3,y+3),fill="#ffb032")
    image.save(project/"generated/bindings.jpg",quality=93)
