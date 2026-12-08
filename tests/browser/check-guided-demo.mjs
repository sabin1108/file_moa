// Run with: ego-browser nodejs -e "await import('file:///E:/project/ai_folder_project/tests/browser/check-guided-demo.mjs')"
// Use an already-authorized /demo tab in the task space printed by the previous round.
import assert from "node:assert/strict";
const task = await taskSpace("Moa guided demo verification");
const page = (await task.pages())[0];
await page.goto("http://127.0.0.1:3036/demo");
await page.waitForSelector('loc=role:button[name="문서를 담당 업무별로 정리할래요"]');
await page.evaluate(() => {
  window.guidedRequestCount = 0;
  const original = window.fetch;
  window.fetch = function (...args) { window.guidedRequestCount++; return original.apply(this, args); };
});
for (const label of ["문서를 담당 업무별로 정리할래요", "대표 문서 16개로 체험", "담당 업무와 읽기 우선순위로 분류", "준비된 분류 계획 보기"]) {
  await page.waitForSelector(`loc=role:button[name="${label}"]`);
  await page.click(`loc=role:button[name="${label}"]`);
}
assert.equal(await page.evaluate(() => document.querySelector('[data-action="sample-apply"]').disabled), true);
await page.click('loc=role:button[name="보류 문서의 담당 확인"]');
await page.click('loc=css:[data-action="sample-apply"]');
await page.waitForSelector('loc=role:button[name="이번 정리 되돌리기"]');
assert.equal(await page.evaluate(() => window.guidedRequestCount), 0);
assert.equal(await page.evaluate(() => document.querySelectorAll("textarea").length), 0);
await page.click('loc=role:button[name="이번 정리 되돌리기"]');
await page.waitForSelector('loc=role:button[name="대표 문서 16개로 체험"]');
console.log({ space: task.spaceId, selectionOnly: true, blockedUnresolved: true, appliedAndUndone: true, fetchCalls: 0 });
await task.finish({ keep: [] });
