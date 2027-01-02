const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../app/rules.js');

const at = (h, m = 0) => h * 60 + m;
const RULES = { base: 45 * 60, minutes: 60, perWeek: 5, wait: 30 };
const base = (over = {}) => ({ ...R.initialState(), now: at(18, 30), rules: RULES, ...over });
const HOUR = { minutes: 60, note: '' };
const TWO_HOURS = { minutes: 120, note: '友達と大会に出るため' };

test('はじめの条件は、本番と同じ1日6時間・30分・週5回・1時間待ち', () => {
  const { rules } = R.initialState();
  assert.deepEqual({ ...rules }, { base: 7 * 6 * 60, minutes: 30, perWeek: 5, wait: 60 });
  assert.equal(R.span(R.weeklyTotal(rules)), '44時間30分');
});

test('約束の中なら、理由なしで申請できる', () => {
  assert.equal(R.decide(base(), 60).type, 'normal');
  assert.equal(R.decide(base(), 30).type, 'normal');
});

test('ふだんの45時間と延長の5時間で、1週間は50時間になる', () => {
  const { rules } = base();
  assert.equal(R.weeklyExtra(rules), 5 * 60);
  assert.equal(R.weeklyTotal(rules), 50 * 60);
});

test('申請しただけでは延びず、週の回数も減らない。元の状態は変えない', () => {
  const before = base();
  const after = R.ask(before, HOUR);
  assert.equal(R.latest(after).status, 'waiting');
  assert.equal(R.latest(after).kind, 'normal');
  assert.equal(R.ticketsLeft(after), 5);
  assert.equal(after.log.length, 0);
  assert.equal(before.requests.length, 0);
});

test('返事を待っている間は、何度押しても次の申請は送られない', () => {
  const asked = R.ask(base(), HOUR);
  assert.equal(R.decide(asked, 60).type, 'waiting');
  assert.equal(R.ask(asked, HOUR), asked);
  assert.equal(R.ask(asked, TWO_HOURS), asked);
});

test('お父さんがOKすると延びて、週の回数が1つ減る', () => {
  const s = R.answer(R.ask(base(), HOUR), 'ok');
  assert.equal(R.latest(s).status, 'ok');
  assert.equal(R.ticketsLeft(s), 4);
  assert.deepEqual(s.log.at(-1), { day: '金', minutes: 60, kind: 'normal' });
});

test('「今日はなし」のあとは、理由をつけても同じ日には送れない。回数は減らない', () => {
  const s = R.answer(R.ask(base(), HOUR), 'no');
  assert.equal(R.latest(s).status, 'no');
  assert.equal(R.ticketsLeft(s), 5);
  assert.equal(R.decide(s, 60).type, 'closed');
  assert.equal(R.ask(s, HOUR), s);
  assert.equal(R.ask(s, TWO_HOURS), s);
});

test('30分返事がなければ今日はなしになり、あとから答えても変わらない', () => {
  const asked = R.ask(base(), HOUR);
  assert.equal(R.latest(R.advance(asked, 29)).status, 'waiting');
  const s = R.advance(asked, 30);
  assert.equal(R.latest(s).status, 'expired');
  assert.equal(R.decide(s, 60).type, 'closed');
  assert.equal(R.answer(s, 'ok'), s);
});

test('1時間より長いときと、週の回数を使い切ったときは、理由のいるお願いになる', () => {
  assert.deepEqual(R.decide(base(), 90), { type: 'special', reasons: ['length'] });
  assert.deepEqual(R.decide(base({ used: 5 }), 60), { type: 'special', reasons: ['count'] });
});

test('OKで延びた日にさらに必要なときは、理由のいるお願いになる', () => {
  const s = R.answer(R.ask(base(), HOUR), 'ok');
  assert.deepEqual(R.decide(s, 60), { type: 'special', reasons: ['day'] });
});

test('理由が空のままでは、特別なお願いは送れない', () => {
  const s = base({ used: 5 });
  assert.equal(R.ask(s, { minutes: 60, note: '' }), s);
  assert.equal(R.ask(s, { minutes: 60, note: ' 　\n' }), s);
  assert.equal(R.ask(s, { minutes: 60 }), s);
});

test('理由は前後の空白を除き、100文字までにして届ける', () => {
  const send = (note) => R.latest(R.ask(base({ used: 5 }), { minutes: 60, note })).note;
  assert.equal(send('  大会があるため \n'), '大会があるため');
  assert.equal([...send('あ'.repeat(150))].length, 100);
});

test('約束の中の申請には、理由を付けない', () => {
  assert.equal(R.latest(R.ask(base(), { minutes: 60, note: '書きかけ' })).note, '');
});

test('特別なお願いも1日1回まで。OKでも週の回数は減らない', () => {
  const s = R.answer(R.ask(base({ used: 5 }), TWO_HOURS), 'ok');
  assert.equal(s.used, 5);
  assert.deepEqual(s.log.at(-1), { day: '金', minutes: 120, kind: 'special' });
  assert.equal(R.decide(s, 60).type, 'closed');
  assert.equal(R.ask(s, TWO_HOURS), s);
});

test('1日に送れるのは、多くても申請1回と特別なお願い1回', () => {
  const first = R.answer(R.ask(base(), HOUR), 'ok');
  const second = R.answer(R.ask(first, TWO_HOURS), 'ok');
  assert.equal(second.requests.length, 2);
  assert.equal(R.ask(second, HOUR), second);
  assert.equal(R.ask(second, TWO_HOURS), second);
});

test('2通目を送っても、1通目の返事は変わらない', () => {
  const s = R.ask(R.answer(R.ask(base(), HOUR), 'ok'), TWO_HOURS);
  assert.deepEqual(s.requests.map((r) => r.status), ['ok', 'waiting']);
});

test('申請がないときに返事をしても、何も変わらない', () => {
  const s = base();
  assert.equal(R.answer(s, 'ok'), s);
  assert.equal(R.latest(s), null);
});

test('知らない返事は受け付けない', () => {
  const asked = R.ask(base(), HOUR);
  assert.equal(R.answer(asked, 'maybe'), asked);
});

test('約束を変えると判定も変わる。範囲外の数字は受け付けない', () => {
  const s = R.setRule(base({ used: 5 }), 'perWeek', 6);
  assert.equal(R.decide(s, 60).type, 'normal');
  assert.equal(R.weeklyTotal(s.rules), 51 * 60);
  assert.equal(R.setRule(s, 'perWeek', 99), s);
  assert.equal(R.setRule(s, 'perWeek', NaN), s);
  assert.equal(R.setRule(s, 'unknown', 1), s);
});

test('返事を待つ時間を変えると、締め切りも変わる', () => {
  const asked = R.ask(R.setRule(base(), 'wait', 60), HOUR);
  assert.equal(R.deadline(asked), at(19, 30));
  assert.equal(R.latest(R.advance(asked, 45)).status, 'waiting');
  assert.equal(R.latest(R.advance(asked, 60)).status, 'expired');
});

test('時刻と長さの書き方', () => {
  assert.equal(R.clock(at(9, 5)), '9:05');
  assert.equal(R.clock(at(24, 15)), '0:15');
  assert.equal(R.span(60), '1時間');
  assert.equal(R.span(90), '1時間30分');
  assert.equal(R.span(30), '30分');
  assert.equal(R.span(45 * 60), '45時間');
});
