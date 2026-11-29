"""Author and render the five independently acted 60 fps character passes."""
import argparse
import json
import math
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import map_coordinates

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent))
from body_rig import CharacterRig
from face_rig import apply_face

FPS, COUNT = 60, 554
PIVOT = (826,916)
PAD = 64
DEFINITIONS = json.loads((HERE/"performances.json").read_text(encoding="utf-8"))


def pulse(frame, events):
    return sum(amp*math.exp(-.5*((frame-peak)/width)**2) for peak,amp,width in events)


def eyelids(frame, events):
    amount=0
    for peak,amplitude,length in events:
        delta=frame-peak
        close,hold,release=.37*length,.13*length,.50*length
        if -close <= delta <= hold+release:
            u=np.clip((delta+close)/close if delta<0 else 1-(delta-hold)/release,0,1)
            amount=max(amount,amplitude*u*u*(3-2*u))
    return float(amount)


def performance(edition):
    data=DEFINITIONS[edition]
    cues=np.asarray(data["poses"])
    aim=PchipInterpolator(cues[:,0],cues[:,1:],axis=0)
    look=np.asarray(data["look"])
    gaze=PchipInterpolator(look[:,0],look[:,1:],axis=0)
    freq,damping=data["spring"]
    # Four substeps per rendered frame resolve the escapement kick and the short reverse stop.
    substeps=4
    dt=1/(FPS*substeps)
    steps=np.arange(COUNT*substeps)/substeps
    target=aim(np.clip(steps+FPS*.10,0,COUNT-1))
    target[:,2]=aim(np.clip(steps+FPS*.18,0,COUNT-1))[:,2]
    kicks={round(f*substeps):np.asarray([u,v,w]) for f,u,v,w in data["impulses"]}
    pos,velocity=cues[0,1:].copy(),np.zeros(3)
    states=[]
    for step,wanted in enumerate(target):
        if step in kicks:
            velocity+=kicks[step]
        acceleration=freq**2*(wanted-pos)-2*damping*freq*velocity
        velocity+=acceleration*dt
        pos+=velocity*dt
        if step%substeps==0:
            states.append(np.r_[pos,velocity,acceleration])
    states=np.asarray(states)
    rows=[]
    for f,row in enumerate(states):
        t=f/FPS
        dx,dy,roll,vx,vy,vr,ax,ay,ar=row
        slow=states[max(0,f-10)]
        later=states[max(0,f-17)]
        period,phase=data["breath"]
        fabric_period,fabric_phase=data["fabric"]
        breath=math.tau*t/period+phase
        cloth=math.tau*t/fabric_period+fabric_phase
        head=.22*math.sin(breath-.35)+.22*roll+pulse(f,data["nod"])
        ear=sum(.91*math.exp(-delta/10.5)*math.sin(delta*.36)
                for hit in data["ear"] if 0<=(delta:=f-hit)<39)
        blink=eyelids(f,data["blinks"])
        smile=min(1,.09+pulse(f,data["smiles"]))
        direction=gaze(f)
        air=.011*slow[3]-.009*slow[4]+.058*slow[5]
        recoil=.0048*later[4]+.038*later[5]+.0006*later[7]
        near=.41*math.sin(cloth*.79+.38)+.006*slow[3]+.006*slow[4]-.083*slow[2]
        far=.43*math.sin(cloth*.79-.65)+.007*later[3]+.008*later[4]-.104*later[2]
        if edition=="v06":
            stretch=pulse(f,[(172,.75,24),(421,.97,30)])
            near-=stretch
            far+=stretch*.7
            settle=1-.72*np.clip((f-488)/47,0,1)
            near*=settle
            far*=settle
        action={
            "breath":.71*math.sin(breath)-.17*math.tanh(vy/55),
            "chest":.75*math.sin(breath-.56)-.28*math.tanh(slow[4]/46),
            "head":float(np.clip(head,-1.75,1.75)),
            "hair":float(np.clip(.59*math.sin(cloth)+air,-1.85,1.85)),
            "skirt":float(np.clip(.67*math.sin(cloth-.77)+recoil,-1.75,1.75)),
            "near-leg":float(np.clip(near,-1.55,1.55)), "far-leg":float(np.clip(far,-1.55,1.55)),
            "blink":blink,"ear":float(np.clip(ear+.17*math.tanh(ar/12),-1,1)),"smile":smile,
        }
        rows.append((row[:3].tolist(),action,direction.tolist(),min(1,pulse(f,data["lights"]))))
    return rows


