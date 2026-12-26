# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim

# 安装基础工具；如果后续启用 Word 导入（Python 模式），可取消对 python3/pip 的注释
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    # python3 \
    # python3-pip \
    # libreoffice \   # 如需在容器内直接导出 PDF，取消此行注释
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# 先复制依赖清单，充分利用构建缓存
COPY package.json package-lock.json* ./
RUN npm ci --include=dev --include=optional

# 复制项目源码
COPY . .

# 生产构建（TypeScript / Next.js 等编译产物）
RUN npm run build

# 数据目录（通过 JIANTI_DATA_DIR 指定，compose 中会挂载此目录）
ENV JIANTI_DATA_DIR=/app/data
RUN mkdir -p /app/data

EXPOSE 3050 3051

# 生产启动命令（对应 README 中的 npm run build && npm start）
CMD ["npm", "start"]
