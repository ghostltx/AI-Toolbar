const toolbar = document.querySelector("#toolbar");
const toolbarIndicator = document.querySelector("#toolbarIndicator");
const statusSpinner = document.querySelector("#statusSpinner");
const topDockStrip = document.querySelector("#topDockStrip");
const translateToggle = document.querySelector("#translateToggle");
const promptButton = document.querySelector("#promptButton");
const chatButton = document.querySelector("#chatButton");
const ocrButton = document.querySelector("#ocrButton");
const modelTestButton = document.querySelector("#modelTestButton");
const resultPanel = document.querySelector(".result-panel");
const closePanel = document.querySelector("#closePanel");
const recognizedText = document.querySelector("#recognizedText");
const translatedText = document.querySelector("#translatedText");
const copyButton = document.querySelector("#copyButton");
const exportButton = document.querySelector("#exportButton");
const promptUploadButton = document.querySelector("#promptUploadButton");
const promptImageInput = document.querySelector("#promptImageInput");
const settingsButton = document.querySelector("#settingsButton");
const settingsPanel = document.querySelector("#settingsPanel");
const closeSettings = document.querySelector("#closeSettings");
const translatePanel = document.querySelector("#translatePanel");
const closeTranslatePanel = document.querySelector("#closeTranslatePanel");
const captureTranslateButton = document.querySelector("#captureTranslateButton");
const clearTranslateButton = document.querySelector("#clearTranslateButton");
const copyLeftTranslateButton = document.querySelector("#copyLeftTranslateButton");
const copyTranslateButton = document.querySelector("#copyTranslateButton");
const leftTranslateText = document.querySelector("#leftTranslateText");
const rightTranslateText = document.querySelector("#rightTranslateText");
const chatPanel = document.querySelector("#chatPanel");
const closeChatPanel = document.querySelector("#closeChatPanel");
const chatMessages = document.querySelector("#chatMessages");
const chatAttachment = document.querySelector("#chatAttachment");
const chatAttachButton = document.querySelector("#chatAttachButton");
const chatImageInput = document.querySelector("#chatImageInput");
const chatInput = document.querySelector("#chatInput");
const chatSendButton = document.querySelector("#chatSendButton");
const testPanel = document.querySelector("#testPanel");
const closeTestPanel = document.querySelector("#closeTestPanel");
const successfulApiList = document.querySelector("#successfulApiList");
const modelTestInput = document.querySelector("#modelTestInput");
const runModelTestButton = document.querySelector("#runModelTest");
const clearModelTestButton = document.querySelector("#clearModelTest");
const applyModelConfigButton = document.querySelector("#applyModelConfig");
const modelTestResult = document.querySelector("#modelTestResult");
const apiBaseUrlInput = document.querySelector("#apiBaseUrlInput");
const apiKeyInput = document.querySelector("#apiKeyInput");
const apiModelInput = document.querySelector("#apiModelInput");
const toggleApiKey = document.querySelector("#toggleApiKey");
const themeToggle = document.querySelector("#themeToggle");
const themeToggleText = document.querySelector("#themeToggleText");
const toast = document.querySelector("#toast");
const toastText = document.querySelector("#toastText");

const desktopBridge = window.desktopBridge;
const isDesktop = Boolean(desktopBridge);
let dragState = null;
let translateTimer = null;
let syncingTranslation = false;
let ocrHistory = [];
let lastPromptText = "";
let panelHideTimer = null;
let chatImageDataUrl = "";
let dockedTop = false;
let topDockHideTimer = null;
let topDockWatchTimer = null;
let pinnedPanel = null;
let activeToolButton = null;
let statusTimer = null;
let lastPassedModelConfig = null;
let successfulApiConfigs = [];
const chatHistory = [];
const indicatorButtons = [];

const themeModes = ["system", "light", "dark"];
const themeLabels = {
  system: "跟随系统",
  light: "浅色模式",
  dark: "深色模式"
};

function applyTheme(mode) {
  const nextMode = themeModes.includes(mode) ? mode : "system";
  document.documentElement.dataset.theme = nextMode;
  document.documentElement.style.colorScheme =
    nextMode === "system" ? "light dark" : nextMode;
  if (themeToggleText) themeToggleText.textContent = themeLabels[nextMode];
  localStorage.setItem("minimal-toolbar-theme", nextMode);
}

function cycleTheme() {
  const current = document.documentElement.dataset.theme || "system";
  const next = themeModes[(themeModes.indexOf(current) + 1) % themeModes.length];
  applyTheme(next);
  showToast(`主题：${themeLabels[next]}`);
}

function setHtmlText(element, text) {
  if (element instanceof HTMLTextAreaElement) {
    element.value = text;
    return;
  }
  element.textContent = "";
  text.split("\n").forEach((line, index) => {
    if (index) element.append(document.createElement("br"));
    element.append(document.createTextNode(line));
  });
}

function showToast(message, variant = "info") {
  if (isDesktop) {
    return;
  }
  toastText.textContent = message;
  toast.classList.remove("center-toast", "success-toast", "info-toast");
  toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove("show"), 2200);
}

function showCenterToast(message) {
  document.body.classList.add("show-center-toast");
  toastText.textContent = message;
  toast.classList.remove("success-toast", "info-toast");
  toast.classList.add("show", "center-toast");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => {
    toast.classList.remove("show", "center-toast", "success-toast", "info-toast");
    document.body.classList.remove("show-center-toast");
  }, 2400);
}

function showCenterInfo(message) {
  if (isDesktop) {
    return;
  }
  showCenterToast(message);
  toast.classList.add("info-toast");
}

function showCenterSuccess(message) {
  if (isDesktop) {
    return;
  }
  showCenterToast(message);
  toast.classList.add("success-toast");
}

