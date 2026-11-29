"""Cut, register and animate the complete clothed upper torso on the approved V05 master."""
import argparse
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.interpolate import splprep, splev
from scipy.ndimage import distance_transform_edt, map_coordinates

import perform
from body_rig import CharacterRig


# Unpadded V05 drawing coordinates, including margin for pose and soft attachment.
BOX = (732, 361, 1020, 717)
COLS, ROWS = 6, 6
OUTLINE = [
    (759,404),(769,386),(779,377),(796,389),(810,389),(831,382),
    (846,376),(853,379),(862,389),(878,400),(897,410),(910,413),
    (931,422),(945,424),(962,422),(964,433),(959,450),(958,475),
    (964,491),(971,500),(979,509),(986,526),(990,543),(991,560),
    (986,576),(978,588),(964,598),(950,605),(936,616),(923,636),
    (916,651),(910,671),(907,696),(886,692),(856,684),(831,675),
    (809,669),(784,661),(756,652),(762,630),(766,607),(765,579),
    (763,563),(763,548),(766,522),(769,507),(774,489),(778,474),
    (780,454),(779,435),(775,420),(770,409)
]


def ease(value):
    value = np.clip(value, 0, 1)
    return value * value * (3 - 2 * value)


def cut_layers(cv, rest):
    left, top, right, bottom = BOX
    width, height = right-left, bottom-top
    points = np.asarray(OUTLINE) - [left, top]
    spline, _ = splprep(np.vstack((points, points[0])).T, s=0, per=True, k=2)
    curve = np.array(splev(np.linspace(0, 1, 800), spline)).T
    matte = Image.new("L", (4*width, 4*height))
    ImageDraw.Draw(matte).polygon([tuple(p) for p in curve*4], fill=255)
    matte = np.asarray(matte.resize((width, height), Image.Resampling.LANCZOS)).copy()
    matte[matte<3] = 0
    matte[matte>252] = 255
    rgb = np.asarray(rest.crop(BOX).convert("RGB"))
    inside = matte >= 128
    edge = distance_transform_edt(inside)
    outer = distance_transform_edt(~inside)
    # Extend just outside the cut into the hidden backing. Colour samples come from
    # the actual adjoining cape, white shoulder seam and underdress around the cut.
    nearest = distance_transform_edt(matte>0, return_distances=False, return_indices=True)
    lining = rgb[nearest[0], nearest[1]].copy()
    lining = cv.bilateralFilter(lining, 7, 22, 9)
    yy, xx = np.mgrid[top:bottom, left:right]
    # The back garment is a continuous dark lining. Keep the few pixels of
    # adjoining original paint that a motion can uncover, then transition to
    # folds in the princess's existing indigo palette across the hidden area.
    seam = .5+.5*np.cos((xx-.21*yy)/23+.36*np.sin(yy/75))
    soft_light = .12+.45*seam**3+.17*ease((top+height-yy)/height)
    lining_dark, lining_lit = np.array([27,20,50]), np.array([93,68,109])
    hidden_cloth = lining_dark + soft_light[:,:,None]*(lining_lit-lining_dark)
    depth_blend = ease((edge-9)/17)[:,:,None]
    lining = np.uint8(np.rint(lining*(1-depth_blend)+hidden_cloth*depth_blend))
    back = np.where((matte>0)[:,:,None], lining, rgb)
    height_weight = ease((yy-399)/106) * ease((690-yy)/111)
    # The centre plateau covers both original skin and all trim touching it.
    # Neck and waist fastenings taper continuously to the parent mesh.
    weight = height_weight * (.18+.82*ease(edge/27))
    cover = ease((13-outer)/8)
    # Premultiplied material prevents colours outside the cut leaking into a moved outline.
    foreground = np.dstack((rgb, matte))
    foreground[matte==0] = 0
    return foreground, back, weight.astype("f4"), cover.astype("f4")


def inertia(track):
    flight = np.asarray([row[0] for row in track])
    ang = np.radians(flight[:,2])
    # Actual seat-to-upper-torso lever arm includes acceleration caused by banking.
    lx, ly = 868-826, 542-916
    pos = np.column_stack((flight[:,0]+lx*np.cos(ang)-ly*np.sin(ang),
                           flight[:,1]+lx*np.sin(ang)+ly*np.cos(ang)))
    acc = np.zeros_like(pos)
    acc[1:-1] = (pos[:-2]-2*pos[1:-1]+pos[2:])*60**2
    soft = (np.vstack((acc[:1],acc[:-1]))+2*acc+np.vstack((acc[1:],acc[-1:])))/4
    magnitude = np.linalg.norm(soft, axis=1)
    soft *= np.maximum(0., 1-17/np.maximum(1,magnitude))[:,None]
    p, v = np.zeros(2), np.zeros(2)
    result = []
    for a, theta in zip(soft, ang):
        for _ in range(4):
            v += (-3.5*a-2*.73*12.1*v-12.1**2*p)/240
            p += v/240
        result.append((math.cos(theta)*p[0]+math.sin(theta)*p[1],
                      -math.sin(theta)*p[0]+math.cos(theta)*p[1]))
    return np.asarray(result)


