import { actionClasses } from "../../../components/ui/action-classes";
import type { OrganizationConditionStep } from "./organization-conversation";
import styles from "./organization-preparation.module.css";

export function organizationReplyChoices(step: OrganizationConditionStep | null, prepared = false): string[] {
  switch (step) {
    case "scope": return ["전체", "현재 폴더만"];
    case "coverage": return ["하위 폴더까지 포함해줘", "이 폴더 파일만"];
    case "basis": return prepared ? ["담당 업무와 읽기 우선순위로 나눠줘"] : ["본문 내용을 보고 주제별로 정리", "본문 언어별로 정리"];
    case "destination": return ["나중에 정할게"];
    case "confirm": return ["자료 확인 실행"];
    default: return [];
  }
}

/** 예시는 초안만 바꾼다. 실제 반영은 공용 입력창의 보내기로만 진행한다. */
export function OrganizationReplyChoices({ choices, draft, disabled, onSelect, step, choiceLabels }: {
  choices: readonly string[]; draft: string; disabled: boolean; onSelect: (text: string) => void;
  step?: OrganizationConditionStep | null;
  choiceLabels?: Readonly<Record<string, string>>;
}) {
  if (!choices.length) return null;
  return <div className={styles.replyChoices} aria-label="예시 답변 선택">
    <span>{step ? `${({ scope: "자료 범위", coverage: "하위 폴더 포함 여부", basis: "정리 기준", destination: "목적지", confirm: "자료 확인" })[step]}에 답하기 · 예시 선택` : "아래 버튼에서 질문을 골라 주세요"}</span>
    <div>{choices.map(text => <button key={text} type="button" aria-pressed={draft === text} disabled={disabled}
      className={actionClasses("secondary")} onClick={() => onSelect(text)}><span className={styles.choiceMark} aria-hidden="true" />{choiceLabels?.[text] ?? text}{draft === text && <span aria-hidden="true">선택됨</span>}</button>)}</div>
    <p role="status">{draft.trim() ? "아직 보내지 않은 답변이에요. 확인한 뒤 보내기를 눌러 주세요." : "예시를 선택하면 입력창에 담겨요. 보내기를 눌러야 반영됩니다."}</p>
  </div>;
}
