# AGENTS.md

Guidance for AI coding agents working in this repository.

## Project

TypeScript workspace: `packages/core` is the core library; `apps/web` is the React + Vite UI. `apps/desktop` (Tauri) and `apps/mobile` (Capacitor) are packaging shells around the same `apps/web` build; do not copy UI into them. See `docs/packaging.md`.
Run commands (`npm test`, `npm run typecheck`, `npm run build`, `npm run dev`), the runtime content pack format, and the current state are documented in `README.md`.

## Branches and hosting

- Integration branch for the v2 redesign is `v2`. `main` and `v1` are released history: do not edit them directly. Do ticket work on `ticket/NN-slug` branches and merge into integration.
- The web build is published at <https://study-review.space.mcode.cn>; how to build and update it is in `docs/deploy-web.md`.

## Page transition

Page changes run one continuous transition in `apps/web/src/transition/`: the old page fades out, the new page fades in, the whole page slides 28px along the camera direction, and a speed-driven directional blur appears at peak speed. The scene camera and the page share one timeline (500ms, `cubic-bezier(0.33, 0, 0, 1)`). It runs only on route changes; page-internal changes such as revealing an answer, the next sentence, or ticking a unit on the plan page do not transition. Each page is its own scroll box; the document does not scroll. The decision is in `docs/adr/0013-page-transition-owns-content-shift.md`.

## 复习的两条线

到期复习（维护线）与复习计划（覆盖线）是两套口径，别合并。维护线由 FSRS 决定今天到期什么，考试日期只上调目标留存率，每日上限只防积压；覆盖线只算「范围内多少单元已经复习过一遍、按期限每天该过几个」，不提前复习、不改到期判定、不写推进位置，两条线也互不让路。范围与题型由计划页（`#/plan`）统一设置，到期队列与覆盖进度共用这一份范围；计划随学习状态导出，legacy 端读时忽略、写回丢弃。见 `docs/adr/0014-plan-does-not-take-over-scheduling.md` 与 `.scratch/review-plan/spec.md`。

## Agent skills

### Issue tracker

Issues and specs are tracked as local markdown files under `.scratch/`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical triage roles are used verbatim: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. A ticket that is implemented and merged into the integration branch records `done`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout: `GLOSSARY.md` at the repo root plus ADRs in `docs/adr/`. See `docs/agents/domain.md`.