function setStatus(status) {
  window.clearTimeout(statusTimer);
  const active = status !== "idle";
  toolbar.classList.toggle("processing", status === "busy");
  statusSpinner?.classList.toggle("busy", status === "busy");
  statusSpinner?.classList.toggle("success", status === "success");
  statusSpinner?.classList.toggle("error", status === "error");
  statusSpinner?.classList.toggle("visible", active);
  statusSpinner?.setAttribute("aria-label", status);
  if (status === "success") {
    statusTimer = window.setTimeout(() => setStatus("idle"), 3000);
  }
}

function setProcessing(active) {
  setStatus(active ? "busy" : "success");
}

function setFailedStatus() {
  setStatus("error");
}

function moveToolbarIndicator(button = activeToolButton) {
  if (!toolbar || !toolbarIndicator || !button) return;
  const toolbarRect = toolbar.getBoundingClientRect();
  const buttonRect = button.getBoundingClientRect();
  const width = Math.max(22, Math.min(34, buttonRect.width - 14));
  const x = buttonRect.left - toolbarRect.left + (buttonRect.width - width) / 2;
  toolbarIndicator.style.width = `${width}px`;
  toolbarIndicator.style.transform = `translateX(${Math.round(x)}px)`;
  toolbarIndicator.style.opacity = "1";
}

function setActiveTool(button) {
  if (!button) return;
  activeToolButton?.classList.remove("active");
  activeToolButton = button;
  activeToolButton.classList.add("active");
  moveToolbarIndicator(activeToolButton);
}

function syncPanelToToolbar() {
  if (!toolbar) return;
  const rect = toolbar.getBoundingClientRect();
  document.documentElement.style.setProperty("--panel-left", `${Math.round(rect.left)}px`);
  document.documentElement.style.setProperty("--panel-width", `${Math.round(rect.width)}px`);
}

function getToolbarWindowBounds() {
  if (!toolbar) return null;
  const rect = toolbar.getBoundingClientRect();
  const style = window.getComputedStyle(toolbar);
  const paddingX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
  const gap = parseFloat(style.columnGap || style.gap || "0");
  const children = [...toolbar.children].filter((child) => child.id !== "toolbarIndicator");
  const contentWidth = children.reduce((total, child) => {
    const childRect = child.getBoundingClientRect();
    return total + childRect.width;
  }, paddingX + Math.max(0, children.length - 1) * gap);
  return {
    width: Math.ceil(Math.max(rect.width, toolbar.scrollWidth, contentWidth) + 32),
    height: Math.ceil(rect.height) + 16
  };
}

async function syncToolbarWindowBounds() {
  if (
    !isDesktop ||
    dockedTop ||
    isPanelOpen(resultPanel) ||
    isPanelOpen(translatePanel) ||
    isPanelOpen(settingsPanel) ||
    isPanelOpen(testPanel) ||
    isPanelOpen(chatPanel)
  ) {
    return;
  }
  const bounds = getToolbarWindowBounds();
  if (!bounds) return;
  await desktopBridge.updateToolbarBounds(bounds);
}

function getTopDockMetrics() {
  const rect = toolbar.getBoundingClientRect();
  return {
    left: Math.round(rect.left),
    width: Math.round(rect.width)
  };
}

function panelDirection(panelHeight) {
  return "down";
}

function applyPanelDirection(direction) {
  document.body.classList.toggle("panel-up", direction === "up");
}

async function exitTopDockIfNeeded() {
  if (!dockedTop) return;
  dockedTop = false;
  document.body.classList.remove("top-docked", "top-dock-peek");
  if (isDesktop) {
    await desktopBridge.dockTop({ docked: false, expanded: true });
    await new Promise((resolve) => window.setTimeout(resolve, 80));
  }
}

async function expandTopDockForPanel() {
  if (!dockedTop || !isDesktop) return false;
  document.body.classList.add("top-docked", "top-dock-peek");
  await desktopBridge.dockTop({ docked: true, expanded: true, metrics: getTopDockMetrics() });
  await new Promise((resolve) => window.setTimeout(resolve, 80));
  return true;
}

async function resizeForPanel(mode, panelHeight) {
  await expandTopDockForPanel();
  syncPanelToToolbar();
  const direction = panelDirection(panelHeight);
  applyPanelDirection(direction);
  if (isDesktop) await desktopBridge.resize(mode, direction);
  return direction;
}

function closeHoverPanels() {
  resultPanel?.classList.add("closed");
  translatePanel?.classList.add("closed");
  settingsPanel?.classList.add("closed");
}

function setPinnedPanel(name) {
  pinnedPanel = pinnedPanel === name ? null : name;
}

function clearPinnedPanel() {
  pinnedPanel = null;
}

function closeAllPanels() {
  closeAllPanelsVisual();
  if (isDesktop) desktopBridge.resize("toolbar");
}

function closeAllPanelsVisual() {
  resultPanel?.classList.add("closed");
  translatePanel?.classList.add("closed");
  settingsPanel?.classList.add("closed");
  testPanel?.classList.add("closed");
  chatPanel?.classList.add("closed");
  applyPanelDirection("down");
}

function closePanelsExcept(panelName) {
  if (panelName !== "result") resultPanel?.classList.add("closed");
  if (panelName !== "translate") translatePanel?.classList.add("closed");
  if (panelName !== "settings") settingsPanel?.classList.add("closed");
  if (panelName !== "test") testPanel?.classList.add("closed");
  if (panelName !== "chat") chatPanel?.classList.add("closed");
}

