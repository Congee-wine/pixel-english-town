# 像素英语小镇

前端采用 Next.js，业务 API 统一由 Express 提供。仓库按运行职责拆分，前端不再包含 Next API 路由或数据库访问代码。

## 目录结构

```text
pixel-english-town/
├── frontend/             # Next.js 页面、组件、静态资源与 Socket.IO 进程
├── backend/              # Express API、Prisma Client 与服务端密钥
├── prisma/               # 既有数据库迁移记录
├── docs/                 # 项目文档
├── infra/                # 部署与运维配置
└── AGENTS.md             # 项目协作约束
```

## 本地开发

先分别配置环境变量：

```powershell
# 在本地项目目录执行
Copy-Item frontend/.env.example frontend/.env
Copy-Item backend/.env.example backend/.env
```

前端 `.env` 只放浏览器可公开的 API 和 Socket 地址；所有数据库、JWT、Groq、OSS 等密钥只放在 `backend/.env`。

启动三个进程：

```powershell
# 终端 1：在本地项目目录执行
pnpm --dir frontend dev

# 终端 2：在本地项目目录执行
pnpm --dir frontend socket

# 终端 3：在本地项目目录执行
npm --prefix backend run dev
```

## 生产构建

```powershell
# 在服务器项目目录执行
pnpm --dir frontend install --frozen-lockfile
pnpm --dir frontend build

# 在服务器 backend 目录执行
npm ci
npm run build
npm run start
```

部署前请确保 `frontend/.env` 中的 `NEXT_PUBLIC_API_BASE_URL` 指向 Express 的公开地址，`backend/.env` 中的 `CORS_ORIGIN` 指向前端域名。
