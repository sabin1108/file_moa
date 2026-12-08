import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { GuidedSampleConversation } from "../../src/features/sample-workspace/guided/GuidedSampleConversation";
import { GUIDED_CATALOG } from "../../src/features/sample-workspace/guided/guided-case";
import { SampleWorkspaceStore } from "../../src/features/sample-workspace/sample-workspace-store";
import { POST } from "../../src/app/demo/stream/route";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {} }), usePathname: () => "/demo", useSearchParams: () => new URLSearchParams() }));

describe("guided public entry", () => {
  it("keeps the shared composer with read-only input and example choices inside it", () => {
    const store = new SampleWorkspaceStore(GUIDED_CATALOG, { kind: "sample", id: "render", version: "1", expiresAt: Date.now() + 3_600_000 });
    const html = renderToStaticMarkup(createElement(GuidedSampleConversation, { catalog: GUIDED_CATALOG, store }));
    expect(html).toContain("398");
    expect(html.replace(/<!--.*?-->/g, "")).toContain("대표 16개");
    const composer = html.match(/<form\b[^>]*data-tour="composer"[\s\S]*?<\/form>/)?.[0];
    expect(composer).toBeDefined();
    expect(composer).toMatch(/<textarea\b[^>]*readonly=""/i);
    expect(composer).toContain("문서를 담당 업무별로 정리할래요");
    expect(composer).toContain("보내기");
    expect(html.replace(composer ?? "", "")).not.toContain("문서를 담당 업무별로 정리할래요");
    expect(html).not.toContain("전송에 동의");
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
