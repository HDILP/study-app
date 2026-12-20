const PUNCTUATION = /[，。！？；：、,.!?;:"“”‘’（）()《》〈〉…—\-\s]/;

export function maskSentence(sentence: string): string {
  return Array.from(sentence)
    .map((char) => (PUNCTUATION.test(char) ? char : "＿"))
    .join("");
}
