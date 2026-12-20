#!/usr/bin/env node
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { loadVectors, runVectors, validateAdapter, CONFORMANCE_VERSION } from "./runner.mjs";

const USAGE = `用法：node conformance/run.mjs [--adapter <适配器模块路径>]

默认使用参考实现 packages/core 运行全部一致性测试向量。
--adapter 加载第三方实现导出的同名同语义函数模块（路径相对当前工作目录）。
`;

function parseArgs(argv) {
  const options = { adapter: null, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--adapter") {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith("--")) {
        console.error("错误：--adapter 需要一个模块路径");
        process.exit(2);
      }
      options.adapter = value;
      index += 1;
    } else if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else {
      console.error(`错误：未知参数 ${arg}`);
      console.error(USAGE);
      process.exit(2);
    }
  }
  return options;
}

async function loadAdapter(adapterPath) {
  if (adapterPath === null) {
    const adapter = await import("../packages/core/src/index.ts");
    validateAdapter(adapter);
    return { adapter, source: "参考实现 packages/core" };
  }
  const resolved = resolve(process.cwd(), adapterPath);
  let adapter;
  try {
    adapter = await import(pathToFileURL(resolved).href);
  } catch (error) {
    throw new Error(
      `无法加载适配器 ${resolved}：${error instanceof Error ? error.message : String(error)}`,
    );
  }
  validateAdapter(adapter);
  return { adapter, source: `适配器 ${adapterPath}` };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE.trimEnd());
    return;
  }
  const vectors = loadVectors();
  const { adapter, source } = await loadAdapter(options.adapter);
  const results = runVectors(adapter, vectors);
  let passed = 0;
  for (const result of results) {
    if (result.passed) {
      passed += 1;
      console.log(`PASS ${result.id}`);
    } else {
      console.log(`FAIL ${result.id} (${result.kind})`);
      if (result.message !== null) console.log(`  ${result.message}`);
      console.log(`  expected: ${JSON.stringify(result.expected)}`);
      console.log(`  actual:   ${JSON.stringify(result.actual)}`);
    }
  }
  const failed = results.length - passed;
  console.log("");
  console.log(
    `一致性测试（套件 ${CONFORMANCE_VERSION}，${source}）：${passed}/${results.length} 通过，${failed} 失败`,
  );
  if (failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
