/*
 * 画面とお父さんのLINEに出す言葉。状態から文を作るだけで、画面には触れない。
 */
(() => {
  const R = globalThis.InviteRules ?? require('./rules.js');
  const { clock, span } = R;

  const range = ({ start, end }) => `${clock(start)}〜${clock(end)}`;

  /** お父さんに聞くことになった理由。 */
  const reasonLines = ({ reasons, isPastLatest }, rules) => [
    reasons.includes('count') && `今週の${rules.perWeek}回を使い切った`,
    reasons.includes('day') && '今日は2回目',
    reasons.includes('length') && `約束の${span(rules.minutes)}より長い`,
    reasons.includes('time') && `始まりが約束の${clock(rules.latest)}を過ぎる`,
    isPastLatest && !reasons.includes('time') && `終わりが約束の${clock(rules.latest)}を過ぎる`,
  ].filter(Boolean);

  const noticeMessage = (m) => ({
    title: 'お知らせ',
    lines: [
      `急な誘いで、${range(m)}に使います。`,
      '約束の条件の中なので、返事はいりません。',
      m.didWithdraw && 'さきほどのお願いは取り下げました。',
      `今週はあと${m.left}回です。`,
    ].filter(Boolean),
  });

  const cancelMessage = (m) => ({
    title: '取り消し',
    lines: ['さきほどの1回は、押しまちがいなので取り消しました。', `今週はあと${m.left}回です。`],
  });

  const askMessage = (m, rules) => ({
    title: 'お願い',
    lines: [
      `${range(m)}に使いたいそうです。`,
      `聞いた理由：${reasonLines(m, rules).join('、')}`,
      m.needsFamilyLink && 'OKのときは、ファミリーリンクで時間を足してください。',
      `${clock(m.at + R.REPLY_LIMIT)}までに返事がなければ、今日はなしになります。`,
    ].filter(Boolean),
  });

  const BUILDERS = { notice: noticeMessage, cancel: cancelMessage, ask: askMessage };
  const fatherMessage = (message, rules) => BUILDERS[message.kind](message, rules);

  const RESULTS = Object.freeze({
    waiting: '返事を待っています',
    ok: 'OKと返事しました',
    no: '今日はなしと返事しました',
    expired: '返事がないまま時間が過ぎたので、今日はなしになりました',
    withdrawn: '取り下げになりました。返事はいりません',
  });
  const requestResult = (status) => RESULTS[status] ?? '';

  const api = { range, reasonLines, fatherMessage, requestResult };
  globalThis.InviteTexts = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
