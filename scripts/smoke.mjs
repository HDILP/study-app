#!/usr/bin/env node
// Web 冒烟：对构建产物起静态服务，用无头 Chromium 遍历全部路由。
// 只在 CI 里作为门禁；本地需要全局或项目里装有 playwright 与 chromium。
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "apps", "web", "dist");

function loadPlaywright() {
  const require = createRequire(import.meta.url);
  try {
    return require("playwright");
  } catch {
    // 沙箱里 ESM 的 NODE_PATH 不生效，按 npm root -g 定位全局安装
    const globalRoot = execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim();
    const globalRequire = createRequire(join(globalRoot, "noop.js"));
    return globalRequire("playwright");
  }
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

function startServer() {
  const server = createServer((req, res) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (pathname === "/favicon.ico") {
      res.writeHead(204).end();
      return;
    }
    const relative = pathname === "/" ? "/index.html" : pathname;
    const filePath = resolve(dist, "." + relative);
    if (filePath !== dist && !filePath.startsWith(dist + sep)) {
      res.writeHead(403).end();
      return;
    }
    readFile(filePath).then(
      (body) => {
        res.writeHead(200, { "content-type": MIME[extname(filePath)] ?? "application/octet-stream" });
        res.end(body);
      },
      () => res.writeHead(404).end(),
    );
  });
  return new Promise((resolvePromise, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolvePromise({ server, port: address.port });
    });
  });
}

const WORK_ID = "chinese/bx1/u1/jing-ye-si";

const PACK = {
  schema: "study-app/pack@1",
  id: "smoke",
  name: "冒烟内容包",
  version: "1.0.0",
  license: "CC0-1.0",
  books: {
    bx1: { subject: "chinese", name: "统编版必修上册" },
  },
  units: {
    "bx1/u1": { name: "第一单元" },
  },
  works: [
    {
      id: "jing-ye-si",
      subject: "chinese",
      book: "bx1",
      unit: "u1",
      title: "静夜思",
      author: "李白",
      kind: "poem",
      sentences: [
        {
          anchor: "s1",
          text: "床前明月光，疑是地上霜。",
          annotations: [{ anchor: "s1.a1", term: "疑", text: "好像。" }],
          translation: "明亮的月光洒在床前，好像地上泛起了一层霜。",
        },
        { anchor: "s2", text: "举头望明月，低头思故乡。" },
      ],
    },
  ],
};

// 旧格式初始状态：给错字页一条记录，给逐篇推进一条位置（不写复习记录，到期页仍有新单元）
const STATE = {
  schema: "study-app/state@1",
  reviews: [],
  characterErrors: [],
  walkPositions: [
    {
      workId: WORK_ID,
      unitId: WORK_ID + "/s1",
      updatedAt: "2026-12-20T03:00:00.000Z",
    },
  ],
};

const ROUTES = [
  {
    name: "start",
    hash: "#/",
    scene: "start",
    selector: ".start-page",
    text: "到期复习",
    doors: { selector: ".start-doors .door", count: 2 },
  },
  { name: "due", hash: "#/due", scene: "review", selector: ".due-page", text: "到期复习" },
  { name: "works", hash: "#/works", scene: "works", selector: ".works-page .work-card", text: "静夜思" },
  {
    name: "walk",
    hash: "#/walk/" + encodeURIComponent(WORK_ID),
    scene: "walk",
    selector: ".walk-page",
    text: "静夜思",
  },
  { name: "typos", hash: "#/typos", scene: "typos", selector: ".typos-page", text: "错字" },
  { name: "settings", hash: "#/settings", scene: "settings", selector: ".settings-page", text: "设置" },
  { name: "plan", hash: "#/plan", scene: "settings", selector: ".plan-page", text: "复习计划" },
  { name: "import", hash: "#/import", scene: "settings", selector: ".import-page", text: "内容包" },
  { name: "search", hash: "#/search", scene: "search", selector: ".search-page", text: "搜索" },
];

function describeError(error) {
  return error instanceof Error ? error.message : String(error);
}

