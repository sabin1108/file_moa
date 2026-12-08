import { describe, expect, it } from "vitest";
import { parseClassificationRequest, parseClassificationResponse } from "../../src/shared/ai-classification";
import { GUIDED_CASE, GUIDED_CATALOG, GUIDED_SOURCES, GUIDED_TARGETS } from "../../src/features/sample-workspace/guided/guided-case";
import provenance from "../../src/features/sample-workspace/guided/guided-case.json";
import { createSampleState, restoreSampleState, sampleChangePlan, transitionSampleState } from "../../src/features/sample-workspace/sample-state";

describe("guided real-document case", () => {
  it("keeps the full case counts separate from sixteen registered excerpts", () => {
    expect(GUIDED_CASE).toMatchObject({ totalDocuments: 398, firstRead: 8, reference: 234, history: 156,
      aiProposals: 335, manualClassifications: 63, correctedProposals: 27 });
    expect(GUIDED_CASE.firstRead + GUIDED_CASE.reference + GUIDED_CASE.history).toBe(398);
    expect(GUIDED_CASE.aiProposals + GUIDED_CASE.manualClassifications).toBe(398);
    expect(GUIDED_CATALOG.documents).toHaveLength(16);
    expect(new Set(GUIDED_CATALOG.documents.map(document => document.name)).size).toBe(16);
    expect(new Set(Object.values(GUIDED_SOURCES)).size).toBe(16);
    expect(provenance.sources.filter(source => source.firstReadOrder)).toHaveLength(8);
    expect(provenance.sources.filter(source => source.readingPriority === "기록")).toHaveLength(2);
    for (const source of provenance.sources) {
      expect(source.source).toMatch(/^docs\//);
      expect(source.sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(GUIDED_SOURCES[source.id]).toBe(source.source);
      expect(GUIDED_TARGETS[source.id]).toBe(source.targetFolderId);
    }
  });

  it("validates prepared proposals with the shared registered-sample boundary", () => {
    const request = parseClassificationRequest({
      documents: GUIDED_CATALOG.documents.map(({ id, name, excerpt }) => ({ id, name, excerpt })),
      folders: GUIDED_CATALOG.folders,
    }, { mode: "sample", ...GUIDED_CATALOG });
    const response = parseClassificationResponse({
      proposals: GUIDED_CATALOG.documents.map(document => ({ documentId: document.id, ...document.proposal })),
    }, request);
    expect(response.proposals).toHaveLength(16);
    expect(response.proposals.filter(proposal => proposal.reviewRequired)).toHaveLength(1);
    for (const document of GUIDED_CATALOG.documents) {
      expect(document.excerpt.length).toBeGreaterThanOrEqual(500);
      expect(document.excerpt.length).toBeLessThanOrEqual(1000);
      expect(GUIDED_CATALOG.folders.find(folder => folder.id === document.sourceFolderId)?.label).toMatch(/^받은 자료\/docs/);
      expect(GUIDED_CATALOG.folders.some(folder => folder.id === GUIDED_TARGETS[document.id])).toBe(true);
    }
  });

  it("blocks the unresolved document, applies only after confirmation, and restores every source", () => {
    const initial = createSampleState(GUIDED_CATALOG);
    const selected = transitionSampleState(GUIDED_CATALOG, initial, { type: "select", ids: GUIDED_CATALOG.documents.map(document => document.id) });
    const proposed = transitionSampleState(GUIDED_CATALOG, selected, { type: "propose" });
    expect(proposed.locations).toEqual(initial.locations);
    expect(proposed.ai).toBeNull();
    expect(proposed.organization).toBeNull();
    expect(() => transitionSampleState(GUIDED_CATALOG, proposed, { type: "apply" })).toThrow("sample-review-required");
    const held = GUIDED_CATALOG.documents.find(document => document.proposal.reviewRequired)!;
    const confirmed = transitionSampleState(GUIDED_CATALOG, proposed, { type: "destination", id: held.id, folderId: GUIDED_TARGETS[held.id] });
    const plan = sampleChangePlan(GUIDED_CATALOG, confirmed);
    expect(plan.rows).toHaveLength(16);
    expect(plan.conflictCount).toBe(0);
    expect(plan.rows.every(row => row.from[0] === "받은 자료" && row.to[0] === "정리한 자료")).toBe(true);
    const applied = transitionSampleState(GUIDED_CATALOG, confirmed, { type: "apply" });
    expect(applied.phase).toBe("result");
    for (const document of GUIDED_CATALOG.documents) expect(applied.locations[document.id]).toBe(GUIDED_TARGETS[document.id]);
    expect(restoreSampleState(GUIDED_CATALOG, JSON.stringify(applied)).locations).toEqual(applied.locations);
    const restored = transitionSampleState(GUIDED_CATALOG, applied, { type: "undo" });
    expect(restored.locations).toEqual(initial.locations);
    expect(restored.lastApplied).toBeNull();
  });
});