class Performer:
    def __init__(self,project):
        self.rig=CharacterRig(project,face=False)
        self.master=self.rig.base_array
        self.face_dir=project/"assets/rig/face"
        scale=1600/1254
        self.eyes=[]
        for x,y,rx,ry in [(605,209,13.9,12.7),(665,192.5,16.1,12.5)]:
            box=tuple(round(v*scale) for v in (x-rx-4,y-ry-4,x+rx+4,y+ry+4))
            yy,xx=np.mgrid[0:box[3]-box[1],0:box[2]-box[0]].astype(np.float32)
            nx=(xx+box[0]-x*scale)/(rx*scale)
            ny=(yy+box[1]-y*scale)/(ry*scale)
            w=np.clip(1-(nx*nx+ny*ny),0,1)
            w=w*w*(3-2*w)
            self.eyes.append((box,xx,yy,w))
        self.gem_box=tuple(round(v*scale) for v in (143,578,201,638))
        gx,gy=self.gem_box[0],self.gem_box[1]
        right,bottom=self.gem_box[2:]
        yy,xx=np.mgrid[gy:bottom,gx:right]
        self.ox=(xx/scale-171)/27
        self.oy=(yy/scale-607)/27
        rgb=self.master[gy:bottom,gx:right,:3].astype(float)
        blue=np.clip((rgb[...,2]-rgb[...,1]+3)/30,0,1)
        radius=np.clip((1-self.ox**2-self.oy**2)*6,0,1)
        self.gem_weight=blue*radius

    def expression(self,edition,frame,control,look,energy):
        art=np.array(apply_face(self.master,frame/FPS,control,asset_dir=self.face_dir),copy=True)
        # The iris looks towards the dive, glances back on reverse, or follows the prism.
        # Eyelid boundaries and lashes stay anchored while the irises slide within the whites.
        for (left,top,right,bottom),xx,yy,weight in self.eyes:
            if control["blink"]>.98:
                continue
            strength=(1-control["blink"])**2
            sample=np.stack([yy-look[1]*1.8*strength*weight,xx-look[0]*3.3*strength*weight])
            eye=art[top:bottom,left:right].copy()
            for channel in range(3):
                art[top:bottom,left:right,channel]=map_coordinates(eye[...,channel],sample,
                    order=1,mode="nearest",prefilter=False)
        left,top,right,bottom=self.gem_box
        g=art[top:bottom,left:right,:3].astype(float)/255
        ox,oy=self.ox,self.oy
        phase=frame/FPS
        mode=DEFINITIONS[edition]["orbMode"]
        if mode=="facet":
            sweep=np.exp(-((ox+.61*oy-.64*math.sin(3.15*phase))/.14)**2)
            shine=.25+.64*sweep+.18*np.exp(-((ox-.77*oy+.38)/.1)**2)
        elif mode=="tick":
            shine=.34+.48*np.exp(-((ox+.12)**2+(oy+.25)**2)/.17)
        elif mode=="stream":
            shine=.2+.68*np.exp(-((oy+.32*ox-.35*math.sin(4.1*phase))/.20)**2)
        elif mode=="reverse":
            shine=.23+.59*np.exp(-((ox-.13*oy+.63*math.sin(5.9*phase))/.21)**2)
        else:
            radius=np.sqrt((ox+.05)**2+(oy+.08)**2)
            shine=.26+.52*np.exp(-((radius-(.2+.38*abs(math.sin(3.9*phase))))/.19)**2)
        color=np.asarray(DEFINITIONS[edition]["color"])/255
        strength=(.04+energy*.75)*shine*self.gem_weight
        art[top:bottom,left:right,:3]=np.rint((1-(1-g)*(1-strength[...,None]*color))*255).clip(0,255)
        return Image.fromarray(art)

    def render(self,edition,index,track):
        transform,control,look,energy=track[index]
        self.rig.base=self.expression(edition,index,control,look,energy)
        # The exposed controls author the individual zones. The time offset differentiates
        # the free edge on the far side of the hem, which remains a passive deformer.
        passive_clock=index/FPS+DEFINITIONS[edition]["fabric"][1]/math.tau
        local=self.rig.render_local_image(passive_clock,control)
        dx,dy,roll=transform
        px,py=PIVOT
        c,s=math.cos(math.radians(roll)),math.sin(math.radians(roll))
        tx,ty=px+PAD+dx,py+PAD+dy
        inverse=(c,s,px-c*tx-s*ty,-s,c,py+s*tx-c*ty)
        return local.transform((1728,1728),Image.Transform.AFFINE,inverse,Image.Resampling.BICUBIC)


