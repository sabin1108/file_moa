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
  await page.focus(`loc=role:button[name="${label}"]`);
  await page.keyboard.press("Enter");
}
assert.equal(await page.evaluate(() => document.querySelector('[data-action="sample-apply"]').disabled), true);
await page.focus('loc=role:button[name="보류 문서의 담당 확인"]');
await page.keyboard.press("Enter");
await page.waitForFunction(() => !document.querySelector('[data-action="sample-apply"]').disabled);
const review = await page.evaluate(() => {
  const root = document.querySelector('[aria-labelledby="sample-review-title"]');
  const title = [...root.querySelectorAll('h3')].find(node => node.textContent === '예상 결과');
  const scrolls = [...root.querySelectorAll('*')].filter(node => ['auto', 'scroll'].includes(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight + 1);
  return { inset: title.getBoundingClientRect().left - root.getBoundingClientRect().left, nestedScrolls: scrolls.length };
});
assert.ok(review.inset >= 16, 'Review content needs inner spacing');
assert.equal(review.nestedScrolls, 0, 'Inline comparison uses the conversation scroll');
await page.focus('loc=css:[data-action="sample-apply"]');
await page.keyboard.press("Enter");
await page.waitForSelector('loc=role:button[name="이번 정리 되돌리기"]');
assert.equal(await page.evaluate(() => window.guidedRequestCount), 0);
assert.equal(await page.evaluate(() => document.querySelectorAll("textarea").length), 0);
await page.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `
  window.guidedRestoreAnimations = 0;
  window.guidedRestoreSmoothScrolls = 0;
  const animate = Element.prototype.animate, scroll = Element.prototype.scrollTo;
  Element.prototype.animate = function (...args) {
    if (this.hasAttribute('data-message-author') || this.hasAttribute('data-workflow-transition')) window.guidedRestoreAnimations++;
    return animate.apply(this, args);
  };
  Element.prototype.scrollTo = function (...args) {
    if (this.getAttribute('aria-label') === '대화 내용' && args[0]?.behavior === 'smooth') window.guidedRestoreSmoothScrolls++;
    return scroll.apply(this, args);
  };
` });
await page.reload();
await page.waitForSelector('loc=role:button[name="이번 정리 되돌리기"]');
assert.equal(await page.evaluate(() => window.guidedRestoreAnimations), 0, "Restoring saved replies must not replay transitions");
assert.equal(await page.evaluate(() => window.guidedRestoreSmoothScrolls), 0, "Restoring saved replies scrolls immediately");
await page.focus('loc=role:button[name="이번 정리 되돌리기"]');
await page.keyboard.press("Enter");
await page.waitForSelector('loc=role:button[name="대표 문서 16개로 체험"]');
console.log({ space: task.spaceId, selectionOnly: true, blockedUnresolved: true, appliedAndUndone: true, fetchCalls: 0, review });
await task.finish({ keep: [] });
