"""Recover background rows and grain from a locally imported reference."""
import os
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import binary_dilation, gaussian_filter, gaussian_filter1d, maximum_filter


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
    # Retain the actual four registration marks. The adjacent two lines are
    # typeset in Canvas so each work can supply its own wordmark.
    footer = frames[215, 821:849, 367:480].copy()
    for x in range(81,110):
        t=(x-80)/30
        footer[5:17,x]=np.rint((1-t)*footer[5:17,80]+t*footer[5:17,110])
    Image.fromarray(footer).save(target/"card-footer.png")


def native_font(names):
    """Use an installed display face. The last fallback is bundled with Pillow."""
    windows=Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts"
    for name in names:
        for candidate in (name, str(windows / name)):
            try:
                return ImageFont.truetype(candidate,140)
            except OSError:
                continue
    return ImageFont.load_default(size=140)


def lettering(font,text,size,tracking):
    width=round(sum(font.getlength(c)+tracking for c in text))+40
    canvas=Image.new("L",(max(40,width),240))
    draw=ImageDraw.Draw(canvas)
    x=10
    for c in text:
        draw.text((x,5),c,font=font,fill=255)
        x+=font.getlength(c)+tracking
    bounds=canvas.getbbox()
    if not bounds:
        return np.zeros((size[1],size[0]), dtype=np.float32)
    return np.asarray(canvas.crop(bounds).resize(size,Image.Resampling.LANCZOS),np.float32)/255


def retype_ending(luma, lines):
    """Register the new stacked lettering under each native exposure's moving foreground."""
    small=native_font(("arialbi.ttf","LiberationSans-BoldItalic.ttf","DejaVuSans-BoldOblique.ttf"))
    display=native_font(("impact.ttf","DejaVuSansCondensed-Bold.ttf","LiberationSansNarrow-Bold.ttf","DejaVuSans-Bold.ttf"))
    capsule=luma[:,460:474,160:296]
    original=np.maximum(0,np.median(capsule[60:79],axis=0)-16)
    density=gaussian_filter1d(original.sum(axis=0),4)
    ink=np.zeros(original.shape,np.float32)
    ink[0:6,36:100]=lettering(small,lines[0],(64,6),19)
    ink[8:14,46:90]=lettering(small,lines[1],(44,6),19)
    silver=np.linspace(75,55,ink.shape[0])[:,None]*ink
    for frame in capsule[39:79]:
        light=gaussian_filter1d(np.maximum(0,frame.astype(np.float32)-16).sum(axis=0),4)
        frame[:]=(16+silver*np.clip(light/np.maximum(1,density),0,1.12)).round()
    # On the card the grey lettering sits below pink type and the white slogan.
    # Compare each exposure to candidate blurred/shifted masks only in exposed ink.
    cards=luma[79:,302:494]
    shadows=np.clip(cards.astype(np.int16)-16,0,8)
    prior=np.minimum(np.median(shadows[-16:],axis=0),np.percentile(shadows,18,axis=0)+1).astype(np.float32)
    prior[:45]=0;prior[155:]=0
    after=np.zeros(prior.shape,np.float32)
    after[7:73,57:423]=lettering(display,lines[0],(366,66),6)*7
    after[124:184,119:361]=lettering(display,lines[1],(242,60),6)*7
    sample=np.s_[53:95,10:125]
    models=[]
    for sigma in (0,.7,1.5,2.4):
        old=gaussian_filter(prior,sigma);new=gaussian_filter(after,sigma)
        models.extend((np.roll(old,dx,axis=1),np.roll(new,dx,axis=1)) for dx in (-2,-1,0,1,2))
    for frame in cards:
        actual=frame.astype(np.float32)-16
        visible=np.clip(actual[sample],0,8)
        old,new=min(models,key=lambda p:np.minimum(np.abs(p[0][sample]-visible),2).mean())
        matte=(1-np.clip((actual-9)/15,0,1))*(1-.85*gaussian_filter(maximum_filter(actual>38,size=5).astype(np.float32),.6))
        frame[:]=np.clip(np.rint(frame+(new-np.minimum(old,np.maximum(0,actual)))*matte),16,235)


def ending(video, target, brand_lines=("VIRTUA", "REAL")):
    """Restore the moving scanline plate in the top margin, as in the V07 ending."""
    width, height, count = 480, 852, 169
    raw = subprocess.check_output([
        "ffmpeg", "-v", "error", "-nostdin", "-i", str(video), "-an", "-vf",
        "fps=30,trim=start_frame=277:end_frame=446,setpts=PTS-STARTPTS,scale=480:852", "-frames:v", str(count),
        "-pix_fmt", "yuv420p", "-f", "rawvideo", "pipe:1"])
    frames = np.frombuffer(raw, np.uint8).copy().reshape(count, width * height * 3 // 2)
    luma = frames[:, :width*height].reshape(count, height, width)
    # A CFR muxer can pad the initial timestamp with the first dark exposure
    # while still producing all 169 files. Check both distinct late graphics.
    checkpoints=luma[[0,63,156],340:465,55:425].astype(np.int16)
    if np.min(np.abs(np.diff(checkpoints,axis=0)).mean(axis=(1,2)))<3:
        raise ValueError("The reference ending is frozen or does not contain both title cards.")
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
    retype_ending(luma,brand_lines)
    target.mkdir(exist_ok=True)
    subprocess.run([
        "ffmpeg", "-v", "error", "-nostdin", "-f", "rawvideo", "-pix_fmt", "yuv420p",
        "-s", "480x852", "-r", "30", "-i", "pipe:0", "-frames:v", str(count),
        "-start_number", "0", str(target / "%03d.png")], input=frames.tobytes(), check=True)
