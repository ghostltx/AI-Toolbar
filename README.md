# Minimal AI Toolbar

Minimal AI Toolbar 是一个 Windows 桌面悬浮 AI 工具条，支持 AI Chat、截图翻译、图片提示词反推、模型连通性测试和系统托盘常驻。

## 功能

- AI Chat：文本聊天、上传图片、截图后发送给 AI 分析。
- OCR：右键截图识别文字并复制到剪贴板，左键查看最近 OCR 历史。
- 截图翻译：右键翻译按钮截图，自动识别原文并翻译。
- 提示词反推：右键提示词按钮截图，生成适合 GPT Image 2 的图像提示词。
- 模型测试：右键粘贴 URL、KEY、MODEL 三行并测试文本和图片请求；左键查看测试成功的 API 列表并一键启用。
- 系统托盘：启动后不占用任务栏，常驻右下角托盘区域。
- 顶部隐藏：拖到屏幕顶部后自动收起成蓝色条，鼠标移入展开。

## 本地运行

```powershell
npm install
npm run desktop
```

## 打包

生成完整运行目录：

```powershell
npm run pack
```

生成便携版：

```powershell
npm run dist
```

构建产物会输出到 `release/`。该目录不会提交到仓库。

## API 配置

仓库不会内置任何 API Key、URL 或模型名。首次运行后，在设置面板中填写：

- URL：OpenAI-compatible API base URL
- KEY：API Key
- MODEL：模型名称

配置会保存在本机 Electron userData 目录，不会写入前端源码。

也可以通过环境变量提供默认值：

```powershell
$env:OPENAI_BASE_URL="https://your-api.example.com"
$env:OPENAI_API_KEY="your-key"
$env:OPENAI_MODEL="your-model-name"
npm run desktop
```

## 版本

### v1.1.0

- 恢复 OCR 入口：AI Chat 和翻译之间新增 OCR 按钮，右键截图识别，左键查看识别历史。
- 优化截图裁剪：截图前隐藏工具条，显示真实截图预览，并按图片显示区域精确裁剪，减少 OCR 选区错位。
- 优化工具条尺寸：工具条窗口按可见按钮自动收缩，避免透明区域挡住后方内容。
- 统一弹窗定位：OCR 历史、翻译、提示词、AI Chat、模型测试和设置面板按工具条中心固定展开。
- 优化模型测试：左键显示成功 API 列表，右键打开测试输入框；测试通过后可一键应用并保存到本地列表。
- 优化状态显示：运行中才显示圆形状态环，空闲时不占用工具条空间。

### v1.0.0

- 初始桌面版本。
- 添加系统托盘常驻。
- 添加截图翻译、提示词反推、AI Chat、模型连通性测试。
- 移除源码中的默认 API URL / KEY / MODEL。

## 安全说明

- 不要把真实 API Key 提交到仓库。
- `release/`、安装包、日志、`node_modules/` 都已加入 `.gitignore`。
