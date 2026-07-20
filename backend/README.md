# Pixel English Town API

独立 Express 后端的第一阶段：认证、用户进度、文章完成与答题记录。它复用根目录现有 MySQL 表，不执行新的数据库迁移，也不会移除现有 Next.js API。

## 本地启动

在**本地项目目录的 `backend` 文件夹**执行：

```powershell
Copy-Item .env.example .env
npm install
npm run prisma:generate
npm run dev
```

服务默认运行在 `http://localhost:4000`。健康检查地址：`GET /api/v1/health`。

## 当前接口

- `POST /api/v1/auth/register`：注册并创建学习进度
- `POST /api/v1/auth/login`：登录并返回 JWT
- `GET /api/v1/auth/me`：获取当前用户
- `GET /api/v1/learning/progress`：获取当前用户学习进度
- `POST /api/v1/learning/articles/:articleId/complete`：完成文章
- `POST /api/v1/learning/questions/:questionId/attempt`：提交答题记录

除注册、登录和健康检查外，接口须在 `Authorization` 请求头携带 `Bearer <token>`。
