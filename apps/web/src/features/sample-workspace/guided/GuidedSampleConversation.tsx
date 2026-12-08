"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ConversationWorkspace } from "../../../components/layout/ConversationWorkspace";
import { WorkspaceShell } from "../../../components/layout/WorkspaceShell";
import { WorkflowTransition } from "../../../components/ui/WorkflowTransition";
import { actionClasses } from "../../../components/ui/action-classes";
import { StatusNotice } from "../../../components/ui/feedback/StatusNotice";
import type { SampleCatalog } from "../../../shared/sample-contract";
import { SampleFolderTree } from "../files/SampleFolderTree";
import { SampleFolderPanel } from "../files/SampleFolderPanel";
import { SampleDocumentPreview } from "../files/SampleDocumentPreview";
import { SamplePlanReview } from "../organization/SamplePlanReview";
import { sampleActiveCatalog, sampleFolderPath, type SampleAction } from "../sample-state";
import type { SampleWorkspaceStore } from "../sample-workspace-store";
import { GUIDED_CASE, GUIDED_TARGETS } from "./guided-case";
import { guidedChoices, guidedNextActions } from "./guided-flow";
import styles from "./guided-demo.module.css";
import { replayWorkspaceTour } from "../../onboarding/workspace-tour";
import { useWorkspaceTourRecordView } from "../../onboarding/workspace-tour-view";
import { SampleLibraryPanel } from "../conversation/SampleLibraryPanel";
import { ConversationTaskControls } from "../../conversation-workspace/material-work/ConversationTaskControls";
import { SampleMaterialPicker } from "../conversation/SampleMaterialPicker";

