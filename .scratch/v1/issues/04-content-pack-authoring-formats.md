# 04: 内容包创作格式与转换脚本

**What to build:** 学习者用 Markdown 写古诗文和注释、用 CSV 写词表，运行转换脚本得到应用能导入的运行时 JSON；内容包里能声明教材和单元的中文显示名。

**Blocked by:** 01 项目骨架与逐篇推进

**Status:** done（已实现并合入 `v1`，分支 `ticket/04-authoring-formats`）

- [x] Markdown 创作格式支持 frontmatter 和行首锚点，注释与翻译通过锚点关联到句子
- [x] CSV 创作格式支持词表条目
- [x] 转换脚本把创作格式转成运行时 JSON，是纯函数，同样的输入得到同样的输出
- [x] 内容包清单包含代号表、中文显示名、版本和许可
- [x] 清单里声明的 id 迁移映射在导入时生效；没有映射的 id 变化会拒绝导入而不是静默丢进度

## Comments

- 2026-12-20：已实现（ticket/04-authoring-formats 合并提交 `3b4a919`，修复 `86c2bec`）：Markdown/CSV 创作格式与纯函数转换、`npm run convert`、清单代号/显示名/版本/许可、id 迁移映射在导入时生效且无映射拒绝导入；格式文档见 `docs/formats/content-pack.md`。
