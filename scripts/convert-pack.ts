import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { AuthoringPackError, convertAuthoringPack, type ContentPack } from "../packages/core/src/index.ts";

async function collectFiles(dir: string, prefix = ""): Promise<Record<string, string>> {
  const entries = await readdir(dir, { withFileTypes: true });
  entries.sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0));
  const files: Record<string, string> = {};
  for (const entry of entries) {
    const relativePath = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
    const absolutePath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      Object.assign(files, await collectFiles(absolutePath, relativePath));
    } else if (entry.isFile()) {
      files[relativePath] = await readFile(absolutePath, "utf8");
    }
  }
  return files;
}

function runtimePackJson(pack: ContentPack): string {
  const runtimePack = {
    schema: pack.schema,
    id: pack.id,
    name: pack.name,
    version: pack.version,
    license: pack.license,
    books: pack.books,
    units: pack.units,
    migrations: pack.migrations,
    works: pack.works.map((work) => ({
      id: work.id.slice(work.id.lastIndexOf("/") + 1),
      subject: work.subject,
      book: work.book,
      unit: work.unit,
      title: work.title,
      author: work.author,
      kind: work.kind,
      sentences: work.sentences,
      ...(work.vocabulary !== undefined ? { vocabulary: work.vocabulary } : {}),
    })),
  };
  return `${JSON.stringify(runtimePack, null, 2)}\n`;
}

async function main(): Promise<void> {
  const [inputDir, outputFile] = process.argv.slice(2);
  if (!inputDir) {
    console.error("用法：npm run convert -- <输入目录> [输出文件]");
    process.exitCode = 1;
    return;
  }

  const files = await collectFiles(path.resolve(inputDir));
  const pack = convertAuthoringPack(files);
  const json = runtimePackJson(pack);
  if (outputFile) {
    await writeFile(path.resolve(outputFile), json, "utf8");
  } else {
    process.stdout.write(json);
  }
}

main().catch((error: unknown) => {
  if (error instanceof AuthoringPackError) {
    console.error(`转换失败：${error.message}`);
  } else {
    console.error(error instanceof Error ? error.message : String(error));
  }
  process.exitCode = 1;
});
