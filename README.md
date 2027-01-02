# 年会签到抽奖 · Lucky Draw

扫码签到 → 头像拼出 Logo 墙 → 3D 头像抽奖球 / 冲刺赛 / 头像消消乐 / 特别奖颁奖，一套给年会用的签到抽奖程序。一台电脑就能跑，手机扫码签到，手机当遥控器。

| 签到墙：头像拼出 Logo | 3D 头像抽奖球 |
|---|---|
| ![签到墙](docs/screenshots/wall.jpg) | ![抽奖球](docs/screenshots/sphere.jpg) |

<details>
<summary><b>更多截图</b>（揭晓、冲刺赛、消消乐、特别奖、后台、手机签到）</summary>

| 揭晓中奖名单 | 冲刺赛（压轴大奖） |
|---|---|
| ![揭晓](docs/screenshots/sphere-win.jpg) | ![冲刺赛](docs/screenshots/race.jpg) |
| **头像消消乐** | **特别奖颁奖** |
| ![消消乐](docs/screenshots/match.jpg) | ![特别奖](docs/screenshots/award.jpg) |
| **后台 / 手机遥控** | **手机扫码签到** |
| ![后台](docs/screenshots/admin.jpg) | <img src="docs/screenshots/checkin.jpg" width="220" alt="手机签到"> |

</details>

> 截图里的头像和名字都是测试数据。

- **开场签到墙**：来宾扫大屏二维码签到，头像飞进来拼出「2027」或公司 Logo，一键揭幕铺满
- **3D 抽奖球**：头像铺满旋转球面，开始后高速旋转、头像逐个浮起，停下后中奖者转到正中放大
- **冲刺赛**：适合压轴大奖，8 条赛道一起冲线，全场手机摇一摇加油
- **头像消消乐**：所有人头像铺满大屏，激光 / 刀光 / 彩带 / 陨石逐步淘汰，所有消消乐奖项一局一起抽（最多 20 个名额），留下的人随机分配奖项。在「奖项」页的消消乐模块里添加奖项，「主题」里选特效（默认混合）
- **特别奖**：不抽奖，后台指定获奖人，可上传颁奖照片和颁奖词；大屏切到颁奖画面（默认沿用抽奖球背景加金色丝带，可换图），逐个公布，有专属颁奖音乐
- **后台**：奖项按玩法分四个模块（名额、每轮人数、特别奖获奖人）、不参与抽奖开关（照常签到上墙，不会被抽中）、签到墙随机填充、员工名单（白名单签到）、代签、主题（抽奖球 / 消消乐特效 / 背景 / 彩纸屑）、背景音乐（签到墙待机 / 抽奖页待机 / 抽奖中 / 揭晓 / 颁奖，均可自定义）、撤销重抽、导出 CSV
- **公平**：中奖者在点「开始」时由服务器用加密随机数选出，大屏只负责演出
- **归档复位**：活动结束一键打包签到和中奖名单（CSV + 头像）供下载，再复位成新活动；归档也能导入另一台机器接着用（服务器断网时切到本地笔记本）
- **零数据库**：数据存在本地 JSON 文件，备份就是拷一个文件夹

## 快速开始

三种安装方式，任选一种：

| 方式 | 适合 | 怎么装 | 升级 |
|---|---|---|---|
| 一行命令（本机） | 现场一台电脑，来宾连同一个 Wi-Fi；在终端前台运行，关掉终端就停 | 下面的 `curl … \| bash` 或 `irm … \| iex` | 再执行一次同样的命令 |
| Docker | 有 Docker 的电脑、NAS、服务器 | 下载 `docker-compose.yml` → `docker compose up -d` | `docker compose pull && docker compose up -d` |
| 服务器 + 域名 | 7×24 运行、外网访问，或接微信 / 企业微信 / 飞书 / 钉钉授权签到 | 一行 `curl … setup.sh \| sudo DOMAIN=你的域名 bash`，自动装 Node、开机服务、Caddy 和 https | 再执行一次同样的命令 |

三种方式的签到数据和配置在升级时都会保留。

### 一行命令（Windows / macOS / Linux）

