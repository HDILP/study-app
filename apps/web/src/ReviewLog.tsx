import type { ReviewRecord } from "@study-app/core";
import { RATING_LABEL } from "./labels";

interface ReviewLogProps {
  reviews: readonly ReviewRecord[];
}

export function ReviewLog({ reviews }: ReviewLogProps) {
  return (
    <details className="review-log">
      <summary>查看复习记录（{reviews.length}）</summary>
      <ul>
        {[...reviews]
          .reverse()
          .slice(0, 20)
          .map((record, index) => (
            <li key={`${record.unitId}-${record.reviewedAt}-${index}`}>
              <span className={`rating-pill ${record.rating}`}>{RATING_LABEL[record.rating]}</span>
              <code className="log-unit">{record.unitId}</code>
              <time dateTime={record.reviewedAt}>
                {new Date(record.reviewedAt).toLocaleString("zh-CN")}
              </time>
            </li>
          ))}
      </ul>
    </details>
  );
}
