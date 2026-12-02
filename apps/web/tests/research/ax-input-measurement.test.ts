import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";
import { it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { getSampleCatalog } from "../../src/server/demo/sample-catalog";
import { selectOrganizationCandidates } from "../../src/shared/organization-candidates";
import { corpusDigest, holdoutDocuments, scopedEvaluationDocuments } from "../sample-workspace/organization/organization-evaluation";
import fixture from "../../../../tests/fixtures/classification/request-evaluation.json";

it("measures the same-scope shortlist with retained draft labels, without model calls", () => {
  const network = vi.spyOn(globalThis, "fetch").mockImplementation(() => { throw new Error("Network is forbidden in this offline measurement"); });
  try {
    const catalog = getSampleCatalog();
    const documents = catalog.documents.map(({ id, name, excerpt, sourceFolderId }) => ({
      id, name, excerpt,
      sourcePath: (catalog.folders.find(folder => folder.id === sourceFolderId)?.label ?? "받은 자료").split("/"),
    }));
    assert.equal(corpusDigest(documents), fixture.corpus.development.sha256);
    assert.equal(corpusDigest(holdoutDocuments), fixture.corpus.holdout.sha256);
    const payloadBytes = (instruction: string, items: readonly { id: string; name: string; excerpt: string }[]) => Buffer.byteLength(JSON.stringify({
      instruction, documents: items.map(({ id, name, excerpt }) => ({ id, name, excerpt })),
    }), "utf8");
    const rows = fixture.cases.map(scenario => {
      const scoped = scopedEvaluationDocuments(scenario, scenario.split === "holdout" ? holdoutDocuments : documents);
      const candidates = selectOrganizationCandidates(scoped, scenario.instruction);
      const ids = candidates.map(document => document.id);
      const required = [...scenario.expected.matches.map(item => item.documentId), ...scenario.expected.heldIds];
      const missing = required.filter(id => !ids.includes(id));
      const budget = candidates.reduce((sum, { id, name, excerpt }) => sum + JSON.stringify({ id, name, excerpt }).length + 100, scenario.instruction.length);
      assert.ok(scoped.length > 0);
      const contractIssues = [
        ...(new Set(ids).size !== ids.length ? ["duplicate-candidate"] : []),
        ...(!ids.every(id => scoped.some(document => document.id === id)) ? ["out-of-scope"] : []),
        ...(candidates.length > 40 || budget > 6000 ? ["input-budget"] : []),
        ...(missing.length ? ["missing-required-draft-label"] : []),
      ];
      return {
        id: scenario.id, split: scenario.split, scopeKind: scenario.scope.kind,
        scopeDocuments: scoped.length, candidateDocuments: candidates.length,
        scopePayloadBytes: payloadBytes(scenario.instruction, scoped),
        candidatePayloadBytes: payloadBytes(scenario.instruction, candidates),
        budgetUtf16Units: budget, requiredIds: required.length, retainedIds: required.length - missing.length,
        nonRequiredCandidateIds: ids.filter(id => !required.includes(id)).length,
        candidateIds: ids, missingIds: missing, contractIssues, contractPassed: contractIssues.length === 0,
      };
    });
    assert.equal(rows.length, 44);
    const median = (values: number[]) => {
      const sorted = [...values].sort((a, b) => a - b);
      const middle = Math.floor(sorted.length / 2);
      return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
    };
    // Keep pooled ratios separate from per-request reductions; scopes have different sizes.
    const summarize = (samples: typeof rows) => {
      const sum = (key: "scopeDocuments" | "candidateDocuments" | "scopePayloadBytes" | "candidatePayloadBytes" | "requiredIds" | "retainedIds" | "nonRequiredCandidateIds") => samples.reduce((total, row) => total + row[key], 0);
      const scopeCount = sum("scopeDocuments"), candidateCount = sum("candidateDocuments");
      const scopeBytes = sum("scopePayloadBytes"), candidateBytes = sum("candidatePayloadBytes");
      const required = sum("requiredIds"), retained = sum("retainedIds");
      return {
        requests: samples.length,
        documentInstances: { scope: scopeCount, candidates: candidateCount, pooledReduction: 1 - candidateCount / scopeCount },
        documentsPerRequest: { scopeMean: scopeCount / samples.length, candidateMean: candidateCount / samples.length,
          medianReduction: median(samples.map(row => 1 - row.candidateDocuments / row.scopeDocuments)) },
        jsonPayloadBytes: { scope: scopeBytes, candidates: candidateBytes, pooledReduction: 1 - candidateBytes / scopeBytes,
          medianPerRequestReduction: median(samples.map(row => 1 - row.candidatePayloadBytes / row.scopePayloadBytes)) },
        draftRequiredIds: { required, retained, recall: required ? retained / required : null },
        nonRequiredCandidateInstances: sum("nonRequiredCandidateIds"),
      };
    };
    const sources = [
      "apps/web/tests/research/ax-input-measurement.test.ts", "pnpm-lock.yaml",
      "tests/fixtures/classification/request-evaluation.json", "tests/fixtures/classification/v1/dataset.json",
      "apps/web/tests/sample-workspace/organization/organization-evaluation.ts",
      "apps/web/src/shared/organization-candidates.ts", "apps/web/src/server/demo/sample-catalog.ts",
      ...["catalog", "organization-documents", "business-documents"].map(name => `apps/web/src/server/demo/sample-data/${name}.json`),
    ];
    const result = {
      measuredAt: new Date().toISOString(), gitHead: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
      kind: "fresh-offline-candidate-measurement", providerCalls: 0, reviewStatus: fixture.reviewStatus,
      condition: "Current candidate selector; authored request-v2 corpus. Compare each request's same scope before/after selection. JSON includes instruction/id/name/excerpt only; excludes actual provider prompt, schema, other messages, tokens and batching. No human time or model quality measurement.",
      sources: sources.map(path => ({ path, sha256: createHash("sha256").update(readFileSync(path)).digest("hex") })),
      overall: summarize(rows),
      splits: Object.fromEntries(["development", "holdout"].map(split => [split, summarize(rows.filter(row => row.split === split))])),
      scopes: Object.fromEntries([...new Set(rows.map(row => row.scopeKind))].map(kind => [kind, summarize(rows.filter(row => row.scopeKind === kind))])),
      rows,
    };
    assert.ok(result.overall.jsonPayloadBytes.pooledReduction >= 0 && result.overall.jsonPayloadBytes.pooledReduction <= 1);
    const destination = process.env.MOA_AX_REPORT_DIR;
    if (destination) {
      const root = process.cwd();
      const output = resolve(destination);
      const location = relative(root, output);
      assert.ok(location && !location.startsWith("..") && !isAbsolute(location), "Output must be inside this repository");
      mkdirSync(output, { recursive: false });
      writeFileSync(resolve(output, "report.json"), JSON.stringify(result, null, 2) + "\n", { flag: "wx" });
    }
    assert.deepEqual(rows.filter(row => !row.contractPassed).map(row => ({ id: row.id, issues: row.contractIssues })), []);

  } finally {
    network.mockRestore();
  }
});
