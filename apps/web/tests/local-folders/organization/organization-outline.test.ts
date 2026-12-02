import { describe, expect, it } from "vitest";
import { organizationOutline, isOrganizationOutline } from "../../../src/shared/organization-candidates";
import { organizationBatches, organizationSelectionIssue } from "../../../src/shared/live-organization-limits";

describe("reading context from Markdown headings", () => {
  it("retains policy headings beyond the literal evidence window without including intervening history", () => {
    const text = "# 성능 측정 정책\n\n" + "지난 실행 결과만 설명합니다.\n".repeat(200) + "\n## 비교를 유지하는 방법\n현재 규칙 본문입니다.\n## 근거와 기록\n";
    expect(organizationOutline(text)).toBe("# 성능 측정 정책\n## 비교를 유지하는 방법\n## 근거와 기록");
  });
  it("ignores fenced code headings and ordinary text, including longer and tilde fences", () => {
    const text = ["# 읽기 안내", "````md", "## 가짜 제목", "```", "### 여전히 코드", "````", "~~~", "# 코드 안 제목", "~~~", "    # 들여쓴 코드", "## 실제 제목"].join("\n");
    expect(organizationOutline(text)).toBe("# 읽기 안내\n## 실제 제목");
  });
  it("keeps whole heading lines inside the 800 character budget", () => {
    const text = Array.from({ length: 100 }, (_, n) => `## ${n} ${"제목".repeat(20)}`).join("\n");
    const outline = organizationOutline(text);
    expect(outline.length).toBeLessThanOrEqual(800);
    expect(outline.split("\n").every(line => text.split("\n").includes(line))).toBe(true);
    expect(outline).not.toContain("## 99 ");
  });
  it("excludes headings inside list code fences and keeps following top-level headings", () => {
    expect(organizationOutline("- ```md\n  ## 가짜 제목\n  ```\n## 실제 제목")).toBe("## 실제 제목");
    expect(organizationOutline("  ## 들여쓴 제목\n## 최상위 제목")).toBe("## 최상위 제목");
  });
  it("does not close an active code fence on a list-shaped code line", () => {
    expect(organizationOutline("```md\n- ```\n## 가짜 제목\n```\n## 실제 제목")).toBe("## 실제 제목");
  });
  it.each(["plain body", "## 제목\nbody", "## 제목\r\n## 다음", "## 제목 ", "a".repeat(801)])("rejects noncanonical title context", value => {
    expect(isOrganizationOutline(value)).toBe(false);
  });
  it("includes auxiliary headings in selection and batch budgets", () => {
    const documents = Array.from({ length: 26 }, () => ({ excerpt: "a".repeat(1200), outline: "b".repeat(800) }));
    expect(organizationSelectionIssue(documents)).not.toBeNull();
    expect(organizationBatches(documents.slice(0, 6)).map(batch => batch.length)).toEqual([5, 1]);
  });
});
