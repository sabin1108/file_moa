import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const guard = vi.hoisted(() => vi.fn());
const reserve = vi.hoisted(() => vi.fn());
const generate = vi.hoisted(() => vi.fn());
const finish = vi.hoisted(() => vi.fn());

vi.mock("../../../src/server/ai/ai-usage", () => ({ startUsage: async () => { }, finishUsage: finish }));
vi.mock("../../../src/server/auth/session-guards", () => ({ requireWorkspace: guard }));
vi.mock("../../../src/server/auth/auth-rate-limit", () => ({
  createAuthRateLimiter: () => ({ consumeAll: reserve })
}));
vi.mock("../../../src/server/database/client", () => ({ getDatabase: vi.fn() }));
vi.mock("../../../src/server/ai/ai-generation", async original => ({
  ...(await original<typeof import("../../../src/server/ai/ai-generation")>()),
  generateAiJson: generate
}));

import { organizeLive } from "../../../src/server/organization/live-organization";
import { SampleAiError } from "../../../src/server/ai/ai-provider";

const owner = { userId: "A", workspaceId: "workspace-A" };
const session = () => ({
  ...owner,
  sessionUserId: "A",
  sessionExpiresAt: new Date(Date.now() + 60000).toISOString()
});
const excerpt = "성능 테스트 LCP 2.8초 실측 결과입니다.";
const input = () => ({
  requestId: `${Date.now()}:${crypto.randomUUID()}`,
  owner,
  request: "성능 자료 정리",
  basis: "",
  scope: { kind: "all" },
  reference: null,
  destination: null,
  consent: true,
  documents: [
    {
      id: "document-1",
      name: "memo.md",
      path: ["회사", "memo.md"],
      excerpt,
      excerptHash: createHash("sha256").update(excerpt).digest("hex"),
      sha256: "a".repeat(64),
      size: 80,
      lastModified: 42
    }
  ]
});

beforeEach(() => {
  finish.mockReset();
  vi.stubEnv("AI_PROVIDER", "gemini");
  vi.stubEnv("GEMINI_API_KEY", "fixture-key");
  vi.stubEnv("BETTER_AUTH_URL", "http://127.0.0.1:3034");
  vi.stubEnv("BETTER_AUTH_SECRET", "fixture-live-secret-at-least-32-characters");
  vi.stubEnv("GEMINI_API_KEY", "fixture-key");
  guard.mockReset().mockImplementation(async () => session());
  reserve.mockReset().mockResolvedValue({ allowed: true });
  generate.mockReset().mockResolvedValue({
    value: {
      summary: "검토 제안입니다",
      matches: [{ documentId: "document-1", destination: ["성능"], evidence: excerpt, date: null }],
      held: []
    },
    model: "fixture",
    usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 }
  });
});

