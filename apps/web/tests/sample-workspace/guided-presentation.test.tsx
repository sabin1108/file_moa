import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SamplePlanReview } from "../../src/features/sample-workspace/organization/SamplePlanReview";
import { FileChangeComparison } from "../../src/features/local-folders/operations/FileChangeComparison";
import { GUIDED_CATALOG, GUIDED_TARGETS } from "../../src/features/sample-workspace/guided/guided-case";
import { createSampleState, transitionSampleState } from "../../src/features/sample-workspace/sample-state";
import { SampleWorkspaceStore } from "../../src/features/sample-workspace/sample-workspace-store";
import { SampleOrganizationPanel } from "../../src/features/sample-workspace/organization/SampleOrganizationPanel";

describe("inline sample review", () => {
  it("shows only the result and undo when reopening a completed organization", () => {
    let state = transitionSampleState(GUIDED_CATALOG, createSampleState(GUIDED_CATALOG), { type: "select", ids: GUIDED_CATALOG.documents.map(d => d.id) });
    state = transitionSampleState(GUIDED_CATALOG, state, { type: "propose" });
    for (const id of state.selected) if (!state.targets[id]) state = transitionSampleState(GUIDED_CATALOG, state, { type: "destination", id, folderId: GUIDED_TARGETS[id] });
    state = transitionSampleState(GUIDED_CATALOG, state, { type: "apply" });
    const store = new SampleWorkspaceStore(GUIDED_CATALOG, { kind: "sample", id: "completed", version: "1", expiresAt: Date.now() + 3600000 });
    const spy = vi.spyOn(store, "getServerSnapshot").mockReturnValue({ ...store.getSnapshot(), state, ready: true });
    try {
      const html = renderToStaticMarkup(<SampleOrganizationPanel catalog={GUIDED_CATALOG} store={store} provider={null} prepared disabled={false} onTransmit={() => {}} />);
      expect(html.includes("16개 예시 자료 정리 완료")).toBe(true);
      expect(html.includes("이번 정리 되돌리기")).toBe(true);
      for (const label of ['name="folder"', "정리용 폴더 이름 반영", "폴더 선택", "이전 질문"]) expect(html.includes(label)).toBe(false);
    } finally { spy.mockRestore(); }
  });
  it("shows every file in both comparison trees without an eight-file preview", () => {
    const changes = Array.from({ length: 16 }, (_, i) => ({ from: ["docs", `document-${i}.md`], to: ["정리", `document-${i}.md`], kind: "file" as const }));
    const html = renderToStaticMarkup(<FileChangeComparison rootName="자료" operation="move" changes={changes} scrollMode="page" />);
    for (const change of changes) expect(html.split(change.from[1])).toHaveLength(3);
    expect(html).not.toContain("8개 미리보기");
    expect(html).not.toContain("전체 16개 구조 보기");
  });
  it("keeps its comparison in the conversation flow and retains every selected document", () => {
    let state = transitionSampleState(GUIDED_CATALOG, createSampleState(GUIDED_CATALOG), { type: "select", ids: GUIDED_CATALOG.documents.map(d => d.id) });
    state = transitionSampleState(GUIDED_CATALOG, state, { type: "propose" });
    for (const id of state.selected) if (!state.targets[id]) state = transitionSampleState(GUIDED_CATALOG, state, { type: "destination", id, folderId: GUIDED_TARGETS[id] });
    const html = renderToStaticMarkup(<SamplePlanReview catalog={GUIDED_CATALOG} state={state} disabled={false} dispatch={() => {}} />);
    expect(html).toContain('data-comparison-scroll="page"');
    expect(html).toContain('data-sample-review-body');
    for (const document of GUIDED_CATALOG.documents) expect(html).toContain(document.name);
    expect(html).toContain('data-action="sample-apply"');
  });

  it("retains bounded comparison as the default for existing dialogs", () => {
    const html = renderToStaticMarkup(<FileChangeComparison rootName="자료" operation="move" changes={[{ from: ["a.md"], to: ["정리", "a.md"], kind: "file" }]} />);
    expect(html).toContain('data-comparison-scroll="contained"');
    expect(html.match(/tabindex="0"/g)).toHaveLength(2);
  });
});
