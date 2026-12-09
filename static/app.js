const dropzone = document.getElementById("dropzone");
const fileInput = document.getElementById("fileInput");
const fileNameEl = document.getElementById("fileName");
const transcribeBtn = document.getElementById("transcribeBtn");
const statusLine = document.getElementById("statusLine");
const transcript = document.getElementById("transcript");
const downloadActions = document.getElementById("downloadActions");
const dlTxt = document.getElementById("dlTxt");
const dlSrt = document.getElementById("dlSrt");
const plainTextEl = document.getElementById("plainText");
const viewToggle = document.getElementById("viewToggle");
const stopBtn = document.getElementById("stopBtn");
const copyAllBtn = document.getElementById("copyAllBtn");
const mediaPlayer = document.getElementById("mediaPlayer");

let selectedFile = null;
let plainTextParts = [];
let currentJobId = null;
let isStopping = false;

stopBtn.addEventListener("click", async () => {
  if (!currentJobId || isStopping) return;
  isStopping = true;
  stopBtn.disabled = true;
  setStatus("Stopping...", "active");
  try {
    await fetch(`/stop/${currentJobId}`, { method: "POST" });
  } catch (e) {
    // ignore, stream will just end on its own
  }
});

copyAllBtn.addEventListener("click", async () => {
  const text = plainTextParts.join(" ");
  if (!text) return;
  await navigator.clipboard.writeText(text);
  const original = copyAllBtn.textContent;
  copyAllBtn.textContent = "Copied!";
  setTimeout(() => { copyAllBtn.textContent = original; }, 1200);
});

viewToggle.addEventListener("click", (e) => {
  const btn = e.target.closest(".view-btn");
  if (!btn) return;
  viewToggle.querySelectorAll(".view-btn").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  const view = btn.dataset.view;
  if (view === "plain") {
    transcript.hidden = true;
    plainTextEl.hidden = false;
  } else {
    transcript.hidden = false;
    plainTextEl.hidden = true;
  }
});

function initDropdown(el) {
  const trigger = el.querySelector(".dropdown-trigger");
  const label = el.querySelector(".dropdown-trigger-label");
  const options = el.querySelectorAll(".dropdown-option");

  trigger.addEventListener("click", (e) => {
    e.stopPropagation();
    document.querySelectorAll(".dropdown.open").forEach(d => {
      if (d !== el) d.classList.remove("open");
    });
    el.classList.toggle("open");
  });

  options.forEach(opt => {
    opt.addEventListener("click", () => {
      options.forEach(o => o.classList.remove("selected"));
      opt.classList.add("selected");
      label.textContent = opt.textContent;
      el.dataset.value = opt.dataset.value;
      el.classList.remove("open");
    });
  });
}

document.querySelectorAll(".dropdown").forEach(initDropdown);
document.addEventListener("click", () => {
  document.querySelectorAll(".dropdown.open").forEach(d => d.classList.remove("open"));
});

dropzone.addEventListener("click", () => fileInput.click());
["dragenter", "dragover"].forEach(evt =>
  dropzone.addEventListener(evt, e => { e.preventDefault(); dropzone.classList.add("dragover"); })
);
["dragleave", "drop"].forEach(evt =>
  dropzone.addEventListener(evt, e => { e.preventDefault(); dropzone.classList.remove("dragover"); })
);
dropzone.addEventListener("drop", e => {
  if (e.dataTransfer.files.length) setFile(e.dataTransfer.files[0]);
});
fileInput.addEventListener("change", () => {
  if (fileInput.files.length) setFile(fileInput.files[0]);
});

function setFile(file) {
  selectedFile = file;
  fileNameEl.textContent = file.name;
  transcribeBtn.disabled = false;
}

function setStatus(text, mode) {
  statusLine.textContent = text || "";
  statusLine.className = "status-line" + (mode ? " " + mode : "");
}

function formatTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

