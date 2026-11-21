import os
import sys

os.environ["HF_HOME"] = r"F:\whisper-setup\hf-cache"
os.environ["HF_HUB_CACHE"] = r"F:\whisper-setup\hf-cache"

from faster_whisper import WhisperModel

model_size = sys.argv[1] if len(sys.argv) > 1 else "small"
print(f"Downloading '{model_size}'...")
WhisperModel(model_size, device="cpu", download_root=r"F:\whisper-setup\models")
print("Done.")
