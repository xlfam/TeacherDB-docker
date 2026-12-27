# syntax=docker/dockerfile:1.7
#
# TeacherDB images
#   app        docker build -t teacherdb .
#   processor  docker build -t teacherdb-processor --target processor .
#
# Build args:
#   WITH_CHROMIUM=0   omit Chromium and CJK fonts (small image, no PDF export)

ARG NODE_IMAGE=node:22.22.0-bookworm-slim
ARG PYTHON_IMAGE=python:3.11-slim-bookworm

FROM ${NODE_IMAGE} AS node-base
ENV NEXT_TELEMETRY_DISABLED=1 \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false
WORKDIR /app

# ---------------------------------------------------------------------------
# Build-time dependencies (dev deps included for `next build`).
# ---------------------------------------------------------------------------
FROM node-base AS deps
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates python3 make g++ \
 && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --include=dev --include=optional

# ---------------------------------------------------------------------------
# Production build.
# ---------------------------------------------------------------------------
FROM node-base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# next.config.mjs 是可选配置。仓库漏传该文件时生成空配置，
# 避免 runner 阶段 COPY 失败，同时不改变 Next.js 的默认行为。
RUN if [ ! -f next.config.mjs ]; then \
      printf '/** @type {import("next").NextConfig} */\nconst nextConfig = {};\n\nexport default nextConfig;\n' > next.config.mjs; \
    fi \
 && npm run build \
 && rm -rf .next/cache

# ---------------------------------------------------------------------------
# Runtime node_modules: dev deps and build caches stripped.
# ---------------------------------------------------------------------------
FROM builder AS prod-deps
# next start 读取 .mjs 配置，不需要 SWC；ESM 构建产物、文档与实验性
# React 包只在 `next build` 阶段使用，运行时可以全部删掉。类型声明、source map、
# PDF.js 的普通构建、docx 的 UMD/IIFE 打包以及 better-sqlite3 的源码同样只在
# 构建/开发期有用。
RUN npm prune --omit=dev \
 && npm cache clean --force \
 && find node_modules -type f \( -name '*.map' -o -name '*.md' -o -name '*.d.ts' -o -name '*.d.mts' -o -name '*.d.cts' \) -delete \
 && find .next -type f -name '*.map' -delete \
 && rm -rf node_modules/@next/swc-* \
      node_modules/@types \
      node_modules/playwright node_modules/@playwright \
      node_modules/next/dist/esm node_modules/next/dist/docs \
      node_modules/next/dist/compiled/next-devtools \
      node_modules/next/dist/compiled/@vercel \
      node_modules/next/dist/compiled/react-dom-experimental \
      node_modules/next/dist/compiled/react-server-dom-turbopack-experimental \
      node_modules/next/dist/compiled/react-server-dom-webpack-experimental \
      node_modules/pdfjs-dist/build \
      node_modules/pdfjs-dist/web \
      node_modules/pdfjs-dist/image_decoders \
      node_modules/pdfjs-dist/types \
      node_modules/lucide-react \
      node_modules/better-sqlite3/deps \
      node_modules/better-sqlite3/src \
      node_modules/playwright-core/lib/vite \
      node_modules/playwright-core/types \
 && find node_modules/docx/dist -type f \( -name '*.umd.cjs' -o -name '*.iife.js' \) -delete \
 && find node_modules/pdfjs-dist/legacy/build -type f \( -name 'pdf.min.mjs' -o -name 'pdf.sandbox*' \) -delete

# ---------------------------------------------------------------------------
# Application image (default target).
# ---------------------------------------------------------------------------
FROM node-base AS runner
ARG WITH_CHROMIUM=1

ENV NODE_ENV=production \
    JIANTI_DATA_DIR=/data \
    JIANTI_DEPLOYMENT_MODE=local \
    JIANTI_DATABASE_PROVIDER=sqlite \
    JIANTI_WEB_HOST=0.0.0.0 \
    JIANTI_WEB_PORT=3050 \
    JIANTI_API_PORT=3051 \
    JIANTI_RUNTIME_LOG_DIR=/data/logs \
    CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium

# Chromium is only needed for PDF export; fonts cover Simplified/Traditional
# Chinese papers. Directories created here keep uid 1000 able to write through
# a fresh named volume mounted at /data.
RUN set -eux; \
    apt-get update; \
    apt-get install -y --no-install-recommends ca-certificates; \
    if [ "$WITH_CHROMIUM" = "1" ]; then \
      apt-get install -y --no-install-recommends chromium fontconfig fonts-noto-cjk fonts-dejavu-core; \
      find /usr/lib/chromium/locales -type f ! -name 'en-US.pak' -delete 2>/dev/null || true; \
      rm -rf /usr/share/doc/chromium* /usr/share/chromium; \
    fi; \
    rm -rf /var/lib/apt/lists/*; \
    mkdir -p /data/logs /app/.runtime /app/backups; \
    chown -R node:node /data /app/.runtime /app/backups; \
    rm -rf /usr/local/lib/node_modules \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack

# Only files the Node runtime actually reads. tests/, docs/, .github/ and the
# Python processor stay out of this image.
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=prod-deps --chown=node:node /app/.next ./.next
COPY --from=prod-deps --chown=node:node /app/public ./public
COPY --from=prod-deps --chown=node:node /app/package.json ./package.json
COPY --from=prod-deps --chown=node:node /app/next.config.mjs ./next.config.mjs
COPY --from=prod-deps --chown=node:node /app/tsconfig.json ./tsconfig.json
COPY --from=prod-deps --chown=node:node /app/instrumentation.ts ./instrumentation.ts
COPY --from=prod-deps --chown=node:node /app/proxy.ts ./proxy.ts
COPY --from=prod-deps --chown=node:node /app/app ./app
COPY --from=prod-deps --chown=node:node /app/components ./components
COPY --from=prod-deps --chown=node:node /app/lib ./lib
COPY --from=prod-deps --chown=node:node /app/db ./db
COPY --from=prod-deps --chown=node:node /app/server ./server
COPY --from=prod-deps --chown=node:node /app/scripts ./scripts
COPY --from=prod-deps --chown=node:node /app/drizzle ./drizzle

USER node
EXPOSE 3050
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3051/api/ready?dependencies=1').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# run-local.mjs supervises NestJS + worker + Next.js, restarts failed
# backends and shuts all children down on SIGTERM.
CMD ["node", "scripts/run-local.mjs"]

# ---------------------------------------------------------------------------
# Optional Python processor (Word import and server-side PDF pagination).
# ---------------------------------------------------------------------------
FROM ${PYTHON_IMAGE} AS processor
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /srv

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      ca-certificates passwd libreoffice-writer-nogui fonts-noto-cjk fonts-dejavu-core fonts-liberation \
 && rm -rf /usr/lib/libreoffice/share/gallery /usr/lib/libreoffice/help \
 && rm -rf /var/lib/apt/lists/* \
 && useradd --create-home --uid 10001 jianti

COPY processor/requirements.txt ./processor/requirements.txt
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install -r processor/requirements.txt

COPY --chown=jianti:jianti processor ./processor

USER jianti
EXPOSE 3052
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:3052/ready', timeout=3)"

CMD ["python", "-m", "uvicorn", "processor.main:app", "--host", "0.0.0.0", "--port", "3052"]
