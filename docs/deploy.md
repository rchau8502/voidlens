# 部署指南

> **当前条件**：没有服务器/虚拟机 → 先只走 **Vercel**。下面方案一就是现在要做的五步；方案二（VPS）等以后有机器再加，双线路的 DNS 形态保留在文末。

## 方案一：Vercel（现在就上）

1. https://vercel.com/new → 用 GitHub 登录 → 安装/授权 Vercel GitHub App，勾选 `rchau8502/voidlens`（私有仓库需要授权）
2. **Root Directory** 选 `apps/web`（关键，选错会找不到 Next 项目）
3. Framework 自动识别为 Next.js；Build Command、Output Directory 全部留空（用框架默认）
4. Environment Variables：**一个都不用加**
5. Deploy，1–3 分钟出地址 `voidlens-xxxx.vercel.app`

之后 push 到 `main` 自动重新部署。

### 免费版（Hobby）的实情，先知道再决定

| 项 | Hobby 免费版 | 影响 |
| --- | --- | --- |
| 区域 | 固定 `iad1`（美国东部），香港 `hkg1` 要 Pro | 国内 RTT 约 300–600ms，能用但不算快 |
| 函数超时 | 10s（默认） | 本项目接口实测 0.4–1.8s，够用 |
| 带宽 | 100 GB/月 | 纯文本页面，够几千人月访问 |
| 冷启动 | 1–2s（首次请求） | 每天第一批访客略慢 |
| 条款 | 仅限个人非商业用途 | 以后若给社区大规模用，需 Pro（$20/月）或换 VPS |

另外：`*.vercel.app` 域名在部分国内网络下会被干扰，**绑一个自有域名会稳很多**（Vercel 项目 → Settings → Domains，按提示加 A 记录 `76.76.21.21` 或 CNAME `cname.vercel-dns.com`）。

### 公益项目用 Hobby 合不合规

Vercel Hobby 的条款是「个人、非商业用途」。本项目**不收费、不接广告、不卖数据、不提供付费功能**，属于非商业，落在 Hobby 的适用范围内；实践里大量免费开源/公益站点都跑在 Hobby 上。

几个边界，越线就该换方案：

- 用**个人账号**，不要挂到公司/团队（Team）名下
- 一旦开始接受赞助并承诺回报（会员、优先功能、去广告）、或放广告位，就变成商业用途 → 转 Pro（$20/月）或换 VPS
- 免费额度的真实风险不是「被判定违规」，而是**被刷爆**：带宽 100 GB/月、函数调用次数有限，超了站点直接下线。对策：查价接口已有缓存、页面优先静态、加下面的探活监控

同样的零成本替代：Cloudflare Workers（免费 10 万请求/天，但要适配层）、Netlify（免费额度相近）。如果这个项目要在中文社区长期跑，**最稳的其实是众筹一台 ¥30–60/月 的港新 VPS**——钱不多，但可控、不担心额度。仓库里的 Docker 那套就是为这天准备的。

### 线上探活（公益项目必备）

`.github/workflows/uptime.yml` 每 30 分钟打一次 `/api/health`，失败时自动开一个 issue（同类未关闭的不重复开）。

启用只需一步：仓库 Settings → Secrets and variables → Actions → **Variables** → 新建 `VOIDLENS_URL`，值填你的地址（例如 `https://voidlens.example.com`，结尾不要斜杠）。没配就只打一条 notice，不会失败。

### 本地已经验证过的部分

- `VERCEL=1 npm run build` 通过（Vercel 环境下不进 standalone，交给它自己追踪依赖）
- `npm run build` 通过，自托管需要的 standalone 产物仍正常
- 接口实测耗时：`/api/price` 0.43s、`/api/relics?slug=` 1.82s、`/api/riven/auctions` 0.42s —— 都远低于 10s 上限
- `/api/health` 返回 `{"ok":true,"items":3893,"relics":772,"node":"v22.21.0"}`

**已实测（2026-11-30）**：<https://voidlens.vercel.app> —— 首次构建 35s Ready，health 返回 items 3893 / relics 772，五个页面 200。踩到并修掉的两个坑见排错表前两行。

### 部署后自查

```bash
BASE=https://你的地址.vercel.app
curl -s $BASE/api/health                 # {"ok":true,"items":3893,"relics":772,...}
curl -s $BASE/api/relics | head -c 40    # {"count":772,...
curl -s -o /dev/null -w "%{http_code}\n" $BASE/        # 200
curl -s -o /dev/null -w "%{http_code}\n" $BASE/relics  # 200
curl -s -o /dev/null -w "%{http_code}\n" $BASE/xyz     # 404 且是中文页
```

再手动过一遍：手机宽度 390px 五个页面无横向滚动、查价能出中英话术、紫卡估价能出分位。

## 排错表（Vercel 首次部署常见）