async function checkPage(page, route, noWebGL) {
  await page.goto(baseUrl + route.hash, { waitUntil: "load" });
  await page.waitForSelector(route.selector, { timeout: 10000 });
  await page.waitForSelector(`.scene-root[data-state="${route.scene}"]`, { timeout: 10000 });

  const text = await page.locator(route.selector).innerText();
  if (!text.includes(route.text)) {
    throw new Error(`${route.name}: 未在 ${route.selector} 找到「${route.text}」`);
  }
  if (route.doors) {
    const count = await page.locator(route.doors.selector).count();
    if (count !== route.doors.count) {
      throw new Error(`${route.name}: 期望 ${route.doors.count} 扇门，实际 ${count}`);
    }
  }

  // 每页一个固定高度的滚动盒子：文档不滚动，页面内容都在自己的盒子里滚得到，没有双滚动条
  await page.waitForFunction(() => document.querySelectorAll(".page-layer").length === 1, null, POLL);
  const stage = await page.evaluate(readStage);
  assertDocumentStill(stage, route.name);
  assertScrollBox(stage, stage.layers[0], route.name);
  const reach = await page.evaluate(() => {
    const layer = document.querySelector(".page-layer-entering");
    const rect = layer.getBoundingClientRect();
    layer.scrollTop = layer.scrollHeight;
    const last = layer.lastElementChild;
    return {
      top: rect.top,
      overflowX: layer.scrollWidth - layer.clientWidth,
      lastBottom: last === null ? rect.bottom : last.getBoundingClientRect().bottom,
      layerBottom: rect.bottom,
    };
  });
  if (Math.abs(reach.top) > 1) {
    throw new Error(`${route.name}: 滚动盒子应从视口顶部开始（${reach.top}px）`);
  }
  if (reach.overflowX > 0) {
    throw new Error(`${route.name}: 页面横向溢出 ${reach.overflowX}px，内容会被裁掉`);
  }
  if (reach.lastBottom > reach.layerBottom + 1) {
    throw new Error(
      `${route.name}: 滚到底后页面末尾应在盒子内（${reach.lastBottom} > ${reach.layerBottom}）`,
    );
  }

  if (noWebGL) {
    await page.waitForSelector('.scene-root[data-quality="css"] .scene-fallback', { timeout: 10000 });
    const fallback = await page.evaluate(() => {
      const root = document.querySelector(".scene-root");
      const node = document.querySelector(".scene-fallback");
      return {
        canvases: root?.querySelectorAll("canvas").length ?? -1,
        background: node ? getComputedStyle(node).backgroundImage : "",
      };
    });
    if (fallback.canvases !== 0) {
      throw new Error(`${route.name}: 无 WebGL 时不应挂画布，实际 ${fallback.canvases}`);
    }
    if (!fallback.background.includes("gradient")) {
      throw new Error(`${route.name}: 无 WebGL 时缺少 CSS 渐变，实际「${fallback.background}」`);
    }
  } else {
    await page.waitForSelector(".scene-root", { timeout: 10000 });
  }
}

// ---- 页面过渡 ----
// 像素级对比在这个沙箱里不可靠（同一冻结状态两次截图也能差一半像素），
// 所以这里只断言计算样式与动画列表；时间用注入的时钟手动推进，不依赖真实帧率。

function seedStorage({ pack, state }) {
  if (location.protocol !== "http:" && location.protocol !== "https:") return;
  try {
    localStorage.setItem("study-app.pack", JSON.stringify(pack));
    localStorage.setItem("study-app.state", JSON.stringify(state));
  } catch {
    // 忽略存储不可用；后续断言会暴露页面未渲染
  }
}

function blockWebGL() {
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    if (typeof type === "string" && type.toLowerCase().includes("webgl")) return null;
    return original.call(this, type, ...args);
  };
}

/** 手动推进的时钟：requestAnimationFrame 只排队不自动触发，performance.now 跟着 __advanceFrames 走。 */
function fakeClock() {
  let now = 1000;
  let nextId = 1;
  const queue = new Map();
  window.requestAnimationFrame = (callback) => {
    const id = nextId;
    nextId += 1;
    queue.set(id, callback);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    queue.delete(id);
  };
  performance.now = () => now;
  window.__advanceFrames = (ms) => {
    now += ms;
    const callbacks = [...queue.values()];
    queue.clear();
    for (const callback of callbacks) callback(now);
  };
}

