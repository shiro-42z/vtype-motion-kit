"""Extract the camera envelopes locally from the manually imported reference."""
import json
from pathlib import Path
import subprocess
import tempfile

import cv2 as cv
import numpy as np
from scipy.interpolate import CubicSpline


def frame_flow(cv, video, count):
    cap=cv.VideoCapture(str(video))
    dis=cv.DISOpticalFlow_create(cv.DISOPTICAL_FLOW_PRESET_MEDIUM)
    dis.setFinestScale(0)
    previous=None
    samples=[]
    for f in range(count):
        ok,image=cap.read()
        if not ok:raise ValueError(f"Missing source exposure {f} in {video}")
        im=cv.resize(image,(240,426),interpolation=cv.INTER_AREA)
        g=cv.cvtColor(im,cv.COLOR_BGR2GRAY)
        if previous is None:samples.append([0.,0.,0.])
        else:
            flow=dis.calc(previous,g,None)
            edges=cv.Sobel(previous,cv.CV_32F,1,0)**2+cv.Sobel(previous,cv.CV_32F,0,1)**2
            change=cv.absdiff(previous,g)
            mask=(edges>370)&(change>10)
            mask[:20,141:]=False;mask[-15:]=False
            values=flow[mask]*2
            if len(values)>24:
                speed=np.linalg.norm(values,axis=1)
                active=values[speed>=np.percentile(speed,52)]
                vel=np.median(active,axis=0)
                samples.append([*vel,float(np.median(np.linalg.norm(active,axis=1)))])
            else:samples.append([0.,0.,0.])
        previous=g
    cap.release()
    return np.asarray(samples)


def smooth_path(obs,weights,penalty):
    # Penalise variations in acceleration. A perfectly quadratic move costs zero, while a one-frame
    # hitch is expensive. Huber reweighting prevents a bad registration from pulling adjacent frames.
    n=len(obs)
    if n<5:return obs.copy()
    third=np.diff(np.eye(n),n=3,axis=0)
    regularizer=third.T@(np.broadcast_to(penalty,n-3)[:,None]*third)
    fitted=np.empty_like(obs)
    for c,tolerance in enumerate([3.1,3.1,.009,.007]):
        w=weights.copy()
        for _ in range(3):
            out=np.linalg.solve(np.diag(w)+regularizer,w*obs[:,c])
            w=weights*np.minimum(1.,tolerance/np.maximum(abs(obs[:,c]-out),1e-6))
        fitted[:,c]=out
    return fitted


def make_curve(values):
    """Store sample values and common C2 spline tangents on the 30 fps grid."""
    t=np.arange(len(values));der=CubicSpline(t,values,bc_type="natural")(t,1)
    return np.round(np.column_stack((values,der)),6).tolist()


def fit_camera(local_video, destination):
    """Sample the analogue of V07's measured sweep speed, then retarget its path in Canvas."""
    with tempfile.TemporaryDirectory(dir=destination) as tmp:
        clip = Path(tmp)/"vision.mkv"
        subprocess.run(["ffmpeg","-loglevel","error","-nostdin","-i",str(local_video),"-map","0:v:0",
                        "-an","-vf","fps=30,scale=240:426","-frames:v","273","-c:v","ffv1",str(clip)],check=True)
        flow=frame_flow(cv,clip,273)
    sweeps=[]
    for first,last in ((70,91),(113,131)):
        v=flow[first+1:last+1,2]
        cdf=np.r_[0.,np.cumsum(np.maximum(1,v))]
        cdf/=cdf[-1]
        sweeps.append(make_curve(cdf[:,None]))
    path=[]
    for first,last in ((0,5),(5,28),(28,58),(58,80),(80,122),(122,150),(150,186),(186,273)):
        v=flow[first:last,:2].copy()
        v[0]=0
        offset=np.cumsum(v,axis=0)
        offset-=offset[len(offset)//2].copy()
        observed=np.column_stack((offset,np.zeros_like(offset)))
        offset=smooth_path(observed,np.ones(len(offset)),.85)[:,:2]
        # Keep tracking corrections within the framing margin of arbitrary new artwork.
        normalized=.095*np.tanh(offset/np.array([240.,426.]))
        path.append(make_curve(normalized))
    data={"lead":-1.72,"starts":[0,5,28,58,80,122,150,186],"sweeps":sweeps,"path":path}
    tmp=destination/"camera.part.json"
    tmp.write_text(json.dumps(data,separators=(",",":"))+"\n", encoding="utf8")
    tmp.replace(destination/"camera.json")
