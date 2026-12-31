# 年会签到抽奖 · Docker 镜像
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000 DATA_DIR=/data CONFIG=/data/config.json TZ=Asia/Shanghai
RUN apk add --no-cache tzdata
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server.js providers.js ./
COPY public ./public
COPY seed ./seed
COPY config.example.json LICENSE README.md ./
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD wget -qO- http://127.0.0.1:${PORT}/api/state >/dev/null || exit 1
CMD ["node", "server.js"]
