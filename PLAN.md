# Whisper Local — Improvement Plan

A local, GPU-accelerated speech-to-text app built on `faster-whisper` + Flask.
Current state: file upload, live streaming transcript, segment/plain-text views,
stop mid-transcription, copy-to-clipboard, `.txt`/`.srt` export, 4 model sizes cached
locally (base/small/medium/large-v3).

This doc lists everything we could still add, grouped by goal, with priority and
rough effort. Nothing here is built yet unless marked `[done]`.

---

## 1. Accuracy improvements

| # | Feature | Why | Effort |
|---|---|---|---|
| 1.1 | **VAD filtering** (`vad_filter=True`) `[done]` | Strips silence/noise before transcribing; reduces hallucinated text on quiet or empty segments (we saw this bite us — Telugu gibberish, invented Korean text on `large-v3`) | Low |
| 1.2 | **Initial prompt / vocabulary hints** (`initial_prompt=`) `[done]` | Feed it known jargon ("Sunstock, DC, KCP, BOM, GST, KTP...") so domain terms transcribe correctly instead of phonetically mangled | Low |
| 1.3 | **Word-level timestamps** (`word_timestamps=True`) | Enables click-to-seek on individual words, more precise editing/sync | Low |
| 1.4 | **Auto language-detection safety net** | Force English for known accented-English use case (already done via UI); but detect + warn if confidence is low so user can re-run with explicit language | Low |
| 1.5 | **Confidence/uncertainty highlighting** | faster-whisper exposes per-segment `avg_logprob` / `no_speech_prob`; visually flag low-confidence lines (e.g. underline in orange) so the user knows what to double check | Medium |
| 1.6 | **Speaker diarization** (`pyannote.audio` or `whisperx`) | Multi-person call/meeting recordings — label "Speaker 1 / Speaker 2" instead of one wall of text | Medium-High |
| 1.7 | **Custom vocabulary / fine-tuning** | For recurring jargon that still gets mangled after prompting, consider a small fine-tune or a post-processing find/replace dictionary (e.g. "bomb" → "BOM") | Medium |
| 1.8 | **Noise reduction pre-pass** (e.g. `noisereduce`, ffmpeg filters) | Cleans up noisy phone/recorder audio before Whisper sees it | Medium |
| 1.9 | **Automatic model fallback** | If `avg_logprob` is very low on `base`/`small`, auto-retry that segment with a bigger model | Medium |

## 2. Robustness / reliability

| # | Feature | Why | Effort |
|---|---|---|---|
| 2.1 | **Job queue (one-at-a-time GPU use)** | Prevent two transcriptions fighting over the same GPU/VRAM if two tabs are opened | Medium |
| 2.2 | **Progress % + ETA** | Compute `elapsed_audio_processed / total_duration` instead of just streaming segments blindly, so long files show real progress | Low-Medium |
| 2.3 | **Resumable/retryable jobs** | If the server crashes or the model OOMs mid-file, resume from last completed segment instead of restarting | Medium |
| 2.4 | **Input validation & limits** | Reject huge files gracefully (e.g. >2hr audio) with a clear message instead of an opaque crash; show max file size | Low |
| 2.5 | **Proper error surfacing** | Current errors show raw Python exception text in the UI — map common ones (CUDA OOM, missing DLL, bad file) to friendly messages | Low |
| 2.6 | **Health check on GPU** | On page load, ping `/health` to confirm CUDA is actually available before letting the user hit Transcribe (avoids silent CPU fallback or crash) | Low |
| 2.7 | **Logging to file with rotation** | Persist server logs properly instead of relying on the terminal window; helps debug "it got stuck" reports | Low |
| 2.8 | **Production WSGI server** | Swap Flask's dev server for `waitress` (Windows-friendly) before relying on this daily | Low |
| 2.9 | **Auto-cleanup of old uploads/outputs** | `uploads/` and `outputs/` currently grow forever; add a retention policy (e.g. delete after 7 days or N GB) | Low |

## 3. Professional UI/UX

| # | Feature | Why | Effort |
|---|---|---|---|
| 3.1 | **Audio/video player synced to transcript** `[done]` | Embed native `<audio>`/`<video>`; clicking a segment seeks playback to that timestamp, and playback highlights the active segment — the single biggest "feels like a real product" upgrade | Medium |
| 3.2 | **Editable transcript** | Click into any line and correct Whisper's mistakes inline; re-export corrected `.txt`/`.srt`/`.docx` | Medium |
| 3.3 | **Job history / library** | Store past jobs (file name, date, model used, duration) in SQLite; list them on a "History" page so nothing is lost after closing the tab | Medium |
| 3.4 | **Drag-and-drop multi-file batch queue** | Queue several files, process sequentially, download all when done | Medium |
| 3.5 | **Export formats: `.docx`, `.vtt`, `.pdf`** | `.txt`/`.srt` exist; add Word doc and WebVTT (for web video players) and a clean PDF transcript | Low-Medium |
| 3.6 | **Search within transcript** | Ctrl+F style search box that jumps between matches and highlights them | Low |
| 3.7 | **Dark/light theme toggle** | Currently dark-only; add a light mode toggle with the same design language | Low |
| 3.8 | **Keyboard shortcuts** | Space to play/pause, Esc to stop transcription, Ctrl+Enter to start | Low |
| 3.9 | **Toast notifications** | Replace the plain status line with proper toast/snackbar feedback for copy/download/errors | Low |
| 3.10 | **Settings panel** | Let user set beam size, temperature, VAD sensitivity, default model/language without editing code | Medium |
| 3.11 | **Responsive/mobile layout** | Current layout is desktop-first; make it usable from a phone on the same LAN | Low-Medium |
| 3.12 | **App icon / favicon + PWA install** | Small polish so it feels like a real installed app, not just a localhost tab | Low |

## 4. Nice-to-have / stretch

| # | Feature | Why | Effort |
|---|---|---|---|
| 4.1 | **Translation mode** | Whisper can translate non-English speech directly to English text (`task="translate"`) | Low |
| 4.2 | **Summarization pass** | Pipe the finished transcript through a local LLM (or API) to produce a short meeting summary / action items | Medium |
| 4.3 | **Record directly in-browser** | Mic capture via `MediaRecorder` API, transcribe without needing a pre-saved file | Medium |
| 4.4 | **Network access (LAN) mode** | Bind to `0.0.0.0` with basic auth so other devices on your home/office network can use it too | Low |
| 4.5 | **Auto-start on boot** | Register as a Windows service / scheduled task so it's always running at `localhost:5500` | Low |
| 4.6 | **Usage stats dashboard** | Total minutes transcribed, most-used model, avg processing speed — purely cosmetic but nice | Low |

---

## Suggested priority order (next steps)

1. ~~**1.1 VAD filtering** + **1.2 Initial prompt**~~ — done.
2. ~~**3.1 Audio player synced to transcript**~~ — done.
3. **2.5 Friendly error messages** + **2.6 GPU health check** — prevents confusing moments like the DLL/path bugs we already debugged.
4. **3.2 Editable transcript** + **3.5 More export formats** — turns this from "a demo" into "a tool I use daily."
5. **3.3 Job history** — stops losing work, low effort relative to value.
6. **2.9 Auto-cleanup of old uploads/outputs** — `uploads\` now persists files for the player (see CONTEXT.md gotcha #7), so this has become more relevant than before.
7. Everything else (diarization, batch queue, translation, LAN mode) as needed.