async function toggleSettings(open) {
  settingsPanel?.classList.toggle("closed", !open);
  if (open && isDesktop) {
    closePanelsExcept("settings");
    await resizeForPanel("settings", 440);
  } else if (isDesktop) {
    applyPanelDirection("down");
    desktopBridge.resize("toolbar");
  }
}

async function toggleTranslatePanel(open) {
  translatePanel?.classList.toggle("closed", !open);
  if (open && isDesktop) {
    closePanelsExcept("translate");
    await resizeForPanel("translate", 640);
  } else if (isDesktop) {
    applyPanelDirection("down");
    desktopBridge.resize("toolbar");
  }
}

async function toggleChatPanel(open) {
  chatPanel?.classList.toggle("closed", !open);
  if (open && isDesktop) {
    closePanelsExcept("chat");
    await resizeForPanel("chat", 620);
  } else if (isDesktop) {
    applyPanelDirection("down");
    desktopBridge.resize("toolbar");
  }
}

async function toggleTestPanel(open, view = "list") {
  testPanel?.classList.toggle("closed", !open);
  testPanel?.classList.toggle("show-test-config", view === "test");
  if (open && isDesktop) {
    closePanelsExcept("test");
    await resizeForPanel("test", 520);
  } else if (isDesktop) {
    applyPanelDirection("down");
    desktopBridge.resize("toolbar");
  }
}

function schedulePanelHide() {
  if (pinnedPanel) return;
  window.clearTimeout(panelHideTimer);
  panelHideTimer = window.setTimeout(async () => {
    resultPanel?.classList.add("closed");
    translatePanel?.classList.add("closed");
    settingsPanel?.classList.add("closed");
    testPanel?.classList.add("closed");
    applyPanelDirection("down");
    if (isDesktop) await desktopBridge.resize("toolbar");
  }, 1000);
}

function cancelPanelHide() {
  window.clearTimeout(panelHideTimer);
}

function isPanelOpen(panel) {
  return panel && !panel.classList.contains("closed");
}

function stopInteractiveEvent(event) {
  event.stopPropagation();
  if (event.currentTarget instanceof HTMLElement) {
    event.currentTarget.focus();
  }
}

function clearTranslateBoxes() {
  window.clearTimeout(translateTimer);
  syncingTranslation = true;
  if (leftTranslateText) leftTranslateText.value = "";
  if (rightTranslateText) rightTranslateText.value = "";
  syncingTranslation = false;
  leftTranslateText?.focus();
}

function hideFloatingPanelsNow() {
  if (pinnedPanel) return;
  resultPanel?.classList.add("closed");
  translatePanel?.classList.add("closed");
  settingsPanel?.classList.add("closed");
  testPanel?.classList.add("closed");
  applyPanelDirection("down");
  if (isDesktop) desktopBridge.resize("toolbar");
}

function setTopDocked(active) {
  dockedTop = active;
  document.body.classList.toggle("top-docked", active);
  document.body.classList.toggle("top-dock-peek", false);
  closeAllPanelsVisual();
  window.clearTimeout(panelHideTimer);
  window.clearTimeout(topDockHideTimer);
  if (isDesktop) desktopBridge.dockTop({ docked: active, expanded: !active, metrics: getTopDockMetrics() });
}

function setTopDockPeek(active) {
  if (!dockedTop) return;
  document.body.classList.toggle("top-dock-peek", active);
  if (isDesktop) desktopBridge.dockTop({ docked: true, expanded: active, metrics: getTopDockMetrics() });
}

function scheduleTopDockHide(delay = 650) {
  window.clearTimeout(topDockHideTimer);
  topDockHideTimer = window.setTimeout(() => {
    if (!dockedTop || toolbar.matches(":hover") || topDockStrip?.matches(":hover")) return;
    setTopDockPeek(false);
  }, delay);
}

function cancelTopDockHide() {
  window.clearTimeout(topDockHideTimer);
}

function applyTopDockState(payload) {
  dockedTop = Boolean(payload?.docked);
  document.body.classList.toggle("top-docked", dockedTop);
  document.body.classList.toggle("top-dock-peek", dockedTop && Boolean(payload?.expanded));
}

function startTopDockWatcher() {
  window.clearInterval(topDockWatchTimer);
  if (!isDesktop) return;
  let outsideSince = 0;
  topDockWatchTimer = window.setInterval(async () => {
    if (!dockedTop || !document.body.classList.contains("top-dock-peek")) return;
    const state = await desktopBridge.getPointerState();
    if (!state.ok) return;
    if (state.inside) {
      outsideSince = 0;
      return;
    }
    outsideSince += 180;
    if (outsideSince >= 1000) {
      outsideSince = 0;
      setTopDockPeek(false);
    }
  }, 180);
}

function stopTopDockWatcher() {
  window.clearInterval(topDockWatchTimer);
}

async function showResultPanel(title, text) {
  closePanelsExcept("result");
  resultPanel?.classList.toggle("single-result", true);
  resultPanel?.querySelector(".panel-header span")?.replaceChildren(document.createTextNode(title));
  setHtmlText(recognizedText, "");
  setHtmlText(translatedText, text);
  await resizeForPanel("result", 620);
  resultPanel.classList.remove("closed");
}

function addChatMessage(role, text) {
  const bubble = document.createElement("div");
  bubble.className = `chat-message ${role}`;
  const content = document.createElement("span");
  content.className = "chat-message-text";
  content.textContent = text;
  const copy = document.createElement("button");
  copy.className = "icon-button chat-copy-button";
  copy.type = "button";
  copy.setAttribute("aria-label", "Copy message");
  copy.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg>';
  copy.addEventListener("click", (event) => {
    event.stopPropagation();
    copyToClipboard(content.textContent || "");
  });
  bubble.append(content, copy);
  chatMessages?.append(bubble);
  if (chatMessages) chatMessages.scrollTop = chatMessages.scrollHeight;
  return bubble;
}

