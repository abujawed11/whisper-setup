import os
import sys

os.environ["HF_HOME"] = r"F:\whisper-setup\hf-cache"
os.environ["HF_HUB_CACHE"] = r"F:\whisper-setup\hf-cache"

# Ensure the CUDA DLLs shipped inside the nvidia-* pip packages are discoverable on Windows.
import glob
venv_site_packages = os.path.join(os.path.dirname(sys.executable), "..", "Lib", "site-packages")
for bin_dir in glob.glob(os.path.join(venv_site_packages, "nvidia", "*", "bin")):
    os.add_dll_directory(os.path.abspath(bin_dir))
    os.environ["PATH"] = os.path.abspath(bin_dir) + os.pathsep + os.environ["PATH"]

from faster_whisper import WhisperModel

model_size = "large-v3"
device = "cuda"
compute_type = "float16"

print(f"Loading model '{model_size}' on {device} ({compute_type})...")
model = WhisperModel(model_size, device=device, compute_type=compute_type,
                      download_root=r"F:\whisper-setup\models")

audio_path = sys.argv[1] if len(sys.argv) > 1 else None
if not audio_path:
    print("No audio file given. Usage: python test_transcribe.py <audio_file>")
    sys.exit(0)

segments, info = model.transcribe(audio_path, beam_size=5, language="en")
print(f"Detected language: {info.language} (probability {info.language_probability:.2f})")

base, _ = os.path.splitext(audio_path)
txt_path = base + ".txt"
srt_path = base + ".srt"


def srt_timestamp(t):
    h = int(t // 3600)
    m = int((t % 3600) // 60)
    s = int(t % 60)
    ms = int((t - int(t)) * 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


with open(txt_path, "w", encoding="utf-8") as txt_f, open(srt_path, "w", encoding="utf-8") as srt_f:
    for i, seg in enumerate(segments, start=1):
        line = f"[{seg.start:.2f}s -> {seg.end:.2f}s] {seg.text}"
        print(line)
        txt_f.write(seg.text.strip() + "\n")
        srt_f.write(f"{i}\n{srt_timestamp(seg.start)} --> {srt_timestamp(seg.end)}\n{seg.text.strip()}\n\n")

print(f"\nSaved transcript to: {txt_path}")
print(f"Saved subtitles to: {srt_path}")
