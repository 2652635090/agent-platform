# 🤖 智能体平台 (Agent Platform)

一个零依赖、可自定义的智能体（AI Agent）平台。自带**人格系统**、**长期记忆系统**、**知识库**，只需填入你的 LLM API Key 即可使用。

运行环境仅需 Node.js 18+，无需安装任何 npm 依赖，数据全部保存在本地，不经过任何第三方服务器。

## ✨ 功能特性

- **AI 虚拟陪伴系统**：面向情感陪伴场景
  - **关系系统**：亲密度累计，等级从「初识」一路成长为「灵魂伴侣」，随互动自动升级
  - **情绪系统**：AI 心情实时变化（开心/温暖/俏皮/想你/治愈…），自动感知并回应你的情绪；你也可手动标记心情，低落时 TA 会温柔陪伴
  - **对话模式**：日常聊天 / 倾诉树洞 / 角色扮演 一键切换
  - **重要时刻簿**：自动记录值得纪念的瞬间，支持手动添加与管理
  - **主动问候**：每天按时间段（早安/午安/下午好/晚安）主动打招呼
  - **用户画像**：自动记住你的昵称、偏好、生日等，随时间越来越懂你
- **API 一键配置**：兼容 OpenAI / DeepSeek / Moonshot / 智谱 / Qwen 等所有 OpenAI 格式接口，填写 Base URL + API Key 即可
- **人格系统**：6 种人格预设 + 6 项人格滑杆（创造力/详细程度/正式程度/共情/幽默/主动性）+ 性格特点/说话风格/职责/背景/规则/自定义系统提示词，完全自定义
- **记忆系统**：
  - 自动从对话中提取值得长期记住的信息
  - 手动添加记忆
  - Embedding 向量语义召回（自动降级为关键词相似度匹配）
  - 可调召回阈值与召回数量
- **知识库**：粘贴资料后回答时自动语义检索引用
- **模型参数**：每个智能体独立设置模型、温度、最大 Token
- **流式对话**：SSE 流式输出
- **多智能体**：创建任意数量的智能体，分别管理
- **移动端适配**：响应式界面，侧边栏抽屉式导航

## 🚀 快速开始

### 1. 启动服务

```bash
node server.js
```

或设置端口：

```bash
PORT=3005 node server.js
```

浏览器打开 `http://localhost:8756`。

### 2. 配置 API Key

点击右上角 **⚙️ API 设置**，填写：

| 配置项 | 说明 | 示例 |
| --- | --- | --- |
| API Base URL | OpenAI 格式接口地址 | `https://api.openai.com/v1` |
| API Key | 你的密钥 | `sk-...` |
| 默认模型 | 聊天模型 | `gpt-4o-mini` / `deepseek-chat` |
| Embedding 模型 | 记忆检索用向量模型 | `text-embedding-3-small` |

点击「测试连接并获取模型」验证，然后保存。

### 3. 创建智能体

点击「＋新建」，配置：
- **基本信息**：名称、头像、简介
- **人格系统**：预设 + 滑杆 + 各种设定，或直接编写自定义系统提示词
- **记忆系统**：开关自动记忆、调整召回参数、管理长期记忆
- **知识库**：添加参考资料
- **模型参数**：模型、温度、最大 Token

保存后即可对话。

## 📁 项目结构

```
agent-platform/
├── server.js          # Node.js 后端（零依赖，含全部 API）
├── public/
│   ├── index.html     # 前端页面
│   ├── style.css      # 样式（含移动端适配）
│   └── app.js         # 前端逻辑（SSE 流式对话）
├── data/              # 运行时数据（自动生成，勿提交）
│   ├── config.json    # API 配置
│   ├── agents.json    # 智能体定义
│   └── memories.json  # 长期记忆
└── start.bat          # Windows 一键启动脚本
```

## 🔒 安全说明

- API Key 只保存在本机 `data/config.json`，不会上传到任何第三方
- `data/` 目录已在 `.gitignore` 中排除，不会泄露到 Git 仓库
- 生产部署建议为 `data/` 设置访问权限，或放置于非 Web 可读目录

## 📡 API 概览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET/POST | `/api/config` | 读取/保存 API 配置 |
| POST | `/api/test` | 测试连接并获取模型列表 |
| GET | `/api/models` | 获取可用模型 |
| GET/POST | `/api/agents` | 智能体列表 / 创建 |
| GET/PUT/DELETE | `/api/agents/:id` | 智能体详情 / 更新 / 删除 |
| POST | `/api/agents/:id/chat` | 流式对话（SSE） |
| GET/POST | `/api/agents/:id/memories` | 记忆列表 / 添加 |
| DELETE | `/api/agents/:id/memories/:mid` | 删除记忆 |
| GET/POST | `/api/agents/:id/companion` | 陪伴状态（等级/情绪/模式/时刻） |
| POST | `/api/agents/:id/mood` | 设置用户心情 |
| POST | `/api/agents/:id/mode` | 切换对话模式 |
| GET/POST | `/api/agents/:id/moments` | 时刻簿列表 / 记录时刻 |
| DELETE | `/api/agents/:id/moments/:mid` | 删除时刻 |
| POST | `/api/agents/:id/greeting` | 获取每日主动问候 |

## 🖥️ 部署到服务器

以 Ubuntu 22.04 + systemd 为例：

```bash
sudo mkdir -p /opt/agent-platform
# 将 server.js 与 public/ 上传到 /opt/agent-platform/

sudo tee /etc/systemd/system/agent-platform.service > /dev/null <<'EOF'
[Unit]
Description=Agent Platform
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/agent-platform
ExecStart=/usr/bin/node server.js
Environment=PORT=3005
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now agent-platform
```

## 📄 License

MIT