function prepareExistingChatMessages() {
  chatMessages?.querySelectorAll(".chat-message").forEach((message) => {
    if (message.querySelector(".chat-copy-button")) return;
    const text = message.textContent || "";
    message.textContent = "";
    const content = document.createElement("span");
    content.className = "chat-message-text";
    content.textContent = text;
    const copy = document.createElement("button");
    copy.className = "icon-button chat-copy-button";
    copy.type = "button";
    copy.setAttribute("aria-label", "Copy message");
    copy.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg>';
    copy.addEventListener("click", (event) => {
      event.stopPropagation();
      copyToClipboard(content.textContent || "");
    });
    message.append(content, copy);
  });
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function updateChatAttachment(fileName = "") {
  if (!chatAttachment) return;
  chatAttachment.textContent = fileName ? `已上传图片：${fileName}` : "";
  chatAttachment.classList.toggle("hidden", !fileName);
}

function buildChatPayload(text) {
  const history = chatHistory.slice(-8);
  const content = chatImageDataUrl
    ? [
        { type: "text", text: text || "请分析这张图片。" },
        { type: "image_url", image_url: { url: chatImageDataUrl } }
      ]
    : text;
  return [...history, { role: "user", content }];
}

async function sendChatMessage() {
  const text = (chatInput?.value || "").trim();
  if (!text && !chatImageDataUrl) return;

  const displayText = text || "请分析这张图片。";
  addChatMessage("user", chatImageDataUrl ? `${displayText}\n[图片]` : displayText);
  if (chatInput) chatInput.value = "";
  const pending = addChatMessage("assistant", "正在思考...");
  setProcessing(true);

  try {
    const messages = buildChatPayload(text);
    const result = await desktopBridge.chat({ messages });
    if (!result.ok) throw new Error(result.error || "Chat failed");
    pending.querySelector(".chat-message-text").textContent = result.text || "没有返回内容";
    chatHistory.push({ role: "user", content: text || "[image]" });
    chatHistory.push({ role: "assistant", content: pending.querySelector(".chat-message-text").textContent });
    chatImageDataUrl = "";
    updateChatAttachment();
  } catch (error) {
    pending.querySelector(".chat-message-text").textContent = `发送失败：${error.message}`;
    setFailedStatus();
    return;
  } finally {
    if (!statusSpinner?.classList.contains("error")) setProcessing(false);
  }
}

async function showLastPromptPanel() {
  if (!lastPromptText) {
    await showResultPanel("AI image prompt", "还没有历史提示词");
    return;
  }
  await showResultPanel("AI image prompt", lastPromptText);
}

async function showOcrHistoryPanel() {
  const text = ocrHistory.length
    ? ocrHistory.map((item, index) => `#${index + 1}\n${item}`).join("\n\n---\n\n")
    : "还没有 OCR 历史";
  await showResultPanel("OCR history", text);
}

async function reversePromptFromImage(imageDataUrl) {
  if (!imageDataUrl) return;
  setProcessing(true);
  try {
    const result = await desktopBridge.reversePrompt({ imageDataUrl });
    if (!result.ok) throw new Error(result.error || "Prompt reverse failed");
    lastPromptText = result.text;
    await showResultPanel("AI image prompt", lastPromptText);
    await copyToClipboard(lastPromptText);
  } catch (error) {
    showToast(`提示词生成失败：${error.message}`, "error");
    setFailedStatus();
    return;
  } finally {
    if (!statusSpinner?.classList.contains("error")) setProcessing(false);
  }
}

function fillSettings(config) {
  if (!config) return;
  if (apiBaseUrlInput) apiBaseUrlInput.value = config.baseUrl || "";
  if (apiKeyInput) apiKeyInput.value = config.apiKey || "";
  if (apiModelInput) apiModelInput.value = config.model || "";
}

function loadSuccessfulApiConfigs() {
  try {
    const saved = JSON.parse(localStorage.getItem("successful-api-configs") || "[]");
    successfulApiConfigs = Array.isArray(saved) ? saved.filter((item) => item?.baseUrl && item?.apiKey && item?.model) : [];
  } catch {
    successfulApiConfigs = [];
  }
}

function saveSuccessfulApiConfigs() {
  localStorage.setItem("successful-api-configs", JSON.stringify(successfulApiConfigs));
}

function maskApiKey(key = "") {
  if (key.length <= 10) return key ? "••••" : "";
  return `${key.slice(0, 5)}••••${key.slice(-4)}`;
}

function addSuccessfulApiConfig(config) {
  if (!config?.baseUrl || !config?.apiKey || !config?.model) return;
  const normalized = {
    baseUrl: config.baseUrl,
    apiKey: config.apiKey,
    model: config.model,
    savedAt: new Date().toISOString()
  };
  successfulApiConfigs = [
    normalized,
    ...successfulApiConfigs.filter((item) =>
      item.baseUrl !== normalized.baseUrl ||
      item.apiKey !== normalized.apiKey ||
      item.model !== normalized.model
    )
  ].slice(0, 12);
  saveSuccessfulApiConfigs();
}

async function applyApiConfig(config) {
  if (!isDesktop || !config) return;
  setProcessing(true);
  try {
    const saved = await desktopBridge.saveConfig(config);
    fillSettings(saved);
    setProcessing(false);
  } catch (error) {
    showToast(`应用配置失败：${error.message}`, "error");
    setFailedStatus();
  }
}

function renderSuccessfulApiList() {
  if (!successfulApiList) return;
  successfulApiList.textContent = "";
  if (!successfulApiConfigs.length) {
    const empty = document.createElement("div");
    empty.className = "api-empty";
    empty.textContent = "还没有测试成功的 API。右键点击测试按钮，测试通过后会自动保存在这里。";
    successfulApiList.append(empty);
    return;
  }

  successfulApiConfigs.forEach((config, index) => {
    const item = document.createElement("div");
    item.className = "api-list-item";
    const meta = document.createElement("div");
    meta.className = "api-list-meta";
    const title = document.createElement("strong");
    title.textContent = config.model;
    const detail = document.createElement("span");
    detail.textContent = `${config.baseUrl} · ${maskApiKey(config.apiKey)}`;
    meta.append(title, detail);

    const useButton = document.createElement("button");
    useButton.className = "action-button api-use-button";
    useButton.type = "button";
    useButton.textContent = "Use";
    useButton.addEventListener("click", (event) => {
      event.stopPropagation();
      applyApiConfig(config);
    });

    item.append(meta, useButton);
    successfulApiList.append(item);
  });
}

function setApplyModelConfigEnabled(enabled) {
  if (!applyModelConfigButton) return;
  applyModelConfigButton.disabled = !enabled;
  applyModelConfigButton.classList.toggle("ready", Boolean(enabled));
}

function parseModelConfig(text) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const config = { baseUrl: "", apiKey: "", model: "" };
  const leftovers = [];

  lines.forEach((line) => {
    if (!config.baseUrl && (/^https?:\/\//i.test(line) || /^[\w.-]+\.\w+(:\d+)?(\/.*)?$/i.test(line) || /^\d{1,3}(\.\d{1,3}){3}:\d+/.test(line))) {
      config.baseUrl = /^https?:\/\//i.test(line) ? line : `http://${line}`;
      return;
    }
    if (!config.apiKey && (/^sk-[A-Za-z0-9_-]{16,}/.test(line) || /^[A-Za-z0-9_-]{32,}$/.test(line))) {
      config.apiKey = line;
      return;
    }
    leftovers.push(line);
  });

  config.model = leftovers.find((line) => /gpt|gemini|claude|flash|turbo|model|vision|imagen|qwen|deepseek|llama/i.test(line)) || leftovers[0] || "";
  return config;
}

function createModelTestImage() {
  const canvas = document.createElement("canvas");
  canvas.width = 420;
  canvas.height = 220;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#f5f5f7";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#007aff";
  ctx.fillRect(28, 28, 364, 164);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 34px Segoe UI, Arial, sans-serif";
  ctx.fillText("IMAGE_OK 42", 76, 112);
  ctx.font = "18px Segoe UI, Arial, sans-serif";
  ctx.fillText("vision connectivity test", 94, 146);
  return canvas.toDataURL("image/png");
}

function setModelTestRows(textState, imageState) {
  if (!modelTestResult) return;
  modelTestResult.textContent = "";
  const render = (label, state) => {
    const row = document.createElement("div");
    row.className = `test-row ${state.status || "pending"}`;
    const name = document.createElement("span");
    name.textContent = label;
    const value = document.createElement("strong");
    value.textContent = state.message || "等待测试";
    row.append(name, value);
    return row;
  };
  modelTestResult.append(render("Text", textState), render("Image", imageState));
}

async function runModelConnectivityTest() {
  const parsed = parseModelConfig(modelTestInput?.value || "");
  lastPassedModelConfig = null;
  setApplyModelConfigEnabled(false);
  if (!parsed.baseUrl || !parsed.apiKey || !parsed.model) {
    setModelTestRows(
      { status: parsed.baseUrl && parsed.apiKey && parsed.model ? "ok" : "fail", message: "请粘贴 URL / KEY / MODEL 三行，顺序可以不一样。" },
      { status: "pending", message: "等待测试" }
    );
    return;
  }

  setProcessing(true);
  setModelTestRows(
    { status: "pending", message: "文本测试中..." },
    { status: "pending", message: "图片测试中..." }
  );

  try {
    const result = await desktopBridge.testModel({
      ...parsed,
      imageDataUrl: createModelTestImage()
    });
    const text = result.text || {};
    const image = result.image || {};
    setModelTestRows(
      text.ok
        ? { status: "ok", message: `通过：${text.text || "有返回值"}` }
        : { status: "fail", message: `失败：${text.error || "无返回值"}` },
      image.ok
        ? { status: "ok", message: `通过：${image.text || "有返回值"}` }
        : { status: "fail", message: `失败：${image.error || "无返回值"}` }
    );
    if (!result.ok) {
      setFailedStatus();
    } else {
      lastPassedModelConfig = parsed;
      addSuccessfulApiConfig(parsed);
      renderSuccessfulApiList();
      setApplyModelConfigEnabled(true);
      setProcessing(false);
    }
  } catch (error) {
    lastPassedModelConfig = null;
    setApplyModelConfigEnabled(false);
    setModelTestRows(
      { status: "fail", message: error.message || "测试失败" },
      { status: "fail", message: "未完成" }
    );
    setFailedStatus();
  }
}

async function copyToClipboard(text) {
  try {
    if (isDesktop) {
      await desktopBridge.copy(text);
    } else {
      await navigator.clipboard.writeText(text);
    }
    showCenterSuccess(`已复制到剪贴板 · ${text.length} 字`);
  } catch {
    showToast("剪贴板权限不可用", "error");
  }
}

async function translate(text) {
  if (isDesktop) {
    const data = await desktopBridge.translate({
      text,
      sourceLanguage: "Auto Detect",
      targetLanguage: "Auto Detect"
    });
    if (!data.ok) throw new Error(data.error || "Translation failed");
    return data.translatedText;
  }

  const response = await fetch("/api/translate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      text,
      sourceLanguage: "Auto Detect",
      targetLanguage: "Auto Detect"
    })
  });
  const data = await response.json();
  if (!data.ok) throw new Error(data.error || "Translation failed");
  return data.translatedText;
}

