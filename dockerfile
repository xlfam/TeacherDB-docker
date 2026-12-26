# syntax=docker/dockerfile:1

# ---------- Stage 1: 安装依赖 ----------
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---------- Stage 2: 构建应用 ----------
FROM node:22-alpine AS builder
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# 关闭 Next.js 构建时的遥测，减少噪音
ENV NEXT_TELEMETRY_DISABLED=1

RUN npm run build

# ---------- Stage 3: 最小运行环境 ----------
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# 创建非 root 用户
RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs

# 只复制 standalone 输出、静态资源和 public
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

# TeacherDB 默认使用 3050，同时兼容 PORT 环境变量
ENV PORT=3050
ENV HOSTNAME="0.0.0.0"

EXPOSE 3050

CMD ["node", "server.js"]
