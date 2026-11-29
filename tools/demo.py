"""Rebuild the archived V07 charge edit from the example's scene and character layers."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from importlib.util import find_spec
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

from init_resources import LOCAL


ROOT = Path(__file__).resolve().parents[1]
EXAMPLE = ROOT / "examples/v07-charge"
FRONT = 386
REVEAL = 168
OUTRO = 338


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-y", *map(str, args)], check=True)


def prepare_art(work, scene, workers):
    author = EXAMPLE / "character"
    project = author / "paint"
    editions = author / "editions"
    with ThreadPoolExecutor(max_workers=2) as executor:
        actor = executor.submit(subprocess.run, [
            sys.executable, str(editions / "perform.py"), str(project), str(work), "v05",
            "--workers", str(workers),
        ], check=True)
        torso = executor.submit(subprocess.run, [
            sys.executable, str(editions / "prepare_lulu_pulse_torso.py"), str(project),
            "--destination", str(scene / "assets"),
        ], check=True)
        actor.result()
        torso.result()


def prepare_reference(resources, scene, work):
    assets = scene / "assets"
    for filename in ("background-rows.png", "background-grain.png"):
        shutil.copyfile(resources / filename, assets / filename)
    subprocess.run([
        sys.executable, str(EXAMPLE / "character/prepare_crown_footer.py"),
        str(resources / "card-footer.png"), str(assets / "cjk.ttf"), str(assets / "card-footer.png"),
        "--lines", "VIRTUA", "REAL",
    ], check=True)
    ffmpeg("-framerate", 30, "-i", resources / "ending/%03d.png",
           "-vf", "scale=1080:1920:flags=lanczos:out_color_matrix=bt709,format=yuv420p,setsar=1,"
           "fps=60,tpad=stop_mode=clone:stop=1,trim=end_frame=338",
           "-c:v", "libx264", "-preset", "slow", "-threads", 5, "-crf", 15, "-pix_fmt", "yuv420p",
           "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
           "-video_track_timescale", 15360, "-an", work / "ending.mp4")


def verify(movie):
    probe = subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-of", "json", str(movie)])
    streams = json.loads(probe)["streams"]
    video = next(item for item in streams if item["codec_type"] == "video")
    audio = next(item for item in streams if item["codec_type"] == "audio")
    if (video["width"], video["height"], video["avg_frame_rate"], int(video["nb_frames"]),
            audio["codec_name"], audio["channels"], audio["sample_rate"]) != (1080, 1920, "60/1", 892, "aac", 2, "48000"):
        raise ValueError("Expected a 1080×1920, 60 fps, 892-frame video with stereo AAC at 48 kHz.")
    ffmpeg("-xerror", "-i", movie, "-f", "null", "-")


def similarity(movie, reference):
    verify(reference)
    measured = subprocess.run([
        "ffmpeg", "-nostdin", "-hide_banner", "-nostats", "-i", str(reference), "-i", str(movie),
        "-filter_complex", "[0:v]setpts=N/(60*TB)[master];[1:v]setpts=N/(60*TB)[built];[master][built]ssim",
        "-an", "-f", "null", "-",
    ], capture_output=True, encoding="utf8", errors="replace", check=True)
    found = re.search(r"SSIM .*?All:([0-9.]+)", measured.stderr)
    if not found:
        raise ValueError("Could not read the visual comparison output.")
    print(f"Full-film SSIM against the reference: {float(found[1]):.6f}")


def build(output, workers, reference):
    # The generic initializer retains the reference downloads and published timestamp rules.
    subprocess.run([sys.executable, str(ROOT / "tools/init_resources.py")], check=True)
    edition = (LOCAL / "active.txt").read_text(encoding="ascii").strip()
    resources = LOCAL / edition
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix="v07-", dir=output.parent) as temporary:
        work = Path(temporary)
        scene = work / "scene"
        shutil.copytree(EXAMPLE / "scene", scene)
        with ThreadPoolExecutor(max_workers=2) as executor:
            plates = executor.submit(prepare_reference, resources, scene, work)
            prepare_art(work, scene, workers)
            plates.result()
        subprocess.run([
            "node", str(ROOT / "tools/render-demo.mjs"), str(scene), str(work / "v05/rig"), str(work),
        ], check=True)
        playlist = work / "segments.ffconcat"
        items = [("front", FRONT), ("reveal", REVEAL), ("ending", OUTRO)]
        playlist.write_text("ffconcat version 1.0\n" + "".join(
            f"file {name}.mp4\nduration {frames / 60:.12f}\n" for name, frames in items), encoding="ascii")
        movie = work / "v07-charge.mp4"
        ffmpeg("-f", "concat", "-safe", 1, "-i", playlist, "-i", resources / "music.m4a",
               "-map", "0:v:0", "-map", "1:a:0", "-c", "copy",
               "-video_track_timescale", 15360, "-movflags", "+faststart", movie)
        verify(movie)
        if reference:
            similarity(movie, reference)
        movie.replace(output)
    print(output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "work/v07-charge/build/v07-charge.mp4")
    parser.add_argument("--workers", type=int, default=4, help="Processes for rebuilding the character base")
    parser.add_argument("--reference", type=Path, help="Optional original MP4 for a full-film visual comparison")
    options = parser.parse_args()
    if options.workers < 1:
        parser.error("--workers must be positive.")
    if options.reference and not options.reference.is_file():
        parser.error("--reference must be an existing file.")
    if find_spec("cv2") is None:
        parser.error("Install the demo dependencies with python -m pip install -r requirements.txt.")
    build(options.output.resolve(), options.workers, options.reference)