async function translatePair(text, side) {
  if (!text.trim()) return "";
  const source = side === "left" ? "Chinese" : "English";
  const target = side === "left" ? "English" : "Chinese";

  if (isDesktop) {
    const data = await desktopBridge.translate({
      text,
      sourceLanguage: source,
      targetLanguage: target
    });
    if (!data.ok) throw new Error(data.error || "Translation failed");
    return data.translatedText;
  }

  return translate(text);
}

function schedulePanelTranslation(side) {
  if (syncingTranslation) return;
  const sourceBox = side === "left" ? leftTranslateText : rightTranslateText;
  const targetBox = side === "left" ? rightTranslateText : leftTranslateText;
  const text = sourceBox?.value || "";
  window.clearTimeout(translateTimer);

  if (!text.trim()) {
    syncingTranslation = true;
    if (targetBox) targetBox.value = "";
    syncingTranslation = false;
    return;
  }

  translateTimer = window.setTimeout(async () => {
    try {
      setProcessing(true);
      const translated = await translatePair(text, side);
      syncingTranslation = true;
      if (targetBox) targetBox.value = translated;
      syncingTranslation = false;
    } catch (error) {
      showToast(`翻译失败：${error.message}`, "error");
      setFailedStatus();
      return;
    } finally {
      if (!statusSpinner?.classList.contains("error")) setProcessing(false);
    }
  }, 520);
}

