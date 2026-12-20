import type { ContentPack, WorkSummary } from "@study-app/core";

interface WorksPageProps {
  pack: ContentPack;
  works: WorkSummary[];
  onOpenWork: (workId: string) => void;
}

function workExtras(pack: ContentPack, workId: string) {
  const rawWork = pack.works.find((candidate) => candidate.id === workId);
  const annotationCount =
    rawWork?.sentences.reduce(
      (count, sentence) => count + (sentence.annotations?.length ?? 0),
      0,
    ) ?? 0;
  const translationCount =
    rawWork?.sentences.filter((sentence) => sentence.translation !== undefined).length ?? 0;
  return { annotationCount, translationCount };
}

export function WorksPage({ pack, works, onOpenWork }: WorksPageProps) {
  return (
    <section className="works-page" aria-labelledby="works-title">
      <div className="panel-heading">
        <p className="eyebrow">{pack.name}</p>
        <h2 id="works-title">作品</h2>
        <p className="muted">
          共 {works.length} 篇。点开一篇，从第一句开始逐篇推进；英语词表点开即可逐条复习。
        </p>
      </div>

      {works.length === 0 && <p className="empty-state">这个内容包里还没有作品。</p>}

      <div className="work-list">
        {works.map((work) => {
          const { annotationCount, translationCount } = workExtras(pack, work.id);
          const vocabulary = work.vocabulary;
          const isVocabulary = vocabulary !== undefined;
          return (
            <article className="work-card" key={work.id}>
              <header className="work-header">
                <div>
                  <h3>{work.title}</h3>
                  {work.author && <p className="work-author">{work.author}</p>}
                </div>
                <p className="work-meta">
                  {work.bookName} · {work.unitName}
                </p>
              </header>

              {isVocabulary ? (
                <ol className="vocab-list" aria-label={`${work.title}的词条`}>
                  {vocabulary.map((entry) => (
                    <li className="vocab-item" key={entry.anchor}>
                      <span className="vocab-term">{entry.term}</span>
                      {entry.phonetic && <span className="vocab-phonetic">{entry.phonetic}</span>}
                      {entry.pos && <span className="vocab-pos">{entry.pos}</span>}
                      <span className="vocab-meaning">{entry.meaning}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <ol className="sentence-list" aria-label={`${work.title}的句子`}>
                  {work.sentences.map((sentence, index) => (
                    <li key={index}>{sentence}</li>
                  ))}
                </ol>
              )}

              <div className="work-actions">
                <button type="button" className="button primary" onClick={() => onOpenWork(work.id)}>
                  {isVocabulary ? "开始复习" : "开始逐篇推进"}
                </button>
                <span className="muted small">
                  {isVocabulary ? (
                    `共 ${vocabulary.length} 个词条`
                  ) : (
                    <>
                      共 {work.sentences.length} 句
                      {annotationCount > 0 && ` · ${annotationCount} 条注释`}
                      {translationCount > 0 && ` · ${translationCount} 句译文`}
                    </>
                  )}
                </span>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
