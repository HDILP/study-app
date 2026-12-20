# 复习

本地优先的高中复习应用。把古诗文和英语词表拆成细粒度的复习单元，用间隔重复调度器安排复习。

截至 2026-12-20，当前实现的是 v1 任务 01「项目骨架与逐篇推进」：导入运行时 JSON 内容包，按作品列出句子，打开一篇作品从第一句开始逐句挖空复习，评分写入复习记录。

## 目录

- `packages/core`：TypeScript 核心库（内容包解析、学习状态、复习队列），不含界面和存储。
- `apps/web`：React + Vite 的 Web UI，内容包与学习状态保存在浏览器 localStorage，刷新页面不丢。
- `apps/desktop`：Tauri v2 的 Windows 桌面壳，只加载 `apps/web` 的构建产物。
- `apps/mobile`：Capacitor 8 的 Android 壳与 Android 工程，加载同一份 `apps/web` 构建产物。
- `docs/`：ADR、Agent 约定、[网页版部署说明](docs/deploy-web.md) 与打包说明（`docs/packaging.md`）；领域词汇表是仓库根目录的 `GLOSSARY.md`。
- `.scratch/`：本地 markdown 任务与 spec。

内容包不进代码仓库（ADR-0002），仓库只包含代码和格式定义。

## 开发

```bash
npm install
npm run dev        # 启动 Web 开发服务器
npm test           # 运行核心库测试（Vitest）
npm run typecheck  # 检查全部包的 TypeScript 类型
npm run build      # 构建 Web 静态站点
npm run convert -- <输入目录> [输出文件]  # 把创作格式转成运行时 JSON
```

现代端打包（Windows 用 Tauri、Android 用 Capacitor）共用 `apps/web`：

```bash
npm run package:desktop  # 打包 Windows 桌面安装包（需 Rust，在 Windows 上执行）
npm run dev:desktop      # 以 Tauri 桌面窗口调试（需 Rust）
npm run package:android  # 构建前端并同步到 Android 工程（APK 需 JDK 21 与 Android SDK 36）
```

前置依赖、产物位置与人工验收步骤见 `docs/packaging.md`。

## 运行时内容包 JSON

客户端只接受运行时 JSON（由创作格式经转换脚本生成，完整格式见 [docs/formats/content-pack.md](docs/formats/content-pack.md)）。最小结构如下：

```json
{
  "schema": "study-app/pack@1",
  "id": "minimal",
  "name": "最小内容包",
  "version": "1.0.0",
  "license": "CC0-1.0",
  "books": {
    "bx1": { "subject": "chinese", "name": "统编版必修上册" }
  },
  "units": {
    "bx1/u1": { "name": "第一单元" }
  },
  "works": [
    {
      "id": "jing-ye-si",
      "subject": "chinese",
      "book": "bx1",
      "unit": "u1",
      "title": "静夜思",
      "author": "李白",
      "kind": "poem",
      "sentences": [
        { "anchor": "s1", "text": "床前明月光，疑是地上霜。" },
        { "anchor": "s2", "text": "举头望明月，低头思故乡。" }
      ]
    }
  ]
}
```

- `books` 的键是稳定的教材代号，`units` 的键是 `<教材代号>/<单元代号>`；作品通过代号引用它们。
- `title` 与 `author` 必填；`kind` 可省略，默认 `poem`。
- 句子锚点在同一作品内唯一。复习单元 id 由 `<科目>/<教材>/<单元>/<作品代号>/<锚点>` 派生，例如 `chinese/bx1/u1/jing-ye-si/s1`。
- 导入时校验 schema、必填字段、作品引用和锚点唯一性，校验失败会拒绝导入并给出原因。

## 核心库接缝

`@study-app/core` 的全部行为从同一条接缝进出：

```ts
const pack = importContentPack(jsonText);
const queue = buildReviewQueue(pack, state, { workId });
const nextState = recordReview(pack, state, unitId, "remember", new Date());
```

- 学习状态只保存复习记录，每条记录包含 `unitId`、ISO 8601 时间戳 `reviewedAt` 和评分 `rating`（`remember` / `forgot`）。
- 逐篇推进队列按作品句子顺序生成：首句提示为标题与作者，其余句提示为上一句原文。