async function runCaptureTranslation() {
  if (isDesktop) {
    setProcessing(true);
    showCenterInfo("请选择需要翻译的区域");
    await desktopBridge.startCapture({
      mode: "translate",
      sourceLanguage: "Auto Detect",
      targetLanguage: "Auto Detect"
    });
    return;
  }
}

async function runCaptureOcr() {
  if (isDesktop) {
    setProcessing(true);
    await desktopBridge.startCapture({
      mode: "ocr",
      sourceLanguage: "Auto Detect",
      targetLanguage: "Auto Detect"
    });
    return;
  }

  showToast("桌面端可用", "info");
}

async function runPromptReverse() {
  if (isDesktop) {
    setProcessing(true);
    showCenterInfo("请选择需要反推提示词的图片区域");
    await desktopBridge.startCapture({
      mode: "prompt",
      sourceLanguage: "Auto Detect",
      targetLanguage: "Auto Detect"
    });
    return;
  }

    showToast("桌面端可用", "info");
}

async function runCaptureChat() {
  if (isDesktop) {
    setProcessing(true);
    showCenterInfo("请选择需要发送给 AI Chat 的截图区域");
    await desktopBridge.startCapture({
      mode: "chat",
      sourceLanguage: "Auto Detect",
      targetLanguage: "Auto Detect"
    });
    return;
  }

  showToast("桌面端可用", "info");
}

async function handleCaptureResult(payload) {
  if (payload?.canceled) {
    setStatus("idle");
    return;
  }
  if (!payload?.ok || (!payload.text && !payload.translatedText && !payload.sourceText)) {
    setFailedStatus();
    showToast(payload?.error ? `OCR 失败：${payload.error}` : "没有识别到文字", "error");
    return;
  }

  setProcessing(true);
  resultPanel.classList.add("closed");

  if (payload.mode === "ocr" || payload.mode === "silent") {
    ocrHistory.unshift(payload.text);
    ocrHistory = ocrHistory.slice(0, 20);
    await copyToClipboard(payload.text);
    setProcessing(false);
    return;
  }

  if (payload.mode === "prompt") {
    lastPromptText = payload.text;
    await showResultPanel("AI image prompt", lastPromptText);
    await copyToClipboard(payload.text);
    setProcessing(false);
    return;
  }

  if (payload.mode === "chat") {
    closePanelsExcept("chat");
    await toggleChatPanel(true);
    addChatMessage("user", "[截图]");
    addChatMessage("assistant", payload.text || "没有返回内容");
    chatHistory.push({ role: "user", content: "[screenshot]" });
    chatHistory.push({ role: "assistant", content: payload.text || "" });
    setProcessing(false);
    return;
  }

  toggleTranslatePanel(true);
  syncingTranslation = true;
  if (leftTranslateText) leftTranslateText.value = payload.sourceText || payload.originalText || "";
  if (rightTranslateText) rightTranslateText.value = payload.translatedText || payload.text || "";
  syncingTranslation = false;
  await copyToClipboard(payload.translatedText || payload.text);
  setProcessing(false);
}

function getResultText() {
  if (resultPanel?.classList.contains("single-result")) {
    return (translatedText.value ?? translatedText.innerText).trim();
  }
  const original = recognizedText.value ?? recognizedText.innerText;
  const translated = translatedText.value ?? translatedText.innerText;
  return `${original.trim()}\n\n---\n\n${translated.trim()}`;
}

function downloadTextFile() {
  if (isDesktop) {
    desktopBridge.export(getResultText()).then((result) => {
      if (result.ok) showToast("Result exported", "success");
    });
    return;
  }

  const blob = new Blob([getResultText()], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "ocr-translation-result.md";
  link.click();
  URL.revokeObjectURL(url);
  showToast("Result exported as Markdown", "success");
}

function keepToolbarInViewport(left, top) {
  const rect = toolbar.getBoundingClientRect();
  const x = Math.max(8, Math.min(left, window.innerWidth - rect.width - 8));
  const y = Math.max(8, Math.min(top, window.innerHeight - rect.height - 8));
  toolbar.style.left = `${x}px`;
  toolbar.style.top = `${y}px`;
  toolbar.style.transform = "none";
}

translateToggle.addEventListener("click", (event) => {
  event.preventDefault();
  setActiveTool(translateToggle);
  clearPinnedPanel();
  cancelPanelHide();
  const open = translatePanel?.classList.contains("closed");
  closePanelsExcept(open ? "translate" : undefined);
  toggleTranslatePanel(open);
});
translateToggle.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  setActiveTool(translateToggle);
  clearPinnedPanel();
  closePanelsExcept();
  runCaptureTranslation();
});

