const image = document.querySelector("#captureImage");
const cropCanvas = document.querySelector("#cropCanvas");
const selectionBox = document.querySelector("#selectionBox");
const captureTip = document.querySelector(".capture-tip");

let mode = "ocr";
let sourceLanguage = "Auto Detect";
let targetLanguage = "Auto Detect";
let start = null;
let current = null;
let submitting = false;

window.captureBridge.onInit((payload) => {
  mode = payload.mode || "ocr";
  sourceLanguage = payload.sourceLanguage || "Auto Detect";
  targetLanguage = payload.targetLanguage || "Auto Detect";
  if (payload.screenshot) image.src = payload.screenshot;
  document.body.classList.toggle("transparent-overlay", Boolean(payload.transparentOverlay));
});

function getRect() {
  const left = Math.min(start.x, current.x);
  const top = Math.min(start.y, current.y);
  const width = Math.abs(current.x - start.x);
  const height = Math.abs(current.y - start.y);
  return { left, top, width, height };
}

function paintSelection() {
  const rect = getRect();
  selectionBox.style.left = `${rect.left}px`;
  selectionBox.style.top = `${rect.top}px`;
  selectionBox.style.width = `${rect.width}px`;
  selectionBox.style.height = `${rect.height}px`;
}

window.addEventListener("pointerdown", (event) => {
  if (submitting) return;
  if (event.button === 2) {
    event.preventDefault();
    window.captureBridge.cancel();
    return;
  }
  start = { x: event.clientX, y: event.clientY };
  current = { ...start };
  selectionBox.classList.add("active");
  paintSelection();
});

window.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  if (!submitting) window.captureBridge.cancel();
});

window.addEventListener("pointermove", (event) => {
  if (!start) return;
  current = { x: event.clientX, y: event.clientY };
  paintSelection();
});

window.addEventListener("pointerup", async () => {
  if (submitting || !start || !current) return;
  const rect = getRect();
  start = null;
  current = null;

  if (rect.width < 8 || rect.height < 8) {
    selectionBox.classList.remove("active");
    return;
  }

  submitting = true;
  selectionBox.classList.add("submitting");
  captureTip.textContent = "已截取，正在后台发送...";

  const scaleX = image.naturalWidth / window.innerWidth;
  const scaleY = image.naturalHeight / window.innerHeight;
  cropCanvas.width = Math.max(1, Math.round(rect.width * scaleX));
  cropCanvas.height = Math.max(1, Math.round(rect.height * scaleY));
  const context = cropCanvas.getContext("2d");
  context.drawImage(
    image,
    rect.left * scaleX,
    rect.top * scaleY,
    rect.width * scaleX,
    rect.height * scaleY,
    0,
    0,
    cropCanvas.width,
    cropCanvas.height
  );

  window.captureBridge.complete({
    mode,
    sourceLanguage,
    targetLanguage,
    imageDataUrl: cropCanvas.toDataURL("image/png"),
    selection: {
      x: Math.round(rect.left),
      y: Math.round(rect.top),
      width: Math.round(rect.width),
      height: Math.round(rect.height)
    }
  });
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape") window.captureBridge.cancel();
});
