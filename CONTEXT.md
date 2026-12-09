# Project Context — Whisper Local

Read this fully before making changes. It captures what exists, why it's built this
way, and bugs already hit (and fixed) so they aren't reintroduced.

## What this is

A local, GPU-accelerated speech-to-text web app for personal use on this one
Windows machine. Wraps `faster-whisper` (CTranslate2-based Whisper inference) with
a Flask backend and a plain HTML/CSS/JS frontend (no React/build step — decided
deliberately, see "Design decisions" below).

No authentication, no multi-user concerns, no cloud deployment — single user,
single machine, runs on `localhost:5500`.

## Machine / environment

- Windows 11 Pro, AMD Ryzen 5 5600X, 32GB RAM
- NVIDIA GeForce RTX 5060, 8GB VRAM, CUDA driver confirmed working
- Python 3.12.10 at `C:\Users\Najam jawed\AppData\Local\Programs\Python\Python312`
- Everything for this project lives on **F: drive** (`F:\whisper-setup`) — C: drive
  has very little free space, so venv/models/caches were deliberately placed here
  instead of default user-profile locations.

## Folder structure

```
F:\whisper-setup\
  venv\                 - Python virtual environment (gitignored)
  app.py                - Flask backend, main entry point
  test_transcribe.py    - standalone CLI script (no UI) for quick CLI transcriptions
  download_model.py     - helper to pre-download a model by name without running inference
  templates/index.html  - the single page UI
  static/style.css      - dark theme styling
  static/app.js         - all frontend JS (vanilla, no framework)
  models\               - downloaded faster-whisper model weights (gitignored, ~3-4GB each for large)
  hf-cache\             - huggingface_hub cache (gitignored)
  pip-cache\            - pip download cache (gitignored)
  uploads\              - uploaded source files; kept (not auto-deleted) after each job so
                          `/media/<job_id>` can serve them for the synced player — see
                          "Known gotchas" #7 and PLAN.md 2.9 for the retention follow-up (gitignored)
  outputs\              - saved .txt/.srt transcripts per job_id (gitignored)
  PLAN.md               - full backlog of future features/improvements, prioritized
  CONTEXT.md            - this file
  .gitignore
```

Git repo is initialized at `F:\whisper-setup` already.

## How to run it

```powershell
cd F:\whisper-setup
.\venv\Scripts\python.exe app.py
```

Then open `http://127.0.0.1:5500` in a browser. Leave the terminal open to see logs.

CLI-only alternative (no UI, prints + saves .txt/.srt next to the source file):
```powershell
F:\whisper-setup\venv\Scripts\python.exe F:\whisper-setup\test_transcribe.py "path\to\file.mp4"
```

To download a model ahead of time without transcribing anything:
```powershell
F:\whisper-setup\venv\Scripts\python.exe F:\whisper-setup\download_model.py <model_size>
```

## Models available locally (already downloaded, do not need re-downloading)