promptButton?.addEventListener("click", (event) => {
  event.preventDefault();
  setActiveTool(promptButton);
  clearPinnedPanel();
  cancelPanelHide();
  showLastPromptPanel();
});
promptButton?.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  setActiveTool(promptButton);
  clearPinnedPanel();
  closePanelsExcept();
  runPromptReverse();
});
modelTestButton?.addEventListener("click", (event) => {
  event.preventDefault();
  setActiveTool(modelTestButton);
  clearPinnedPanel();
  cancelPanelHide();
  const open = testPanel?.classList.contains("closed");
  closePanelsExcept(open ? "test" : undefined);
  renderSuccessfulApiList();
  toggleTestPanel(open, "list");
});
modelTestButton?.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  setActiveTool(modelTestButton);
  clearPinnedPanel();
  cancelPanelHide();
  const open = testPanel?.classList.contains("closed") || !testPanel?.classList.contains("show-test-config");
  closePanelsExcept(open ? "test" : undefined);
  toggleTestPanel(open, "test");
});
copyButton?.addEventListener("click", () => copyToClipboard(getResultText()));
exportButton?.addEventListener("click", downloadTextFile);
closePanel.addEventListener("click", async () => {
  resultPanel.classList.add("closed");
  if (isDesktop) await desktopBridge.resize("toolbar");
});

settingsButton?.addEventListener("click", () => {
  setActiveTool(settingsButton);
  clearPinnedPanel();
  const open = settingsPanel?.classList.contains("closed");
  closePanelsExcept(open ? "settings" : undefined);
  toggleSettings(open);
});

chatButton?.addEventListener("click", (event) => {
  event.preventDefault();
  setActiveTool(chatButton);
  clearPinnedPanel();
  cancelPanelHide();
  const open = chatPanel?.classList.contains("closed");
  closePanelsExcept(open ? "chat" : undefined);
  toggleChatPanel(open);
});
chatButton?.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  setActiveTool(chatButton);
  clearPinnedPanel();
  closePanelsExcept();
  runCaptureChat();
});

ocrButton?.addEventListener("click", (event) => {
  event.preventDefault();
  setActiveTool(ocrButton);
  clearPinnedPanel();
  cancelPanelHide();
  closePanelsExcept("result");
  showOcrHistoryPanel();
});

ocrButton?.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  setActiveTool(ocrButton);
  clearPinnedPanel();
  closePanelsExcept();
  runCaptureOcr();
});

closeSettings?.addEventListener("click", () => toggleSettings(false));
toggleApiKey?.addEventListener("click", () => {
  const visible = apiKeyInput?.type === "text";
  if (apiKeyInput) apiKeyInput.type = visible ? "password" : "text";
  toggleApiKey.setAttribute("aria-pressed", String(!visible));
  toggleApiKey.setAttribute("aria-label", visible ? "Show API key" : "Hide API key");
});
themeToggle?.addEventListener("click", cycleTheme);
themeToggle?.addEventListener("pointerdown", (event) => event.stopPropagation());
closeTranslatePanel?.addEventListener("click", () => toggleTranslatePanel(false));
closeChatPanel?.addEventListener("click", () => toggleChatPanel(false));
closeTestPanel?.addEventListener("click", () => toggleTestPanel(false));
captureTranslateButton?.addEventListener("click", runCaptureTranslation);
clearTranslateButton?.addEventListener("click", clearTranslateBoxes);
runModelTestButton?.addEventListener("click", runModelConnectivityTest);
clearModelTestButton?.addEventListener("click", () => {
  if (modelTestInput) modelTestInput.value = "";
  lastPassedModelConfig = null;
  setApplyModelConfigEnabled(false);
  setModelTestRows(
    { status: "pending", message: "等待测试" },
    { status: "pending", message: "等待测试" }
  );
});
applyModelConfigButton?.addEventListener("click", async () => {
  if (!isDesktop || !lastPassedModelConfig) return;
  await applyApiConfig(lastPassedModelConfig);
});
modelTestInput?.addEventListener("input", () => {
  lastPassedModelConfig = null;
  setApplyModelConfigEnabled(false);
});
copyLeftTranslateButton?.addEventListener("click", () => copyToClipboard(leftTranslateText?.value || ""));
copyTranslateButton?.addEventListener("click", () => copyToClipboard(rightTranslateText?.value || ""));
leftTranslateText?.addEventListener("input", () => schedulePanelTranslation("left"));
rightTranslateText?.addEventListener("input", () => schedulePanelTranslation("right"));
chatAttachButton?.addEventListener("click", () => chatImageInput?.click());
chatImageInput?.addEventListener("change", async () => {
  const file = chatImageInput.files?.[0];
  if (!file) return;
  chatImageDataUrl = await fileToDataUrl(file);
  updateChatAttachment(file.name);
});
promptUploadButton?.addEventListener("click", () => promptImageInput?.click());
promptImageInput?.addEventListener("change", async () => {
  const file = promptImageInput.files?.[0];
  if (!file) return;
  const imageDataUrl = await fileToDataUrl(file);
  await reversePromptFromImage(imageDataUrl);
  promptImageInput.value = "";
});
chatSendButton?.addEventListener("click", sendChatMessage);
chatInput?.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendChatMessage();
  }
});