/** 读一遍舞台：各层的计算样式、滤镜挂在谁身上、动画列表、滚动位置。 */
function readStage() {
  const pageOf = (el) =>
    el.querySelector(".start-page")
      ? "start"
      : el.querySelector(".works-page")
        ? "works"
        : el.querySelector(".due-page")
          ? "due"
          : el.querySelector(".typos-page")
            ? "typos"
            : el.querySelector(".search-page")
              ? "search"
              : el.querySelector(".settings-page")
                ? "settings"
                : el.querySelector(".import-page")
                  ? "import"
                  : "other";
  const layers = [...document.querySelectorAll(".page-layer")].map((el) => {
    const style = getComputedStyle(el);
    const shifted = /translate3d\(([-\d.]+)px, ([-\d.]+)px/.exec(el.style.transform);
    return {
      role: el.classList.contains("page-layer-leaving")
        ? "leaving"
        : el.classList.contains("page-layer-fading")
          ? "fading"
          : "entering",
      page: pageOf(el),
      x: shifted ? Number(shifted[1]) : 0,
      y: shifted ? Number(shifted[2]) : 0,
      hasTransform: el.style.transform !== "",
      computedTransform: style.transform,
      opacity: el.style.opacity === "" ? 1 : Number(el.style.opacity),
      filter: style.filter,
      willChange: el.style.willChange,
      inert: el.inert === true,
      pointerEvents: style.pointerEvents,
      position: style.position,
      overflowY: style.overflowY,
      scrollTop: el.scrollTop,
      clientHeight: el.clientHeight,
      static: el.classList.contains("page-layer-static"),
    };
  });
  const filtered = [...document.querySelectorAll("*")]
    .filter((el) => getComputedStyle(el).filter.includes("url("))
    .map((el) => el.getAttribute("class") ?? "");
  const blurs = ["page-transition-blur-leaving", "page-transition-blur-entering"].map((id) => {
    const [sx, sy] = (document.querySelector(`#${id} feGaussianBlur`)?.getAttribute("stdDeviation") ?? "")
      .split(" ")
      .map(Number);
    return { sx: sx || 0, sy: sy || 0 };
  });
  const doc = document.documentElement;
  const stage = document.querySelector(".page-stage");
  const entering = document.querySelector(".page-layer-entering");
  const leaving = document.querySelector(".page-layer-leaving");
  const hit = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
  return {
    layers,
    filtered,
    blurs,
    document: {
      scrollY: window.scrollY,
      scrollable: doc.scrollHeight - doc.clientHeight,
      overflowY: getComputedStyle(doc).overflowY,
    },
    viewportHeight: window.innerHeight,
    animations: document.getAnimations().map((animation) => animation.animationName).filter(Boolean),
    legacyContent: document.querySelectorAll(".scene-content").length,
    stageTransform: stage ? getComputedStyle(stage).transform : null,
    stageFilter: stage ? getComputedStyle(stage).filter : null,
    hitInEntering: entering ? entering.contains(hit) : null,
    hitInLeaving: leaving ? leaving.contains(hit) : null,
  };
}

const POLL = { polling: 20, timeout: 10000 };

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

/** 文档不滚动：滚动只发生在每页自己的盒子里。 */
function assertDocumentStill(stage, label) {
  const doc = stage.document;
  assert(
    doc.overflowY === "hidden" && doc.scrollable <= 0 && doc.scrollY === 0,
    `${label}: 文档不应滚动（scrollY=${doc.scrollY}，可滚动 ${doc.scrollable}px，overflow-y=${doc.overflowY}）`,
  );
}

/** 这一层是与视口等高的滚动盒子（过渡中的位移不改变高度）。 */
function assertScrollBox(stage, layer, label) {
  assert(layer.overflowY === "auto", `${label}: 页面应是自己的滚动盒子，实际 overflow-y=${layer.overflowY}`);
  assert(
    Math.abs(layer.clientHeight - stage.viewportHeight) <= 1,
    `${label}: 滚动盒子应与视口等高（${layer.clientHeight}/${stage.viewportHeight}）`,
  );
}

async function openStage(page, hash, selector) {
  await page.goto(baseUrl + hash, { waitUntil: "load" });
  await page.waitForFunction(
    (sel) => document.querySelector(`.page-layer-entering ${sel}`) !== null,
    selector,
    POLL,
  );
}

/** 改 hash 切页，等新页挂上舞台（手动时钟下不会有帧自己跑）。 */
async function navigateTo(page, hash, selector) {
  await page.evaluate((next) => {
    window.location.hash = next;
  }, hash);
  await page.waitForFunction(
    (sel) => document.querySelector(`.page-layer-entering ${sel}`) !== null,
    selector,
    POLL,
  );
}

function advance(page, ms) {
  return page.evaluate((delta) => window.__advanceFrames(delta), ms);
}

function waitForLayerCount(page, count) {
  return page.waitForFunction(
    (n) => document.querySelectorAll(".page-layer").length === n,
    count,
    POLL,
  );
}

function assertSettled(stage, pageName) {
  const settled = stage.layers[0];
  assert(stage.layers.length === 1, `过渡结束后应只剩一页，实际 ${stage.layers.length} 页`);
  assert(settled.page === pageName && settled.role === "entering", `结束后剩下的应是新页 ${pageName}`);
  assert(
    !settled.hasTransform && settled.computedTransform === "none" && settled.opacity === 1,
    "结束后不应残留位移或透明度",
  );
  assert(settled.filter === "none" && settled.willChange === "", "结束后应摘掉滤镜与 will-change");
  assert(settled.static, "停掉挂载动画的标记只加不删");
  assert(stage.filtered.length === 0, `结束后不应有任何滤镜，实际 ${stage.filtered.join(" / ")}`);
  assert(!stage.animations.includes("rise"), `不应有页面自带的 rise 动画，实际 ${stage.animations.join(" / ")}`);
}

/** 切页过渡：两页同时在场、位移与动态模糊、打断、最多三页。withScene 时还断言镜头走同一条时间线。 */
async function checkTransition(page, withScene) {
  await openStage(page, "#/", ".start-page");
  let stage = await page.evaluate(readStage);
  assert(stage.layers.length === 1, "直接打开页面时不应有退场页");
  assert(stage.filtered.length === 0, "直接打开页面时不应有滤镜");

  await navigateTo(page, "#/works", ".works-page");
  stage = await page.evaluate(readStage);
  assert(stage.layers.length === 2, `切页时两页应同时在场，实际 ${stage.layers.length} 页`);
  const [leaving, entering] = stage.layers;
  assert(leaving.role === "leaving" && leaving.page === "start", "退场层应是刚离开的起始页");
  assert(entering.role === "entering" && entering.page === "works", "进场层应是新页");
  // 起点：进场页在反方向 28px 处、透明度 0；两端速度为 0，还没有滤镜
  assert(
    Math.abs(Math.hypot(entering.x, entering.y) - 28) < 0.05,
    `进场页起点应距原位 28px，实际 ${Math.hypot(entering.x, entering.y)}`,
  );
  assert(entering.opacity === 0 && leaving.opacity === 1, "起点时新页透明、旧页不透明");
  assert(leaving.x === 0 && leaving.y === 0, "退场页起点应在原位");
  assert(stage.filtered.length === 0, "过渡起点速度为 0，不应挂滤镜");
  // 退场层不可交互、进场层可交互
  assert(leaving.inert && leaving.pointerEvents === "none", "退场层应不可交互");
  assert(!entering.inert && entering.pointerEvents !== "none", "进场层应可交互");
  assert(stage.hitInEntering && !stage.hitInLeaving, "视口中心应命中进场层而不是退场层");
  // 两页各是一个铺满视口的滚动盒子，文档不滚动
  assertScrollBox(stage, leaving, "退场层");
  assertScrollBox(stage, entering, "进场层");
  assertDocumentStill(stage, "切页时");
  assert(!stage.animations.includes("rise"), `过渡期间不应有页面自带的 rise 动画，实际 ${stage.animations.join(" / ")}`);
  assert(
    stage.legacyContent === 0 && stage.stageTransform === "none" && stage.stageFilter === "none",
    "内容层不应再随镜头位移或模糊",
  );

  // 推进到速度最快的一帧（约 19% 处）：两页交叉淡化，方向性模糊只挂在过渡层上
  await advance(page, 97);
  stage = await page.evaluate(readStage);
  const [leavingMid, enteringMid] = stage.layers;
  assert(leavingMid.opacity < 1 && enteringMid.opacity > 0, "两页应交叉淡化");
  assert(leavingMid.filter.includes("page-transition-blur-leaving"), "退场层应挂模糊滤镜");
  assert(enteringMid.filter.includes("page-transition-blur-entering"), "进场层应挂模糊滤镜");
  assert(
    stage.filtered.length === 2 && stage.filtered.every((name) => name.includes("page-layer")),
    `滤镜只应挂在过渡层上，实际 ${stage.filtered.join(" / ")}`,
  );
  if (withScene) {
    // 镜头与页面共用起点、时长与进度函数：起始页遮罩 0.06 → 作品 0.3，
    // 时间分数 0.194 处进度约 0.30，遮罩应是 0.132
    const scrim = await page.evaluate(() =>
      Number(getComputedStyle(document.querySelector(".scene-root")).getPropertyValue("--scene-scrim")),
    );
    assert(Math.abs(scrim - 0.132) < 0.005, `场景镜头应走同一条时间线，遮罩应为 0.132，实际 ${scrim}`);
  }
  const sigma = Math.hypot(stage.blurs[0].sx, stage.blurs[0].sy);
  assert(Math.abs(sigma - 5.22) < 0.1, `峰值模糊半径应约 5.22px，实际 ${sigma}`);
  assert(stage.blurs[0].sx > stage.blurs[0].sy, "模糊应沿位移主方向");
  assert(
    leavingMid.willChange === "transform, opacity, filter" &&
      enteringMid.willChange === "transform, opacity, filter",
    "过渡层应隔离成合成层",
  );

  // 位移单向变化，不回弹
  let leaveShift = Math.hypot(leavingMid.x, leavingMid.y);
  let enterShift = Math.hypot(enteringMid.x, enteringMid.y);
  for (let step = 0; step < 8; step += 1) {
    await advance(page, 50);
    stage = await page.evaluate(readStage);
    assert(stage.layers.length === 2, "过渡结束前两页都应在场");
    const nextLeave = Math.hypot(stage.layers[0].x, stage.layers[0].y);
    const nextEnter = Math.hypot(stage.layers[1].x, stage.layers[1].y);
    assert(nextLeave >= leaveShift - 0.01, `旧页位移不应回弹：${leaveShift} → ${nextLeave}`);
    assert(nextEnter <= enterShift + 0.01, `新页位移不应回弹：${enterShift} → ${nextEnter}`);
    leaveShift = nextLeave;
    enterShift = nextEnter;
  }

  // 结束：两页各归其位，摘掉滤镜与 will-change
  await advance(page, 50);
  await waitForLayerCount(page, 1);
  assertSettled(await page.evaluate(readStage), "works");

  // 打断：过渡中途再切页，从当前状态接着走，更早的退场页快速淡出
  await navigateTo(page, "#/due", ".due-page");
  await advance(page, 100);
  const before = await page.evaluate(readStage);
  const dueMid = before.layers[1];
  assert(dueMid.opacity > 0 && dueMid.opacity < 1, "打断前新页应处在半途");
  await navigateTo(page, "#/typos", ".typos-page");
  stage = await page.evaluate(readStage);
  assert(
    stage.layers.map((layer) => layer.role).join() === "fading,leaving,entering",
    `打断后应是 退场中 + 被打断 + 新页，实际 ${stage.layers.map((layer) => layer.role).join()}`,
  );
  assert(
    stage.layers.map((layer) => layer.page).join() === "works,due,typos",
    `打断后在场页面应为 works,due,typos，实际 ${stage.layers.map((layer) => layer.page).join()}`,
  );
  const resumed = stage.layers[1];
  assert(
    Math.abs(resumed.opacity - dueMid.opacity) < 0.001 &&
      Math.abs(resumed.x - dueMid.x) < 0.01 &&
      Math.abs(resumed.y - dueMid.y) < 0.01,
    `被打断的页应从当前状态接着走：${dueMid.opacity}/${dueMid.x} → ${resumed.opacity}/${resumed.x}`,
  );
  assert(stage.layers[0].filter === "none", "快速淡出的页不应挂模糊");

  // 再切一次（这次让被打断的页先画出一帧）：更早的退场页让位，仍然最多三页
  await advance(page, 60);
  await navigateTo(page, "#/search", ".search-page");
  stage = await page.evaluate(readStage);
  assert(stage.layers.length === 3, `最多三页同时在场，实际 ${stage.layers.length} 页`);
  assert(
    stage.layers.map((layer) => layer.page).join() === "due,typos,search",
    `连续快速切页时更早的退场页应让位，实际 ${stage.layers.map((layer) => layer.page).join()}`,
  );

  // 更早的退场页快速淡出，其余两页还在过渡
  await advance(page, 160);
  stage = await page.evaluate(readStage);
  assert(stage.layers[0].opacity === 0, `更早的退场页应已淡出，实际不透明度 ${stage.layers[0].opacity}`);
  assert(
    stage.layers[1].opacity > 0 && stage.layers[1].opacity < 1,
    `被打断的页应仍在退场，实际不透明度 ${stage.layers[1].opacity}`,
  );
  assert(
    stage.layers[2].opacity > 0 && stage.layers[2].opacity < 1,
    `新页应仍在淡入，实际不透明度 ${stage.layers[2].opacity}`,
  );

  await advance(page, 400);
  await waitForLayerCount(page, 1);
  assertSettled(await page.evaluate(readStage), "search");
}

/** 每页一个滚动盒子：文档不滚动，旧页冻结在原滚动位置退场，新页从顶部开始，各页互不影响。 */
async function checkPerPageScroll(page) {
  await openStage(page, "#/due", ".due-page");
  // 同一个上下文里这是 hash 跳转：先让上一次切页的过渡走完
  await advance(page, 600);
  await waitForLayerCount(page, 1);
  await page.setViewportSize({ width: 390, height: 320 });
  let stage = await page.evaluate(readStage);
  assert(stage.layers.length === 1, "直接打开页面时只有一页");
  assertDocumentStill(stage, "当前页");
  assertScrollBox(stage, stage.layers[0], "当前页");
  const scrolled = await page.evaluate(() => {
    const layer = document.querySelector(".page-layer-entering");
    layer.scrollTop = layer.scrollHeight;
    return layer.scrollTop;
  });
  assert(scrolled > 0, `到期复习页在小视口下应可滚动，实际 scrollTop=${scrolled}`);

  await navigateTo(page, "#/works", ".works-page");
  stage = await page.evaluate(readStage);
  const [leaving, entering] = stage.layers;
  assert(
    Math.abs(leaving.scrollTop - scrolled) < 1,
    `旧页应冻结在原滚动位置（${scrolled}px），实际 ${leaving.scrollTop}`,
  );
  assert(entering.scrollTop === 0, `新页应从顶部开始，实际 scrollTop=${entering.scrollTop}`);
  assertDocumentStill(stage, "切页后");

  // 各页互不影响：滚新页，旧页不动
  const afterScroll = await page.evaluate(() => {
    const enteringLayer = document.querySelector(".page-layer-entering");
    enteringLayer.scrollTop = enteringLayer.scrollHeight;
    return {
      leaving: document.querySelector(".page-layer-leaving").scrollTop,
      entering: enteringLayer.scrollTop,
    };
  });
  assert(
    Math.abs(afterScroll.leaving - scrolled) < 1,
    `滚新页不应带动旧页：${scrolled} → ${afterScroll.leaving}`,
  );
  assert(afterScroll.entering > 0, "新页应能独立滚动");

  // 过渡期间旧页一直停在原位置
  await advance(page, 250);
  stage = await page.evaluate(readStage);
  assert(
    Math.abs(stage.layers[0].scrollTop - scrolled) < 1,
    `过渡期间旧页应保持原滚动位置，实际 ${stage.layers[0].scrollTop}`,
  );
  await advance(page, 500);
  await waitForLayerCount(page, 1);
  stage = await page.evaluate(readStage);
  assertSettled(stage, "works");
  assert(
    Math.abs(stage.layers[0].scrollTop - afterScroll.entering) < 1,
    "结束后新页停在自己滚动到的位置",
  );
}

/**
 * 后退 / 前进：用真实的 history 遍历（page.goBack / page.goForward）验证，
 * 走的是与推入同一套过渡；镜头移动时位移沿原路返回，镜头不动的路由对取历史方向。
 */
async function checkBackForward(page) {
  const navIdx = () => page.evaluate(() => window.history.state?.navIdx ?? null);
  const settle = async () => {
    await advance(page, 600);
    await waitForLayerCount(page, 1);
  };
  /** 等某一页成为进场层。 */
  const waitEntering = (selector) =>
    page.waitForFunction(
      (sel) => document.querySelector(`.page-layer-entering ${sel}`) !== null,
      selector,
      POLL,
    );
  /** 两页同时在场，退场 / 进场分别是这两页。 */
  const assertPair = (stage, leavingPage, enteringPage, label) => {
    assert(stage.layers.length === 2, `${label}：应两页同时在场，实际 ${stage.layers.length} 页`);
    const [leaving, entering] = stage.layers;
    assert(
      leaving.role === "leaving" && leaving.page === leavingPage,
      `${label}：退场层应是 ${leavingPage}，实际 ${leaving.role}/${leaving.page}`,
    );
    assert(
      entering.role === "entering" && entering.page === enteringPage,
      `${label}：进场层应是 ${enteringPage}，实际 ${entering.role}/${entering.page}`,
    );
  };
  /** 镜头不动的路由对：进场页起点只在水平方向上距原位 28px（左负右正）。 */
  const assertHorizontalShift = (layer, expectedX, label) => {
    assert(
      Math.abs(layer.x - expectedX) < 0.05 && layer.y === 0,
      `${label}：进场页起点应在 x=${expectedX}，实际 (${layer.x}, ${layer.y})`,
    );
  };

  await openStage(page, "#/", ".start-page");
  assert((await navIdx()) === 0, "直接打开的条目应补上序号 0");

  // 推入：起始页 → 作品列表（镜头移动）
  await navigateTo(page, "#/works", ".works-page");
  assert((await navIdx()) === 1, "新推入的条目应补上递增的序号");
  let stage = await page.evaluate(readStage);
  assertPair(stage, "start", "works", "推入");
  const forwardEntering = stage.layers[1];
  assert(
    Math.abs(Math.hypot(forwardEntering.x, forwardEntering.y) - 28) < 0.05,
    "推入时进场页起点应距原位 28px",
  );
  // 去程的退场方向：起点时旧页还在原位，推进到最快的一帧再读
  await advance(page, 97);
  const forwardLeaving = (await page.evaluate(readStage)).layers[0];
  assert(
    forwardLeaving.x * forwardEntering.x < 0 && forwardLeaving.y * forwardEntering.y < 0,
    "去程里旧页与新页朝相反方向滑",
  );
  await settle();

  // 真实后退：沿原路返回
  await page.goBack();
  await waitEntering(".start-page");
  stage = await page.evaluate(readStage);
  assertPair(stage, "works", "start", "后退");
  assert(
    Math.abs(stage.layers[1].x + forwardEntering.x) < 0.05 &&
      Math.abs(stage.layers[1].y + forwardEntering.y) < 0.05,
    `后退的位移应与去程正好相反：去程 (${forwardEntering.x}, ${forwardEntering.y})，回程 (${stage.layers[1].x}, ${stage.layers[1].y})`,
  );
  assert((await navIdx()) === 0, "后退应回到序号 0 的条目");
  await advance(page, 97);
  stage = await page.evaluate(readStage);
  assert(
    stage.layers[0].x * forwardLeaving.x < 0 && stage.layers[0].y * forwardLeaving.y < 0,
    "后退时旧页应朝去程的反方向滑出",
  );
  assert(stage.layers[0].filter.includes("page-transition-blur-leaving"), "后退也应带动态模糊");
  await settle();

  // 真实前进（遍历历史）：与推入时同向
  await page.goForward();
  await waitEntering(".works-page");
  stage = await page.evaluate(readStage);
  assertPair(stage, "start", "works", "前进");
  assert(
    Math.abs(stage.layers[1].x - forwardEntering.x) < 0.05 &&
      Math.abs(stage.layers[1].y - forwardEntering.y) < 0.05,
    "前进的位移应与推入时相同（镜头移动的路由对不因历史方向翻转）",
  );
  assert((await navIdx()) === 1, "前进应回到序号 1 的条目");
  await settle();

  // 镜头不动的路由对：设置 ↔ 导入导出，取历史方向
  await navigateTo(page, "#/settings", ".settings-page");
  await settle();
  await navigateTo(page, "#/import", ".import-page");
  stage = await page.evaluate(readStage);
  assertPair(stage, "settings", "import", "设置 → 导入导出");
  assertHorizontalShift(stage.layers[1], 28, "镜头不动 + 前进");
  await advance(page, 97);
  stage = await page.evaluate(readStage);
  assert(stage.layers[0].x < 0 && stage.layers[0].y === 0, "镜头不动 + 前进：旧页应向左滑出");
  assert(
    (await page.locator('.scene-root[data-state="settings"]').count()) === 1,
    "设置与导入导出同属一个场景状态，镜头不动",
  );
  await settle();

  await page.goBack();
  await waitEntering(".settings-page");
  stage = await page.evaluate(readStage);
  assertPair(stage, "import", "settings", "导入导出 → 设置（后退）");
  assertHorizontalShift(stage.layers[1], -28, "镜头不动 + 后退");
  await advance(page, 97);
  stage = await page.evaluate(readStage);
  assert(stage.layers[0].x > 0 && stage.layers[0].y === 0, "镜头不动 + 后退：旧页应向右滑出");
  await settle();
  assertSettled(await page.evaluate(readStage), "settings");
}

/** 减少动态效果：瞬时切换，不加位移与模糊。 */
async function checkReducedMotion(page) {
  await openStage(page, "#/", ".start-page");
  await navigateTo(page, "#/works", ".works-page");
  let stage = await page.evaluate(readStage);
  assert(stage.layers.length === 1 && stage.layers[0].page === "works", "减少动态效果下应瞬时切换，只有一页");
  assert(
    !stage.layers[0].hasTransform && stage.layers[0].filter === "none" && stage.filtered.length === 0,
    "减少动态效果下不加位移与模糊",
  );
  await advance(page, 250);
  stage = await page.evaluate(readStage);
  assert(stage.layers.length === 1 && !stage.layers[0].hasTransform, "减少动态效果下推进时间也不应出现过渡");
}

async function openPage(browser, { noWebGL = false, reducedMotion = false, manualClock = false } = {}) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    reducedMotion: reducedMotion ? "reduce" : "no-preference",
  });
  await context.addInitScript(seedStorage, { pack: PACK, state: STATE });
  if (noWebGL) await context.addInitScript(blockWebGL);
  if (manualClock) await context.addInitScript(fakeClock);
  const page = await context.newPage();
  const consoleErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => consoleErrors.push(`pageerror: ${error.message}`));
  return { context, page, consoleErrors };
}

