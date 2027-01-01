import { useEffect, useState } from "react";
import { isVocabularyWork, type ContentPack, type LearningState } from "@study-app/core";
import { ScopeFilter } from "./ScopeFilter";
import { VocabKindFilter, type VocabKindSelection } from "./VocabKindFilter";
import {
  buildPlanView,
  planWithDeadline,
  planWithUnits,
  planWithVocabKind,
  planVocabSelection,
} from "./planView";
import { isValidExamDate, type ResolvedReviewPlan } from "./settings";

interface PlanPageProps {
  pack: ContentPack;
  state: LearningState;
  plan: ResolvedReviewPlan;
  onPlanChange: (plan: ResolvedReviewPlan) => void;
}

/** 复习计划：范围 + 期限 + 进度，改动即时生效。 */
export function PlanPage({ pack, state, plan, onPlanChange }: PlanPageProps) {
  const view = buildPlanView(pack, state, plan);
  const vocabKind = planVocabSelection(plan.unitKinds);
  const hasEnglishVocabulary = pack.works.some((work) => isVocabularyWork(work));
  const [deadlineDraft, setDeadlineDraft] = useState(plan.deadline ?? "");
  const [deadlineError, setDeadlineError] = useState<string | null>(null);

  useEffect(() => {
    setDeadlineDraft(plan.deadline ?? "");
    setDeadlineError(null);
  }, [plan.deadline]);

  function commitDeadline(value: string) {
    const trimmed = value.trim();
    setDeadlineDraft(value);
    if (trimmed === "") {
      setDeadlineError(null);
      onPlanChange(planWithDeadline(plan, null));
      return;
    }
    if (!isValidExamDate(trimmed)) {
      setDeadlineError("期限格式不正确，应为 YYYY-MM-DD");
      return;
    }
    setDeadlineError(null);
    onPlanChange(planWithDeadline(plan, trimmed));
  }

  return (
    <section className="settings-page plan-page" aria-labelledby="plan-title">
      <header className="page-heading">
        <h2 id="plan-title" className="page-title">
          复习计划
        </h2>
      </header>

      <div className="settings-form scene-plate">
        <div className="settings-field">
          <label htmlFor="plan-deadline">期限</label>
          <div className="settings-inline">
            <input
              id="plan-deadline"
              type="date"
              value={deadlineDraft}
              onChange={(event) => commitDeadline(event.target.value)}
            />
            <button
              type="button"
              className="button ghost small"
              onClick={() => commitDeadline("")}
              disabled={plan.deadline === null}
            >
              清空
            </button>
          </div>
        </div>
        <div className="plan-progress">
          <p className="scope-summary" role="status">
            {view.progressText}
          </p>
          <p className="scope-summary">
            {view.deadlineText}
            {view.paceText === null ? "" : ` · ${view.paceText}`}
          </p>
        </div>
        {deadlineError && (
          <p className="error-banner" role="alert">
            {deadlineError}
          </p>
        )}
      </div>

      <div className="plan-scope">
        <ScopeFilter
          pack={pack}
          selectedUnits={plan.units}
          summary={view.summary}
          onChange={(units) => onPlanChange(planWithUnits(plan, units))}
        />
        {hasEnglishVocabulary && (
          <VocabKindFilter
            value={vocabKind}
            onChange={(value: VocabKindSelection) => onPlanChange(planWithVocabKind(plan, value))}
          />
        )}
      </div>
    </section>
  );
}
