/*
 * 画面とLINEに出す文章。数字は条件（rules）から組み立てるので、条件を変えると文も変わる。
 */
(() => {
  const R = globalThis.InviteRules ?? require('./rules.js');

  const REASON_TEXT = {
    count: (rules) => `今週の${rules.perWeek}回を使い切った`,
    day: () => '今日の1回はもう使った',
    length: (rules) => `1回${R.span(rules.minutes)}より長い`,
  };

  const RESULT_TEXT = {
    waiting: '返事を待っています',
    ok: 'OKと返事しました',
    no: '「今日はなし」と返事しました',
    expired: '時間内に返事がなく、今日は延長なしになりました',
  };

  const reasonLines = ({ reasons = [] }, rules) => reasons.map((name) => REASON_TEXT[name](rules));

  const headLines = (request, rules) => {
    const first = `${R.span(request.minutes)}のばしたいそうです。`;
    if (request.kind === 'normal') {
      return [first, `今週${request.nth}回目です（週${rules.perWeek}回まで）。`];
    }
    return [
      first,
      `理由：${request.note}`,
      `約束をこえるところ：${reasonLines(request, rules).join('、')}`,
    ];
  };

  /** お父さんのLINEに届く文。title は見出し、lines は1行ずつの本文。 */
  const fatherMessage = (request, rules) => ({
    title: request.kind === 'normal' ? '延長の申請' : '特別なお願い',
    lines: [
      ...headLines(request, rules),
      `OKのときは、先にファミリーリンクで${R.span(request.minutes)}を足してから、下の「足したのでOK」を押してください。`,
      `${R.clock(request.at + rules.wait)}までに返事がなければ、今日は延長なしになります。`,
    ],
  });

  const requestResult = (status) => RESULT_TEXT[status] ?? '';

  const api = { reasonLines, fatherMessage, requestResult };
  globalThis.InviteTexts = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
