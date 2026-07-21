# 像素英语小镇

一个以像素小镇为入口的英语学习 Web 项目。用户可以阅读英语文章、完成练习、查看学习进度和错题，也可以在学习广场查看动态；项目同时提供文章、用户和徽章的后台管理功能。

## 项目功能

- 用户注册、账号密码登录与登录状态校验
- 像素风小镇入口、学习广场和个人学习数据展示
- 英语文章阅读、音频播放、文章完成记录与学习进度统计
- 单选、判断、填空等题目作答，错题收藏、错题练习和学习分析
- 徽章规则配置与完成文章后的徽章发放
- 录制或上传英语音频并获取转写文本
- 后台用户、文章、音频与徽章管理；文章音频支持上传和转写时间戳生成

## 页面预览

### 登录入口

![登录入口](assets/登录入口.png)

### 小镇页面

![小镇页面](assets/小镇页面.png)

### 学习页面

![学习页面](assets/学习页面.png)

### 学习广场

![学习广场页面](assets/学习广场页面.png)

### 个人页面

![个人页面](assets/个人页面.png)

### 管理后台

![管理后台页面](assets/管理后台页面.png)

### 账号密码登录

![账号密码登录](assets/账号密码登录.png)

## 技术栈

| 部分       | 技术                                                       |
| ---------- | ---------------------------------------------------------- |
| 前端       | Next.js、React、TypeScript、Tailwind CSS、Socket.IO Client |
| 后端       | Node.js、Express、TypeScript、Zod                          |
| 数据库     | MySQL、Prisma                                              |
| 认证与安全 | JWT、bcrypt、Helmet、CORS                                  |
| 其他服务   | Redis、阿里云 OSS、Deepgram 音频转写与 AI 服务             |

## 目录结构

```text
pixel-english-town/
├── assets/               # README 页面截图
├── frontend/             # Next.js 页面、组件、静态资源与 Socket.IO 进程
├── backend/              # Express API、Prisma Client 与服务端配置
├── prisma/               # 既有数据库迁移记录
├── docs/                 # 项目文档
├── infra/                # 数据库备份等运维文件
└── AGENTS.md             # 项目协作约束
```

## 本地启动

### 1. 配置环境变量

在**本地项目目录**执行：

```powershell
Copy-Item frontend/.env.example frontend/.env
Copy-Item backend/.env.example backend/.env
```

`frontend/.env` 只配置浏览器可公开的 API 和 Socket 地址。数据库、JWT、Redis、OSS、Deepgram 等服务端配置仅填写在 `backend/.env`，不要提交到仓库。

### 2. 安装依赖

在**本地项目目录**执行：

```powershell
pnpm --dir frontend install
npm --prefix backend install
npm --prefix backend run prisma:generate
```

### 3. 启动开发服务

分别打开三个终端，并在**本地项目目录**执行：

```powershell
# 终端 1：前端开发服务
pnpm --dir frontend dev

# 终端 2：Socket.IO 服务
pnpm --dir frontend socket

# 终端 3：Express API 服务
npm --prefix backend run dev
```

默认 API 健康检查地址为 `http://localhost:4000/api/v1/health`。

## 生产构建

在**服务器项目目录**执行：

```powershell
pnpm --dir frontend install --frozen-lockfile
pnpm --dir frontend build

npm --prefix backend ci
npm --prefix backend run build
npm --prefix backend run start
```
