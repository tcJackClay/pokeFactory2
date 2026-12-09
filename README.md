# Poke'Catch Online (Local Self-Hosted Edition)

完整下载自 `https://pokecatch-online.app/` 的前端项目与全部静态资源，已改造为使用本地自建 Node.js 后端运行（无需任何第三方 npm 依赖，无需外部 Supabase 服务）。

## 目录结构

- `index.html` / `boot.js` / `sw.js` / `manifest.webmanifest` / `packs.json`：前端入口与资源索引（已本地化，无外链依赖）
- `bundle/`：前端核心 JS、CSS、8 种语言包、Supabase/Three.js 依赖及 6 个资源包
- `assets/`：全部解包与独立下载的宝可梦精灵图/动图、训练家立绘、场景背景、道具与 UI 素材
- `intros/`：神兽过场动画页面
- `server/`：本地 Node.js 后端（静态服务 + 本地账号认证 `/auth/v1/*` + 云存档/好友/GTS 交换/黑市/团体战/世界 Boss/每日活动 `/rest/v1/*` + Realtime WebSocket `/realtime/v1/websocket`）
- `data/`：运行时自动生成的本地数据库、存档文件与密钥（已加入 `.gitignore`）

## 启动方式

需要 Node.js 18+（推荐 20+）：

```bash
npm start
# 或直接双击 start.bat
```

启动后访问：`http://127.0.0.1:3000/`

可通过环境变量自定义端口与监听地址：

```bash
PORT=8080 HOST=0.0.0.0 node server/server.mjs
```

## 本地账号与存档

- 点击游戏内登录按钮会跳转至本地账号登录页（默认内置 `Red` 管理员账号），支持一键创建/切换多个本地训练家账号。
- 存档、好友关系、交换与黑市数据自动持久化在 `data/` 目录中。
