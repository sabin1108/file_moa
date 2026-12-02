import { afterEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { readProviderJson } from "../../../src/server/ai/ai-provider";

afterEach(() => vi.restoreAllMocks());

it("preserves cancellation while reading a rejected provider response", async () => {
  const stream = new ReadableStream({ start(controller) { controller.error(new DOMException("cancelled", "AbortError")); } });
  await expect(readProviderJson(new Response(stream, { status: 400 }), 65536,
    { provider: "openai", operation: "input_tokens" })).rejects.toMatchObject({ name: "AbortError" });
});

it("records the rejected operation and safe error tags without provider text or private values", async () => {
  const log = vi.spyOn(console, "info").mockImplementation(() => {});
  const response = Response.json({ error: { type: "invalid_request_error", code: "invalid_json_schema", param: "text.format.schema",
    message: "Invalid schema: private document and sk-private-fixture-key", document: "private source body" } },
  { status: 400, headers: { "x-request-id": "req_test-123" } });

  await expect(readProviderJson(response, 65536, { provider: "openai", operation: "input_tokens" })).rejects.toMatchObject({ code: "unavailable", reason: "configuration" });

  expect(log).toHaveBeenCalledWith("AI provider request rejected.", {
    provider: "openai", operation: "input_tokens", status: 400, type: "invalid_request_error", code: "invalid_json_schema",
    param: "text.format.schema", requestId: "req_test-123",
  });
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/private|sk-/);
});

it("bounds malformed rejection bodies and keeps the original authorization classification", async () => {
  const log = vi.spyOn(console, "info").mockImplementation(() => {});
  await expect(readProviderJson(new Response("x".repeat(20000), { status: 403 }), 65536,
    { provider: "openai", operation: "generation" })).rejects.toMatchObject({ code: "unavailable", reason: "authorization" });
  expect(log).toHaveBeenCalledWith("AI provider request rejected.", { provider: "openai", operation: "generation", status: 403 });
});

it("drops unexpected tags and request IDs instead of logging arbitrary provider strings", async () => {
  const log = vi.spyOn(console, "info").mockImplementation(() => {});
  await expect(readProviderJson(Response.json({ error: { type: "private_source", code: "sk-private-key", param: "private_document_name" } },
    { status: 400, headers: { "x-request-id": "sk-private-key" } }), 65536,
  { provider: "openai", operation: "input_tokens" })).rejects.toMatchObject({ reason: "configuration" });
  expect(log).toHaveBeenCalledWith("AI provider request rejected.", { provider: "openai", operation: "input_tokens", status: 400 });
});
