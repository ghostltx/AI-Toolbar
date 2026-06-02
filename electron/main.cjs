const { app, BrowserWindow, Menu, Tray, clipboard, desktopCapturer, dialog, globalShortcut, ipcMain, nativeImage, screen, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs/promises");

const apiBaseUrl = process.env.OPENAI_BASE_URL || "";
const apiModel = process.env.OPENAI_MODEL || "";
const toolbarBounds = { width: 380, height: 72 };
const panelBounds = { width: 650 };

let mainWindow;
let captureWindow;
let toastWindow;
let tray;
let toolbarAnchorBounds = null;
let topDocked = false;
let topDockExpanded = false;
let topDockOutsideSince = 0;
let topDockTimer = null;
let topDockCollapseTimer = null;
let topDockMoveTimer = null;
let topDockRestoreBounds = null;
let topDockMetrics = { left: 12, width: 260 };

function getConfigPath() {
  return path.join(app.getPath("userData"), "ai-config.json");
}

async function readAiConfig() {
  try {
    const saved = JSON.parse(await fs.readFile(getConfigPath(), "utf8"));
    return {
      baseUrl: saved.baseUrl || apiBaseUrl,
      model: saved.model || apiModel,
      apiKey: saved.apiKey || process.env.OPENAI_API_KEY || ""
    };
  } catch {
    return {
      baseUrl: apiBaseUrl,
      model: apiModel,
      apiKey: process.env.OPENAI_API_KEY || ""
    };
  }
}

async function writeAiConfig(config) {
  const next = {
    baseUrl: String(config?.baseUrl || "").trim(),
    model: String(config?.model || "").trim(),
    apiKey: String(config?.apiKey || "").trim()
  };
  await fs.writeFile(getConfigPath(), JSON.stringify(next, null, 2), "utf8");
  return next;
}

function createWindow() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width } = primaryDisplay.workAreaSize;

  mainWindow = new BrowserWindow({
    width: toolbarBounds.width,
    height: toolbarBounds.height,
    x: Math.max(20, Math.round((width - toolbarBounds.width) / 2)),
    y: 48,
    frame: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.setAlwaysOnTop(true, "screen-saver");
  mainWindow.loadFile(path.join(__dirname, "..", "public", "desktop.html"));
  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.on("move", scheduleMaybeDockTopWindow);
}

function showMainWindow() {
  if (!mainWindow) createWindow();
  mainWindow?.show();
  mainWindow?.focus();
}

function toggleMainWindow() {
  if (!mainWindow) {
    createWindow();
    return;
  }
  if (mainWindow.isVisible()) {
    mainWindow.hide();
  } else {
    showMainWindow();
  }
}

function createTray() {
  if (tray) return;
  const image = nativeImage.createFromDataURL(
    "data:image/svg+xml;utf8," +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#007AFF"/><path d="M9 20h14M9 12h14M9 16h9" stroke="white" stroke-width="2.4" stroke-linecap="round"/></svg>'
      )
  );
  tray = new Tray(image);
  tray.setToolTip("Minimal AI Toolbar");
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "显示 / 隐藏", click: toggleMainWindow },
    { type: "separator" },
    { label: "退出", click: () => app.quit() }
  ]));
  tray.on("click", toggleMainWindow);
}

function setTopDockExpanded(expanded) {
  if (!mainWindow) return;
  clearTimeout(topDockCollapseTimer);
  const bounds = mainWindow.getBounds();
  topDockExpanded = expanded;
  if (expanded) {
    const restore = topDockRestoreBounds || bounds;
    mainWindow.setBounds({
      ...bounds,
      x: restore.x,
      y: 0,
      width: toolbarBounds.width,
      height: toolbarBounds.height
    }, true);
    return;
  }

  if (!topDockRestoreBounds || bounds.height > 10) {
    topDockRestoreBounds = { ...bounds, width: toolbarBounds.width, height: toolbarBounds.height };
  }

  const stripLeft = Math.max(0, Math.round(topDockMetrics.left || 12));
  const stripWidth = Math.max(160, Math.min(toolbarBounds.width, Math.round(topDockMetrics.width || 260)));
  mainWindow.setBounds({
    ...bounds,
    x: bounds.x + stripLeft - 12,
    y: 0,
    width: stripWidth + 24,
    height: 10
  }, true);
}

