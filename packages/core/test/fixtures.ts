export interface TestSentence {
  anchor: string;
  text: string;
}

export const defaultSentences: TestSentence[] = [
  { anchor: "s1", text: "床前明月光，疑是地上霜。" },
  { anchor: "s2", text: "举头望明月，低头思故乡。" },
];

export function createPackObject(sentences: TestSentence[] = defaultSentences) {
  return {
    schema: "study-app/pack@1",
    id: "minimal",
    name: "最小内容包",
    version: "1.0.0",
    license: "CC0-1.0",
    books: { bx1: { subject: "chinese", name: "统编版必修上册" } },
    units: { "bx1/u1": { name: "第一单元" } },
    works: [
      {
        id: "jing-ye-si",
        subject: "chinese",
        book: "bx1",
        unit: "u1",
        title: "静夜思",
        author: "李白",
        kind: "poem",
        sentences,
      },
    ],
  };
}

export function createPackJson(sentences: TestSentence[] = defaultSentences): string {
  return JSON.stringify(createPackObject(sentences));
}
