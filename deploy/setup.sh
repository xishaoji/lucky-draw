#!/usr/bin/env bash
# 年会签到抽奖 · 服务器部署（Ubuntu / Debian，systemd；给了域名就自动安装/配置 Caddy 和 https）
#
# 用法（在服务器上）：
#   一行远程安装（自动下载最新版）：
#     curl -fsSL https://raw.githubusercontent.com/xishaoji/lucky-draw/main/deploy/setup.sh | sudo DOMAIN=draw.example.com bash
#   或者先 clone：
#     git clone https://github.com/xishaoji/lucky-draw.git && cd lucky-draw
#     sudo DOMAIN=draw.example.com bash deploy/setup.sh
# 或者用打包好的 zip：
#   sudo DOMAIN=draw.example.com bash setup.sh ./lucky-draw.zip
#
# 可选环境变量：
#   DOMAIN   你的域名（已解析到这台服务器）；留空则只用 http://服务器IP:端口
#   PORT     服务端口，默认 3210
#   BIND_IP  让这个站点只在某个网卡 IP 上监听（一般不用；默认监听所有地址，最通用）
#
# 再次运行即升级：会保留 /opt/lucky-draw 下的 data/ 和 config.json；域名会记住，升级时可以不写 DOMAIN
# 整个脚本包在函数里：curl | bash 时先读完全部内容再执行，避免中途的命令吃掉脚本
main() {
set -euo pipefail
DOMAIN="${DOMAIN:-}"
PORT="${PORT:-3210}"
BIND_IP="${BIND_IP:-}"
REPO="xishaoji/lucky-draw"; BRANCH="main"
SRC="${1:-}"
if [ -z "$SRC" ]; then
  d="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")/.." 2>/dev/null && pwd || true)"
  [ -n "$d" ] && [ -f "$d/server.js" ] && SRC="$d"
fi
APP=/opt/lucky-draw
CADDYFILE=/etc/caddy/Caddyfile

[ "$(id -u)" = 0 ] || { echo "请用 sudo 运行"; exit 1; }
# 记住上次的域名：升级时不写 DOMAIN 也沿用（想去掉域名：DOMAIN=none）
DOMAIN_FILE=/etc/lucky-draw.domain
if [ "$DOMAIN" = none ]; then DOMAIN=""; rm -f "$DOMAIN_FILE"
elif [ -z "$DOMAIN" ] && [ -s "$DOMAIN_FILE" ]; then DOMAIN=$(cat "$DOMAIN_FILE"); echo "== 沿用上次的域名 $DOMAIN"
elif [ -n "$DOMAIN" ]; then echo "$DOMAIN" > "$DOMAIN_FILE"; fi

# 没给 zip、也不在项目目录里（curl | bash）：下载最新版代码
DL=""
if [ -z "$SRC" ]; then
  command -v curl >/dev/null || { apt-get update -qq && apt-get install -y -qq curl ca-certificates; }
  DL=$(mktemp -d)
  trap 'rm -rf "$DL"' EXIT  # 中途失败也清掉下载的临时目录
  echo "== 下载最新版 $REPO"
  curl -fsSL "https://github.com/$REPO/archive/refs/heads/$BRANCH.tar.gz" | tar -xz -C "$DL" --strip-components=1
  SRC="$DL"
fi

echo "== 1/6 检查 Node.js"
need_node=1
if command -v node >/dev/null; then v=$(node -v | sed 's/v\([0-9]*\).*/\1/'); [ "$v" -ge 18 ] && need_node=0; fi
if [ $need_node = 1 ]; then
  apt-get update -qq && apt-get install -y -qq curl ca-certificates gnupg
  curl -fsSL https://deb.nodesource.com/setup_lts.x | bash -
  apt-get install -y -qq nodejs
fi
echo "   node $(node -v)"

echo "== 2/6 复制程序到 $APP（保留已有 data/ 和 config.json）"
tmp=$(mktemp -d)
if [ -f "$SRC" ]; then
  command -v unzip >/dev/null || apt-get install -y -qq unzip
  unzip -q "$SRC" -d "$tmp/src"; SRCDIR=$(dirname "$(find "$tmp/src" -name server.js -maxdepth 3 | head -1)")
else
  SRCDIR="$SRC"
fi
[ -f "$SRCDIR/server.js" ] || { echo "在 $SRC 里找不到 server.js"; exit 1; }
mkdir -p "$APP"
[ -d "$APP/data" ] && mv "$APP/data" "$tmp/keep-data"
[ -f "$APP/config.json" ] && mv "$APP/config.json" "$tmp/keep-config.json"
find "$APP" -mindepth 1 -maxdepth 1 -exec rm -rf {} +
(cd "$SRCDIR" && tar cf - --exclude=node_modules --exclude=data --exclude=.git --exclude=config.json .) | (cd "$APP" && tar xf -)
[ -d "$tmp/keep-data" ] && mv "$tmp/keep-data" "$APP/data"
[ -f "$tmp/keep-config.json" ] && mv "$tmp/keep-config.json" "$APP/config.json"
rm -rf "$tmp"; [ -n "$DL" ] && rm -rf "$DL"

echo "== 3/6 安装依赖"
cd "$APP" && npm install --omit=dev --no-audit --no-fund --silent

echo "== 4/6 配置"
if [ ! -f "$APP/config.json" ]; then
  PASS=$(tr -dc 'A-Za-z0-9' </dev/urandom | head -c 12 || true)
  URL=""; [ -n "$DOMAIN" ] && command -v caddy >/dev/null && URL="https://$DOMAIN"
  node -e '
    const fs = require("fs"); const c = JSON.parse(fs.readFileSync("config.example.json", "utf8"));
    c.adminPassword = process.argv[1]; c.port = +process.argv[2]; c.publicUrl = process.argv[3];
    fs.writeFileSync("config.json", JSON.stringify(c, null, 2) + "\n");' "$PASS" "$PORT" "$URL"
  NEWPASS=1