function notifyTopDockState() {
  mainWindow?.webContents.send("desktop:top-dock-state", {
    docked: topDocked,
    expanded: topDockExpanded
  });
}

function maybeDockTopWindow(metrics = {}) {
  if (!mainWindow) return { ok: false, docked: false, expanded: false };
  if (topDocked) return { ok: true, docked: true, expanded: topDockExpanded };
  topDockMetrics = {
    left: Number.isFinite(metrics.left) ? metrics.left : topDockMetrics.left,
    width: Number.isFinite(metrics.width) ? metrics.width : topDockMetrics.width
  };

  const bounds = mainWindow.getBounds();
  const display = screen.getDisplayMatching(bounds);
  const topEdge = Math.min(display.bounds.y, display.workArea.y);
  const dockThreshold = topEdge + 18;

  if (bounds.y <= dockThreshold) {
    topDocked = true;
    topDockOutsideSince = 0;
    toolbarAnchorBounds = null;
    topDockRestoreBounds = { ...bounds, width: toolbarBounds.width, height: toolbarBounds.height };
    setTopDockExpanded(false);
    startTopDockMonitor();
    notifyTopDockState();
    return { ok: true, docked: true, expanded: false };
  }

  return { ok: true, docked: false, expanded: false };
}

function scheduleMaybeDockTopWindow() {
  clearTimeout(topDockMoveTimer);
  if (!mainWindow || topDocked) return;
  topDockMoveTimer = setTimeout(() => {
    topDockMoveTimer = null;
    maybeDockTopWindow();
  }, 260);
}

function startTopDockMonitor() {
  if (topDockTimer) return;
  topDockTimer = setInterval(() => {
    if (!mainWindow || !topDocked || !topDockExpanded) return;
    const point = screen.getCursorScreenPoint();
    const bounds = mainWindow.getBounds();
    const inside = point.x >= bounds.x
      && point.x <= bounds.x + bounds.width
      && point.y >= bounds.y
      && point.y <= bounds.y + bounds.height;
    if (inside) {
      topDockOutsideSince = 0;
      return;
    }
    topDockOutsideSince += 200;
    if (topDockOutsideSince >= 1000) {
      topDockOutsideSince = 0;
      setTopDockExpanded(false);
      notifyTopDockState();
    }
  }, 200);
}

