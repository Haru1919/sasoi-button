const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../app/rules.js');
const T = require('../app/texts.js');

const state = (over = {}) => ({ ...R.initialState(), ...over });
const lastText = (s) => T.fatherMessage(s.messages.at(-1), s.rules).lines.join('\n');

test('条件の中のお知らせには、返事がいらないことと残り回数が入る', () => {
  const s = R.useTicket(state(), { delay: 0, minutes: 60 });
  assert.match(lastText(s), /18:30〜19:30/);
  assert.match(lastText(s), /返事はいりません/);
  assert.match(lastText(s), /あと2回/);
});

test('週の回数だけを超えたお願いでは、ファミリーリンクの操作を頼まない', () => {
  const s = R.ask(state({ used: 3 }), { delay: 0, minutes: 60 });
  assert.match(lastText(s), /今週の3回を使い切った/);
  assert.doesNotMatch(lastText(s), /ファミリーリンク/);
});

test('約束より長いお願いでは、OKのときのファミリーリンクの操作も伝える', () => {
  const s = R.ask(state(), { delay: 0, minutes: 90 });
  assert.match(lastText(s), /約束の1時間より長い/);
  assert.match(lastText(s), /ファミリーリンクで時間を足してください/);
});

test('終わりの時刻をまたぐお願いでは、その理由も出る', () => {
  const s = R.ask(state({ used: 3, now: 20 * 60 + 45 }), { delay: 0, minutes: 60 });
  assert.match(lastText(s), /終わりが約束の21:00を過ぎる/);
});

test('お願いを取り下げて使ったときは、お願いへの返事もいらないと伝える', () => {
  const asked = R.ask(state(), { delay: 0, minutes: 90 });
  const s = R.useTicket(asked, { delay: 0, minutes: 60 });
  assert.match(lastText(s), /さきほどのお願いは取り下げました/);
});

test('取り消しのお知らせには、戻った回数が入る', () => {
  const s = R.undo(R.useTicket(state(), { delay: 0, minutes: 60 }));
  assert.match(lastText(s), /取り消しました/);
  assert.match(lastText(s), /あと3回/);
});

test('お願いの結果は、返事ごとに違う言葉になる', () => {
  const words = ['waiting', 'ok', 'no', 'expired', 'withdrawn'].map(T.requestResult);
  assert.equal(new Set(words).size, 5);
});
