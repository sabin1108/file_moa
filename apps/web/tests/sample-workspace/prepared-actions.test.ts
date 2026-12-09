import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { preparedAnswer, preparedOrganization, preparedQuestionDefaults } from "../../src/features/sample-workspace/guided/prepared-actions";
import { GUIDED_CATALOG } from "../../src/features/sample-workspace/guided/guided-case";
import { SampleWorkspaceStore } from "../../src/features/sample-workspace/sample-workspace-store";
import { restoreSampleState, sampleChangePlan, sampleQuestionSelection } from "../../src/features/sample-workspace/sample-state";

const context = { reference: null, destination: ["정리한 자료"], answers: [] };
const subscriptions: (() => void)[] = [];
const fetcher = vi.fn();

function openStore() {
  const saved = new Map<string, string>();
  const store = new SampleWorkspaceStore(GUIDED_CATALOG,
    { kind: "sample", id: crypto.randomUUID(), version: "1", expiresAt: Date.now() + 3_600_000 },
    () => ({ getItem: key => saved.get(key) ?? null, setItem: (key, value) => { saved.set(key, value); } }));
  subscriptions.push(store.subscribe(() => {}));
  return store;
}

beforeEach(() => { fetcher.mockReset(); vi.stubGlobal("fetch", fetcher); });
afterEach(() => {
  for (const off of subscriptions.splice(0)) off();
  expect(fetcher).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

describe("prepared replies through the original sample store", () => {
  it("answers a first source question with visible catalog defaults, while respecting a cleared selection", async () => {
    const store = openStore();
    const ids = preparedQuestionDefaults(GUIDED_CATALOG);
    expect(ids).toEqual(GUIDED_CATALOG.documents.slice(0, 3).map(document => document.id));
    store.dispatch({ type: "select-question", ids });
    store.dispatch({ type: "draft", value: "선택한 자료 내용을 보여줘" });
    await store.requestAnswer(preparedAnswer, "grounded");
    expect(store.getSnapshot().state.citations).toEqual(ids);
    expect(store.getSnapshot().notice).toBeNull();
    store.dispatch({ type: "select-question", ids: [] });
    expect(sampleQuestionSelection(GUIDED_CATALOG, store.getSnapshot().state)).toEqual([]);
  });
  it("accepts the fixed plan through the existing validator and supports review, apply, reload and undo", async () => {
    const store = openStore();
    const before = { ...store.getSnapshot().state.locations };
    const ids = GUIDED_CATALOG.documents.map(document => document.id);
    const result = await store.requestOrganization(preparedOrganization, "담당 업무와 읽기 순서로 정리해줘", ids, context);
    expect(result?.ok).toBe(true);
    const reviewed = store.getSnapshot().state;
    expect(reviewed.phase).toBe("review");
    expect(reviewed.selected).toEqual(ids);
    expect(reviewed.locations).toEqual(before);
    expect(reviewed.organization?.usage.totalTokens).toBe(0);
    expect(reviewed.organization?.model).toContain("AI 호출 없음");
    expect(sampleChangePlan(GUIDED_CATALOG, reviewed)).toMatchObject({ conflictCount: 0 });
    expect(store.dispatch({ type: "apply" })).toBe(true);
    const applied = store.getSnapshot().state;
    expect(applied.phase).toBe("result");
    expect(restoreSampleState(GUIDED_CATALOG, JSON.stringify(applied)).locations).toEqual(applied.locations);
    expect(store.dispatch({ type: "undo" })).toBe(true);
    expect(store.getSnapshot().state.locations).toEqual(before);
  });

  it("classifies only selected document IDs and leaves all other locations unchanged", async () => {
    const store = openStore();
    const ids = GUIDED_CATALOG.documents.slice(2, 5).map(document => document.id);
    const before = { ...store.getSnapshot().state.locations };
    const request = vi.fn(preparedOrganization);
    expect((await store.requestOrganization(request, "선택한 자료만 정리해줘", ids, context))?.ok).toBe(true);
    expect(request.mock.calls[0][0].documentIds).toEqual(ids);
    expect(store.getSnapshot().state.organization?.response.matches.map(match => match.documentId)).toEqual(ids);
    expect(store.getSnapshot().state.selected).toEqual(ids);
    expect(store.dispatch({ type: "apply" })).toBe(true);
    for (const document of GUIDED_CATALOG.documents) {
      if (!ids.includes(document.id)) expect(store.getSnapshot().state.locations[document.id]).toBe(before[document.id]);
    }
  });

  it("accepts prepared general and source answers without calling an external provider", async () => {
    const store = openStore();
    store.dispatch({ type: "draft", value: "모아는 어떤 서비스야?" });
    await store.requestAnswer(preparedAnswer, "chat");
    expect(store.getSnapshot().state.messages.at(-1)?.text).toContain("AI를 호출하지 않습니다");
    const ids = GUIDED_CATALOG.documents.slice(0, 2).map(document => document.id);
    store.dispatch({ type: "select-question", ids });
    store.dispatch({ type: "draft", value: "선택한 자료를 확인해줘" });
    await store.requestAnswer(preparedAnswer, "grounded");
    expect(store.getSnapshot().state.citations).toEqual(ids);
    expect(store.getSnapshot().state.sourceReply).toContain(GUIDED_CATALOG.documents[0].excerpt);
    expect(store.getSnapshot().notice).toBeNull();
  });
});