| 报错 | 原因 | 处理 |
| --- | --- | --- |
| `No Next.js version detected` | Root Directory 没选 `apps/web` | 改正后 Redeploy |
| `Cannot find module '@voidlens/core'` | 工作区包没被安装/追踪 | Settings → Root Directory 保持 `apps/web`；Build & Deployment → Install Command 改成 `cd ../.. && npm ci` |
| `npm ci` 报找不到 lockfile | 在 `apps/web` 里跑了安装 | 同上，Install Command 指到仓库根 |
| 接口 500，日志 `ENOENT ... data/wm-items.json` | 数据文件没进函数包 | 确认 `apps/web/next.config.ts` 里 `outputFileTracingIncludes` 没被删；重新部署 |
| 接口 504 | 超过 10s | 本项目不该发生（实测 <2s）；若发生看 WM 是否抽风，可加缓存 |
| 部署成功但页面无样式 | 极少见，静态资源 404 | Redeploy；仍不行检查是否有自定义 `assetPrefix` |
| `Detected Next.js version: 7.0.2-canary.49` + `npm run now-build` + `Couldn't find a pages directory` | `apps/web/package.json` 里依赖写的是 `*`，Vercel 解析不出版本、退化成 Next 7 旧构建路径（`next build --lambdas`） | 把 `next`/`react`/`react-dom` 锁成精确版本（16.4.6 / 19.3.1），`npm install --package-lock-only` 后重推 |
| 全站 302 跳到 `vercel.com/sso-api`，返回「Protected by Vercel Authentication」 | 新项目默认开启 Deployment Protection | Settings → Deployment Protection → 关掉 **Require Log In** → 弹窗里输入 `disable vercel authentication` 确认 |

## 方案二：VPS（等有机器再上，境内线路）

一台 1 核 1G 的 Ubuntu 22.04+（香港/新加坡延迟最低）。一键脚本（幂等，重复跑只更新代码）：

```bash
curl -fsSLO https://raw.githubusercontent.com/rchau8502/voidlens/main/scripts/vps-bootstrap.sh
sudo bash vps-bootstrap.sh cn.example.com      # 不带域名就只起服务，不配 nginx
```

脚本做四件事：装 Docker（缺才装）→ 克隆/更新到 `/opt/voidlens` → `docker compose up -d --build` → 轮询 `/api/health`；给了域名就再装 nginx、申请 certbot 证书。

手动等价命令：

```bash
git clone git@github.com:rchau8502/voidlens.git /opt/voidlens && cd /opt/voidlens
docker compose -f deploy/docker-compose.yml up -d --build
docker logs -f voidlens
curl -s localhost:3000/api/health
```

nginx 配置在 `deploy/nginx.voidlens.conf`（gzip、静态长缓存、反代）：

```bash
sudo cp deploy/nginx.voidlens.conf /etc/nginx/sites-available/voidlens
sudo ln -s /etc/nginx/sites-available/voidlens /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d your-domain.com
```

push 自动部署用 `.github/workflows/deploy-vps.yml`，配四个 secrets（Settings → Secrets → Actions）：

| Secret | 值 |
| --- | --- |
| `VPS_HOST` | 服务器 IP |
| `VPS_USER` | 登录用户（需在 docker 组） |
| `VPS_SSH_KEY` | 私钥全文 |
| `VPS_PATH` | `/opt/voidlens` |

没配 secrets 时这个工作流只打一条 notice，不会把 CI 变红。

## 双线路（以后有 VPS 时的形态）

```
                    ┌─ 境外访客 ─→ Vercel
voidlens.example.com ┤
                    └─ 境内访客 ─→ 香港/新加坡 VPS
```

DNS 用支持分线路解析的服务（DNSPod、阿里云 DNS、Cloudflare Geo steering）：

| 记录 | 线路 | 值 |
| --- | --- | --- |
| `A @` | 默认/境外 | Vercel 给的 `76.76.21.21` |
| `A @` | 境内 | VPS 公网 IP |
| `CNAME www` | 全部 | `cname.vercel-dns.com` |

大陆机房绑域名必须 ICP 备案（2–3 周），香港/新加坡不需要备案、国内直连 30–60ms，是「不备案又要国内速度」的现实解。

## 方案三：Cloudflare Workers（未验证）

需要 `@opennextjs/cloudflare` 适配层。本项目的 API 路由在运行时用 `node:fs` 读 `data/*.json`，必须开 `nodejs_compat` 并确认 fs 可用；没有实测过，不作为方案。

## 数据更新

价格是实时代理的，不用管；物品/遗物/紫卡数据是仓库里的 JSON，更新后 `npm run data:*` 提交，Vercel 自动重新部署（VPS 需重建镜像）。

## 自托管相关的坑

- **standalone 不含静态资源**：`.next/standalone` 里没有 `.next/static` 和 `public/`，自托管要手动拷，否则页面无 CSS/JS（Vercel 不需要）。
- **data 目录靠 tracing 进包**：`outputFileTracingIncludes: { '/api/**': ['./data/**'] }`；新增数据文件要确认被引用。
- **monorepo 必须设 tracing 根**：`outputFileTracingRoot` 指仓库根，否则 standalone 里缺 `@voidlens/core`。
- **standalone 只在非 Vercel 环境生成**：`apps/web/next.config.ts` 用 `process.env.VERCEL` 分流，避免和 Vercel 自己的追踪打架。
