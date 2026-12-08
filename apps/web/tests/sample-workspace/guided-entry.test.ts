import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { GuidedSampleConversation } from "../../src/features/sample-workspace/guided/GuidedSampleConversation";
import { GUIDED_CATALOG } from "../../src/features/sample-workspace/guided/guided-case";
import { SampleWorkspaceStore } from "../../src/features/sample-workspace/sample-workspace-store";
import { POST } from "../../src/app/demo/stream/route";
import { SampleConversation } from "../../src/features/sample-workspace/conversation/SampleConversation";
import { preparedAnswer, preparedOrganization } from "../../src/features/sample-workspace/guided/prepared-actions";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {} }), usePathname: () => "/demo", useSearchParams: () => new URLSearchParams() }));

describe("guided public entry", () => {
  it("retains the original task introduction rather than a separate guided workflow", () => {
    const store = new SampleWorkspaceStore(GUIDED_CATALOG, { kind: "sample", id: "render", version: "1", expiresAt: Date.now() + 3_600_000 });
    const html = renderToStaticMarkup(createElement(GuidedSampleConversation, { catalog: GUIDED_CATALOG, store }));
    expect(html).toContain("어떤 작업을 시작할까요?");
    for (const task of ["일반 대화", "자료 찾기", "자료 정리", "자료로 질문"]) expect(html).toContain(task);
    expect(html).not.toContain("대표 문서 16개로 체험");
    expect(html).not.toContain("담당 업무와 읽기 우선순위로 분류");
    expect(html).not.toContain("전송에 동의");
  });

  it("uses the original conversation with prepared actions at the provider seam", () => {
    const store = new SampleWorkspaceStore(GUIDED_CATALOG, { kind: "sample", id: "adapter", version: "1", expiresAt: Date.now() + 3_600_000 });
    const view = GuidedSampleConversation({ catalog: GUIDED_CATALOG, store });
    expect(view.type).toBe(SampleConversation);
    expect(view.props).toMatchObject({ catalog: GUIDED_CATALOG, store, prepared: true,
      answerAction: preparedAnswer, organizeAction: preparedOrganization });
  });

  it("fills the existing composer with read-only example answers after task selection", () => {
    const store = new SampleWorkspaceStore(GUIDED_CATALOG, { kind: "sample", id: "composer", version: "1", expiresAt: Date.now() + 3_600_000 },
      () => ({ getItem: () => null, setItem: () => {} }));
    const off = store.subscribe(() => {});
    try {
      store.dispatch({ type: "mode", mode: "chat" });
      vi.spyOn(store, "getServerSnapshot").mockImplementation(store.getSnapshot);
      const html = renderToStaticMarkup(createElement(GuidedSampleConversation, { catalog: GUIDED_CATALOG, store }));
      const composer = html.match(/<form\b[^>]*data-tour="composer"[\s\S]*?<\/form>/)?.[0];
      expect(composer).toBeDefined();
      expect(composer).toMatch(/<textarea\b[^>]*readonly=""/i);
      expect(composer).toContain("예시 답변 선택");
      expect(composer).toContain("보내기");
    } finally { off(); vi.restoreAllMocks(); }
  });

  it("closes the former paid entry without needing keys, database or cookies", async () => {
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    try {
      const response = await POST();
      expect(response.status).toBe(410);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toMatchObject({ error: "guided-demo" });
      expect(fetch).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });

  it("assembles both demo routes with the same recorded corpus and no provider", () => {
    for (const path of ["page.tsx", "files/page.tsx"]) {
      const source = readFileSync(`apps/web/src/app/demo/${path}`, "utf8");
      expect(source).toContain("catalog={GUIDED_CATALOG}");
      expect(source).not.toMatch(/getSampleAiProvider|aiProvider=|getSampleCatalog/);
    }
  });

  it("retains the existing demo onboarding around the guided conversation", () => {
    const layout = readFileSync("apps/web/src/app/demo/layout.tsx", "utf8");
    expect(layout).toContain("SampleWorkspaceTour");
    expect(layout).toMatch(/<SampleWorkspaceTour\b[^>]*>[\s\S]*?\{children\}[\s\S]*?<\/SampleWorkspaceTour>/);
  });
});
