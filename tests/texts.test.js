const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../app/rules.js');
const T = require('../app/texts.js');

const state = (over = {}) => ({ ...R.initialState(), rules: { base: 45 * 60, minutes: 60, perWeek: 5, wait: 30 }, ...over });
const lastText = (s) => T.fatherMessage(R.latest(s), s.rules).lines.join('\n');

test('申請のLINEには、長さ・今週の何回目か・返事の締め切りが入る', () => {
  const s = R.ask(state({ used: 2 }), { minutes: 60, note: '' });
  assert.match(lastText(s), /1時間のばしたい/);
  assert.match(lastText(s), /今週3回目/);
  assert.match(lastText(s), /19:00までに返事がなければ/);
});

test('申請のLINEは、ファミリーリンクで足してからOKを押すように伝える', () => {
  const s = R.ask(state(), { minutes: 30, note: '' });
  assert.match(lastText(s), /先にファミリーリンクで30分を足して/);
});

test('特別なお願いのLINEには、本人が書いた理由と、超える約束が入る', () => {
  const s = R.ask(state({ used: 5 }), { minutes: 120, note: '友達と大会に出るため' });
  assert.match(lastText(s), /理由：友達と大会に出るため/);
  assert.match(lastText(s), /今週の5回を使い切った/);
  assert.match(lastText(s), /1回1時間より長い/);
  assert.equal(T.fatherMessage(R.latest(s), s.rules).title, '特別なお願い');
});

test('同じ日にさらにお願いするときは、今日の分を使ったことが入る', () => {
  const first = R.answer(R.ask(state(), { minutes: 60, note: '' }), 'ok');
  const s = R.ask(first, { minutes: 60, note: '大会が長引いているため' });
  assert.match(lastText(s), /今日の1回はもう使った/);
});

test('結果の言葉は、返事ごとに違う', () => {
  const words = ['waiting', 'ok', 'no', 'expired'].map(T.requestResult);
  assert.equal(new Set(words).size, 4);
  assert.equal(T.requestResult('unknown'), '');
});
