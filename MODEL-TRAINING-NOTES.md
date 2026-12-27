# Better Accuracy: Models and Training Notes

Written 27 December 2026. Nothing described here has been downloaded, tested or trained yet.

## Summary

- `large-v3` is already the largest standard Whisper model. Better accuracy means trying a different model family, or training a model on our own audio.
- Best candidate to try for English: **Cohere Transcribe 2** (about 4 GB).
- Best candidate to train: **Whisper `medium`**. It did best on our own call recording, and a trained version can work in the current app.
- **Test before training.** Correct 20 to 30 minutes of transcripts, score the models on them, then decide.

## 1. Models already on this PC

### `F:\whisper-setup\models`

| Model | Size | Notes |
|---|---|---|
| `base` | 138 MB | |
| `small` | 461 MB | |
| `medium` | 1.46 GB | App default |
| `large-v3` | 2.94 GB | Invented text on a noisy part of our test call (see `CONTEXT.md`) |

### `F:\AudioDubModels`

| Purpose | Models |
|---|---|
| Speech to text | Whisper `large-v3` and `small` (same sizes as the copies above) |
| Separating vocals from music | 5 RoFormer models, 1 Bandit model |
| Translation, English to Indian languages | IndicTrans2 1B |
| Identifying speakers | pyannote community-1, WavLM, ECAPA |

- Cohere Transcribe 2, Qwen3-ASR, Parakeet and Canary were not found on F: (searched by name).
- Leave the duplicate Whisper copies alone. Each project probably expects its own.
- Vocal separation might help with noisy recordings, but it can also distort speech. Test on one file first.

### Hardware

RTX 5060 with 8 GB video memory, 32 GB RAM, about 1.4 TB free on F:.

## 2. Models we could download

| Model | Average English error rate (lower is better) | Notes |
|---|---|---|
| Cohere Transcribe 2 | ~4.97% | Apache 2.0, built-in word timestamps, 14 languages, **no Hindi** |
| Qwen3-ASR-1.7B | ~6.15% | More languages, timestamps need a second model |
| Whisper `large-v3` | ~8.24% | Already installed |

These are secondhand leaderboard figures, so they are approximate. We found no Indian-accented English results for Cohere, so only a test on our own audio will tell.

We skipped `large-v3-turbo` and `distil-large-v3.5` because they are mainly built for speed.

### Cohere download size

| Version | Size |
|---|---|
| Official, full quality (recommended) | 4.02 GB |
| Community 4-bit | 1.54 GB |
| Community GGUF | 1.2 to 4.1 GB each, only one needed |

Allow roughly 10 GB in total with PyTorch and other packages (an estimate). No Hugging Face account is needed.

### What to know before switching

- The app uses `faster-whisper`, which only runs Whisper-type models. Cohere needs a second engine in `app.py`.
- `download_model.py` cannot download Cohere.
- The live transcript, Stop button and vocabulary hints would need rework, or might not carry over.
- Test it in `F:\asr-test` with its own Python environment, so the working app is not affected.

## 3. Free improvements to try first

1. Set the language explicitly. Auto-detect once mistook our Indian-accented English for Telugu.
2. Fill in **Vocabulary hints** with names, companies and jargon.
3. Use the clearest original recording available.

## 4. Can we train a model?

Yes. This is called **fine-tuning**: training an existing model further on our own recordings. It helps most with a consistent accent, the same speakers, or specialist vocabulary.

### What this GPU can probably train

| Model | Feasible? |
|---|---|
| Whisper `small` | Yes, comfortably |
| Whisper `medium` | Yes, with LoRA |
| Whisper `large-v3` | Tight, needs LoRA and 8-bit loading |
| Cohere Transcribe 2 | Unknown, training support not checked |

### Training methods

| Method | What it does | For us |
|---|---|---|
| **LoRA** | Trains a small add-on and leaves the original model frozen | **Recommended** for `medium` |
| **LoRA + 8-bit** | Same, with the model compressed to save memory | Only if we try `large-v3` |
| **Full fine-tuning** | Updates the whole model. Uses much more memory | Realistic only for `small` |

