import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { OrganizationReplyChoices, organizationReplyChoices } from "../../src/features/local-folders/organization/OrganizationReplyChoices";
import { OrganizationConversationView } from "../../src/features/local-folders/organization/OrganizationConversationView";
import { OrganizationPreparationController } from "../../src/features/local-folders/organization/organization-preparation-controller";
import { ConversationWorkspace } from "../../src/components/layout/ConversationWorkspace";

describe("shared organization reply surface", () => {
  it("shows an explicit action label while preserving the search keyword", () => {
    const html = renderToStaticMarkup(<OrganizationReplyChoices choices={["인증", "복구"]} choiceLabels={{ 인증: "인증 관련 자료 찾기", 복구: "복구 관련 자료 찾기" }} draft="인증" disabled={false} onSelect={() => {}} />);
    expect(html).toContain("아래 버튼에서 질문을 골라 주세요");
    expect(html).toContain("인증 관련 자료 찾기");
    expect(html).toContain("복구 관련 자료 찾기");
    expect(html).toContain('aria-pressed="true"');
  });
  it("uses the same step examples in live and demo, with a fixed demo classification", () => {
    for (const step of ["scope", "coverage", "destination", "confirm"] as const) expect(organizationReplyChoices(step, true)).toEqual(organizationReplyChoices(step));
    expect(organizationReplyChoices("basis", true)).toEqual(["담당 업무와 읽기 우선순위로 나눠줘"]);
    expect(organizationReplyChoices(null)).toEqual([]);
  });
  it("marks a selected example as an unsent draft", () => {
    const select = vi.fn();
    const html = renderToStaticMarkup(<OrganizationReplyChoices choices={["전체", "현재 폴더만"]} draft="전체" disabled={false} onSelect={select} />);
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain("아직 보내지 않은 답변");
    expect(html).toContain("선택됨");
    expect(select).not.toHaveBeenCalled();
  });
  it("keeps examples out of the material preview", () => {
    const controller = new OrganizationPreparationController(vi.fn(), vi.fn());
    const html = renderToStaticMarkup(<OrganizationConversationView state={{ ...controller.getSnapshot(), conversationStep: "basis" }}
      files={{ available: true, phase: "idle", result: null, requestedPath: [], stale: false, issue: null, selectedNames: [], query: "", searchOpen: false, selectionOpen: false }} folderName="자료" />);
    expect(html).not.toContain("주제별로");
    expect(html).not.toContain("채팅으로 답하기");
  });
  it("keeps composer rows and settings identical regardless of message focus", () => {
    for (const focusMessageId of [undefined, "answer"]) {
      const html = renderToStaticMarkup(<ConversationWorkspace taskKind="organize" messages={[{ id: "answer", author: "assistant", text: "기준을 정해주세요" }]}
        focusMessageId={focusMessageId} draft="" onDraftChange={() => {}} onSend={() => {}} canSend={false} panel={null} intro={null} scope={<p>설정</p>} panelOpen={false} onPanelChange={() => {}} />);
      expect(html).toContain('data-task-kind="organize"');
      expect(html).toContain('rows="2"');
      expect(html).toContain("자료·대화 설정</summary>");
    }
  });
});