document.querySelectorAll("input, textarea, select").forEach((element) => {
  element.addEventListener("pointerdown", stopInteractiveEvent);
  element.addEventListener("mousedown", stopInteractiveEvent);
  element.addEventListener("click", stopInteractiveEvent);
});

[resultPanel, translatePanel, settingsPanel, testPanel].forEach((panel) => {
  panel?.addEventListener("mouseenter", cancelPanelHide);
  panel?.addEventListener("mouseleave", schedulePanelHide);
});

[chatButton, ocrButton, translateToggle, promptButton, modelTestButton, settingsButton]
  .filter(Boolean)
  .forEach((button) => {
    indicatorButtons.push(button);
    button.addEventListener("focus", () => moveToolbarIndicator(button));
  });

window.addEventListener("resize", () => moveToolbarIndicator(activeToolButton));
window.addEventListener("resize", syncPanelToToolbar);
window.addEventListener("resize", syncToolbarWindowBounds);

if (window.ResizeObserver && toolbar) {
  const toolbarObserver = new ResizeObserver(() => {
    syncPanelToToolbar();
    moveToolbarIndicator(activeToolButton);
    syncToolbarWindowBounds();
  });
  toolbarObserver.observe(toolbar);
}

document.addEventListener("pointerdown", (event) => {
  const target = event.target;
  if (
    toolbar?.contains(target) ||
    resultPanel?.contains(target) ||
    translatePanel?.contains(target) ||
    testPanel?.contains(target) ||
    settingsPanel?.contains(target) ||
    chatPanel?.contains(target)
  ) {
    return;
  }

  if (pinnedPanel !== "chat" && (isPanelOpen(resultPanel) || isPanelOpen(translatePanel) || isPanelOpen(settingsPanel) || isPanelOpen(testPanel) || isPanelOpen(chatPanel))) {
    hideFloatingPanelsNow();
  }
});

settingsPanel?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isDesktop) return;
  const saved = await desktopBridge.saveConfig({
    baseUrl: apiBaseUrlInput?.value || "",
    apiKey: apiKeyInput?.value || "",
    model: apiModelInput?.value || ""
  });
  fillSettings(saved);
  toggleSettings(false);
  showCenterSuccess("AI 设置已保存");
});

toolbar.addEventListener("pointerdown", (event) => {
  if (event.target.closest("button, select")) return;
  if (dockedTop) setTopDocked(false);
  const rect = toolbar.getBoundingClientRect();
  dragState = {
    offsetX: event.clientX - rect.left,
    offsetY: event.clientY - rect.top
  };
  toolbar.setPointerCapture(event.pointerId);
});

toolbar.addEventListener("pointermove", (event) => {
  if (!dragState) return;
  if (dockedTop) setTopDocked(false);
  keepToolbarInViewport(event.clientX - dragState.offsetX, event.clientY - dragState.offsetY);
});

toolbar.addEventListener("pointerup", async (event) => {
  if (event.target.closest("button, select")) return;
  const shouldDockTop = event.screenY <= 44;
  dragState = null;
  if (isDesktop) desktopBridge.setToolbarAnchor(null);
  if (isDesktop) {
    const result = await desktopBridge.maybeDockTop({ metrics: getTopDockMetrics() });
    if (result?.ok) {
      applyTopDockState(result);
      return;
    }
  }
  if (shouldDockTop) setTopDocked(true);
});

toolbar.addEventListener("mouseenter", () => {
  if (dockedTop) {
    cancelTopDockHide();
    setTopDockPeek(true);
  }
});

topDockStrip?.addEventListener("mouseenter", () => {
  if (!dockedTop) return;
  cancelTopDockHide();
  setTopDockPeek(true);
});

toolbar.addEventListener("mouseleave", () => {
  if (dockedTop) {
    scheduleTopDockHide(1000);
  }
});

document.addEventListener("mousemove", (event) => {
  if (!dockedTop) return;
  if (event.clientY <= 8) {
    cancelTopDockHide();
    setTopDockPeek(true);
  }
});

document.addEventListener("mouseleave", () => {
  if (dockedTop) scheduleTopDockHide(1000);
});

window.addEventListener("keydown", (event) => {
  if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "o") {
    event.preventDefault();
    toolbar.classList.toggle("expanded");
    setActiveTool(ocrButton);
    runCaptureOcr();
  }
});

if (isDesktop) {
  desktopBridge.onShortcutOcr(() => {
    setActiveTool(ocrButton);
    runCaptureOcr();
  });
  desktopBridge.onCaptureSubmitted((payload) => {
    setProcessing(true);
    const message = payload?.mode === "prompt"
      ? "已截图，后台反推提示词中..."
      : payload?.mode === "translate"
        ? "已截图，后台翻译中..."
        : payload?.mode === "chat"
          ? "已截图，后台分析中..."
          : "已截图，后台识别中...";
    showCenterInfo(message);
  });
  desktopBridge.onCaptureResult(handleCaptureResult);
  desktopBridge.onTopDockState((payload) => {
    applyTopDockState(payload);
  });
}

const configPromise = isDesktop
  ? desktopBridge.getConfig()
  : fetch("/api/config").then((response) => response.json());

applyTheme(localStorage.getItem("minimal-toolbar-theme") || "system");
loadSuccessfulApiConfigs();
prepareExistingChatMessages();
setActiveTool(chatButton);
syncPanelToToolbar();
requestAnimationFrame(() => moveToolbarIndicator(activeToolButton));

configPromise
  .then((config) => {
    fillSettings(config);
    showToast(
      config.apiConfigured
        ? `API ready · ${config.model}`
        : "Demo mode · set OPENAI_API_KEY for API translation",
      "info"
    );
  })
  .catch(() => {});