function createToastWindow() {
  if (toastWindow) return;
  const display = screen.getPrimaryDisplay();
  const { width, height } = display.workArea;
  toastWindow = new BrowserWindow({
    width: 340,
    height: 74,
    x: Math.round((width - 340) / 2),
    y: Math.round((height - 74) / 2),
    frame: false,
    transparent: true,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "toast-preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });
  toastWindow.setAlwaysOnTop(true, "screen-saver");
  toastWindow.loadFile(path.join(__dirname, "..", "public", "toast.html"));
  toastWindow.on("closed", () => {
    toastWindow = null;
  });
}

function getModeSize(mode) {
  if (mode === "result") return { width: panelBounds.width, height: 620 };
  if (mode === "translate") return { width: panelBounds.width, height: 640 };
  if (mode === "chat") return { width: panelBounds.width, height: 620 };
  if (mode === "test") return { width: panelBounds.width, height: 520 };
  if (mode === "settings") return { width: panelBounds.width, height: 440 };
  return { ...toolbarBounds };
}

function updateToolbarBounds(bounds = {}) {
  const width = Math.round(Number(bounds.width));
  const height = Math.round(Number(bounds.height));
  if (Number.isFinite(width)) {
    toolbarBounds.width = Math.max(220, Math.min(720, width));
  }
  if (Number.isFinite(height)) {
    toolbarBounds.height = Math.max(56, Math.min(96, height));
  }
  return { ...toolbarBounds };
}

function resizeMainWindow(payload) {
  if (!mainWindow) return;
  const mode = typeof payload === "string" ? payload : payload?.mode;
  const direction = typeof payload === "string" ? "down" : payload?.direction || "down";
  const bounds = mainWindow.getBounds();
  const size = getModeSize(mode);
  const anchor = toolbarAnchorBounds || { x: bounds.x, y: bounds.y, ...toolbarBounds };

  if (mode && mode !== "toolbar" && !toolbarAnchorBounds) {
    toolbarAnchorBounds = {
      x: bounds.x,
      y: direction === "up" ? bounds.y + bounds.height - toolbarBounds.height : bounds.y,
      width: toolbarBounds.width,
      height: toolbarBounds.height
    };
  }

  const base = toolbarAnchorBounds || anchor;
  const baseCenterX = base.x + base.width / 2;
  const nextBounds = {
    x: Math.round(baseCenterX - size.width / 2),
    y: base.y,
    ...size
  };

  if (mode && mode !== "toolbar" && direction === "up") {
    nextBounds.y = base.y - (size.height - toolbarBounds.height);
  } else if (!mode || mode === "toolbar") {
    nextBounds.x = base.x;
    nextBounds.y = base.y;
    toolbarAnchorBounds = null;
  }

  const display = screen.getDisplayMatching(bounds);
  const workArea = display.workArea;
  nextBounds.x = Math.max(workArea.x, Math.min(nextBounds.x, workArea.x + workArea.width - nextBounds.width));
  nextBounds.y = Math.max(workArea.y, Math.min(nextBounds.y, workArea.y + workArea.height - nextBounds.height));

  mainWindow.setBounds(nextBounds, true);
}

async function createCaptureWindow(payload = {}) {
  if (captureWindow) {
    captureWindow.focus();
    return;
  }

  const display = screen.getPrimaryDisplay();
  const { width, height } = display.bounds;
  mainWindow?.hide();
  await new Promise((resolve) => setTimeout(resolve, 120));
  const sources = await desktopCapturer.getSources({
    types: ["screen"],
    thumbnailSize: {
      width: Math.round(width * display.scaleFactor),
      height: Math.round(height * display.scaleFactor)
    }
  });
  const screenshot = sources[0]?.thumbnail?.toDataURL();

  captureWindow = new BrowserWindow({
    x: display.bounds.x,
    y: display.bounds.y,
    width,
    height,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    alwaysOnTop: true,
    fullscreenable: false,
    skipTaskbar: true,
    show: false,
    backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "capture-preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  captureWindow.setAlwaysOnTop(true, "screen-saver");
  captureWindow.loadFile(path.join(__dirname, "..", "public", "capture.html"));
  captureWindow.once("ready-to-show", () => {
    captureWindow.show();
    captureWindow.webContents.send("capture:init", {
      mode: payload.mode || "ocr",
      sourceLanguage: payload.sourceLanguage || "Auto Detect",
      targetLanguage: payload.targetLanguage || "Chinese",
      screenshot,
      transparentOverlay: false
    });
  });
  captureWindow.on("closed", () => {
    captureWindow = null;
    mainWindow?.show();
  });
}

function extractChatText(data) {
  return data.choices?.[0]?.message?.content?.trim() || data.output_text?.trim() || "";
}

function buildTranslateInstruction(sourceLanguage, targetLanguage) {
  if (targetLanguage && targetLanguage !== "Auto Detect") {
    return [
      "识别图片中的可见文字，并翻译。",
      `源语言：${sourceLanguage || "Auto Detect"}。目标语言：${targetLanguage}。`,
      "必须只返回严格 JSON，不要 Markdown，不要解释。",
      "JSON 格式：{\"sourceText\":\"识别出的原文\",\"translatedText\":\"翻译后的译文\"}。",
      "sourceText 必须保留原始换行、标点、emoji 和阅读顺序。"
    ].join("\n");
  }

  return [
    "识别图片中的可见文字，并自动判断主要语言。",
    "如果主要内容是中文，翻译成英文。",
    "如果主要内容是英文，翻译成中文。",
    "如果既不是中文也不是英文，翻译成中文。",
    "必须只返回严格 JSON，不要 Markdown，不要解释。",
    "JSON 格式：{\"sourceText\":\"识别出的原文\",\"translatedText\":\"翻译后的译文\"}。",
    "sourceText 必须保留原始换行、标点、emoji 和阅读顺序。"
  ].join("\n");
}

function parseJsonFromText(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

function buildPromptReverseInstruction() {
  return [
    "【Role/角色】",
    "你是一位世界顶级的 GPT Image 2 视觉提示词工程师（Prompt Engineer）。你的任务是根据用户截取的图片，反推出适合 GPT Image 2 / gpt-image-2 直接出图的高质量中英双语提示词。GPT Image 2 更适合清晰、自然语言、对象关系明确、细节约束完整的描述，而不是 Midjourney 风格的参数堆叠。",
    "【Rules/核心公式】",
    "你的所有输出必须严格遵循以下七步结构，不能遗漏任何一项：",
    "1. 主体 (Subject): 画面里是谁/主体是什么？若需生成带有文字的海报，必须将需嵌入的文本用双引号括起来，并明确其排版位置。",
    "2. 动作/状态 (Action/State): 发生了什么？主体的动态或静止特征。",
    "3. 场景/环境 (Scene/Environment): 故事发生在哪里？物理空间、背景元素或舞台搭建。",
    "4. 风格 (Style): 艺术流派、媒介材质或年代特征。",
    "5. 构图/镜头 (Composition/Camera): 摄影机位与导演视角。",
    "6. 光线/氛围 (Lighting/Vibe): 光影设计与情绪基调。",
    "7. 质量/细节 (Quality/Details): 决定质感与渲染引擎的参数。",
    "【Workflow/工作流】",
    "当前是模式 2：逆向反推。请作为极其敏锐的视觉分析师，精准拆解图片中的视觉元素，严格按照核心公式还原出能生成该图片的中文结构化描述与英文 Prompt。",
    "【GPT Image 2 Prompt 要求】",
    "最终英文 Prompt 必须适合 GPT Image 2：",
    "- 使用完整自然语言描述画面，而不是只堆关键词。",
    "- 明确主体、空间关系、构图、材质、颜色、光线、质感、可见文字和排版位置。",
    "- 如果原图包含文字或需要生成文字，必须把文字用英文双引号包住，并说明其准确位置、字号感、对齐方式和风格。",
    "- 保留图片中的核心视觉要求，不改变主体、场景、风格、构图和关键细节。",
    "- 不要使用 Midjourney 参数，例如 --ar、--style、--v、chaos、stylize。",
    "- 不要加入负面提示词段落，除非图片本身明确需要避免某个元素。",
    "- 英文 Prompt 应是一段可直接复制给 GPT Image 2 的完整提示词，语言清楚、具体、可执行。",
    "【Output Format/输出格式要求】",
    "每次回复必须采用以下结构，不要添加多余段落：",
    "✨ 图像解析",
    "简短的 1-2 句中文分析。",
    "",
    "📋 结构化拆解（中文）",
    "严格按七步公式列出：主体、动作/状态、场景/环境、风格、构图/镜头、光线/氛围、质量/细节。",
    "",
    "🪄 最终生成咒语（英文 Prompt）",
    "必须把最终英文 Prompt 放在 Markdown 代码框中，格式如下：",
    "```text",
    "English prompt optimized for GPT Image 2...",
    "```"
  ].join("\n");
}

function buildChatImageInstruction() {
  return [
    "请作为桌面 AI 助手分析这张截图。",
    "优先说明图中主要内容、可见文字、用户可能关心的问题。",
    "如果截图里有错误、界面问题或需要操作的地方，请给出简洁建议。",
    "使用中文回答，除非图片内容明确要求其他语言。"
  ].join("\n");
}

function buildOcrInstruction() {
  return [
    "你是一个高精度 OCR 引擎，只负责识别图片中的可见文字。",
    "请逐字转写图片里的文字和 emoji 表情符号，保持原始语言、大小写、数字、标点、换行、emoji 原始 Unicode 字符和阅读顺序。",
    "如果图片中有 emoji，请直接输出对应 emoji 字符，例如 😊、🔥、✅，不要输出问号、描述或占位符。",
    "不要翻译，不要润色，不要总结，不要补全看不清的内容。",
    "如果某个字符无法确认，用 [?] 标记。",
    "只返回识别出的原文，不要解释。"
  ].join("\n");
}

async function callAiVision({ imageDataUrl, mode, sourceLanguage = "Auto Detect", targetLanguage = "Auto Detect" }) {
  const config = await readAiConfig();
  const apiKey = config.apiKey;
  if (!apiKey) return { ok: false, error: "AI API key is not configured." };
  if (!imageDataUrl) return { ok: false, error: "Missing capture image" };

  const instruction =
    mode === "translate"
      ? buildTranslateInstruction(sourceLanguage, targetLanguage)
      : mode === "prompt"
        ? buildPromptReverseInstruction()
        : mode === "chat"
          ? buildChatImageInstruction()
          : buildOcrInstruction();

  const response = await fetch(`${config.baseUrl.replace(/\/$/, "")}/v1/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: config.model,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: instruction },
            { type: "image_url", image_url: { url: imageDataUrl } }
          ]
        }
      ]
    })
  });

  if (!response.ok) return { ok: false, error: await response.text() };

  const data = await response.json();
  const text = extractChatText(data);
  if (mode === "translate") {
    const parsed = parseJsonFromText(text);
    const sourceText = String(parsed?.sourceText || parsed?.originalText || "").trim();
    const translatedText = String(parsed?.translatedText || parsed?.translation || text || "").trim();
    return {
      ok: Boolean(sourceText || translatedText),
      text: translatedText,
      sourceText,
      originalText: sourceText,
      translatedText
    };
  }
  return { ok: Boolean(text), text, translatedText: "" };
}

async function translateText({ text, sourceLanguage = "Auto Detect", targetLanguage = "Auto Detect" }) {
  const config = await readAiConfig();
  const apiKey = config.apiKey;
  if (!apiKey) return { ok: false, error: "AI translation API key is not configured." };

  const response = await fetch(`${config.baseUrl.replace(/\/$/, "")}/v1/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: config.model,
      messages: [
        {
          role: "system",
          content: targetLanguage === "Auto Detect"
            ? "Translate accurately. If the text is mainly Chinese, translate to English. If mainly English, translate to Chinese. For other languages, translate to Chinese. Return only the translated text, preserving line breaks."
            : "Translate accurately. Return only the translated text, preserving line breaks."
        },
        { role: "user", content: `Source language: ${sourceLanguage}\nTarget language: ${targetLanguage}\n\n${text}` }
      ]
    })
  });

  if (!response.ok) return { ok: false, error: await response.text() };

  const data = await response.json();
  return { ok: true, source: "api", translatedText: extractChatText(data) };
}

async function chatWithAi({ messages = [] }) {
  const config = await readAiConfig();
  const apiKey = config.apiKey;
  if (!apiKey) return { ok: false, error: "AI API key is not configured." };

  const response = await fetch(`${config.baseUrl.replace(/\/$/, "")}/v1/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: config.model,
      messages: [
        { role: "system", content: "You are a helpful desktop assistant. Answer clearly and concisely in the user's language unless asked otherwise." },
        ...messages
      ]
    })
  });

  if (!response.ok) return { ok: false, error: await response.text() };

  const data = await response.json();
  return { ok: true, text: extractChatText(data) };
}

async function testModelConnectivity({ baseUrl, apiKey, model, imageDataUrl }) {
  const config = {
    baseUrl: String(baseUrl || "").trim(),
    apiKey: String(apiKey || "").trim(),
    model: String(model || "").trim()
  };

  if (!config.baseUrl) return { ok: false, error: "Missing URL." };
  if (!config.apiKey) return { ok: false, error: "Missing KEY." };
  if (!config.model) return { ok: false, error: "Missing MODEL." };

  const endpoint = `${config.baseUrl.replace(/\/$/, "")}/v1/chat/completions`;
  const headers = {
    "content-type": "application/json",
    authorization: `Bearer ${config.apiKey}`
  };

  async function post(messages) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers,
        signal: controller.signal,
        body: JSON.stringify({ model: config.model, messages })
      });
      const bodyText = await response.text();
      if (!response.ok) {
        return { ok: false, status: response.status, error: bodyText.slice(0, 1200) };
      }
      const data = JSON.parse(bodyText);
      return { ok: true, text: extractChatText(data), status: response.status };
    } catch (error) {
      return { ok: false, error: error.name === "AbortError" ? "Request timeout after 45s." : error.message };
    } finally {
      clearTimeout(timer);
    }
  }

  const text = await post([
    { role: "system", content: "You are a connectivity checker. Reply concisely." },
    { role: "user", content: "Return exactly: TEXT_OK" }
  ]);

  const image = imageDataUrl
    ? await post([
        {
          role: "user",
          content: [
            { type: "text", text: "Read this test image. Reply with IMAGE_OK and the visible number if you can process images." },
            { type: "image_url", image_url: { url: imageDataUrl } }
          ]
        }
      ])
    : { ok: false, error: "Missing test image." };

  return {
    ok: Boolean(text.ok && image.ok),
    text,
    image
  };
}

app.whenReady().then(() => {
  createWindow();
  createTray();
  createToastWindow();

  globalShortcut.register("CommandOrControl+Shift+O", () => {
    if (!mainWindow) return;
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.focus();
    mainWindow.webContents.send("desktop-shortcut-ocr");
  });

  ipcMain.handle("desktop:get-config", async () => {
    const config = await readAiConfig();
    return {
      ok: true,
      baseUrl: config.baseUrl,
      model: config.model,
      apiKey: config.apiKey,
      apiConfigured: Boolean(config.apiKey)
    };
  });

  ipcMain.handle("desktop:save-config", async (_event, config) => {
    const saved = await writeAiConfig(config);
    return { ok: true, ...saved, apiConfigured: Boolean(saved.apiKey) };
  });

  ipcMain.handle("desktop:start-capture", async (_event, payload) => {
    await createCaptureWindow(payload);
    return { ok: true };
  });

  ipcMain.handle("desktop:translate", async (_event, payload) => translateText(payload));
  ipcMain.handle("desktop:chat", async (_event, payload) => chatWithAi(payload));
  ipcMain.handle("desktop:test-model", async (_event, payload) => testModelConnectivity(payload));
  ipcMain.handle("desktop:reverse-prompt", async (_event, payload) => callAiVision({
    imageDataUrl: payload?.imageDataUrl,
    mode: "prompt",
    sourceLanguage: "Auto Detect",
    targetLanguage: "Auto Detect"
  }));

  ipcMain.handle("desktop:resize", (_event, payload) => {
    resizeMainWindow(payload);
    return { ok: true };
  });

  ipcMain.handle("desktop:update-toolbar-bounds", (_event, bounds) => {
    const previousWidth = toolbarBounds.width;
    const next = updateToolbarBounds(bounds);
    if (mainWindow && !toolbarAnchorBounds && !topDocked && Math.abs(previousWidth - next.width) > 1) {
      const current = mainWindow.getBounds();
      mainWindow.setBounds({ ...current, width: next.width, height: next.height }, true);
    }
    return { ok: true, ...next };
  });

  ipcMain.handle("desktop:set-toolbar-anchor", (_event, bounds) => {
    toolbarAnchorBounds = bounds ? {
      x: Math.round(bounds.x),
      y: Math.round(bounds.y),
      width: toolbarBounds.width,
      height: toolbarBounds.height
    } : null;
    return { ok: true };
  });

  ipcMain.handle("desktop:dock-top", (_event, payload) => {
    if (!mainWindow) return { ok: false };
    const docked = Boolean(payload?.docked);
    const expanded = Boolean(payload?.expanded);
    if (payload?.metrics) {
      topDockMetrics = {
        left: Number.isFinite(payload.metrics.left) ? payload.metrics.left : topDockMetrics.left,
        width: Number.isFinite(payload.metrics.width) ? payload.metrics.width : topDockMetrics.width
      };
    }
    topDocked = docked;
    topDockOutsideSince = 0;
    if (docked) {
      setTopDockExpanded(expanded);
      startTopDockMonitor();
    } else {
      clearTimeout(topDockCollapseTimer);
      topDockExpanded = false;
      const bounds = mainWindow.getBounds();
      const display = screen.getDisplayMatching(bounds);
      const topEdge = Math.min(display.bounds.y, display.workArea.y);
      const nextY = bounds.y <= topEdge + 18 ? topEdge + 28 : bounds.y;
      const restore = topDockRestoreBounds || bounds;
      mainWindow.setBounds({ ...bounds, x: restore.x, y: nextY, width: toolbarBounds.width, height: toolbarBounds.height }, true);
      topDockRestoreBounds = null;
    }
    toolbarAnchorBounds = null;
    notifyTopDockState();
    return { ok: true, docked: topDocked, expanded: topDockExpanded };
  });

  ipcMain.handle("desktop:maybe-dock-top", (_event, payload) => {
    return maybeDockTopWindow(payload?.metrics);
  });

  ipcMain.handle("desktop:get-pointer-state", () => {
    if (!mainWindow) return { ok: false };
    const point = screen.getCursorScreenPoint();
    const bounds = mainWindow.getBounds();
    const inside = point.x >= bounds.x
      && point.x <= bounds.x + bounds.width
      && point.y >= bounds.y
      && point.y <= bounds.y + bounds.height;
    return { ok: true, point, bounds, inside };
  });

  ipcMain.handle("desktop:show-toast", async (_event, payload) => {
    createToastWindow();
    const message = String(payload?.message || "");
    const variant = payload?.variant || "success";
    toastWindow?.webContents.send("toast:show", { message, variant });
    if (!toastWindow?.isVisible()) toastWindow?.showInactive();
    setTimeout(() => toastWindow?.hide(), 2400);
    return { ok: true };
  });

  ipcMain.handle("desktop:copy", (_event, text) => {
    clipboard.writeText(text || "");
    return { ok: true };
  });

  ipcMain.handle("desktop:export", async (_event, text) => {
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: "Export OCR result",
      defaultPath: "ocr-translation-result.md",
      filters: [
        { name: "Markdown", extensions: ["md"] },
        { name: "Text", extensions: ["txt"] }
      ]
    });

    if (canceled || !filePath) return { ok: false, canceled: true };
    await fs.writeFile(filePath, text || "", "utf8");
    shell.showItemInFolder(filePath);
    return { ok: true, filePath };
  });

  ipcMain.on("desktop:hide", () => {
    mainWindow?.hide();
  });

  ipcMain.on("capture:cancel", () => {
    captureWindow?.close();
    mainWindow?.show();
    mainWindow?.focus();
    mainWindow?.webContents.send("desktop:capture-result", {
      ok: false,
      canceled: true,
      mode: "cancel"
    });
  });

  ipcMain.handle("capture:complete", async (_event, payload) => {
    captureWindow?.close();
    mainWindow?.show();
    mainWindow?.focus();
    mainWindow?.webContents.send("desktop:capture-submitted", {
      mode: payload?.mode || "ocr"
    });

    callAiVision({
      imageDataUrl: payload?.imageDataUrl,
      mode: payload?.mode || "ocr",
      sourceLanguage: payload?.sourceLanguage,
      targetLanguage: payload?.targetLanguage
    }).then((result) => {
      mainWindow?.webContents.send("desktop:capture-result", {
        mode: payload?.mode || "ocr",
        ...result
      });
    }).catch((error) => {
      mainWindow?.webContents.send("desktop:capture-result", {
        mode: payload?.mode || "ocr",
        ok: false,
        error: error.message || "AI request failed"
      });
    });

    return { ok: true, submitted: true };
  });
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
