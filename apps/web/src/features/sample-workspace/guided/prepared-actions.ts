import type { SampleOrganizationAction } from "../../../shared/sample-organization";
import type { SampleAnswerAction } from "../../../shared/sample-answer";
import { GUIDED_CATALOG, GUIDED_TARGETS } from "./guided-case";

const usage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
const model = "준비된 사례 · AI 호출 없음";
export const preparedQuestionDefaults = (catalog: typeof GUIDED_CATALOG) => catalog.documents.slice(0, 3).map(document => document.id);

/** 화면·검토·실행은 기존 경로를 사용하고 공급자 호출만 준비된 사례로 대체한다. */
export const preparedOrganization: SampleOrganizationAction = async input => ({
  ok: true, model, usage,
  organization: {
    summary: "프로젝트 문서를 담당 업무와 읽기 순서로 분류한 준비된 사례입니다. 도착 위치와 근거를 확인해 주세요.",
    matches: input.documentIds.map(id => {
      const document = GUIDED_CATALOG.documents.find(d => d.id === id)!;
      const folder = GUIDED_CATALOG.folders.find(f => f.id === GUIDED_TARGETS[id])!;
      return { documentId: id, destination: folder.label.split("/"), evidence: document.excerpt.slice(0, 120), date: null };
    }),
    held: [],
  },
});

export const preparedAnswer: SampleAnswerAction = async input => ({
  ok: true, model, usage,
  answer: {
    answer: input.mode === "grounded"
      ? input.documentIds.slice(0, 3).map(id => { const d = GUIDED_CATALOG.documents.find(d => d.id === id)!; return `${d.name}\n${d.excerpt}`; }).join("\n\n")
      : "모아는 프로젝트 자료를 찾아 확인하고, 정리 계획을 검토한 뒤 적용·복구하는 작업 공간입니다. 이 데모는 실제 문서 분류 사례의 준비된 답변을 사용하며 AI를 호출하지 않습니다.",
    citations: input.mode === "grounded" ? input.documentIds.slice(0, 3).map(documentId => ({ documentId, quote: GUIDED_CATALOG.documents.find(d => d.id === documentId)!.excerpt.slice(0, 120) })) : [],
  },
});
