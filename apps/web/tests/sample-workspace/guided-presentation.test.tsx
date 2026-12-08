import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SamplePlanReview } from "../../src/features/sample-workspace/organization/SamplePlanReview";
import { FileChangeComparison } from "../../src/features/local-folders/operations/FileChangeComparison";
import { GUIDED_CATALOG, GUIDED_TARGETS } from "../../src/features/sample-workspace/guided/guided-case";
import { createSampleState, transitionSampleState } from "../../src/features/sample-workspace/sample-state";

describe("inline sample review", () => {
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
