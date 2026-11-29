"""Build camera, background, ending and locked audio assets from local reference clips."""
import argparse
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import uuid

import numpy as np
from scipy import signal
from scipy.io import wavfile

ROOT = Path(__file__).resolve().parents[1]
RATE = 48000
FRAMES = 892
SAMPLES = FRAMES * 800
CUT = 554 * 800


def decode(path):
    raw = subprocess.check_output([
        "ffmpeg", "-v", "error", "-nostdin", "-i", str(path), "-map", "0:a:0",
        "-t", "16", "-ac", "2", "-ar", str(RATE), "-f", "f32le", "-"])
    pcm = np.frombuffer(raw, np.float32).reshape(-1, 2)
    if len(pcm) < CUT + 2048:
        raise ValueError(f"{path.name} is too short. Import the original clip starting at time zero.")
    return pcm


def fingerprint(pcm):
    # A compact checksum of prominent frequency bands, tolerant of AAC re-encoding.
    mono = pcm[:4*RATE].mean(axis=1)
    groups = np.geomspace(100, 7500, 13)
    hz = np.fft.rfftfreq(4096, 1 / RATE)
    bands = []
    for t in (.26, .58, 1.03, 1.42, 1.76, 2.18, 2.56, 2.98, 3.37, 3.72):
        block = mono[int(t*RATE):int(t*RATE)+4096]
        power = abs(np.fft.rfft(block * np.hanning(4096))) ** 2
        energies = [power[(hz >= lo) & (hz < hi)].sum() for lo, hi in zip(groups, groups[1:])]
        bands.extend(np.asarray(energies[:-1]) > np.asarray(energies[1:]))
    return np.packbits(bands).tobytes().hex()


def validate_recording(pcm, expected, name):
    measured = bytes.fromhex(fingerprint(pcm))
    distance = sum((a ^ b).bit_count() for a, b in zip(measured, bytes.fromhex(expected)))
    if distance > 19:
        raise ValueError(f"{name}: audio fingerprint or start time does not match the reference.")


def rebuild(paths, output):
    lock = json.loads((ROOT / "storyboard/music-lock.json").read_text(encoding="utf8"))
    tracks = [decode(p) for p in paths]
    for pcm, identity in zip(tracks, lock["recordings"]):
        validate_recording(pcm, identity["fingerprint"], identity["id"])
    gains = [float(np.sum(tracks[0][:3*RATE] * x[:3*RATE]) / np.sum(x[:3*RATE]**2)) for x in tracks]
    primary = tracks[0]
    if len(primary) < SAMPLES - 2400:
        raise ValueError("The main recording ends before the locked music cut.")
    mixed = primary.copy()
    for channel in (0, 1):
        spectrum = np.stack([signal.stft(x[:CUT+2048,channel] * gain, RATE,
                            nperseg=1536, noverlap=1152)[2] for x, gain in zip(tracks, gains)])
        centre = np.median(spectrum.real, axis=0) + 1j*np.median(spectrum.imag, axis=0)
        first = signal.istft(centre, RATE, nperseg=1536, noverlap=1152)[1]
        mixed[:CUT,channel] = first[:CUT]
        fade = np.linspace(0, 1, 480, dtype=np.float32)
        mixed[CUT-480:CUT,channel] = first[CUT-480:CUT]*(1-fade) + primary[CUT-480:CUT,channel]*fade
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output) as temp:
        wav = Path(temp) / "bed.wav"
        audio = Path(temp) / "music.m4a"
        wavfile.write(wav, RATE, np.int32(np.clip(mixed, -.999999999, .999999999)*2147483647.0))
        subprocess.run(["ffmpeg","-v","error","-nostdin","-i",str(wav),"-t","14.866667",
                        "-c:a","aac","-b:a","256k",str(audio)],check=True)
        audio.replace(output / "music.m4a")
    print(f"Fixed music ready: {output / 'music.m4a'}")


def build_resources(args, output):
    from camera_fit import fit_camera
    from reference_plates import build as build_plates, ending as build_ending
    rebuild([args.haruka, args.lovely, args.wase], output)
    fit_camera(args.lulu, output)
    build_plates(args.haruka, output)
    lines=[line.upper() for line in args.brand_lines]
    build_ending(args.haruka, output/"ending", lines)
    (output/"visual-version.json").write_text(
        json.dumps({"schema":2,"brandLines":lines,"footer":"card-footer.png","endingFrames":169})+"\n",
        encoding="utf8")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--haruka", required=True, type=Path)
    cli.add_argument("--lovely", required=True, type=Path)
    cli.add_argument("--wase", required=True, type=Path)
    cli.add_argument("--lulu", required=True, type=Path, help="Local BV1jLsE6GEty video for the tracked sweeps")
    cli.add_argument("--brand-lines", nargs=2, default=("VIRTUA","REAL"),
                     metavar=("UPPER","LOWER"), help="Stacked wordmark on the local native ending")
    args = cli.parse_args()
    local = ROOT / ".local"
    local.mkdir(exist_ok=True)
    edition = uuid.uuid4().hex
    output = local / edition
    output.mkdir()
    try:
        build_resources(args, output)
        pointer = local / (edition + ".txt")
        pointer.write_text(edition, encoding="ascii")
        pointer.replace(local / "active.txt")
    except BaseException:
        shutil.rmtree(output, ignore_errors=True)
        raise
    print("Camera, music, background and ending are ready in .local/")