transcribeBtn.addEventListener("click", async () => {
  if (!selectedFile) return;

  transcribeBtn.disabled = true;
  transcribeBtn.hidden = true;
  stopBtn.hidden = false;
  stopBtn.disabled = false;
  isStopping = false;
  currentJobId = null;
  downloadActions.hidden = true;
  mediaPlayer.hidden = true;
  mediaPlayer.pause();
  mediaPlayer.removeAttribute("src");
  transcript.innerHTML = "";
  plainTextEl.textContent = "";
  plainTextParts = [];
  setStatus("Uploading...", "active");

  const form = new FormData();
  form.append("file", selectedFile);
  form.append("model", document.getElementById("modelDropdown").dataset.value);
  form.append("language", document.getElementById("langDropdown").dataset.value);
  form.append("initial_prompt", document.getElementById("initialPrompt").value);

  const resp = await fetch("/transcribe", { method: "POST", body: form });
  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const events = buffer.split("\n\n");
    buffer = events.pop();

    for (const block of events) {
      if (!block.trim()) continue;
      const lines = block.split("\n");
      const eventLine = lines.find(l => l.startsWith("event:"));
      const dataLine = lines.find(l => l.startsWith("data:"));
      if (!eventLine || !dataLine) continue;
      const eventName = eventLine.replace("event:", "").trim();
      const data = JSON.parse(dataLine.replace("data:", "").trim());
      handleEvent(eventName, data);
    }
  }

  transcribeBtn.disabled = false;
  transcribeBtn.hidden = false;
  stopBtn.hidden = true;
});

function handleEvent(name, data) {
  if (name === "job") {
    currentJobId = data.job_id;
    mediaPlayer.src = `/media/${data.job_id}`;
    mediaPlayer.hidden = false;
  } else if (name === "status") {
    setStatus(data.message, "active");
  } else if (name === "meta") {
    setStatus(`Language: ${data.language} (${Math.round(data.probability * 100)}%) — transcribing...`, "active");
  } else if (name === "segment") {
    const row = document.createElement("div");
    row.className = "seg";
    row.dataset.start = data.start;
    row.dataset.end = data.end;
    row.addEventListener("click", (e) => {
      if (e.target.closest(".seg-copy")) return;
      mediaPlayer.currentTime = data.start;
      mediaPlayer.play();
    });

    const timeEl = document.createElement("div");
    timeEl.className = "seg-time";
    timeEl.textContent = formatTime(data.start);

    const textEl = document.createElement("div");
    textEl.className = "seg-text";
    textEl.textContent = data.text;

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "seg-copy";
    copyBtn.title = "Copy this line";
    copyBtn.textContent = "⧉";
    copyBtn.addEventListener("click", async () => {
      await navigator.clipboard.writeText(data.text);
      copyBtn.classList.add("copied");
      copyBtn.textContent = "✓";
      setTimeout(() => {
        copyBtn.classList.remove("copied");
        copyBtn.textContent = "⧉";
      }, 1000);
    });

    row.appendChild(timeEl);
    row.appendChild(textEl);
    row.appendChild(copyBtn);
    transcript.appendChild(row);
    transcript.scrollTop = transcript.scrollHeight;

    plainTextParts.push(data.text);
    plainTextEl.textContent = plainTextParts.join(" ");
    plainTextEl.scrollTop = plainTextEl.scrollHeight;
  } else if (name === "done") {
    currentJobId = data.job_id;
    setStatus(data.stopped ? "Stopped — partial transcript saved." : "Done.", "");
    dlTxt.href = `/download/${currentJobId}/txt`;
    dlSrt.href = `/download/${currentJobId}/srt`;
    downloadActions.hidden = false;
  } else if (name === "error") {
    setStatus("Error: " + data.message, "error");
  }
}

mediaPlayer.addEventListener("timeupdate", () => {
  const t = mediaPlayer.currentTime;
  let activeEl = null;
  transcript.querySelectorAll(".seg").forEach(seg => {
    const start = parseFloat(seg.dataset.start);
    const end = parseFloat(seg.dataset.end);
    if (t >= start && t < end) {
      seg.classList.add("seg-active");
      activeEl = seg;
    } else {
      seg.classList.remove("seg-active");
    }
  });
  if (activeEl) {
    activeEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
});
