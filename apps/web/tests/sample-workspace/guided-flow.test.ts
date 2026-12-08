import { describe, expect, it, vi } from "vitest";
import { createSampleState, restoreSampleState, transitionSampleState } from "../../src/features/sample-workspace/sample-state";
import { guidedChoices, guidedNextActions } from "../../src/features/sample-workspace/guided/guided-flow";
import { GUIDED_CATALOG, GUIDED_TARGETS } from "../../src/features/sample-workspace/guided/guided-case";

describe("selection-only recorded case", () => {
  const initial = () => createSampleState(GUIDED_CATALOG);
  const choose = (state: ReturnType<typeof initial>, id: string) => guidedNextActions(GUIDED_CATALOG, state, id)
    .reduce((next, action) => transitionSampleState(GUIDED_CATALOG, next, action), state);

  it("requires scope and criteria before exposing the prepared plan, then supports review, apply and undo", () => {
    let state = initial();
    expect(() => choose(state, "view-plan")).toThrow("invalid-guided-choice");
    state = choose(state, "organize");
    state = choose(state, "scope-all");
    expect(state.selected).toHaveLength(16);
    const before = { ...state.locations };
    state = choose(state, "basis-role");
    expect(state.phase).toBe("select");
    state = choose(state, "view-plan");
    expect(state.phase).toBe("review");
    expect(state.locations).toEqual(before);
    expect(() => transitionSampleState(GUIDED_CATALOG, state, { type: "apply" })).toThrow();
    for (const id of state.selected) if (!state.targets[id]) state = transitionSampleState(GUIDED_CATALOG, state, { type: "destination", id, folderId: GUIDED_TARGETS[id] });
    state = transitionSampleState(GUIDED_CATALOG, state, { type: "apply" });
    expect(state.phase).toBe("result");
    expect(restoreSampleState(GUIDED_CATALOG, JSON.stringify(state))).toEqual(state);
    state = choose(state, "undo");
    expect(state.locations).toEqual(before);
  });

  it("handles all guided paths locally and refuses arbitrary user input", () => {
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    try {
      for (const task of ["chat", "find", "grounded"]) {
        const state = choose(initial(), task);
        for (const choice of guidedChoices(GUIDED_CATALOG, state)) {
          const next = choose(state, choice.id);
          expect(next.messages.at(-1)?.author).toBe("assistant");
          expect(restoreSampleState(GUIDED_CATALOG, JSON.stringify(next))).toEqual(next);
        }
        expect(() => choose(state, "임의의 질문")).toThrow("invalid-guided-choice");
      }
      expect(fetch).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });

  it("keeps the exact documents chosen in the material list", () => {
    let state = choose(initial(), "organize");
    expect(() => choose(state, "scope-selected")).toThrow("invalid-guided-choice");
    const ids = GUIDED_CATALOG.documents.slice(0, 2).map(d => d.id);
    state = transitionSampleState(GUIDED_CATALOG, state, { type: "select", ids });
    state = choose(state, "scope-selected");
    expect(state.selected).toEqual(ids);
    state = choose(choose(state, "basis-role"), "view-plan");
    expect(state.selected).toEqual(ids);
    expect(state.phase).toBe("review");
  });

  it("uses current document content for prepared source questions", () => {
    let state = choose(initial(), "grounded");
    const choice = guidedChoices(GUIDED_CATALOG, state)[0];
    const id = choice.id.slice("ask:".length);
    const catalog = { ...GUIDED_CATALOG, documents: GUIDED_CATALOG.documents.map(d => d.id === id ? { ...d, excerpt: "현재 확인한 발췌입니다." } : d) };
    state = guidedNextActions(catalog, state, choice.id).reduce((s, a) => transitionSampleState(catalog, s, a), state);
    expect(state.messages.at(-1)?.text).toContain("현재 확인한 발췌입니다.");
  });

  it("asks for the scope again when a file edit invalidates a prepared plan", () => {
    let state = choose(choose(choose(initial(), "organize"), "scope-all"), "basis-role");
    state = { ...state, selected: [], guideStep: 4 };
    expect(guidedChoices(GUIDED_CATALOG, state).map(c => c.id)).toEqual(["scope-all", "scope-core"]);
    expect(() => choose(state, "view-plan")).toThrow("invalid-guided-choice");
    expect(choose(state, "scope-core").selected).toHaveLength(8);
    expect(guidedChoices({ ...GUIDED_CATALOG, documents: [] }, state)).toEqual([]);
  });
});