只需要 [Node.js](https://nodejs.org) 18 或更高版本。没有的话，下面的安装脚本会从官方渠道自动装好。

一行命令安装，脚本会自己下载最新版（装到用户目录下的 `lucky-draw` 文件夹）：

**Windows**（PowerShell）

```powershell
irm https://raw.githubusercontent.com/xishaoji/lucky-draw/main/install.ps1 | iex
```

**macOS / Linux**

```bash
curl -fsSL https://raw.githubusercontent.com/xishaoji/lucky-draw/main/install.sh | bash
```

再执行一次同样的命令就是升级：只更新程序，签到数据（`data/`）和 `config.json` 保留。想装到别的目录，先设 `LUCKY_DRAW_DIR`（如 `LUCKY_DRAW_DIR=/opt/lucky-draw`）。

已经下载了代码（`git clone` 或 Download ZIP）的话，在项目文件夹里双击 `install.cmd`，或运行 `bash install.sh` 也一样。

脚本会：检查并安装 Node.js → 安装依赖 → 生成 `config.json`（随机后台口令会显示在屏幕上）→ 启动。

这是**本机模式**：程序在终端窗口里运行，关掉窗口就停止，重启电脑也不会自己起来。以后再启动：Windows 双击 `start.bat`，macOS / Linux 运行 `./start.sh`（或 `npm start`）。启动后电脑浏览器打开终端里打印的大屏地址即可。要 7×24 运行、开机自启、配域名，用下面的「部署到服务器」。

## 打开哪些页面

启动后终端会打印地址，默认端口 3000：

| 页面 | 地址 | 用途 |
|---|---|---|
| 大屏 | `http://电脑IP:3000/screen.html` | 投屏，按 F 全屏 |
| 后台 | `http://电脑IP:3000/admin.html` | 管理员，手机打开就是遥控器 |
| 签到 | `http://电脑IP:3000/checkin` | 来宾扫大屏左下角二维码进入 |

**本机 / 局域网模式**：手机和电脑连同一个 Wi-Fi 就能扫码签到，不需要域名和服务器。Windows 第一次启动若弹出防火墙提示，请允许「专用网络」访问。

> 公司 Wi-Fi 如果开了「客户端隔离」，手机会连不上电脑，这时可以用电脑开热点，或部署到服务器。

## 配置

`config.json`（安装脚本自动生成，参考 `config.example.json`）：

| 字段 | 说明 |
|---|---|
| `title` | 默认活动标题（后台「大屏与 Logo」里也能改） |
| `port` | 端口，默认 3000 |
| `publicUrl` | 大屏二维码指向的地址。留空 = 自动用打开大屏的地址（localhost 打开时退回本机局域网 IP）；部署到服务器后填 `https://你的域名`，也可以在后台「手机访问地址」里填 |
| `adminPassword` | 后台口令 |
| `wechat` / `wecom` / `feishu` / `dingtalk` | 可选的授权签到接口，见下文 |

改完重启程序生效。

## 签到方式

默认是**自填**：扫码后填姓名、部门，拍照或用自动生成的头像，任何 App 都能用，不配置任何接口也能完整办活动。

想用工作账号一键签到（自动带真实姓名和头像），可以配置下面的接口。扫码时会按所在 App 自动选择，没配置的自动退回自填。这些接口都要求 **https 公网域名**（微信系还要求备案域名），所以需要先部署到服务器。

| 接口 | 扫码 App | config.json | 平台里要设置的回调 |
|---|---|---|---|
| 微信服务号（需认证） | 微信 | `wechat.appId/appSecret` | 网页授权域名 = 你的域名 |
| 企业微信自建应用 | 企业微信 | `wecom.corpId/agentId/secret` | 可信域名 = 你的域名 |
| 飞书网页应用 | 飞书 | `feishu.appId/appSecret` | `https://你的域名/auth/feishu/callback` |
| 钉钉企业内部应用 | 钉钉 | `dingtalk.clientId/clientSecret` | `https://你的域名/auth/dingtalk/callback` |

最简单的是在后台「设置与接口 → 签到接口」点一项直接填：有步骤说明、可复制的回调地址、校验文件上传，保存立即生效。每个平台的详细步骤见 [使用手册](docs/使用手册.md#六签到接口配置可选)。

## Docker

不需要源码：镜像由 GitHub Actions 在测试通过后自动构建，发布在 `ghcr.io/xishaoji/lucky-draw`（amd64 / arm64 都有）。

只要一个 `docker-compose.yml`，放进任意空目录：

```bash
mkdir lucky-draw && cd lucky-draw
curl -fsSLO https://raw.githubusercontent.com/xishaoji/lucky-draw/main/docker-compose.yml
# 1. 打开 docker-compose.yml，改 ADMIN_PASSWORD（后台口令）
# 2. 拉取并启动，然后在电脑浏览器打开 http://<这台电脑的局域网IP>:3000/screen.html
docker compose up -d
# 查看日志 / 停止
docker compose logs -f
docker compose down
```

或者不用 compose：

```bash
docker run -d --name lucky-draw --restart unless-stopped -p 3000:3000 \
  -e ADMIN_PASSWORD=你的口令 -e TITLE=年会抽奖 \
  -v "$PWD/data:/data" ghcr.io/xishaoji/lucky-draw:latest
```

- 镜像标签：`latest` 是 main 分支最新版；每次提交还有短提交号标签（如 `sha-772e284`）；打 `v1.2.0` tag 时发布 `1.2.0` 和 `1.2`。正式场合建议固定版本号（如把 `latest` 换成 `1.0.1`），彩排通过后就别再升级。版本号由 release-please 按提交前缀自动生成，更新内容见 [Releases](https://github.com/xishaoji/lucky-draw/releases)
- 所有数据（签到、中奖、头像、音乐、背景、归档）在挂载的 `./data` 目录里，删容器、升级镜像都不会丢
- 签到二维码自动用**打开大屏的地址**：用局域网 IP 或域名打开就行；用 localhost 打开时手机扫不了，大屏和后台会提示。有域名或自动地址不对时，在后台「设置与接口 → 手机访问地址」填，或设环境变量 `PUBLIC_URL`
- 要接企业微信、飞书等签到接口：在后台「设置与接口 → 签到接口」直接填写，会保存到 `./data/config.json`
- 升级：`docker compose pull && docker compose up -d`
- 想用源码自己构建：把 compose 里的 `image:` 换成 `build: .`，再 `docker compose up -d --build`

## 部署到服务器（可选）

需要外网访问或授权签到时使用。Ubuntu / Debian：

一行命令（自动下载最新版）：

```bash
curl -fsSL https://raw.githubusercontent.com/xishaoji/lucky-draw/main/deploy/setup.sh | sudo DOMAIN=draw.example.com bash
```

域名写在 `bash` 前面（是环境变量，不是参数）。还可以一起写 `PORT=3210`（程序端口，默认 3210）、`BIND_IP=内网IP`（Caddy 只在这个地址监听，一般不用，443 被 Tailscale 等占用时才需要）。不给 `DOMAIN` 也能装，用 `http://服务器IP:3210` 访问。

或者先 clone 再运行：`git clone https://github.com/xishaoji/lucky-draw.git && cd lucky-draw && sudo DOMAIN=draw.example.com bash deploy/setup.sh`

域名要先解析到这台服务器，安全组放行 80 / 443。装完访问 `https://你的域名/screen.html`，后台口令会打印在屏幕上。

脚本会安装 Node.js、把程序装到 `/opt/lucky-draw`、注册 systemd 服务。给了 `DOMAIN` 时：没有 Caddy 就从官方源自动安装，并配置反向代理和 https 证书；如果 80/443 已被 Nginx 等占用，则不装 Caddy，改为提示你用现有 Nginx 反向代理到程序端口（需关闭代理缓冲，实时推送用的是 SSE）。不给域名也能用，直接访问 `http://服务器IP:3210`。

升级：再执行一次一行命令（clone 方式则 `git pull` 后再跑），`data/` 和 `config.json` 会保留；域名会记住，升级时可以省略 `DOMAIN=…`。

## 数据与备份

| 内容 | 位置 |
|---|---|
| 签到、中奖、奖项、员工名单、所有设置 | `data/db.json`（上一版自动留在 `db.json.bak`，掉电导致 db.json 损坏时启动会自动改用它） |
| 头像、Logo 图 | `data/avatars/` |
| 自定义音乐 / 背景图 | `data/music/`、`data/bg/` |
| 活动归档（签到、中奖、头像的压缩包） | `data/archives/` |
| 后台口令、接口密钥 | `config.json` |

备份：拷贝 `data/` 文件夹和 `config.json`。

## 大屏快捷键

| 键 | 作用 |
|---|---|
| 空格 / 回车 | 开始 / 停 / 收起结果 |
| R / Shift+R | 揭幕 / 重置揭幕 |
| M | 签到墙 ↔ 抽奖球 |
| S | 音乐开关 |
| L | 中奖名单 |
| H | 隐藏底部控制条 |
| F | 全屏 |

完整的现场流程、彩排清单和常见问题见 [docs/使用手册.md](docs/使用手册.md)。

## 技术栈

Node.js + Express，前端原生 HTML / Canvas，无构建步骤。实时同步用 Server-Sent Events。

`seed/avatars/` 里的测试头像来自 [pravatar.cc](https://pravatar.cc)，仅用于彩排的「生成测试签到」。

## 许可

内置图片：风景照来自 Unsplash（Unsplash License），名画来自芝加哥艺术博物馆公有领域馆藏（CC0），出处见 `seed/scenery/CREDITS.txt`、`seed/art/CREDITS.txt`。


[MIT](LICENSE)

## 联系

需要代部署、按公司定制 Logo 和主题、对接企业微信 / 钉钉 / 飞书，可以发邮件：xishaojiethon@outlook.com（业余维护，邮件不保证及时回复）

问题和建议也欢迎直接提 [Issue](https://github.com/xishaoji/lucky-draw/issues)。