export function GuidedSampleConversation({ catalog, store }: { catalog: SampleCatalog; store: SampleWorkspaceStore }) {
  const { state, ready, expired, notice } = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const [panelOpen, setPanelOpen] = useState(false);
  const [recordsOpen, setRecordsOpen] = useState(false);
  const tourRecordKind = useWorkspaceTourRecordView();
  const [choiceId, setChoiceId] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [browsePath, setBrowsePath] = useState<readonly string[] | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const activeCatalog = sampleActiveCatalog(catalog, state);
  const preview = activeCatalog.documents.find(d => d.id === previewId);
  const disabled = !ready || expired;
  const unresolved = state.selected.filter(id => !state.targets[id]);
  const choices = guidedChoices(catalog, state);
  const selectedChoice = choices.find(choice => choice.id === choiceId);
  const choose = (id: string) => {
    if (disabled) return;
    for (const action of guidedNextActions(catalog, store.getSnapshot().state, id)) if (!store.dispatch(action)) return;
    setChoiceId(null);
  };
  const dispatch = (action: SampleAction) => {
    if (!store.dispatch(action)) return;
    if (action.type === "back") store.dispatch({ type: "guide", step: 2, dismissed: true });
  };
  const openFolder = (path: readonly string[]) => {
    setBrowsePath(path);
    setRecordsOpen(false);
    setPreviewId(null);
    setPanelOpen(true);
  };
  const tasks = () => {
    if (state.phase === "review") store.dispatch({ type: "back" });
    store.dispatch({ type: "mode", mode: null });
    store.dispatch({ type: "guide", step: 0, dismissed: true });
    store.dispatch({ type: "conversation", author: "assistant", text: "다음으로 체험할 작업을 골라 주세요." });
  };

  return <WorkspaceShell title="채팅" active="chat" mode="sample"
    folderTree={<SampleFolderTree catalog={activeCatalog} path={browsePath ?? state.path} onOpen={openFolder} />}>
    <ConversationWorkspace messages={state.messages} draft={selectedChoice?.label ?? ""} onDraftChange={() => {}}
      onSend={() => { if (selectedChoice) choose(selectedChoice.id); }} canSend={!disabled && !!selectedChoice} inputReadOnly followLatestInteraction
      inputPlaceholder="아래 예시를 선택한 뒤 보내기를 눌러 주세요" inputLabel="선택한 예시 질문"
      composerChoices={<div className={styles.choices} aria-label="다음 답변 선택">
        {choices.map(choice => <button key={choice.id} type="button" className={actionClasses("secondary")} disabled={disabled}
          aria-pressed={choice.id === selectedChoice?.id} data-tour={`task-${choice.id}`} onClick={() => setChoiceId(choice.id)}>{choice.label}</button>)}


      </div>}
      panelOpen={panelOpen || !!tourRecordKind} panelModal={!tourRecordKind} onPanelChange={open => { setRecordsOpen(true); setPanelOpen(open); }} onChooseTask={disabled ? undefined : tasks}
      panelLabel="기록함" panelTitle={recordsOpen || tourRecordKind ? "기록함" : "참고 자료"}
      intro={<div className={styles.intro}><h2>읽을 문서부터, 함께 정리해 볼까요?</h2>
        <p>실제 프로젝트 문서 {GUIDED_CASE.totalDocuments}개를 분류한 사례에서 대표 {catalog.documents.length}개를 골랐어요. 기존 채팅처럼 입력창에서 예시 질문을 골라 보내 보세요.</p></div>}
      scope={<div className={styles.caption}>예시 질문 · 준비된 답변 · AI 호출 없음
        <button type="button" className={actionClasses("ghost")} onClick={replayWorkspaceTour}>사용 방법 다시 보기</button>
        <details><summary>자료·대화 설정</summary>
        <ConversationTaskControls mode={state.mode} disabled={disabled} onChoose={kind => { tasks(); choose(kind); }} />
        {state.messages.length > 0 && <button type="button" className={actionClasses("ghost")} disabled={disabled} onClick={() => { setChoiceId(null); store.dispatch({ type: "reset" }); }}>체험 처음부터 다시 보기</button>}
        <details className={styles.evidence}><summary>이 체험의 실제 사례와 범위</summary>
          <p>{GUIDED_CASE.sourceDate} 사례: 전체 {GUIDED_CASE.totalDocuments}개 = 먼저 읽기 {GUIDED_CASE.firstRead}개 + 기능 참고 {GUIDED_CASE.reference}개 + 기록 {GUIDED_CASE.history}개.</p>
          <p>AI 제안 {GUIDED_CASE.aiProposals}개와 도우미 보완 {GUIDED_CASE.manualClassifications}개를 합친 분류입니다. 기존 제안 {GUIDED_CASE.correctedProposals}개를 수정했어요. 이 체험의 보류 1개는 검토 과정을 설명하기 위해 재구성했습니다.</p>
          <p>지금은 대표 {catalog.documents.length}개의 짧은 발췌로 과정을 체험합니다. 준비된 결과를 새 AI 응답으로 표시하지 않으며, 전체 정확도와 업무 시간 절감은 측정하지 않았습니다.</p>
        </details>
        </details>
      </div>}
      notice={<>{notice && <StatusNotice state="attention" title="체험 안내" detail={notice} />}
        {expired && <StatusNotice state="attention" title="체험 시간이 끝났어요" action={<a href="/demo/start?intro=done">새 체험 시작</a>} />}</>}
      interaction={<WorkflowTransition resize={false} enabled={ready} step={state.messages.at(-1)?.id ?? "intro"} className={styles.interaction}>
        {state.mode === "organize" && state.phase === "select" && state.guideStep <= 1 && <SampleMaterialPicker
          catalog={catalog} store={store} purpose="organize" inline onClose={() => choose("scope-selected")} />}
        {state.phase === "review" && state.mode === "organize" ? <>
          {unresolved.length > 0 && <div className={styles.confirm}>
            <p>전체 구조를 다루는 문서는 한 기능으로 묶기 어려웠어요. 기술 경계 문서는 ‘개발구조·공통규칙’ 담당으로 확인해 주세요.</p>
            <button type="button" className={actionClasses("secondary")} disabled={disabled} onClick={() => {
              for (const id of unresolved) if (GUIDED_TARGETS[id]) store.dispatch({ type: "destination", id, folderId: GUIDED_TARGETS[id] });
              store.dispatch({ type: "conversation", author: "user", text: "기술 경계 문서는 개발구조·공통규칙으로 분류할게요." });
              store.dispatch({ type: "conversation", author: "assistant", text: "담당을 확인했어요. 아래에서 현재 위치와 정리 후 모습을 함께 볼 수 있어요. 괜찮다면 이 계획으로 체험 자료를 정리해 보세요." });
            }}>보류 문서의 담당 확인</button>
          </div>}
          <SamplePlanReview catalog={activeCatalog} state={state} disabled={disabled} dispatch={dispatch} />
        </> : null}
        {state.mode === "find" && state.findings.length > 0 && <ul className={styles.results} aria-label="찾은 문서">
          {activeCatalog.documents.filter(d => state.findings.includes(d.id)).map(d => <li key={d.id}>
            <button type="button" className={actionClasses("ghost")} onClick={() => { setRecordsOpen(false); setPreviewId(d.id); setPanelOpen(true); }}>{d.name} · 발췌 보기</button>
            <p className={styles.caption}>{sampleFolderPath(activeCatalog, state.locations[d.id]).join(" / ")}</p>
          </li>)}
        </ul>}
        {state.phase === "result" && <div className={styles.confirm}><p>선택한 {state.selected.length}개 체험 자료를 정리했어요. 폴더에서 결과를 보거나 되돌릴 수 있어요.</p>
          <Link href="/demo/files?view=result" className={actionClasses("secondary")}>정리된 폴더 보기</Link></div>}

      </WorkflowTransition>}
      panel={recordsOpen || tourRecordKind ? <SampleLibraryPanel state={state} catalog={activeCatalog} disabled={disabled} dispatch={store.dispatch}
        previewKind={tourRecordKind ?? undefined} onPreview={id => { setRecordsOpen(false); setPreviewId(id); }} onReveal={() => setPanelOpen(true)} />
        : preview ? <SampleDocumentPreview document={preview} headingRef={heading} assetId={null} onClose={() => setPreviewId(null)} />
        : <SampleFolderPanel catalog={activeCatalog} state={{ locations: state.locations, selected: [], phase: state.phase }} path={browsePath ?? state.path}
          onOpen={openFolder} onPreview={setPreviewId} onToggle={() => {}} disabled={disabled} />}
    />
  </WorkspaceShell>;
}
