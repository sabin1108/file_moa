// Run in the existing authorized task space, with a demo tab at its task selection screen.
import assert from "node:assert/strict";
const task = await taskSpace("Moa guided demo verification");
const page = (await task.pages())[0];
await page.goto("http://127.0.0.1:3036/demo");
if (await page.evaluate(() => !!document.querySelector('dialog[aria-labelledby="workspace-tour-title"][open]'))) {
  await page.focus('loc=role:button[name="건너뛰기"]'); await page.keyboard.press("Enter");
}
await page.focus('loc=role:button[name="작업 선택"]'); await page.keyboard.press("Enter");
await page.focus('loc=role:button[name="자료 정리 정리할 파일과 변경 계획을 검토해요"]'); await page.keyboard.press("Enter");
await page.evaluate(() => {
  window.demoPosts = 0; const original = window.fetch;
  window.fetch = function (...args) { if ((args[1]?.method ?? "GET").toUpperCase() === "POST") window.demoPosts++; return original.apply(this, args); };
});
for (const text of ["전체", "담당 업무와 읽기 우선순위로 나눠줘", "자료 확인 실행"]) {
  await page.waitForFunction(value => [...document.querySelectorAll('form[data-tour="composer"] button')].some(b => b.textContent === value), text);
  const before = await page.evaluate(() => document.querySelectorAll('[data-message-author]').length);
  await page.focus('loc=css:form[data-tour="composer"] [aria-label="예시 답변 선택"] button >> nth=0'); await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => document.querySelectorAll('[data-message-author]').length), before);
  await page.focus('loc=role:button[name="보내기"]'); await page.keyboard.press("Enter");
}
await page.waitForSelector('loc=role:button[name*="자료 선택 ·"]'); await page.focus('loc=role:button[name*="자료 선택 ·"]'); await page.keyboard.press("Enter");
await page.waitForSelector('loc=css:dialog[data-selection-workspace][open]');
assert.equal(await page.evaluate(() => document.querySelectorAll('[data-selection-workspace] input[type="checkbox"]').length), 16);
await page.focus('loc=role:button[name="PRD.md 미리보기"]'); await page.keyboard.press("Enter");
assert.ok(await page.evaluate(() => document.querySelector('[data-selection-workspace] pre').textContent.length > 0));
for (const width of [390, 768, 1440]) {
  await page.cdp("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.ok(await page.evaluate(() => document.querySelector('[data-selection-workspace]').getBoundingClientRect().height >= innerHeight - 100));
}
await page.focus('loc=role:button[name="선택창 닫기"]'); await page.keyboard.press("Enter");
await page.focus('loc=role:button[name="준비된 분류 계획 보기"]'); await page.keyboard.press("Enter");
await page.waitForSelector('loc=css:button[data-action="sample-apply"]');
assert.equal(await page.evaluate(() => [...document.querySelectorAll('[data-file-change-comparison] ul[aria-label]')].filter(tree => tree.getAttribute('aria-label').includes('폴더 구조')).every(tree => tree.textContent.includes('setup-report.md'))), true);
assert.equal(await page.evaluate(() => document.querySelector('button[data-action="sample-apply"]').disabled), false);
await page.focus('loc=css:button[data-action="sample-apply"]'); await page.keyboard.press("Enter");
await page.waitForSelector('loc=role:button[name="이번 정리 되돌리기"]');
assert.ok(await page.evaluate(() => document.body.innerText.includes("16개 예시 자료 정리 완료")));
assert.equal(await page.evaluate(() => window.demoPosts), 0);
await page.reload();
await page.waitForSelector('loc=role:button[name="이번 정리 되돌리기"]');
assert.equal(await page.evaluate(() => !!document.querySelector('[data-sample-preparation] input[name="folder"]')), false);
assert.equal(await page.evaluate(() => [...document.querySelectorAll('[data-sample-preparation] button')].some(button => button.textContent.trim() === "폴더 선택")), false);
await page.focus('loc=role:button[name="이번 정리 되돌리기"]'); await page.keyboard.press("Enter");
assert.equal(await page.evaluate(() => window.demoPosts ?? 0), 0);
console.log({ sharedWorkflow: true, pickerDocuments: 16, excerpt: true, appliedAndUndone: true, posts: 0 });
await task.finish({ keep: [] });
