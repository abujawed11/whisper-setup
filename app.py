import glob
import json
import os
import sys
import uuid

os.environ["HF_HOME"] = r"F:\whisper-setup\hf-cache"
os.environ["HF_HUB_CACHE"] = r"F:\whisper-setup\hf-cache"

venv_site_packages = os.path.join(os.path.dirname(sys.executable), "..", "Lib", "site-packages")
for bin_dir in glob.glob(os.path.join(venv_site_packages, "nvidia", "*", "bin")):
    os.add_dll_directory(os.path.abspath(bin_dir))
    os.environ["PATH"] = os.path.abspath(bin_dir) + os.pathsep + os.environ["PATH"]

from flask import Flask, Response, render_template, request, send_file
from faster_whisper import WhisperModel

APP_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOAD_DIR = os.path.join(APP_DIR, "uploads")
OUTPUT_DIR = os.path.join(APP_DIR, "outputs")
MODELS_DIR = os.path.join(APP_DIR, "models")
os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(OUTPUT_DIR, exist_ok=True)

app = Flask(__name__)
_loaded_models = {}
_stop_flags = {}


def get_model(model_size):
    if model_size not in _loaded_models:
        _loaded_models[model_size] = WhisperModel(
            model_size, device="cuda", compute_type="float16", download_root=MODELS_DIR
        )
    return _loaded_models[model_size]


def srt_timestamp(t):
    h = int(t // 3600)
    m = int((t % 3600) // 60)
    s = int(t % 60)
    ms = int((t - int(t)) * 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/transcribe", methods=["POST"])
def transcribe():
    file = request.files["file"]
    model_size = request.form.get("model", "medium")
    language = request.form.get("language", "en").strip() or None
    initial_prompt = request.form.get("initial_prompt", "").strip() or None

    job_id = uuid.uuid4().hex[:12]
    ext = os.path.splitext(file.filename)[1] or ".bin"
    src_path = os.path.join(UPLOAD_DIR, job_id + ext)
    file.save(src_path)
    _stop_flags[job_id] = False

    def generate():
        stopped = False
        try:
            yield sse("job", {"job_id": job_id})
            yield sse("status", {"message": f"Loading model '{model_size}'..."})
            model = get_model(model_size)

            yield sse("status", {"message": "Transcribing..."})
            kwargs = {"beam_size": 5, "vad_filter": True}
            if language:
                kwargs["language"] = language
            if initial_prompt:
                kwargs["initial_prompt"] = initial_prompt
            segments, info = model.transcribe(src_path, **kwargs)

            txt_path = os.path.join(OUTPUT_DIR, job_id + ".txt")
            srt_path = os.path.join(OUTPUT_DIR, job_id + ".srt")

            yield sse("meta", {"language": info.language, "probability": round(info.language_probability, 3)})

            with open(txt_path, "w", encoding="utf-8") as txt_f, open(srt_path, "w", encoding="utf-8") as srt_f:
                for i, seg in enumerate(segments, start=1):
                    if _stop_flags.get(job_id):
                        stopped = True
                        break
                    text = seg.text.strip()
                    txt_f.write(text + "\n")
                    srt_f.write(f"{i}\n{srt_timestamp(seg.start)} --> {srt_timestamp(seg.end)}\n{text}\n\n")
                    yield sse("segment", {"start": seg.start, "end": seg.end, "text": text})

            yield sse("done", {"job_id": job_id, "stopped": stopped})
        except Exception as e:
            yield sse("error", {"message": str(e)})
        finally:
            _stop_flags.pop(job_id, None)
            # src_path is kept (not deleted) so /media/<job_id> can serve it
            # for the transcript-synced player; see PLAN.md 2.9 for cleanup.

    return Response(
        generate(),
        mimetype="text/event-stream",
        headers={"X-Accel-Buffering": "no", "Cache-Control": "no-cache"},
    )


def sse(event, data):
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


@app.route("/stop/<job_id>", methods=["POST"])
def stop(job_id):
    if job_id in _stop_flags:
        _stop_flags[job_id] = True
        return {"ok": True}
    return {"ok": False}, 404


@app.route("/download/<job_id>/<kind>")
def download(job_id, kind):
    ext = ".txt" if kind == "txt" else ".srt"
    path = os.path.join(OUTPUT_DIR, job_id + ext)
    return send_file(path, as_attachment=True, download_name=f"transcript{ext}")


@app.route("/media/<job_id>")
def media(job_id):
    matches = glob.glob(os.path.join(UPLOAD_DIR, job_id + ".*"))
    if not matches:
        return "", 404
    return send_file(matches[0], conditional=True)


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5500, debug=False, threaded=True)
