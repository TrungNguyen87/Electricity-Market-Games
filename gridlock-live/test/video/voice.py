"""The voice of the instruction video. Used by voice.mjs, not by hand.

It reads one job per line from the standard input, {"text": "...", "file": "....wav"}, writes that file and answers with a line "ok".
It works without the internet: Piper is a program on this computer, and the voice is a file. See README.md in this folder.
"""
import json
import sys
import warnings
import wave

warnings.filterwarnings("ignore")
try:
    from piper_tts import PiperVoice, SynthesisConfig  # noqa: E402
except ImportError:  # an older Piper
    from piper import PiperVoice, SynthesisConfig  # noqa: E402

voice = PiperVoice.load(sys.argv[1])
how = SynthesisConfig(length_scale=float(sys.argv[2]))
print("ready", flush=True)
for line in sys.stdin:
    job = json.loads(line)
    with wave.open(job["file"], "wb") as out:
        voice.synthesize_wav(job["text"], out, syn_config=how)
    print("ok", flush=True)
