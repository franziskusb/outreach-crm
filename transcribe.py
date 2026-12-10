#!/usr/bin/env python3
"""Transcribe one stereo call recording (left = me, right = lead) with local Whisper into <file>.md."""
import json, subprocess, sys, tempfile
from pathlib import Path

import mlx_whisper

MODEL = "mlx-community/whisper-large-v3-turbo"
src = Path(sys.argv[1])
meta = json.loads(src.with_suffix(".json").read_text()) if src.with_suffix(".json").exists() else {}
segments = []
with tempfile.TemporaryDirectory() as tmp:
    speakers = meta.get("speakers") or ["Ich", "Lead"]
    channels = [(speakers[0], "c0")] if len(speakers) == 1 else [(speakers[0], "c0"), (speakers[1], "c1")]
    for speaker, ch in channels:
        wav = Path(tmp) / f"{ch}.wav"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(src), "-af", f"pan=mono|c0={ch}",
                        "-ar", "16000", str(wav)], check=True)
        for s in mlx_whisper.transcribe(str(wav), path_or_hf_repo=MODEL, language="de")["segments"]:
            if s["text"].strip():
                segments.append((s["start"], speaker, s["text"].strip()))
segments.sort()
lines = [f"# {meta.get('name', src.stem)}", ""]
lines += [f"[{int(t // 60)}:{int(t % 60):02d}] **{who}:** {text}" for t, who, text in segments]
src.with_suffix(".md").write_text("\n".join(lines) + "\n")
