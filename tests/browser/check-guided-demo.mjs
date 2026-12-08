// Run with: ego-browser nodejs -e "await import('file:///E:/project/ai_folder_project/tests/browser/check-guided-demo.mjs')"
// Use an already-authorized /demo tab in the task space printed by the previous round.
import assert from "node:assert/strict";
const task = await taskSpace("Moa guided demo verification");
const page = (await task.pages())[0];
await page.goto("http://127.0.0.1:3036/demo");
await page.waitForSelector('loc=role:button[name="문서를 담당 업무별로 정리할래요"]');
if (await page.evaluate(() => !!document.querySelector('dialog[aria-labelledby="workspace-tour-title"][open]'))) {
  await page.focus('loc=role:button[name="건너뛰기"]');
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => !document.querySelector('dialog[aria-labelledby="workspace-tour-title"][open]'));
}
assert.equal(await page.evaluate(() => {
  const composer = document.querySelector('form[data-tour="composer"]');
  const input = composer?.querySelector('textarea');
  return !!input?.readOnly && [...composer.querySelectorAll('button')].some(button => button.textContent.trim() === '문서를 담당 업무별로 정리할래요');
}), true, "The existing composer contains read-only input and example choices");
await page.evaluate(() => {
  window.guidedRequestCount = 0;
  const original = window.fetch;
  window.fetch = function (...args) { window.guidedRequestCount++; return original.apply(this, args); };
});
async function chooseAndSend(label) {
  const before = await page.evaluate(() => document.querySelectorAll('[data-message-author]').length);
  await page.waitForSelector(`loc=role:button[name="${label}"]`);
  await page.focus(`loc=role:button[name="${label}"]`);
  await page.keyboard.press("Enter");
  await page.waitForFunction(value => document.querySelector('form[data-tour="composer"] textarea')?.value === value, label);
  assert.equal(await page.evaluate(() => document.querySelectorAll('[data-message-author]').length), before,
    "Choosing an example fills the draft without sending it");
  assert.equal(await page.evaluate(() => document.querySelector('form[data-tour="composer"] button[type="submit"]')?.disabled), false);
  await page.focus('loc=role:button[name="보내기"]');
  await page.keyboard.press("Enter");
  await page.waitForFunction(count => document.querySelectorAll('[data-message-author]').length > count, before);
}
for (const label of ["문서를 담당 업무별로 정리할래요", "대표 문서 16개로 체험", "담당 업무와 읽기 우선순위로 분류", "준비된 분류 계획 보기"]) {
  await chooseAndSend(label);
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
assert.equal(await page.evaluate(() => document.querySelector('form[data-tour="composer"] textarea')?.readOnly), true);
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
await chooseAndSend("이번 정리 되돌리기");
await page.waitForSelector('loc=role:button[name="대표 문서 16개로 체험"]');
console.log({ space: task.spaceId, readOnlyComposer: true, examplesRequireSend: true, blockedUnresolved: true, appliedAndUndone: true, fetchCalls: 0, review });
await task.finish({ keep: [] });