def initialize(project,edition,directory):
    global painter,model_id,track,dest
    painter=Performer(project)
    model_id,track,dest=edition,performance(edition),directory


def emit(index):
    frame=painter.render(model_id,index,track)
    boundary=frame.getchannel("A").point(lambda v: 255 if v>=8 else 0).getbbox()
    path=dest/f"{index:04}.png"
    tmp=path.with_suffix(".part")
    frame.save(tmp,format="PNG",compress_level=1)
    tmp.replace(path)
    return [boundary[0],boundary[1],frame.width-boundary[2],frame.height-boundary[3]]


def render(project,root,edition,workers,probe):
    directory=root/edition
    directory.mkdir(parents=True,exist_ok=True)
    track=performance(edition)
    poses=[row[0] for row in track]
    (directory/"flight.json").write_text(json.dumps(poses,separators=(",",":")),encoding="utf-8")
    if probe:
        painter=Performer(project)
        marked=[38,88,168,218,328,408,488]
        contact=Image.new("RGB",(245*len(marked),268),(168,162,176))
        draw=ImageDraw.Draw(contact)
        for n,index in enumerate(marked):
            frame=painter.render(edition,index,track).resize((245,245),Image.Resampling.LANCZOS)
            contact.paste(frame,(n*245,0),frame)
            draw.text((n*245+10,249),f"{edition}   f{index}",fill="white")
        contact.save(directory/"acting-proof.jpg",quality=92)
        return
    dest=directory/"rig"
    dest.mkdir(exist_ok=True)
    with ProcessPoolExecutor(workers,initializer=initialize,initargs=(project,edition,dest)) as pool:
        margins=np.asarray(list(pool.map(emit,range(COUNT),chunksize=4)))
    report={"edition":edition,"frames":COUNT,"fps":FPS,"canvas":[1728,1728],
            "pivot":PIVOT,"padding":PAD,"minimumAlphaClearanceLTRB":margins.min(axis=0).tolist(),
            "groupMotionRange":np.ptp(poses,axis=0).round(3).tolist(),
            "blinkPeakFrames":[cue[0] for cue in DEFINITIONS[edition]["blinks"]],
            "passed":bool(margins.min()>2)}
    (directory/"character-qa.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
    print(json.dumps(report),flush=True)
    if not report["passed"]:
        raise RuntimeError(f"Character art reached the crop boundary in {edition}")


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("editions",nargs="+",choices=list(DEFINITIONS))
    parser.add_argument("--workers",type=int,default=4)
    parser.add_argument("--proof",action="store_true")
    args=parser.parse_args()
    for version in args.editions:
        render(args.project,args.output,version,args.workers,args.proof)
