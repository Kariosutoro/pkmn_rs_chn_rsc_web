# 宝可梦 红宝石 / 蓝宝石 汉化补丁网页向导

一个纯前端的汉化补丁应用工具：在浏览器本地把官方汉化补丁打到美版《红宝石／蓝宝石》原版 ROM 上，**ROM 不上传任何服务器**。补丁数据跟随上游项目 [UWorldGX/pkmn_rs_chn_rsc](https://github.com/UWorldGX/pkmn_rs_chn_rsc) 自动更新。

- 支持简中 / 繁中双语，对应上游的简中与繁中补丁
- 自动识别美版 v1.0 / v1.1 / v1.2（CRC32），v1.0/v1.1 生成时自动升级到 v1.2
- 一键方案或手动配置（译名、Logo 风格、跨世代、名称语言、附加补丁）
- 深色模式、响应式布局

> 本项目只提供补丁应用功能，不含任何 ROM。请仅使用你合法拥有的原版 ROM，仅供个人学习使用，禁止商业用途。

---

## 一、目录结构

```
.
├── index.html                     网页入口
├── styles.css                     样式
├── app.js                         全部前端逻辑（打补丁 / 识别 / 缓存 / 更新）
├── i18n.js                        简繁双语字典
├── patches.js                     内嵌补丁数据（由自动更新脚本生成）
├── favicon.svg / favicon.png      标签图标
├── rom-icon-r.svg / rom-icon-b.svg  红/蓝宝石图标
├── .nojekyll                      告诉 GitHub Pages 不要用 Jekyll 处理
├── .github/workflows/
│   └── update-patches.yml         每日自动同步补丁的工作流
└── README.md                      本文档
```

---

## 二、部署到 GitHub Pages（推荐）

### 1. 创建仓库并上传

1. 在 GitHub 新建一个仓库（建议公开仓库，例如 `rsc-patch-web`）。
2. 把本压缩包里的**全部文件**上传到仓库根目录（保持上面的目录结构，`.github` 文件夹也要一起上传）。
   - 可以直接把文件拖进网页上传，或用 `git`：
     ```bash
     git init
     git add -A
     git commit -m "init"
     git remote add origin https://github.com/<你的用户名>/<你的仓库名>.git
     git branch -M main
     git push -u origin main
     ```

### 2. 开启 GitHub Pages

1. 进入仓库 **Settings → Pages**。
2. **Build and deployment → Source** 选择 `Deploy from a branch`。
3. 分支选 `main`，目录选 `/(root)`，保存。
4. 等待几十秒后，访问 `https://<你的用户名>.github.io/<你的仓库名>/` 即可打开网页。

### 3. 确认自动更新已启用

自动同步靠仓库内置的 GitHub Actions 工作流（`.github/workflows/update-patches.yml`），需要两步确认：

1. 进入仓库 **Settings → Actions → General**，在 **Workflow permissions** 里选择 **Read and write permissions**，并勾选 **Allow GitHub Actions to create and approve pull requests**（或至少确保有写权限）。
   - 工作流需要写权限才能把更新后的 `patches.js` 提交回仓库。
2. 打开 **Actions** 标签页，确认左侧能看到 `Sync RSC patches`，可点 **Run workflow** 手动触发一次测试。

之后它会在每天 UTC 03:00（北京时间 11:00）自动检查上游 Release：

- 若上游没有新版本 → 什么都不做。
- 若发现新版本 → 下载官方补丁包、重建 `patches.js` 并提交到仓库；Pages 随后自动发布新内容，网页随之更新。

网页里也会显示「补丁数据更新于 <日期>」，方便确认当前版本。

---

## 三、自动更新是怎么工作的

因为 GitHub 的 Release 资源下载链接不带跨域（CORS）头，浏览器无法直接读取，所以采用「定时同步静态文件」的方式：

```
GitHub Actions（每天一次）
   └─ 调 GitHub API 查上游最新 Release
        └─ 对比发布时间，有新版才继续
             └─ 下载官方 Manual 补丁包
                  └─ 解析简中 + 繁中补丁，重建 patches.js
                       └─ 提交回仓库
                            └─ GitHub Pages 自动发布 → 网页拿到新补丁
```

网页本身只读取仓库里的静态 `patches.js`，因此部署后完全不需要服务器。

如果你想立即更新，可以在 **Actions → Sync RSC patches → Run workflow** 手动跑一次，通常一分钟内完成。

---

## 四、常见问题

**Q：网页提示"暂时无法检查更新"？**
A：这不影响使用，内置补丁照常可用。在 Pages 上，更新由仓库自动同步完成；只要 Actions 正常运行，过一天刷新页面即可看到新版本。

**Q：导入 ROM 提示"未通过验证"？**
A：说明该 ROM 的 CRC32 与收录的美版原版不一致。请选择你合法拥有的、未修改的美版原版 ROM；如果确认要强行尝试，可点「跳过验证」（生成结果未经完整性校验，请自行确认）。

**Q：为什么打补丁要求原版 ROM？**
A：官方补丁是基于美版 v1.2 原版制作的差分补丁，源 ROM 必须精确匹配。v1.0 / v1.1 会在生成时自动升级到 v1.2 再打补丁。

**Q：ROM 会上传吗？**
A：不会。所有识别、打补丁、下载都在你的浏览器本地完成；ROM 只会缓存在你自己浏览器的本地数据库里。

**Q：如何切换简繁？**
A：点击页面右上角的「简 / 繁」按钮，选择会保存在本地，下次打开保持。

---

## 五、说明

- 补丁版权归 RSC 汉化组及上游项目所有，本项目仅做本地应用封装。
- 游戏 ROM 版权归任天堂 / Game Freak / Creatures / The Pokémon Company 所有。
- 本工具仅供个人学习与备份用途，禁止商业使用，请支持正版。
