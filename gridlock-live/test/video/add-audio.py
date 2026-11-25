#!/usr/bin/env python3
"""
Synthesizes clean, zero-overlap spoken narration audio from docs/videos/manifest.json
using a single consistent neural voice (en-US-AriaNeural) and muxes it into every
tutorial MP4 (H.264 video copy + 48 kHz stereo AAC audio track).

Usage:
  python -u test/video/add-audio.py [--dir ../../docs/videos] [--only 01,07] [--force]
"""
import argparse
import asyncio
import json
import os
import re
import struct
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import edge_tts
import imageio_ffmpeg

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(line_buffering=True)

FFMPEG = os.environ.get("FFMPEG_PATH") or imageio_ffmpeg.get_ffmpeg_exe()
VOICE = os.environ.get("TTS_VOICE", "en-US-AriaNeural")
SAMPLE_RATE = 48000
MIN_GAP_SEC = 0.18
MIN_GAP_SAMPLES = int(round(MIN_GAP_SEC * SAMPLE_RATE))
MAX_SPEED = 1.12


def probe_duration(media_path: Path) -> float:
    proc = subprocess.run(
        [FFMPEG, "-hide_banner", "-i", str(media_path)],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", proc.stderr)
    if not m:
        return 0.0
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))


def has_audio_stream(mp4_path: Path) -> bool:
    proc = subprocess.run(
        [FFMPEG, "-hide_banner", "-i", str(mp4_path)],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    return "Audio:" in proc.stderr


def clean_text(raw: str) -> str:
    txt = re.sub(r"\*\*|==", "", raw or "")
    # Currency ranges & amounts
    txt = re.sub(r"€\s*(\d+)\s*[–-]\s*€?\s*(\d+)", r"\1 to \2 euros", txt)
    txt = re.sub(r"€\s*1\b", "1 euro", txt)
    txt = re.sub(r"€\s*(\d+)", r"\1 euros", txt)
    # Units & controls
    txt = re.sub(r"(\d+(?:\.\d+)?)\s*Hz\b", r"\1 hertz", txt, flags=re.IGNORECASE)
    txt = re.sub(r"\+\s*(\d+)\s*s\b", r"plus \1 seconds", txt)
    txt = re.sub(r"[−-]\s*(\d+)\s*s\b", r"minus \1 seconds", txt)
    txt = txt.replace("✕", "cross").replace("↑", "up").replace("↓", "down")
    txt = txt.replace("·", ", ").replace("—", ", ").replace("–", " to ")
    txt = txt.replace("→", " to ").replace("➜", " to ")
    # Strip decorative symbols/emojis so TTS never reads Unicode names
    txt = re.sub(r"[^\w\s.,!?;:'\"()\-%/]", " ", txt)
    txt = re.sub(r"\s+([.,!?;:])", r"\1", txt)
    return re.sub(r"\s+", " ", txt).strip()


def build_candidates(ch: dict) -> list[str]:
    narr = clean_text(ch.get("narration") or "")
    cap = clean_text(ch.get("caption") or "")
    first = re.split(r"(?<=[.!?])\s+", narr)[0].strip() if narr else ""
    out = []
    for cand in (narr, first, cap):
        if cand and cand not in out:
            out.append(cand)
    return out


async def synth_edge(text: str, out_mp3: Path) -> None:
    last_err = None
    for attempt in range(6):
        try:
            comm = edge_tts.Communicate(text, VOICE, rate="+0%")
            await comm.save(str(out_mp3))
            if out_mp3.exists() and out_mp3.stat().st_size > 200:
                return
        except Exception as e:
            last_err = e
        await asyncio.sleep(0.8 * (1.6 ** attempt))
    raise RuntimeError(f"edge-tts failed after 6 attempts for '{text[:50]}': {last_err}")


def mp3_to_trimmed_wav(mp3_path: Path, wav_path: Path, speed: float = 1.0) -> bytes:
    filters = [
        "silenceremove=start_periods=1:start_duration=0:start_threshold=-45dB",
        "areverse",
        "silenceremove=start_periods=1:start_duration=0:start_threshold=-45dB",
        "areverse",
    ]
    if speed > 1.005:
        filters.append(f"atempo={speed:.4f}")
    cmd = [
        FFMPEG,
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-i",
        str(mp3_path),
        "-af",
        ",".join(filters),
        "-ar",
        str(SAMPLE_RATE),
        "-ac",
        "1",
        "-c:a",
        "pcm_s16le",
        str(wav_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if res.returncode != 0:
        raise RuntimeError(f"ffmpeg trim/convert failed: {res.stderr}")
    with wave.open(str(wav_path), "rb") as w:
        return w.readframes(w.getnframes())


async def prepare_chapters(chapters: list, video_dur: float, work_dir: Path):
    """
    Synthesize and select each chapter's clip sequentially so there is zero overlap
    and natural speed (<= 1.12x).
    """
    total_samples = int(round(video_dur * SAMPLE_RATE))
    buf = bytearray(total_samples * 2)
    cursor_sample = 0
    max_speed = 1.0
    max_delay_sec = 0.0
    placed = 0

    for i, ch in enumerate(chapters):
        cands = build_candidates(ch)
        if not cands:
            continue

        t_nominal = float(ch["t"])
        start_sample = max(int(round(t_nominal * SAMPLE_RATE)), cursor_sample)
        if start_sample >= total_samples:
            print(f"    ! skip chapter {i} (past video end {video_dur:.2f}s)")
            continue

        actual_start = start_sample / SAMPLE_RATE
        delay = max(0.0, actual_start - t_nominal)
        if delay > max_delay_sec:
            max_delay_sec = delay

        next_t = float(chapters[i + 1]["t"]) if i + 1 < len(chapters) else video_dur
        avail = max(0.8, next_t - actual_start - MIN_GAP_SEC)

        chosen_pcm = None
        chosen_speed = 1.0

        for idx, cand in enumerate(cands):
            mp3 = work_dir / f"c_{i:03d}_{idx}.mp3"
            wav_raw = work_dir / f"c_{i:03d}_{idx}_raw.wav"
            await synth_edge(cand, mp3)
            pcm_raw = mp3_to_trimmed_wav(mp3, wav_raw, speed=1.0)
            dur = (len(pcm_raw) // 2) / SAMPLE_RATE

            if dur <= avail * MAX_SPEED or idx == len(cands) - 1:
                if dur > avail:
                    chosen_speed = min(MAX_SPEED, dur / avail)
                    wav_sp = work_dir / f"c_{i:03d}_{idx}_sp.wav"
                    chosen_pcm = mp3_to_trimmed_wav(mp3, wav_sp, speed=chosen_speed)
                else:
                    chosen_speed = 1.0
                    chosen_pcm = pcm_raw
                break

        if not chosen_pcm:
            continue

        if chosen_speed > max_speed:
            max_speed = chosen_speed

        assert start_sample >= cursor_sample, "Overlap detected!"

        clip_samples = len(chosen_pcm) // 2
        if start_sample + clip_samples > total_samples:
            keep_samples = total_samples - start_sample
            if keep_samples <= 0:
                continue
            chosen_pcm = bytearray(chosen_pcm[: keep_samples * 2])
            # 50 ms fade-out at video boundary
            fade_n = min(keep_samples, int(0.05 * SAMPLE_RATE))
            for k in range(fade_n):
                pos = (keep_samples - fade_n + k) * 2
                s_val = struct.unpack_from("<h", chosen_pcm, pos)[0]
                gain = (fade_n - 1 - k) / max(1, fade_n)
                struct.pack_into("<h", chosen_pcm, pos, int(round(s_val * gain)))
            clip_samples = keep_samples

        byte_start = start_sample * 2
        byte_end = byte_start + clip_samples * 2
        buf[byte_start:byte_end] = chosen_pcm
        cursor_sample = start_sample + clip_samples + MIN_GAP_SAMPLES
        placed += 1

    assembled_wav = work_dir / "assembled.wav"
    with wave.open(str(assembled_wav), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SAMPLE_RATE)
        w.writeframes(buf)

    return assembled_wav, placed, max_speed, max_delay_sec


def mux_wav(mp4_path: Path, assembled_wav: Path, work_dir: Path):
    tmp_out = work_dir / f"mux_{mp4_path.name}"
    cmd = [
        FFMPEG,
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-i",
        str(mp4_path),
        "-i",
        str(assembled_wav),
        "-map",
        "0:v:0",
        "-map",
        "1:a:0",
        "-c:v",
        "copy",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-ac",
        "2",
        "-ar",
        str(SAMPLE_RATE),
        "-movflags",
        "+faststart",
        str(tmp_out),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if res.returncode != 0:
        raise RuntimeError(f"ffmpeg mux failed for {mp4_path.name}: {res.stderr}")
    os.replace(tmp_out, mp4_path)


def locate_mp4(videos_dir: Path, entry: dict) -> Path | None:
    if entry.get("path"):
        p = videos_dir / entry["path"]
        if p.exists():
            return p
    direct = videos_dir / entry["file"]
    if direct.exists():
        return direct
    for p in videos_dir.rglob(entry["file"]):
        return p
    return None


async def process_entry(entry: dict, videos_dir: Path, force: bool):
    filename = entry["file"]
    mp4_path = locate_mp4(videos_dir, entry)
    if not mp4_path:
        print(f"  - skip {filename} (not found on disk)")
        return
    if not force and has_audio_stream(mp4_path):
        print(f"  ✓ {filename} already has audio stream")
        return

    dur = probe_duration(mp4_path) or float(entry.get("durationSec", 60))
    chapters = entry.get("chapters", [])
    print(f"  ▶ {filename} ({dur:.2f}s, {len(chapters)} chapters)...")
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        assembled_wav, placed, max_speed, max_delay = await prepare_chapters(chapters, dur, work)
        mux_wav(mp4_path, assembled_wav, work)

    mb = mp4_path.stat().st_size / 1048576
    entry["sizeMB"] = round(mb, 2)
    print(
        f"  ✓ {filename}: chapters={placed}/{len(chapters)}, overlaps=0, "
        f"max_speed={max_speed:.2f}x, max_delay={max_delay:.2f}s, size={mb:.2f} MB"
    )


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", default=str(Path(__file__).resolve().parents[3] / "docs" / "videos"))
    ap.add_argument("--only", default="")
    ap.add_argument("--force", action="store_true")
    args = ap.parse_args()

    videos_dir = Path(args.dir)
    manifest_path = videos_dir / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    only = [x.strip() for x in args.only.split(",") if x.strip()]

    for entry in manifest:
        if only and not any(entry["file"].startswith(k) or k in entry["file"] for k in only):
            continue
        await process_entry(entry, videos_dir, args.force)

    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    asyncio.run(main())
