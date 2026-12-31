#!/usr/bin/env bash
# 年会签到抽奖 · Linux / macOS 一键安装
# 用法：在项目目录里执行  bash install.sh
# 做的事：检查 Node.js（没有就从官方渠道安装）→ 安装依赖 → 生成 config.json → 启动
set -euo pipefail
cd "$(dirname "$0")"

NEED_MAJOR=18
green() { printf '\033[32m%s\033[0m\n' "$*"; }
yellow() { printf '\033[33m%s\033[0m\n' "$*"; }
red() { printf '\033[31m%s\033[0m\n' "$*"; }

node_major() { command -v node >/dev/null 2>&1 && node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0; }
SUDO=""; [ "$(id -u)" != 0 ] && command -v sudo >/dev/null 2>&1 && SUDO="sudo"

install_node() {
  yellow "== 没有找到 Node.js ${NEED_MAJOR}+，准备从官方渠道安装 LTS 版本"
  case "$(uname -s)" in
    Darwin)
      if command -v brew >/dev/null 2>&1; then
        brew install node
      else
        # 官方 macOS 安装包（nodejs.org）
        local ver pkg
        ver=$(curl -fsSL https://nodejs.org/dist/index.json | python3 -c 'import json,sys; print(next(r["version"] for r in json.load(sys.stdin) if r["lts"]))')
        pkg="/tmp/node-${ver}.pkg"
        echo "   下载 nodejs.org 官方安装包 ${ver} …"
        curl -fL "https://nodejs.org/dist/${ver}/node-${ver}.pkg" -o "$pkg"
        sudo installer -pkg "$pkg" -target /
      fi ;;
    Linux)
      if command -v apt-get >/dev/null 2>&1; then
        # NodeSource 是 Node.js 官方文档推荐的 Linux 安装源
        curl -fsSL https://deb.nodesource.com/setup_lts.x | $SUDO -E bash -
        $SUDO apt-get install -y nodejs
      elif command -v dnf >/dev/null 2>&1 || command -v yum >/dev/null 2>&1; then
        curl -fsSL https://rpm.nodesource.com/setup_lts.x | $SUDO bash -
        if command -v dnf >/dev/null 2>&1; then $SUDO dnf install -y nodejs; else $SUDO yum install -y nodejs; fi
      else
        red "无法自动安装：请到 https://nodejs.org 下载安装 LTS 版本后，再运行 bash install.sh"; exit 1
      fi ;;
    *) red "不认识的系统，请到 https://nodejs.org 安装 Node.js 后再运行"; exit 1 ;;
  esac
}

echo "== 1/4 检查 Node.js"
if [ "$(node_major)" -lt "$NEED_MAJOR" ]; then install_node; hash -r; fi
[ "$(node_major)" -ge "$NEED_MAJOR" ] || { red "Node.js 安装失败，请到 https://nodejs.org 手动安装 LTS 版本"; exit 1; }
green "   node $(node -v) · npm $(npm -v)"

echo "== 2/4 安装依赖"
npm install --omit=dev --no-audit --no-fund

echo "== 3/4 生成配置"
if [ -f config.json ]; then
  echo "   已有 config.json，保持不变"
else
  PASS=$(LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom | head -c 10 || true)
  node -e '
    const fs = require("fs"); const c = JSON.parse(fs.readFileSync("config.example.json", "utf8"));
    c.adminPassword = process.argv[1]; c.publicUrl = "";
    fs.writeFileSync("config.json", JSON.stringify(c, null, 2) + "\n");' "$PASS"
  chmod 600 config.json
  green "   已生成 config.json，后台口令：$PASS （可随时在 config.json 里改）"
fi

echo "== 4/4 完成"
if ! command -v caddy >/dev/null 2>&1; then
  yellow "   提示：现在是本机 / 局域网模式，手机和电脑连同一个 Wi-Fi 就能扫码签到。"
  yellow "   想让外网访问、或要用微信 / 企业微信 / 飞书 / 钉钉授权签到，需要 https 域名，见 README「部署到服务器」。"
fi
echo
read -r -p "现在启动吗？[Y/n] " ans || ans=y
case "${ans:-y}" in
  [nN]*) echo "以后在这个目录运行  npm start  即可启动。" ;;
  *) exec npm start ;;
esac