def build(project, destination, cv, entry_only=None, entry_shape=None, move_backing=False):
    destination.mkdir(parents=True, exist_ok=True)
    rig = CharacterRig(project, face=False)
    fore, back, weight, cover = cut_layers(cv, rig.base)
    if entry_shape is not None:
        entry_shape = entry_shape(fore[:,:,3])
    w, h = BOX[2]-BOX[0], BOX[3]-BOX[1]
    local_y, local_x = np.mgrid[:h,:w].astype("f4")
    grid_xy = [(local_y+BOX[1])/32,(local_x+BOX[0])/32]
    track = perform.performance("v05")
    spring = inertia(track) if entry_only is None else entry_only
    # Save the editable foreground, restored backing and deformation weight together.
    material = Image.new("RGBA",(3*w,h))
    material.paste(Image.fromarray(fore),(0,0))
    material.paste(Image.fromarray(back),(w,0))
    material_weights = entry_shape.material if entry_shape is not None else weight
    material.paste(Image.fromarray(np.uint8(np.rint(material_weights*255))).convert("RGB"),(w*2,0))
    material_path=destination/"lulu-interlock-torso-materials.png"
    material_tmp=material_path.with_suffix(".png.part")
    material.save(material_tmp,format="PNG",optimize=True)
    material_tmp.replace(material_path)
    rgba = fore.astype("f4")/255
    rgba[:,:,:3] *= rgba[:,:,3,None]
    back = back.astype("f4")/255
    def sample(image, x, y):
        return cv.remap(image, np.asarray(x,dtype="f4"), np.asarray(y,dtype="f4"),
                        cv.INTER_LINEAR, borderMode=cv.BORDER_REPLICATE)
    def field(grid):
        return map_coordinates(grid,grid_xy,order=1,prefilter=False).astype("f4")*rig.grid.scale
    # V05 places shoulder and neck from this 32 px inverse mesh. Reproduce exactly
    # its inherited upper-body motion before applying the local secondary spring.
    x,y = rig.grid.x,rig.grid.y
    ux = field(rig.upper*1.95*rig.staff_free)
    uy = field(-rig.upper*4.15*rig.staff_free)
    hx = field(-rig.head*(y-446)*.0069*rig.staff_free)
    hy = field(rig.head*(x-660)*.0069*rig.staff_free)
    bx = field(rig.hair*.45*(x-906)/46*rig.staff_free)
    wx = field((rig.hair*7.9+rig.left_hair*2.5)*rig.staff_free)
    wy = field((rig.hair*11.8+rig.left_hair*2.2)*rig.staff_free)
    cx = field(rig.chest*(x-680)*.024*rig.staff_free)
    cy = field(-rig.chest*3.3*rig.staff_free)
    canvas = None
    for f,(_,ctl,_,_) in enumerate(track):
        breath,head,wind = (ctl[k] for k in ("breath","head","hair"))
        # Follow the approved torso at the outer attachment ring, feather out the
        # old secondary chest control inside the actual independent material.
        parent_x = local_x-(ux+bx)*breath-hx*head-wx*wind
        parent_y = local_y-uy*breath-hy*head-wy*wind
        base_x = parent_x-cx*ctl["chest"]
        base_y = parent_y-cy*ctl["chest"]
        wt = sample(weight,parent_x,parent_y)
        secondary_x,secondary_y = spring[f]
        if entry_only is None:
            period,phase = perform.DEFINITIONS["v05"]["breath"]
            inhale = math.sin(f/60*math.tau/period+phase)
            sx = base_x+wt*(cx*ctl["chest"]-secondary_x-(local_x+BOX[0]-872)*.0026*inhale)
            sy = base_y+wt*(cy*ctl["chest"]-secondary_y+1.85*inhale)
        else:
            # The backing and the entire cut follow the same inherited movement.
            # Feather the outer collar into the underlying V05 mesh registration.
            support = sample(cover,parent_x,parent_y)
            base_x = parent_x-(1-support)*cx*ctl["chest"]
            base_y = parent_y-(1-support)*cy*ctl["chest"]
            if entry_shape is None:
                sx = base_x-wt*secondary_x
                sy = base_y-wt*secondary_y
            else:
                sx, sy = base_x, base_y
                offsets = entry_shape.offsets(f)
                if offsets is not None:
                    # Invert the soft material's forward map in its own drawn coordinates.
                    # Three short iterations keep fine gold piping registered at the peaks.
                    for _ in range(3):
                        sx, sy = (base_x-sample(offsets[0],sx,sy),
                                  base_y-sample(offsets[1],sx,sy))
        fg = sample(rgba,sx,sy)
        # A moving ink contour needs the narrow strip of costume behind it to
        # follow the same local mesh. The support has faded to zero before the
        # feathered overlay boundary, so the body underneath joins it cleanly.
        bg = sample(back,sx,sy) if move_backing else sample(back,base_x,base_y)
        corrected = fg[:,:,:3] + (1-fg[:,:,3,None])*bg
        alpha = sample(cover,base_x,base_y)
        result = np.uint8(np.rint(np.clip(np.dstack((corrected,alpha)),0,1)*255))
        result[result[:,:,3]==0]=0
        i = f % (COLS*ROWS)
        if i==0:
            height = min(ROWS,math.ceil((len(track)-f)/COLS))
            canvas = Image.new("RGBA",(w*COLS,h*height))
        canvas.paste(Image.fromarray(result),((i%COLS)*w,(i//COLS)*h))
        if i==COLS*ROWS-1 or f==len(track)-1:
            page = f//(COLS*ROWS)
            path=destination/f"lulu-interlock-torso-{page:02d}.webp"
            temporary=path.with_suffix(".webp.part")
            canvas.save(temporary,format="WEBP",lossless=True,method=1)
            temporary.replace(path)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project",type=Path)
    parser.add_argument("--opencv",type=Path)
    options=parser.parse_args()
    if options.opencv:
        sys.path.insert(0,str(options.opencv.resolve()))
    import cv2
    cv2.setNumThreads(1)
    build(options.project,options.project/"assets/rig/lulu-interlock",cv2)
