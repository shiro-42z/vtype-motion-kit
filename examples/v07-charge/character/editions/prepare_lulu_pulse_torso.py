"""Bake slightly stronger local recoil with compressible garment contours on Lulu's upper shot."""
import argparse
import sys
from pathlib import Path

import numpy as np
from scipy.ndimage import distance_transform_edt

from prepare_lulu_follow_torso import BodiceProjection, VOLUMES
from prepare_lulu_interlock_torso import BOX, build, ease
from prepare_lulu_settle_torso import settle_track


class CompressibleBodice(BodiceProjection):
    def __init__(self, matte, motion):
        super().__init__(matte, motion*1.16)
        left, top, right, bottom = BOX
        y,x = np.mgrid[top:bottom,left:right].astype("f4")
        # On this pose both visible arcs lie over the sleeve or cape. Carry a
        # few pixels of the registered paint beside each ink line, fading out
        # before the existing 13 px compositing feather ends.
        outside = distance_transform_edt(matte<128)
        support = ease((9-outside)/8)*ease((y-473)/27)*ease((622-y)/24)
        self.profile = []
        self.squeeze = []
        for ((cx,cy),(rx,ry),_),drive in zip(VOLUMES,self.motion):
            u = (x-cx)/rx
            v = (y-cy)/ry
            r = np.hypot(u,v)
            band = ease((r-.25)/.46) * ease((1.19-r)/.40) * support
            # Opposite horizontal normals fan outward during downward loading.
            # Top and lower normals move toward each other. The painted centre
            # remains the maximum of the translational recoil field.
            self.profile.append((.34*u*band, (.08-.40*v)*band))
            delayed = .53*drive[:,1] + .47*np.r_[drive[0,1],drive[:-1,1]]
            delayed[~drive.any(axis=1)] = 0
            self.squeeze.append(delayed)
        # The material reference includes both travelling profiles at the edge.
        for i,profile in enumerate(self.profile):
            self.material[:,:,i] = np.maximum(self.material[:,:,i],np.hypot(*profile))
        self.material[:,:,2] = np.max(self.material[:,:,:2],axis=2)

    def offsets(self,frame):
        field = super().offsets(frame)
        if field is None:
            return None
        dx,dy = field
        for (horizontal,vertical),amount in zip(self.profile,self.squeeze):
            dx += amount[frame]*horizontal
            dy += amount[frame]*vertical
        return dx,dy


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project",type=Path)
    parser.add_argument("--opencv",type=Path)
    parser.add_argument("--destination",type=Path)
    args=parser.parse_args()
    if args.opencv:
        sys.path.insert(0,str(args.opencv.resolve()))
    import cv2
    cv2.setNumThreads(1)
    local,_ = settle_track(args.project)
    destination = args.destination or args.project/"assets/rig/lulu-pulse"
    build(args.project,destination,cv2,entry_only=local,
          entry_shape=lambda matte:CompressibleBodice(matte,local),move_backing=True)