`base`, `small`, `medium`, `large-v3` — all cached under `models\`. `medium` is the
default and the recommended one in testing (see below).

## Current features (already implemented)

- Drag-and-drop or browse file upload (audio or video — PyAV extracts the audio
  track directly from video containers, no separate ffmpeg extraction step needed)
- Model picker (base/small/medium/large-v3) and language picker, custom-styled
  dropdowns (NOT native `<select>` — see gotcha below for why)
- Live streaming transcript via Server-Sent Events (SSE) — segments appear as
  Whisper produces them, not all at once at the end
- Two transcript views: "Segments" (timestamped) and "Plain text" (continuous
  paragraph), toggleable
- Stop button — halts transcription mid-file after the current chunk finishes
  decoding; partial transcript is still saved and downloadable
- Copy buttons: "Copy all" (whole transcript) and a per-segment copy icon that
  appears on hover
- Download buttons for `.txt` and `.srt` (subtitle format with timestamps)
- GPU/CUDA badge in the header (currently just decorative, not a live health check)
- VAD filtering (`vad_filter=True`) always on — strips silence/noise before
  transcribing, reducing hallucinated text on quiet/empty segments
- Optional "Vocabulary hints" text field in the UI, sent as `initial_prompt` to
  `model.transcribe()` — lets the user feed domain jargon (e.g. "Sunstock, DC,
  KCP, BOM, GST, KTP") per-job so it transcribes correctly instead of being
  phonetically mangled. Empty by default (user types their own list); not
  hardcoded since jargon varies by recording.
- Audio/video player embedded above the transcript (`<video>` element, plays
  audio-only files fine too — it just shows the controls bar with no visual
  track). Served from `/media/<job_id>` via `send_file(..., conditional=True)`
  for seek/range support. Clicking any segment seeks playback to that
  segment's start and plays; the currently-playing segment is highlighted
  (`.seg-active`) and auto-scrolled into view via the player's `timeupdate`
  event.

## Design decisions (and why)

- **Vanilla HTML/CSS/JS, not React**: single page, simple linear state flow
  (upload → stream → display), no routing, no component reuse needed. Revisit this
  only if the UI grows real complexity (job history with multiple views, inline
  editing with undo/redo, batch queue management) — see PLAN.md section 3.
- **Flask dev server, not production WSGI**: fine for single-user localhost use.
  PLAN.md 2.8 flags switching to `waitress` if this needs to be more reliable.
- **`medium` is the default/recommended model**, not `large-v3`: tested against a
  real ~5.6 min Indian-accented-English business call recording. `large-v3`
  actually hallucinated fluent-sounding nonsense (including stray Korean
  characters) on a noisy/ambiguous ~4 second patch that `medium` handled by just
  transcribing it imperfectly instead of inventing content. Bigger isn't strictly
  better — only use `large-v3` if `medium` struggles on a specific file.
- **`language` defaults to English ("en"), not auto-detect**: auto-detection
  misfired on Indian-accented English, detecting it as Telugu (73% confidence)
  on one test, which caused the model to both hallucinate Telugu script for an
  early segment AND skip ~180 seconds of audio entirely. Forcing `language="en"`
  fixed both problems completely (100% language confidence, zero skipped audio).
  If transcribing genuinely non-English audio, pick the right language explicitly
  rather than relying on auto-detect.

## Known gotchas already hit and fixed (do not reintroduce)

1. **CUDA DLL path**: `nvidia-cublas-cu12` / `nvidia-cudnn-cu12` pip packages put
   their DLLs under `venv\Lib\site-packages\nvidia\*\bin`, which is NOT on the
   default DLL search path on Windows. Both `app.py` and `test_transcribe.py`
   manually glob those `bin` dirs and call `os.add_dll_directory()` on them
   before importing `faster_whisper`. Get this path wrong (e.g. forgetting the
   `..` to go from `venv\Scripts` up to `venv\Lib\...`) and you get
   `RuntimeError: Library cublas64_12.dll is not found or cannot be loaded`
   with a confusing, late failure.
2. **PyAV version**: the latest `av` package (19.x) is NOT compatible with the
   installed `faster-whisper` version's `decode_audio()` call (it passes a
   `metadata_errors` kwarg that newer PyAV removed), causing
   `TypeError: open() got an unexpected keyword argument 'metadata_errors'`.
   Pinned to `av==13.1.0`, which works. Don't blindly upgrade `av`.
3. **`direct_passthrough=True` on a Flask streaming Response**: forces the
   generator to yield raw `bytes`, not `str`. Our SSE generator yields `str`
   (via an `sse()` helper using f-strings), so this raised
   `AssertionError: applications must write bytes`. Removed `direct_passthrough`;
   the `X-Accel-Buffering`/`Cache-Control` headers alone are enough to avoid
   buffering issues without it.
4. **Native `<select>` dropdowns looked broken / "went outside" the panel**:
   browsers render native select popups with OS-default styling (white
   background) and auto-size the popup to the widest option text, which
   visually breaks out of a dark custom-themed panel. Replaced both dropdowns
   (model, language) with custom `div`-based dropdown components
   (`.dropdown`/`.dropdown-trigger`/`.dropdown-menu`/`.dropdown-option` in
   `style.css`, wired up generically via `initDropdown()` in `app.js`).
5. **`<button>` with `.btn-ghost` class had invisible text**: `.btn-ghost` was
   originally only used on `<a>` tags (download links), which have no default
   browser background. When a `<button>` (the "Copy all" button) reused the same
   class, it picked up the browser's default white button background with
   light-gray text on top — nearly invisible. Fixed by adding explicit
   `background: transparent` (and `cursor: pointer`, `font-family: inherit`) to
   `.btn-ghost` so it works correctly on both element types.
6. **"Stuck on Uploading..." was actually a silent model-load error**, not a
   real hang — caused by gotcha #1 (wrong DLL path in `app.py` specifically;
   `test_transcribe.py`'s path was correct from the start, the bug was only
   copy-pasted incorrectly into `app.py`). If transcription seems stuck, check
   the terminal running `app.py` for a traceback before assuming it's just slow
   model loading.
7. **`uploads\` no longer auto-deletes source files after a job finishes** —
   intentional, since the embedded player (`/media/<job_id>`) needs the
   original file to exist after transcription completes, not just during it.
   This means `uploads\` now grows unbounded like `outputs\` already does;
   there is no retention/cleanup yet (tracked as PLAN.md 2.9). Don't
   "fix" this by re-adding the delete in `app.py`'s `finally` block — that
   would silently break the player.

## Where to go next

See `PLAN.md` for the full prioritized backlog. As of this writing, the agreed
next steps in order are:

1. ~~VAD filtering + initial_prompt~~ — done (see "Current features" above).
2. ~~Audio/video player synced to the transcript~~ — done (see "Current
   features" above and gotcha #7 about the `uploads\` retention tradeoff).
3. Friendlier error messages (map common exceptions — CUDA OOM, missing DLL,
   bad file format — to clear user-facing text) + a `/health` endpoint that
   checks CUDA is actually available before the UI allows transcribing.
4. Editable transcript (click to fix text inline, re-export corrected files).
5. Job history (SQLite-backed list of past transcriptions).
6. Auto-cleanup of old uploads/outputs (now more relevant since `uploads\`
   persists files for the player).

Don't jump straight to diarization, batch queues, or translation mode — those
are lower priority per PLAN.md section 4 unless explicitly asked for.