### How much audio

| Corrected audio | What to expect (rough guide) |
|---|---|
| 20 to 30 minutes | Enough to test models, not to train |
| 1 to 2 hours | Enough for an experiment |
| 5 to 20+ hours | Better chance of real improvement |

### Risks

- Too little data or poor transcripts can make the model **worse**.
- Training on uncorrected Whisper output teaches it the same mistakes.
- It may improve on our type of audio but get worse on other audio.
- Improvement is not guaranteed. The current models stay untouched, so we can always go back.

## 5. The plan

### Stage A: Test first

1. **You:** put 20 to 30 minutes of typical recordings, from several files, in one folder.
2. **Claude:** make draft transcripts and split the audio into short clips.
3. **You:** listen and correct the drafts.
4. **Claude:** score `medium`, `large-v3` and Cohere by word error rate (WER), the percentage of words wrong.
5. **Decide:** if one model is good enough, use it and stop here.

### Stage B: Train, only if needed

1. **You:** provide and correct more audio, 1 to 2 hours at minimum.
2. **Claude:** keep the Stage A recordings out of training, so the final test is fair.
3. **Claude:** create a separate training environment and download the trainable `openai/whisper-medium`. The installed `faster-whisper` copies are for running only.
4. **Claude:** do a short trial run to check memory use and estimate the full training time.
5. **Claude:** run the LoRA training, checking progress on a small validation set.
6. **Claude:** merge the add-on into the model and convert it to CTranslate2 format for `faster-whisper`.
7. **Claude:** compare the old and new models on the held-out recordings.
8. **Claude:** add it to the app as an extra choice, only if it scores better.

## 6. Who does what

| Step | Who |
|---|---|
| Choose recordings you have permission to use | **You** |
| Draft transcripts and split audio into clips | Claude |
| **Listen and correct the drafts** | **You** |
| Install tools and download models | Claude |
| Run training and fix errors | Claude, using your GPU |
| Compare models | Claude |
| Convert the model and add it to the app | Claude |

Claude cannot listen to the audio and confirm what was really said, so the correction step has to be done by a person.

Correcting 1 hour of audio could take roughly 3 to 6 hours. During training, the PC must stay on and the GPU will be busy.

### How Claude can make this easier

- Build a simple **correction page** that plays each clip beside its text, with save and skip buttons.
- Start from draft transcripts, so you fix mistakes instead of typing everything.
- Mark low-confidence clips so you can check those most carefully.
- Collect repeated names and jargon into a list for Vocabulary hints.
- Write scripts for preparing data, training, scoring and converting, so the process can be repeated.

## 7. Correction rules

- Write exactly what was said. Do not improve the grammar.
- Spell names and jargon the same way every time.
- Choose one style for numbers and keep to it.
- Skip clips you cannot understand. Do not guess.
- Keep recordings and transcripts out of git, since they may contain private conversations.

## 8. To start

- [ ] Which language or languages are spoken?
- [ ] Roughly how many hours of recordings are available?
- [ ] Which folder holds the 20 to 30 minutes of sample recordings?
- [ ] Download Cohere Transcribe 2 for the comparison? (yes or no)

Then tell Claude: **"Read MODEL-TRAINING-NOTES.md and start Stage A. My recordings are in `<folder>`."**

## Sources

- [Cohere Transcribe 2 model page](https://huggingface.co/CohereLabs/cohere-transcribe-2.0)
- [Cohere Transcribe documentation](https://docs.cohere.com/docs/transcribe)
- [Cohere community 4-bit version](https://huggingface.co/bboborjan/cohere-transcribe-2.0-bnb-nf4)
- [Cohere community GGUF versions](https://huggingface.co/cstr/cohere-transcribe-2.0-GGUF)
- [Qwen3-ASR-1.7B model page](https://huggingface.co/Qwen/Qwen3-ASR-1.7B)
- [Open ASR Leaderboard scores](https://www.benchmarkalmanac.com/benchmarks/open-asr-leaderboard/)
