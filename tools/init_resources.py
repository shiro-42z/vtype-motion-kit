"""Download missing public references and atomically build the local media for this checkout."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
LOCAL = ROOT / ".local"


def ready():
    try:
        edition = (LOCAL / "active.txt").read_text(encoding="ascii").strip()
        if len(edition) != 32 or any(c not in "0123456789abcdef" for c in edition):
            return False
        folder = LOCAL / edition
        stamp = json.loads((folder / "visual-version.json").read_text(encoding="utf8"))
        required = ["music.m4a", "camera.json", "card-footer.png", "background-grain.png", "background-rows.png"]
        return (
            stamp.get("schema") == 2
            and all((folder / name).is_file() for name in required)
            and (folder / "camera.json").read_bytes() == (ROOT / "storyboard/camera-score.json").read_bytes()
            and all((folder / "ending" / f"{frame:03}.png").is_file() for frame in range(169))
        )
    except (ValueError, OSError):
        return False


def acquire(record):
    source = LOCAL / "sources"
    destination = source / (record["id"] + ".mkv")
    if not destination.is_file():
        command = [
            sys.executable, "-m", "yt_dlp", "--ignore-config", "--no-playlist", "--socket-timeout", "12",
            "--retries", "3", "--fragment-retries", "3", "--extractor-retries", "2",
            "-t", "mkv", "-P", str(source), "-o", "%(id)s.%(ext)s",
            "--print", "after_move:filepath",
        ]
        primary = subprocess.run([*command, record["url"]])
        if primary.returncode and record.get("fallbackAudio"):
            # The secondary recording contributes only a fingerprinted soundtrack.
            print(f'{record["id"]}: retrying the same clip with its alternate AAC stream.', flush=True)
            subprocess.run([*command, "-f", record["fallbackAudio"], record["url"]], check=True)
        else:
            primary.check_returncode()
    if not destination.is_file():
        raise FileNotFoundError(destination)
    return ["--" + record["role"], str(destination)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh", action="store_true", help="Rebuild from the downloaded sources even if the active edition is complete.")
    args = parser.parse_args()
    if not args.refresh and ready():
        print("Reference resources ready.")
        return
    (LOCAL / "sources").mkdir(parents=True, exist_ok=True)
    records = json.loads((ROOT / "storyboard/music-lock.json").read_text(encoding="utf8"))["recordings"]
    records.append({"id":"BV1jLsE6GEty","role":"lulu","url":"https://www.bilibili.com/video/BV1jLsE6GEty/"})
    with ThreadPoolExecutor(max_workers=2) as pool:
        inputs = [param for pair in pool.map(acquire, records) for param in pair]
    subprocess.run([sys.executable, str(ROOT / "tools/resources.py"), *inputs], check=True)
    if not ready():
        raise RuntimeError("Incomplete resource build. Inspect .local/ and the build output.")


if __name__ == "__main__":
    main()
