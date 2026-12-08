import type { SampleCatalog } from "../../../shared/sample-contract";
import { sampleActiveCatalog, type SampleAction, type SampleState } from "../sample-state";
import { GUIDED_CASE, GUIDED_SOURCES, GUIDED_TARGETS } from "./guided-case";

export type GuidedChoice = Readonly<{ id: string; label: string }>;

export function guidedChoices(catalog: SampleCatalog, state: SampleState): GuidedChoice[] {
  if (!state.mode) return [
    { id: "organize", label: "문서를 담당 업무별로 정리할래요" },
    { id: "find", label: "필요한 문서를 찾아볼래요" },
    { id: "grounded", label: "문서 내용을 확인할래요" },
    { id: "chat", label: "모아가 어떤 서비스인지 궁금해요" },
  ];
  if (state.mode === "organize") {
    if (state.phase === "result") return [{ id: "undo", label: "이번 정리 되돌리기" }];
    if (state.phase === "review") return [];
    if (state.guideStep <= 1 || !state.selected.length) {
      const documents = sampleActiveCatalog(catalog, state).documents.filter(d => GUIDED_TARGETS[d.id]);
      const coreIds = new Set(catalog.documents.slice(0, 8).map(d => d.id));
      const core = documents.filter(d => coreIds.has(d.id));
      return [...(documents.length ? [{ id: "scope-all", label: `대표 문서 ${documents.length}개로 체험` }] : []),
        ...(state.selected.length ? [{ id: "scope-selected", label: `선택한 자료 ${state.selected.length}개로 정리` }] : []),
        ...(core.length ? [{ id: "scope-core", label: `먼저 읽을 핵심 ${core.length}개로 체험` }] : [])];
    }
    if (state.guideStep === 2) return [{ id: "basis-role", label: "담당 업무와 읽기 우선순위로 분류" }];
    return [{ id: "view-plan", label: "준비된 분류 계획 보기" }];
  }
  if (state.mode === "find") return [{ id: "find-auth", label: "인증 관련 문서 찾기" }, { id: "find-recovery", label: "복구 관련 문서 찾기" }];
  if (state.mode === "grounded") return sampleActiveCatalog(catalog, state).documents
    .filter(d => ["docs/PRD.md", "docs/architecture.md"].includes(GUIDED_SOURCES[d.id]))
    .map(d => ({ id: `ask:${d.id}`, label: `${d.name}의 내용 확인` }));
  return [{ id: "about", label: "모아로 어떤 작업을 할 수 있나요?" }, { id: "case", label: "실제 문서 정리는 어떻게 진행했나요?" }];
}

export function guidedNextActions(catalog: SampleCatalog, state: SampleState, id: string): SampleAction[] {
  const choice = guidedChoices(catalog, state).find(item => item.id === id);
  if (!choice) throw Error("invalid-guided-choice");
  const user: SampleAction = { type: "conversation", author: "user", text: choice.label };
  const reply = (text: string): SampleAction => ({ type: "conversation", author: "assistant", text });
  const step = (value: number): SampleAction => ({ type: "guide", step: value, dismissed: true });
  if (["organize", "find", "grounded", "chat"].includes(id)) {
    const mode = id as "organize" | "find" | "grounded" | "chat";
    const prompt = mode === "organize" ? "좋아요. 먼저 함께 정리할 자료를 골라볼게요. 실제 398개 문서 사례에서 고른 대표 자료예요."
      : mode === "find" ? "찾을 주제를 선택해 주세요. 현재 체험 문서의 이름·본문에서 검색합니다."
        : mode === "grounded" ? "어떤 문서를 확인할까요? 선택한 문서의 현재 발췌를 보여드립니다."
          : "궁금한 내용을 골라 주세요. 이 대화는 미리 준비된 서비스 안내입니다.";
    return [user, { type: "mode", mode }, step(1), reply(prompt)];
  }
  if (id === "scope-all" || id === "scope-core" || id === "scope-selected") {
    const documents = sampleActiveCatalog(catalog, state).documents.filter(d => GUIDED_TARGETS[d.id]);
    const coreIds = new Set(catalog.documents.slice(0, 8).map(d => d.id));
    const ids = (id === "scope-core" ? documents.filter(d => coreIds.has(d.id)) : id === "scope-selected" ? documents.filter(d => state.selected.includes(d.id)) : documents).map(d => d.id);
    return [user, { type: "select", ids }, step(2), reply(`${ids.length}개 문서를 함께 살펴볼게요. 지금 읽을 문서와 나중에 참고할 기록을 구분하면서, 담당 업무에 맞춰 묶어볼까요?`)];
  }
  if (id === "basis-role") return [user, step(3), reply("좋아요. 담당 업무별로 묶은 뒤 세부 주제와 읽기 순서를 나눌게요. 먼저 준비된 분류 계획을 보고, 애매한 문서는 함께 확인해 봐요.")];
  if (id === "view-plan") return [user, { type: "propose" }, step(4), reply("분류 계획을 가져왔어요. 여러 기능을 함께 다룬 기술 경계 문서 하나는 담당 확인이 필요해요. 분류를 확인하면 정리 전후 모습을 비교할 수 있어요.")];
  if (id === "undo") return [user, { type: "undo" }, step(1)];
  if (id.startsWith("find-")) return [{ type: "sample-reply", mode: "find", question: id === "find-auth" ? "인증" : "복구",
    selectedIds: sampleActiveCatalog(catalog, state).documents.map(d => d.id), referenceYear: 2026 }];
  if (id.startsWith("ask:")) {
    const document = sampleActiveCatalog(catalog, state).documents.find(d => d.id === id.slice(4));
    if (!document) throw Error("guided-document-unavailable");
    return [user, reply(`${document.name}에서 확인한 현재 발췌입니다.\n\n“${document.excerpt.slice(0, 700)}”\n\n자료 보기에서 현재 위치와 발췌를 확인할 수 있어요. 준비된 문서 읽기이며 AI가 새로 생성한 요약은 아닙니다.`)];
  }
  if (id === "about") return [user, reply("모아는 로컬 폴더의 자료를 찾고, 자료에 질문하고, 정리 계획을 검토해 파일 작업으로 이어가는 작업 공간입니다. 이 체험에서는 선택형 안내와 가상 파일만 사용합니다.")];
  return [user, reply(`${GUIDED_CASE.totalDocuments}개 문서를 먼저 읽기 ${GUIDED_CASE.firstRead}개, 기능 참고 ${GUIDED_CASE.reference}개, 기록 ${GUIDED_CASE.history}개로 구분했습니다. AI 제안 ${GUIDED_CASE.aiProposals}개와 도우미 보완 ${GUIDED_CASE.manualClassifications}개를 합친 결과이며, 기존 제안 ${GUIDED_CASE.correctedProposals}개도 수정했습니다. 전체 정확도나 읽기 시간 단축을 측정한 결과는 아닙니다.`)];
}
