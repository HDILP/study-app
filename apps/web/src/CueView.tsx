import type { Cue } from "@study-app/core";
import { maskAt } from "./cloze";

export function cueLabel(cue: Cue): string {
  switch (cue.kind) {
    case "title-author":
      return "作品提示";
    case "previous-sentence":
      return "上一句";
    case "translation":
      return "译文提示";
    case "annotation-term":
      return "注释提示";
    case "sentence-text":
      return "原句";
    case "character-error-context":
      return "错字上下文";
    case "meaning":
      return "释义提示";
  }
}

export function answerLabel(cue: Cue): string {
  switch (cue.kind) {
    case "meaning":
      return "当前单词 · 挖空";
    case "annotation-term":
      return "注释释义 · 挖空";
    case "sentence-text":
      return "白话译文 · 挖空";
    case "character-error-context":
      return "错字 · 挖空";
    case "title-author":
    case "previous-sentence":
    case "translation":
      return "当前句 · 整句挖空";
  }
}

export function CueBody({ cue }: { cue: Cue }) {
  switch (cue.kind) {
    case "title-author":
      return (
        <p className="cue-title">
          《{cue.title}》
          {cue.author && <span className="cue-author">{cue.author}</span>}
        </p>
      );
    case "previous-sentence":
    case "translation":
    case "sentence-text":
      return <p className="cue-text">{cue.text}</p>;
    case "annotation-term":
      return (
        <div>
          <p className="cue-title">{cue.term}</p>
          <p className="cue-text small">{cue.sentence}</p>
        </div>
      );
    case "character-error-context":
      return <p className="cue-text">{maskAt(cue.sentence, cue.charIndex)}</p>;
    case "meaning":
      return <p className="cue-title">{cue.meaning}</p>;
  }
}
