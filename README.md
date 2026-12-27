<div align="center">
# 基于拣题 v0.2 · TeacherDB Docker打包项目
</div>
### Docker / Docker Compose

仓库提供多阶段 `Dockerfile`、`docker-compose.yml`、可选的 `docker-compose.processor.yml` 与 `.dockerignore`。镜像内置 Chromium（无头模式）和中文字体，PDF 导出开箱即用；默认只绑定宿主机 `127.0.0.1`。

```bash
cp .env.example .env       # 编辑 .env，设置 TEACHERDB_AUTH_PASSWORD（必填）等
docker compose up -d --build
```

打开 <http://localhost:3050>，使用 `.env` 中设置的账号密码登录。账号由 `TEACHERDB_AUTH_USERNAME`（默认 `admin`）设置，密码由 `TEACHERDB_AUTH_PASSWORD` 设置；密码未设置时 `docker compose` 会拒绝启动。题库、附件与运行日志保存在命名卷 `teacherdb-data`（容器内 `/data`）。

| 场景 | 命令 |
| --- | --- |
| 查看日志 | `docker compose logs -f app` |
| 备份数据 | `docker compose exec app node scripts/backup.mjs`，再 `docker compose cp app:/app/backups ./backups` |
| 停止 / 停止并删除数据 | `docker compose down` / `docker compose down -v` |
| 局域网访问 | `JIANTI_WEB_BIND=0.0.0.0 docker compose up -d`，端口由 `TEACHERDB_PORT`（默认 `3050`）控制 |
| 精简镜像（无 PDF 导出） | `WITH_CHROMIUM=0 docker compose build` |
| 查看各层占用的体积 | `docker history --no-trunc teacherdb:local` |
| 直接使用已发布镜像 | `TEACHERDB_IMAGE=ghcr.io/<owner>/<repo>:latest docker compose pull && docker compose up -d` |

说明：

- 容器以 UID `1000` 的 `node` 用户运行，命名卷会继承镜像内 `/data` 的权限。改用宿主机目录时先 `mkdir -p data && sudo chown -R 1000:1000 data`，再把 compose 中的 `teacherdb-data:/data` 改为 `./data:/data`。
- 登录页只提供账号密码登录，不提供注册功能；修改密码后已有登录会话会全部失效。本地开发不设置 `JIANTI_AUTH_PASSWORD` 时保持免登录，便于调试；使用 Compose 部署时密码为必填项。`JIANTI_DEPLOYMENT_MODE=remote` 仍使用外部登录服务签发的 JWT，不启用这套单账号登录。
- `JIANTI_DEPLOYMENT_MODE=local` 适合单教师本机使用。把端口暴露到公网前，请配置 HTTPS 反向代理；多用户场景请切换到 `remote` 模式。
- 镜像里最占空间的是 Chromium、Noto CJK 字体和运行时依赖。镜像会移除容器内的 npm、类型声明、source map、PDF.js 的非 legacy 构建、docx 的 UMD/IIFE 打包文件、已编译进前端产物的图标库、构建期依赖以及 Chromium 非英文语言包；`WITH_CHROMIUM=0` 会去掉浏览器和字体（PDF 导出不可用），可再减少约 500 MB。
- 需要 Word 导入或后台 PDF 分页时，启用 Python 处理服务（含 LibreOffice，镜像较大）：

```bash
printf 'JIANTI_PROCESSOR_TOKEN=%s\n' "$(openssl rand -hex 32)" >> .env
docker compose -f docker-compose.yml -f docker-compose.processor.yml up -d --build
```

#### 自动构建与推送镜像

`.github/workflows/docker.yml` 在推送到 `main` / `master`、推送 `v*` 标签或手动触发时，构建 `linux/amd64` 镜像并推送到 GitHub Container Registry（无需额外 Secrets，使用 `GITHUB_TOKEN`）：

| 镜像 | 内容 |
| --- | --- |
| `ghcr.io/<owner>/<repo>` | 主应用，含 Chromium 与中文字体 |
| `ghcr.io/<owner>/<repo>-processor` | 可选 Python 处理服务 |

`<owner>/<repo>` 是仓库全名的小写形式。首次推送后，在仓库 **Settings → Actions → General → Workflow permissions** 选择 **Read and write permissions**，并在 **Packages** 中按需把镜像设为 public；私有镜像拉取前需执行 `docker login ghcr.io`。打 `v1.2.3` 标签会同时生成 `v1.2.3`、`1.2` 与 `latest`。
