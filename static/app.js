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

let selectedFile = null;
let plainTextParts = [];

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
  downloadActions.hidden = true;
  transcript.innerHTML = "";
  plainTextEl.textContent = "";
  plainTextParts = [];
  setStatus("Uploading...", "active");

  const form = new FormData();
  form.append("file", selectedFile);
  form.append("model", document.getElementById("modelDropdown").dataset.value);
  form.append("language", document.getElementById("langDropdown").dataset.value);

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
});

let currentJobId = null;

function handleEvent(name, data) {
  if (name === "status") {
    setStatus(data.message, "active");
  } else if (name === "meta") {
    setStatus(`Language: ${data.language} (${Math.round(data.probability * 100)}%) — transcribing...`, "active");
  } else if (name === "segment") {
    const row = document.createElement("div");
    row.className = "seg";
    row.innerHTML = `<div class="seg-time">${formatTime(data.start)}</div><div>${escapeHtml(data.text)}</div>`;
    transcript.appendChild(row);
    transcript.scrollTop = transcript.scrollHeight;

    plainTextParts.push(data.text);
    plainTextEl.textContent = plainTextParts.join(" ");
    plainTextEl.scrollTop = plainTextEl.scrollHeight;
  } else if (name === "done") {
    currentJobId = data.job_id;
    setStatus("Done.", "");
    dlTxt.href = `/download/${currentJobId}/txt`;
    dlSrt.href = `/download/${currentJobId}/srt`;
    downloadActions.hidden = false;
  } else if (name === "error") {
    setStatus("Error: " + data.message, "error");
  }
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}