// 页面过渡：时间手动推进，只断言计算样式与动画列表
const TRANSITION_MODES = [
  {
    mode: "webgl",
    noWebGL: false,
    checks: [
      { name: "切页过渡", run: (page) => checkTransition(page, true) },
      { name: "每页滚动盒子", run: checkPerPageScroll },
    ],
  },
  {
    mode: "no-webgl",
    noWebGL: true,
    checks: [{ name: "切页过渡", run: (page) => checkTransition(page, false) }],
  },
  {
    mode: "reduced-motion",
    noWebGL: false,
    reducedMotion: true,
    checks: [{ name: "减少动态效果", run: checkReducedMotion }],
  },
  // 后退 / 前进要干净的历史栈：单独一个上下文
  {
    mode: "history",
    noWebGL: false,
    checks: [{ name: "后退 / 前进", run: checkBackForward }],
  },
];

let baseUrl = "";
let server;
let browser;
const failures = [];

try {
  const started = await startServer();
  server = started.server;
  baseUrl = `http://127.0.0.1:${started.port}`;

  const { chromium } = loadPlaywright();
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });

  for (const noWebGL of [false, true]) {
    const { context, page, consoleErrors } = await openPage(browser, { noWebGL });
    const mode = noWebGL ? "no-webgl" : "webgl";
    for (const route of ROUTES) {
      const before = consoleErrors.length;
      try {
        await checkPage(page, route, noWebGL);
        const fresh = consoleErrors.slice(before);
        if (fresh.length > 0) {
          throw new Error(`控制台报错：${fresh.join(" | ")}`);
        }
        console.log(`ok  【${mode}】 ${route.name.padEnd(8)} ${route.hash}`);
      } catch (error) {
        failures.push(`【${mode}】 ${route.name}: ${describeError(error)}`);
      }
    }

    await context.close();
  }

  for (const transition of TRANSITION_MODES) {
    const { context, page, consoleErrors } = await openPage(browser, {
      noWebGL: transition.noWebGL,
      reducedMotion: transition.reducedMotion === true,
      manualClock: true,
    });
    for (const check of transition.checks) {
      const before = consoleErrors.length;
      try {
        await check.run(page);
        const fresh = consoleErrors.slice(before);
        if (fresh.length > 0) {
          throw new Error(`控制台报错：${fresh.join(" | ")}`);
        }
        console.log(`ok  【${transition.mode}】 ${check.name}`);
      } catch (error) {
        failures.push(`【${transition.mode}】 ${check.name}: ${describeError(error)}`);
      }
    }

    await context.close();
  }
} catch (error) {
  failures.push(describeError(error));
} finally {
  if (browser) await browser.close();
  if (server) await new Promise((resolvePromise) => server.close(resolvePromise));
}

if (failures.length > 0) {
  console.error("\n冒烟失败：");
  for (const failure of failures) console.error(" - " + failure);
  process.exit(1);
}

const transitionChecks = TRANSITION_MODES.reduce(
  (total, transition) => total + transition.checks.length,
  0,
);
console.log(
  `\n冒烟通过：${ROUTES.length} 条路由 × 2 种模式，页面过渡 ${transitionChecks} 项检查，控制台无错。`,
);
