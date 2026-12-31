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
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 1,
    });
    await context.addInitScript(
      ({ pack, state }) => {
        if (location.protocol !== "http:" && location.protocol !== "https:") return;
        try {
          localStorage.setItem("study-app.pack", JSON.stringify(pack));
          localStorage.setItem("study-app.state", JSON.stringify(state));
        } catch {
          // 忽略存储不可用；后续断言会暴露页面未渲染
        }
      },
      { pack: PACK, state: STATE },
    );
    if (noWebGL) {
      await context.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          if (typeof type === "string" && type.toLowerCase().includes("webgl")) return null;
          return original.call(this, type, ...args);
        };
      });
    }

    const page = await context.newPage();
    const consoleErrors = [];
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    page.on("pageerror", (error) => consoleErrors.push(`pageerror: ${error.message}`));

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

console.log(`\n冒烟通过：${ROUTES.length} 条路由 × 2 种模式，控制台无错。`);
