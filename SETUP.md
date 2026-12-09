# Setting Up on a New PC

The Whisper models, the Python virtual environment and the caches are **not stored in git**: `.gitignore` excludes them because they're large and can be downloaded again. After cloning, you have to rebuild the environment and download the models yourself.

---

## Requirements

| Requirement | Notes |
|---|---|
| **Windows** + **Python 3.12** | The project was built with Python 3.12.10 |
| **Git** | For cloning the repo |
| **NVIDIA GPU + current driver** | `app.py` runs on CUDA by default. See [No NVIDIA GPU?](#no-nvidia-gpu) if the PC doesn't have one |
| **Disk space** | About 5 GB if you download every model |

---

## Step 1: Clone the repo

```powershell
git clone <your-repo-url> F:\whisper-setup
cd F:\whisper-setup
```

> ⚠️ **Clone to `F:\whisper-setup`.** That path is hardcoded in `app.py`, `download_model.py` and `test_transcribe.py`. If you clone somewhere else, see [Using a different folder](#using-a-different-folder).

---

## Step 2: Create the virtual environment

```powershell
python -m venv venv
venv\Scripts\activate
```

When the environment is active, your prompt starts with `(venv)`.

---

## Step 3: Install the dependencies

```powershell
pip install faster-whisper==1.2.1 flask nvidia-cublas-cu12 nvidia-cudnn-cu12 nvidia-cuda-nvrtc-cu12
```

| Package | Purpose |
|---|---|
| `faster-whisper` | The transcription engine (installs `ctranslate2` with it) |
| `flask` | The web server behind the UI |
| `nvidia-*-cu12` | The CUDA libraries the GPU needs (skip these if you're running on CPU) |

---

## Step 4: Download the models

Download only the models you plan to use:

```powershell
python download_model.py base
python download_model.py small
python download_model.py medium
python download_model.py large-v3
```

Run the script with no argument and it downloads `small`.

| Model | Approx. size | Speed | Accuracy |
|---|---|---|---|
| `base` | ~150 MB | ⚡⚡⚡⚡ | ★★ |
| `small` | ~500 MB | ⚡⚡⚡ | ★★★ |
| `medium` | ~1.5 GB | ⚡⚡ | ★★★★ (default in the UI) |
| `large-v3` | ~3 GB | ⚡ | ★★★★★ |

The models are saved to `models\`.

> 💡 **This step is optional.** If you skip it, `app.py` downloads a model the first time you select it in the UI. The first transcription with that model will just take longer.

---

## Step 5: Run the app

```powershell
python app.py
```

Then open **http://127.0.0.1:5500** in your browser.

---

## Shortcut: copy the models instead of downloading them

If the old PC is still available, you can skip Step 4 completely:

1. On the old PC, copy the `F:\whisper-setup\models\` folder (and `hf-cache\` if it isn't empty) to a USB drive or network share.
2. On the new PC, paste it into `F:\whisper-setup\models\`.

faster-whisper finds the models there and doesn't download anything.

> Don't copy the `venv\` folder. A virtual environment doesn't work reliably on another machine, so always create a new one (Step 2).

---

## Troubleshooting

### No NVIDIA GPU?

Open `app.py` and change the line that loads the model:

```python
# from
WhisperModel(model_size, device="cuda", compute_type="float16", download_root=MODELS_DIR)
# to
WhisperModel(model_size, device="cpu", compute_type="int8", download_root=MODELS_DIR)
```

You also don't need the `nvidia-*` packages from Step 3. Expect transcription to be much slower, so `small` or `base` are the practical choices on CPU.

### Using a different folder

If you cloned somewhere other than `F:\whisper-setup`, replace that path in these files:

- `app.py` (the `HF_HOME` and `HF_HUB_CACHE` lines)
- `download_model.py` (`HF_HOME`, `HF_HUB_CACHE` and `download_root`)
- `test_transcribe.py` (`HF_HOME`, `HF_HUB_CACHE` and `download_root`)

If you don't, the models download to a different folder than the one the app reads from.

### `Could not load library cudnn...` or other CUDA errors

- Make sure the `venv` is active and that the `nvidia-*` packages from Step 3 are installed.
- Update the NVIDIA GPU driver.
- If it still fails, switch to CPU mode (see above).

---

## Quick reference

```powershell
git clone <your-repo-url> F:\whisper-setup
cd F:\whisper-setup
python -m venv venv
venv\Scripts\activate
pip install faster-whisper==1.2.1 flask nvidia-cublas-cu12 nvidia-cudnn-cu12 nvidia-cuda-nvrtc-cu12
python download_model.py medium
python app.py
```