fi
PORT=$(node -e "console.log(require('$APP/config.json').port)")
id luckydraw >/dev/null 2>&1 || useradd -r -s /usr/sbin/nologin luckydraw
mkdir -p "$APP/data"; chown -R luckydraw:luckydraw "$APP"; chmod 600 "$APP/config.json"

echo "== 5/6 systemd 服务"
cat > /etc/systemd/system/lucky-draw.service <<UNIT
[Unit]
Description=Lucky draw
After=network.target
[Service]
User=luckydraw
WorkingDirectory=$APP
ExecStart=$(command -v node) server.js
Restart=always
RestartSec=2
Environment=NODE_ENV=production
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload; systemctl enable -q lucky-draw; systemctl restart lucky-draw
sleep 2; curl -fsS "http://127.0.0.1:$PORT/api/state" >/dev/null && echo "   服务已启动（端口 $PORT）"

echo "== 6/6 https（Caddy）"
port_busy() { ss -ltnpH "( sport = :$1 )" 2>/dev/null | grep -v caddy | grep -q .; }
HTTPS_OK=0
if [ -z "$DOMAIN" ]; then
  echo "   没有设置 DOMAIN，跳过。现在可以用 http://服务器IP:$PORT 访问（记得在防火墙/安全组放行 $PORT）。"
  echo "   签到二维码会自动用你打开大屏的地址。"
  echo "   微信 / 企业微信 / 飞书 / 钉钉授权签到需要 https 域名：设好域名后用 DOMAIN=你的域名 再运行一次。"
else
  # 域名解析检查（只提示，不中断）
  PUBIP=$(curl -fsS --max-time 5 https://api.ipify.org 2>/dev/null || true)
  DNSIP=$(getent ahostsv4 "$DOMAIN" 2>/dev/null | awk 'NR==1{print $1}')
  if [ -z "$DNSIP" ]; then echo "   ⚠ $DOMAIN 还没有解析，证书会申请失败；解析生效后 Caddy 会自动重试"
  elif [ -n "$PUBIP" ] && [ "$DNSIP" != "$PUBIP" ]; then echo "   ⚠ $DOMAIN 解析到 $DNSIP，本机公网 IP 是 $PUBIP（用了 CDN 可忽略）"; fi

  if ! command -v caddy >/dev/null; then
    if port_busy 80 || port_busy 443; then
      echo "   80/443 端口已被其他程序（如 Nginx）占用，不自动安装 Caddy。"
      echo "   请在现有 Nginx 里反向代理到 127.0.0.1:$PORT（关闭 proxy_buffering，SSE 实时推送需要）。"
    elif command -v apt-get >/dev/null; then
      echo "   安装 Caddy（官方源）…"
      apt-get install -y -qq debian-keyring debian-archive-keyring apt-transport-https curl gnupg >/dev/null
      curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
      curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
      chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
      apt-get update -qq && apt-get install -y -qq caddy >/dev/null
      # 新装的 Caddy 自带一个 :80 示例站点，换成空配置，下面再追加我们的站点
      printf '# 由年会抽奖 setup.sh 生成\n' > "$CADDYFILE"
      echo "   Caddy $(caddy version | awk '{print $1}') 已安装"
    else
      echo "   这台机器不是 Debian / Ubuntu，请按 https://caddyserver.com/docs/install 安装 Caddy 后再运行一次。"
    fi
  fi

  if command -v caddy >/dev/null; then
    if grep -q "^$DOMAIN" "$CADDYFILE" 2>/dev/null; then
      echo "   Caddyfile 里已有 $DOMAIN，保持不变"; HTTPS_OK=1
    else
      [ -s "$CADDYFILE" ] && cp "$CADDYFILE" "$CADDYFILE.bak.$(date +%Y%m%d%H%M%S)"
      {
        echo; echo "$DOMAIN {"
        [ -n "$BIND_IP" ] && printf '\tbind %s\n' "$BIND_IP"
        printf '\tencode gzip\n\treverse_proxy 127.0.0.1:%s {\n\t\tflush_interval -1\n\t}\n}\n' "$PORT"
      } >> "$CADDYFILE"
      if caddy validate --config "$CADDYFILE" --adapter caddyfile >/dev/null 2>&1; then
        systemctl enable -q caddy; systemctl reload caddy 2>/dev/null || systemctl restart caddy
        echo "   Caddy 已配置 $DOMAIN，证书会自动申请"; HTTPS_OK=1
      else
        echo "   ⚠ Caddyfile 校验失败，已恢复备份，请检查 $CADDYFILE"
        b=$(ls -t "$CADDYFILE".bak.* 2>/dev/null | head -1); [ -n "$b" ] && cp "$b" "$CADDYFILE"
      fi
    fi
    if [ $HTTPS_OK = 1 ]; then
      command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q "Status: active" && { ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; echo "   已在 ufw 放行 80/443"; }
      echo "   云服务器还要在安全组放行 80 和 443（甲骨文云的 Ubuntu 镜像还需放行系统 iptables）"
    fi
  fi
fi

BASE="http://服务器IP:$PORT"; [ "$HTTPS_OK" = 1 ] && BASE="https://$DOMAIN"
echo
echo "完成 ✅"
echo "  大屏： $BASE/screen.html"
echo "  后台： $BASE/admin.html"
echo "  签到： $BASE/checkin"
[ "${NEWPASS:-0}" = 1 ] && echo "  后台口令：$PASS   （保存在 $APP/config.json，修改后 sudo systemctl restart lucky-draw）"
echo "  日志：journalctl -u lucky-draw -f"
}
main "$@"
