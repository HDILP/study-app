const PUNCTUATION = /[，。！？；：、,.!?;:"“”‘’（）()《》〈〉…—\-\s]/;

export function maskSentence(sentence: string): string {
  return Array.from(sentence)
    .map((char) => (PUNCTUATION.test(char) ? char : "＿"))
    .join("");
}

export function maskEnglishAnswer(answer: string): string {
  return Array.from(answer)
    .map((char) => (/\s/.test(char) ? char : "_"))
    .join("");
}

export function maskAt(sentence: string, index: number): string {
  return Array.from(sentence)
    .map((char, charIndex) => (charIndex === index ? "＿" : char))
    .join("");
}