describe("authenticated local excerpt boundary", () => {
  it("ORG-READ-02 transmits bounded outline separately from literal evidence candidates", async () => {
    const value = input();
    const outlined = { ...value, documents: value.documents.map(d => ({ ...d, outline: "## 현재 규칙" })) };
    expect(await organizeLive(outlined, "http://127.0.0.1:3034")).toMatchObject({ ok: true });
    const document = JSON.parse(generate.mock.calls[0][0].input).documents[0];
    expect(document.outline).toBe("## 현재 규칙");
    expect(document.evidenceOptions).not.toContain("## 현재 규칙");
  });
  it("ORG-READ-02 holds an outline-only quote instead of making it executable evidence", async () => {
    const value = input();
    const outline = "## 현재 규칙의 별도 제목";
    generate.mockResolvedValueOnce({ model: "fixture", usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 }, value: {
      summary: "읽기 제안", matches: [{ documentId: "document-1", destination: ["읽을 문서"], evidence: outline, date: null }], held: [], questions: [],
    } });
    expect(await organizeLive({ ...value, documents: value.documents.map(d => ({ ...d, outline })) }, "http://127.0.0.1:3034")).toMatchObject({ ok: true, organization: { matches: [], held: [{ documentId: "document-1" }] } });
  });
  it.each([42, "a".repeat(801), "plain body", "## 제목\r\n## 다음"])("ORG-READ-03 rejects malformed outline before usage reservation", async outline => {
    const value = input();
    expect(await organizeLive({ ...value, documents: value.documents.map(d => ({ ...d, outline })) }, "http://127.0.0.1:3034")).toEqual({ ok: false, code: "input" });
    expect(reserve).not.toHaveBeenCalled();
  });
  it("ORG-READ-03 rejects title context attached to non-Markdown files", async () => {
    const value = input();
    expect(await organizeLive({ ...value, documents: value.documents.map(d => ({ ...d, name: "memo.txt", path: ["memo.txt"], outline: "## 제목" })) }, "http://127.0.0.1:3034")).toEqual({ ok: false, code: "input" });
    expect(reserve).not.toHaveBeenCalled();
  });
  it("ORG-READ-03 includes title context in the aggregate transport budget", async () => {
    const value = input();
    const documents = Array.from({ length: 26 }, (_, i) => {
      const excerpt = "a".repeat(1200); const name = `${i}.md`;
      return { ...value.documents[0], id: `document-${i + 1}`, name, path: [name], size: 3000, excerpt, excerptHash: createHash("sha256").update(excerpt).digest("hex"), outline: "# " + "b".repeat(798) };
    });
    expect(await organizeLive({ ...value, documents }, "http://127.0.0.1:3034")).toEqual({ ok: false, code: "input" });
    expect(reserve).not.toHaveBeenCalled();
  });
  it("keeps a contradictory match/hold as a review question instead of executing it or rejecting every file", async () => {
    generate.mockResolvedValueOnce({ model: "fixture", usage: { inputTokens: 10, outputTokens: 10, totalTokens: 20 }, value: {
      summary: "검토 제안", matches: [{ documentId: "document-1", destination: ["성능"], evidence: excerpt, date: null }],
      held: [{ documentId: "document-1", reason: "두 주제가 섞여 분류 확인이 필요합니다." }], questions: [{ documentId: "document-1", kind: "destination" }],
    } });
    expect(await organizeLive(input(), "http://127.0.0.1:3034")).toMatchObject({ ok: true,
      organization: { matches: [], held: [{ documentId: "document-1" }] }, questions: [{ documentId: "document-1", kind: "destination" }],
    });
    expect(generate).toHaveBeenCalledOnce();
  });

  it("still rejects unknown documents even when they appear in both matches and holds", async () => {
    generate.mockResolvedValueOnce({ model: "fixture", usage: { inputTokens: 10, outputTokens: 10, totalTokens: 20 }, value: {
      summary: "검토 제안", matches: [{ documentId: "unknown", destination: ["성능"], evidence: excerpt, date: null }],
      held: [{ documentId: "unknown", reason: "확인 필요" }], questions: [{ documentId: "unknown", kind: "destination" }],
    } });
    expect(await organizeLive(input(), "http://127.0.0.1:3034")).toMatchObject({ ok: false, reason: "invalid-plan" });
  });

  it("holds a document proposed for two destinations instead of rejecting the whole batch", async () => {
    generate.mockResolvedValueOnce({ model: "fixture", usage: { inputTokens: 10, outputTokens: 10, totalTokens: 20 }, value: {
      summary: "검토 제안", matches: ["백엔드", "프론트엔드"].map(folder => ({ documentId: "document-1", destination: [folder], evidence: excerpt, date: null })), held: [], questions: [],
    } });
    expect(await organizeLive(input(), "http://127.0.0.1:3034")).toMatchObject({ ok: true,
      organization: { matches: [], held: [{ documentId: "document-1" }] }, questions: [{ documentId: "document-1", kind: "destination" }],
    });
    expect(generate).toHaveBeenCalledOnce();
  });

  it("rejects a changed provider before reserving or sending personal excerpts", async () => {
    vi.stubEnv("AI_PROVIDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", "fixture-openai-key");
    expect(await organizeLive(input(), "http://127.0.0.1:3034", "gemini")).toEqual({ ok: false, code: "unavailable" });
    expect(reserve).not.toHaveBeenCalled();
    expect(generate).not.toHaveBeenCalled();
  });

  it("reuses the authenticated boundary and prompt for the selected OpenAI provider", async () => {
    vi.stubEnv("AI_PROVIDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", "fixture-openai-key");
    expect(await organizeLive(input(), "http://127.0.0.1:3034", "openai")).toMatchObject({ ok: true });
    expect(generate.mock.calls[0][3]).toBe("openai");
    expect(guard).toHaveBeenCalledTimes(3);
    expect(reserve).toHaveBeenCalledOnce();
  });

  it("rejects forged date answers and reference paths before reserving or calling a provider", async () => {
    for (const extra of [
      { answers: [{ documentId: "document-1", date: "2026-01-01" }] },
      { answers: [{ documentId: "outside", exclude: true }] },
      { reference: ["보고서"], referenceTree: { root: ["보고서"], directories: [["outside"]], complete: true } }
    ]) {
      expect(await organizeLive({ ...input(), ...extra }, "http://127.0.0.1:3034")).toEqual({ ok: false, code: "input" });
    }

    expect(reserve).not.toHaveBeenCalled();
    expect(generate).not.toHaveBeenCalled();
  });
  it("rejects aggregate excerpts and oversized metadata before reserving usage", async () => {
    const value = input();

    value.documents = Array.from({ length: 51 }, (_, index) => {
      const excerpt = "가".repeat(1000);
      const name = `memo-${index}.md`;

      return {
        ...value.documents[0],
        id: `document-${index + 1}`,
        name,
        path: [name],
        excerpt,
        excerptHash: createHash("sha256").update(excerpt).digest("hex"),
        size: 3000
      };
    });
    expect(await organizeLive(value, "http://127.0.0.1:3034")).toEqual({
      ok: false,
      code: "input"
    });
    value.documents = value.documents
      .slice(0, 35)
      .map(document => ({
        ...document,
        path: [...Array.from({ length: 64 }, () => "a".repeat(255)), document.name]
      }));
    expect(await organizeLive(value, "http://127.0.0.1:3034")).toEqual({
      ok: false,
      code: "input"
    });
    expect(reserve).not.toHaveBeenCalled();
    expect(generate).not.toHaveBeenCalled();
  });

  it("keeps the user's reference folder independent from the instruction and destination", async () => {
    const value = { ...input(), reference: ["보고서"], destination: ["검토"] };

    await organizeLive(value, "http://127.0.0.1:3034");

    const generation = generate.mock.calls[0][0];
    const body = JSON.parse(generation.input);

    expect(body.instruction).toBe(value.request);
    expect(body.context).toMatchObject({ reference: ["보고서"], destination: ["검토"], liveReview: true });
    expect(generation.instructions).not.toContain("The user asked for REPORTS");
    expect(generation.instructions).toContain(
      "its contents/structure have NOT been read"
    );
  });

  it("uses real workspace identity, bounded shared budgets, and revalidates the session before publish", async () => {
    expect(await organizeLive(input(), "http://127.0.0.1:3034")).toMatchObject({ ok: true });
    expect(guard).toHaveBeenCalledTimes(3);
    expect(reserve).toHaveBeenCalledOnce();
    expect(reserve.mock.calls[0][0]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: expect.stringMatching(/^live-ai-v2:day:\d{4}-\d{2}-\d{2}:A$/), max: 100, window: 86400, retryAt: expect.any(Number) }),
        expect.objectContaining({ key: expect.stringContaining("live-ai-v2:global-day:"), max: 300, window: 86400 })
      ])
    );
    expect(generate).toHaveBeenCalledOnce();

    const payload = generate.mock.calls[0][0];

    expect(JSON.stringify(payload)).toContain(excerpt);
    expect(JSON.stringify(payload)).not.toContain("workspace-A");
    expect(JSON.stringify(payload)).not.toContain("excerptHash");
  });

  it.each(["auth", "origin", "owner", "expiry"])(
    "rejects %s before quota or model access",
    async kind => {
      const value = input();

      if (kind === "auth") guard.mockRejectedValueOnce(Error("not authenticated"));

      if (kind === "owner") value.owner = { userId: "B", workspaceId: "workspace-B" };

      if (kind === "expiry")
        guard.mockResolvedValueOnce({ ...session(), sessionExpiresAt: new Date(0).toISOString() });

      expect(
        await organizeLive(
          value,
          kind === "origin" ? "https://evil.invalid" : "http://127.0.0.1:3034"
        )
      ).toMatchObject({ ok: false });
      expect(reserve).not.toHaveBeenCalled();
      expect(generate).not.toHaveBeenCalled();
    }
  );

  it.each([
    "hash",
    "path",
    "scope",
    "duplicate",
    "consent",
    "extra",
    "expired-id",
    "length",
    "bytes"
  ])("rejects invalid %s", async kind => {
    const value = input();

    if (kind === "hash") value.documents[0].excerptHash = "f".repeat(64);

    if (kind === "path") value.documents[0].path = ["..", "memo.md"];

    if (kind === "scope") Object.assign(value, { scope: { kind: "folder", path: ["outside"] } });

    if (kind === "duplicate") value.documents.push(value.documents[0]);

    if (kind === "consent") Object.assign(value, { consent: false });

    if (kind === "extra") Object.assign(value, { workspaceId: "forged" });

    if (kind === "expired-id") value.requestId = `${Date.now() - 3600000}:${crypto.randomUUID()}`;

    if (kind === "length") value.documents[0].excerpt = "x".repeat(1201);

    if (kind === "bytes") value.documents[0].size = 2 * 1024 * 1024 + 1;

    expect(await organizeLive(value, "http://127.0.0.1:3034")).toEqual({
      ok: false,
      code: "input"
    });
    expect(generate).not.toHaveBeenCalled();
    expect(reserve).not.toHaveBeenCalled();
  });

  it("denies duplicates even if payload changed and never silently retries", async () => {
    const value = input();

    await organizeLive(value, "http://127.0.0.1:3034");

    const rules = reserve.mock.calls[0][0];

    reserve.mockResolvedValueOnce({ allowed: false, retryAfter: 60 });
    expect(await organizeLive({ ...value, request: "다른 요청" }, "http://127.0.0.1:3034")).toEqual(
      { ok: false, code: "limit", retryAfter: 60 }
    );
    expect(reserve.mock.calls[1][0]).toEqual(rules);
    expect(generate).toHaveBeenCalledOnce();
  });

  it("does not send when identity changes while reserving and drops identity changes during generation", async () => {
    guard
      .mockResolvedValueOnce(session())
      .mockResolvedValueOnce({ ...session(), sessionUserId: "B" });
    expect(await organizeLive(input(), "http://127.0.0.1:3034")).toMatchObject({
      ok: false,
      code: "session"
    });
    expect(generate).not.toHaveBeenCalled();
    expect(finish).toHaveBeenLastCalledWith(
      expect.objectContaining(owner),
      expect.any(String),
      null,
      null
    );
    guard
      .mockReset()
      .mockResolvedValueOnce(session())
      .mockResolvedValueOnce(session())
      .mockResolvedValueOnce({ ...session(), workspaceId: "B" });
    expect(await organizeLive(input(), "http://127.0.0.1:3034")).toMatchObject({
      ok: false,
      code: "session"
    });
    expect(generate).toHaveBeenCalledOnce();
    expect(finish).toHaveBeenLastCalledWith(
      expect.objectContaining(owner),
      expect.any(String),
      "fixture",
      { inputTokens: 1, outputTokens: 1, totalTokens: 2 }
    );
  });

  it("rejects fabricated evidence and maps a provider timeout without leaking a body", async () => {
    generate.mockResolvedValueOnce({
      model: "fixture",
      usage: { inputTokens: 10, outputTokens: 10, totalTokens: 20 },
      value: {
        summary: "제안",
        matches: [
          {
            documentId: "document-1",
            destination: ["성능"],
            evidence: "본문에 없는 근거를 날조했습니다",
            date: null
          }
        ],
        held: []
      }
    });
    expect(await organizeLive(input(), "http://127.0.0.1:3034")).toMatchObject({
      ok: true,
      organization: { matches: [], held: [{ documentId: "document-1" }] },
      questions: [{ documentId: "document-1", kind: "destination" }],
    });
    generate.mockRejectedValueOnce(new DOMException("sensitive body", "TimeoutError"));
    expect(await organizeLive(input(), "http://127.0.0.1:3034")).toEqual({
      ok: false,
      code: "timeout"
    });
  });

  it.each([200, 500])("accepts %i documents and 50,000 excerpt characters through planned batches with aggregate usage", async count => {
    const value = input();
    value.documents = Array.from({ length: count }, (_, index) => {
      const excerpt = "가".repeat(50000 / count);
      const name = `memo-${index}.md`;
      return { ...value.documents[0], id: `document-${index + 1}`, name, path: [`분류${index}`, name], excerpt, excerptHash: createHash("sha256").update(excerpt).digest("hex"), size: 750 };
    });
    generate.mockImplementation(async (request: { input: string }) => {
      const batch = JSON.parse(request.input) as { documents: { id: string; excerpt: string }[] };
      return { value: { summary: "합성 제안", matches: batch.documents.map(document => ({ documentId: document.id, destination: ["주제"], evidence: document.excerpt.slice(0, 16), date: null })), held: [], questions: [] }, model: "fixture", usage: { inputTokens: 100, outputTokens: 100, totalTokens: 200 } };
    });
    const result = await organizeLive(value, "http://127.0.0.1:3034");
    expect(result).toMatchObject({ ok: true, usage: { inputTokens: count * 5, outputTokens: count * 5, totalTokens: count * 10 } });
    if (!result.ok) throw Error("expected proposal");
    expect(result.organization.matches).toHaveLength(count);
    expect(new Set(result.organization.matches.map(match => match.documentId)).size).toBe(count);
    expect(generate).toHaveBeenCalledTimes(count / 20);
    expect(reserve).toHaveBeenCalledOnce();
  });

  it.each(["provider", "session"])("stops later batches after %s failure and preserves only known partial usage", async failure => {
    const value = input();
    value.documents = Array.from({ length: 41 }, (_, index) => ({ ...value.documents[0], id: `document-${index + 1}`, name: `memo-${index}.md`, path: [`memo-${index}.md`] }));
    let calls = 0;
    generate.mockImplementation(async () => {
      if (++calls === 2 && failure === "provider") throw new SampleAiError("unavailable", "network");
      return { value: { summary: "제안", matches: [], held: [], questions: [] }, model: "fixture", usage: { inputTokens: 10, outputTokens: 20, totalTokens: 30 } };
    });
    if (failure === "session") guard.mockReset().mockResolvedValueOnce(session()).mockResolvedValueOnce(session()).mockResolvedValue({ ...session(), workspaceId: "changed" });
    expect(await organizeLive(value, "http://127.0.0.1:3034")).toMatchObject({ ok: false, code: failure === "session" ? "session" : "unavailable" });
    expect(generate).toHaveBeenCalledTimes(2);
    expect(finish).toHaveBeenLastCalledWith(expect.objectContaining(owner), expect.any(String), "fixture", { inputTokens: failure === "provider" ? 10 : 20, outputTokens: failure === "provider" ? 20 : 40, totalTokens: failure === "provider" ? 30 : 60 }, false);
  });
});
