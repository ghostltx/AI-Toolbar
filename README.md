# Minimal AI Toolbar

Minimal AI Toolbar 是一个 Windows 桌面悬浮 AI 工具条，支持 AI Chat、截图翻译、图片提示词反推、模型连通性测试和系统托盘常驻。

## 功能

- AI Chat：文本聊天、上传图片、截图后发送给 AI 分析。
- 截图翻译：右键翻译按钮截图，自动识别原文并翻译。
- 提示词反推：右键提示词按钮截图，生成适合 GPT Image 2 的图像提示词。
- 模型测试：粘贴 URL、KEY、MODEL 三行，自动识别并测试文本和图片请求是否可用。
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

### v1.0.0

- 初始桌面版本。
- 添加系统托盘常驻。
- 添加截图翻译、提示词反推、AI Chat、模型连通性测试。
- 移除源码中的默认 API URL / KEY / MODEL。

## 安全说明

- 不要把真实 API Key 提交到仓库。
- `release/`、安装包、日志、`node_modules/` 都已加入 `.gitignore`。
