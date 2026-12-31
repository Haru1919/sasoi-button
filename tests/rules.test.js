const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../app/rules.js');

const at = (h, m = 0) => h * 60 + m;
const base = (over = {}) => ({ ...R.initialState(), now: at(18, 30), ...over });

test('条件の中なら、その場でOKになり終わりの時刻が出る', () => {
  const d = R.decide(base(), { delay: 0, minutes: 60 });
  assert.equal(d.type, 'ok');
  assert.equal(d.start, at(18, 30));
  assert.equal(d.end, at(19, 30));
});

test('終わりの時刻をまたぐときは、その時刻までに短くしてOKにする', () => {
  const d = R.decide(base({ now: at(20, 30) }), { delay: 0, minutes: 60 });
  assert.equal(d.type, 'ok');
  assert.equal(d.end, at(21));
  assert.equal(d.minutes, 30);
  assert.equal(d.isShortened, true);
});

test('終わりの時刻ちょうどに終わるときは、短くした扱いにしない', () => {
  const d = R.decide(base({ now: at(20) }), { delay: 0, minutes: 60 });
  assert.equal(d.end, at(21));
  assert.equal(d.isShortened, false);
});

test('回数を使い切ったら、お父さんに聞く', () => {
  const d = R.decide(base({ used: 3 }), { delay: 0, minutes: 60 });
  assert.equal(d.type, 'ask');
  assert.deepEqual(d.reasons, ['count']);
});

test('1回の長さを超えるときと、終わりの時刻を過ぎたときは、お父さんに聞く', () => {
  assert.deepEqual(R.decide(base(), { delay: 0, minutes: 90 }).reasons, ['length']);
  assert.deepEqual(R.decide(base({ now: at(21) }), { delay: 0, minutes: 60 }).reasons, ['time']);
});

test('始まりを遅らせると、その時刻から数える', () => {
  const d = R.decide(base(), { delay: 60, minutes: 60 });
  assert.equal(d.start, at(19, 30));
  assert.equal(d.end, at(20, 30));
});

test('使うと回数が1つ減り、返事のいらないお知らせが1通届く。元の状態は変えない', () => {
  const before = base();
  const after = R.useTicket(before, { delay: 0, minutes: 60 });
  assert.equal(R.ticketsLeft(after), 2);
  assert.equal(after.messages.length, 1);
  assert.equal(after.messages[0].kind, 'notice');
  assert.equal(before.used, 0);
  assert.equal(before.messages.length, 0);
});

test('使っている間は重ねて使えない', () => {
  const after = R.useTicket(base(), { delay: 0, minutes: 60 });
  assert.equal(R.decide(after, { delay: 0, minutes: 60 }).type, 'busy');
  assert.equal(R.useTicket(after, { delay: 0, minutes: 60 }), after);
});

test('押し間違いは5分以内なら取り消せて、回数が戻る', () => {
  const used = R.useTicket(base(), { delay: 0, minutes: 60 });
  const undone = R.undo(used);
  assert.equal(R.ticketsLeft(undone), 3);
  assert.equal(undone.active, null);
  assert.equal(undone.messages.length, 2);
  const late = R.advance(used, 10);
  assert.equal(R.canUndo(late), false);
  assert.equal(R.undo(late), late);
});

test('終わりの時刻が来ると、使用中ではなくなる', () => {
  const s = R.advance(R.useTicket(base(), { delay: 0, minutes: 60 }), 60);
  assert.equal(s.active, null);
  assert.equal(s.log.length, 1);
});

test('条件を超えるお願いにOKが返ると使える。回数は減らない', () => {
  const asked = R.ask(base({ used: 3 }), { delay: 0, minutes: 60 });
  assert.equal(asked.request.status, 'waiting');
  const ok = R.answer(asked, 'ok');
  assert.equal(ok.request.status, 'ok');
  assert.equal(ok.used, 3);
  assert.equal(ok.active.end, at(19, 30));
});

test('返事が遅れたら、返事の時刻から同じ長さを数える', () => {
  const asked = R.advance(R.ask(base({ used: 3 }), { delay: 0, minutes: 60 }), 15);
  assert.equal(R.answer(asked, 'ok').active.end, at(19, 45));
});

test('「今日はなし」なら使えない', () => {
  const s = R.answer(R.ask(base({ used: 3 }), { delay: 0, minutes: 60 }), 'no');
  assert.equal(s.request.status, 'no');
  assert.equal(s.active, null);
});

test('30分返事がなければ、今日はなしになり、あとから答えても変わらない', () => {
  const s = R.advance(R.ask(base({ used: 3 }), { delay: 0, minutes: 60 }), 30);
  assert.equal(s.request.status, 'expired');
  assert.equal(R.answer(s, 'ok'), s);
});

test('お願いは1日1回まで', () => {
  const s = R.answer(R.ask(base({ used: 3 }), { delay: 0, minutes: 60 }), 'no');
  assert.equal(R.decide(s, { delay: 0, minutes: 60 }).type, 'closed');
  assert.equal(R.ask(s, { delay: 0, minutes: 60 }), s);
});

test('ファミリーリンクの操作が要るのは、1日の外枠を超えるお願いだけ', () => {
  const ask = (over, minutes = 60) => R.ask(base(over), { delay: 0, minutes }).messages[0];
  assert.equal(ask({ used: 3 }).needsFamilyLink, false);
  assert.equal(ask({}, 90).needsFamilyLink, true);
  assert.equal(ask({ now: at(20, 45), used: 3 }).needsFamilyLink, true);
  assert.equal(ask({ used: 1, usedToday: 1 }).needsFamilyLink, true);
});

test('同じ日の2回目は、お父さんに聞く', () => {
  const s = R.advance(R.useTicket(base(), { delay: 0, minutes: 60 }), 60);
  const d = R.decide(s, { delay: 0, minutes: 60 });
  assert.equal(d.type, 'ask');
  assert.deepEqual(d.reasons, ['day']);
});

test('返事を待つ間も条件の中ならすぐ使える。お願いは取り下げになる', () => {
  const asked = R.ask(base(), { delay: 0, minutes: 90 });
  const s = R.useTicket(asked, { delay: 0, minutes: 60 });
  assert.equal(s.active.end, at(19, 30));
  assert.equal(s.request.status, 'withdrawn');
  assert.equal(R.answer(s, 'ok'), s);
});

test('返事が遅れても、終わりの時刻は超えない', () => {
  const asked = R.advance(R.ask(base({ now: at(19, 50), used: 3 }), { delay: 0, minutes: 60 }), 20);
  assert.equal(R.answer(asked, 'ok').active.end, at(21));
});

test('条件の中のときは、お願いを送らない', () => {
  const s = base();
  assert.equal(R.ask(s, { delay: 0, minutes: 60 }), s);
});

test('条件を変えると、判定と週の最大時間も変わる。範囲外の数字は受け付けない', () => {
  const s = R.setRule(base({ used: 3 }), 'perWeek', 4);
  assert.equal(R.decide(s, { delay: 0, minutes: 60 }).type, 'ok');
  assert.equal(R.weeklyMax(s.rules), 240);
  assert.equal(R.setRule(s, 'perWeek', 99), s);
  assert.equal(R.setRule(s, 'perWeek', NaN), s);
});

test('時刻と長さの書き方', () => {
  assert.equal(R.clock(at(9, 5)), '9:05');
  assert.equal(R.clock(at(24, 15)), '0:15');
  assert.equal(R.span(60), '1時間');
  assert.equal(R.span(90), '1時間30分');
  assert.equal(R.span(30), '30分');
});
