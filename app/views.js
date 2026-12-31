/*
 * 状態から画面の部品を組み立てる。状態は変えず、操作は actions に渡す。
 */
(() => {
  const R = globalThis.InviteRules;
  const T = globalThis.InviteTexts;
  const { el, ticket } = globalThis.InviteDom;
  const LENGTHS = [30, 60, 90, 120];
  const num = (text, className = '') => el('span', { class: `num ${className}`.trim() }, text);

  /* ---- 本人のスマホ ---- */
  const sonTop = ({ state }) => {
    const { rules } = state;
    const left = R.ticketsLeft(state);
    const tickets = Array.from({ length: rules.perWeek }, (_, i) => ticket(i >= left));
    return [
      el('p', { class: 'phone-status' }, el('span', {}, `${state.day}曜日`), num(R.clock(state.now))),
      el('div', { class: 'stock' },
        el('p', { class: 'stock-count' }, '今週の延長はあと', num(String(left), 'stock-num'), '回'),
        el('div', { class: 'stock-tickets' }, tickets),
        el('p', { class: 'small' }, `ふだん${R.span(rules.base)}＋延長${R.span(R.weeklyExtra(rules))}で、週${R.span(R.weeklyTotal(rules))}まで。`)),
    ];
  };

  const radio = ({ name, value, label, isChecked, mark, onPick }) =>
    el('label', { class: 'chip' },
      el('input', { type: 'radio', name, value, checked: isChecked, 'data-key': `${name}-${value}`, onchange: () => onPick(value) }),
      el('span', { class: 'chip-face' }, el('span', { class: 'chip-text' }, label), mark && el('span', { class: 'chip-mark' }, mark)));

  const lengths = ({ state, minutes }, actions) => el('fieldset', { class: 'chips chips-2' },
    el('legend', {}, 'のばす時間'),
    LENGTHS.map((value) => radio({
      name: 'minutes', value, label: R.span(value), isChecked: minutes === value,
      mark: R.decide(state, value).type === 'special' && '理由', onPick: actions.pick,
    })));

  const reasonField = ({ reason, hasError }, actions) => el('div', { class: 'reason' },
    el('label', { for: 'reason' }, `理由（${R.NOTE_LIMIT}文字まで。お父さんに届きます）`),
    el('textarea', {
      id: 'reason', rows: 3, maxlength: R.NOTE_LIMIT, 'data-key': 'reason', placeholder: '例：友達と大会に出るから',
      'aria-invalid': hasError ? 'true' : undefined, 'aria-describedby': hasError ? 'reason-error' : undefined,
      oninput: (event) => actions.write(event.target.value),
    }, reason),
    hasError && el('p', { class: 'error', id: 'reason-error' }, '理由を書くと送れます。'));

  const specialNote = (d, model, actions) => [
    el('div', { class: 'why' },
      el('p', {}, '約束をこえるので、理由を書いてお願いします。'),
      el('ul', {}, T.reasonLines(d, model.state.rules).map((line) => el('li', {}, line)))),
    reasonField(model, actions),
  ];

  const form = (model, actions) => {
    const { state, minutes } = model;
    const d = R.decide(state, minutes);
    const isSpecial = d.type === 'special';
    return el('div', { class: 'form' },
      el('h3', { tabindex: '-1', 'data-key': 'form' }, isSpecial ? '特別なお願い' : '時間をのばしたいとき'),
      lengths(model, actions),
      el('p', { class: 'preview' }, num(`＋${R.span(minutes)}`)),
      isSpecial && specialNote(d, model, actions),
      el('button', { type: 'button', 'data-key': 'push', class: isSpecial ? 'push push-ask' : 'push', onclick: actions.ask },
        isSpecial ? '理由を書いてお願いする' : 'お父さんに申請する'),
      el('p', { class: 'small' }, `${isSpecial ? 'お願い' : '申請'}は1日1回です。送ったあとの取り消しや送り直しはできません。${state.rules.wait}分たっても返事がなければ、今日は延長なしです。`));
  };

  const REQUEST_CARDS = {
    waiting: (s) => ['お父さんの返事を待っています', 'もう届いています。送り直しや電話はいりません。', `${R.clock(R.deadline(s))}までに返事がなければ、今日は延長なしです。`],
    ok: () => ['OK', 'お父さんが、ファミリーリンクで時間を足しました。'],
    no: () => ['今日は延長なしになりました', 'お父さんから「今日はなし」と返事が来ました。今週の回数は減っていません。'],
    expired: (s) => ['今日は延長なしになりました', `${s.rules.wait}分たっても返事がなかったので、今日はここまでです。今週の回数は減っていません。`],
  };

  const requestCard = (state) => {
    const { status, minutes } = R.latest(state);
    const [title, ...lines] = REQUEST_CARDS[status](state);
    const isOk = status === 'ok';
    return el('div', { class: isOk ? 'result result-ok' : 'result' },
      el('h3', { tabindex: '-1', 'data-key': 'result' }, title),
      isOk && el('p', { class: 'result-until' }, num(`＋${R.span(minutes)}`)),
      lines.map((line) => el('p', {}, line)));
  };

  const locked = (type) => el('div', { class: 'form' },
    el('button', { type: 'button', class: 'push', disabled: true }, type === 'waiting' ? '今日はもう送りました' : '今日はもう送れません'),
    el('p', { class: 'small' }, type === 'waiting'
      ? 'お父さんの返事が来るまで、次の申請はできません。'
      : 'また明日、申請できます。'));

  const sonMain = (model, actions) => {
    const { state, minutes, isMoreOpen } = model;
    if (!R.latest(state)) return [form(model, actions)];
    const { type } = R.decide(state, minutes);
    if (type !== 'special') return [requestCard(state), locked(type)];
    return [requestCard(state), isMoreOpen
      ? form(model, actions)
      : el('button', { type: 'button', class: 'plain', 'data-key': 'more', onclick: actions.openMore }, 'さらに必要なとき（理由を書いてお願い）')];
  };

  const sonLog = ({ state }) => [
    el('h3', {}, '今週の延長'),
    state.log.length
      ? el('ul', { class: 'log' }, state.log.map((item) => el('li', {},
        el('span', {}, `${item.day}曜日`), num(`＋${R.span(item.minutes)}`),
        el('span', {}, item.kind === 'special' ? '特別なお願い' : '申請してOK'))))
      : el('p', { class: 'small' }, 'まだ延長していません。'),
  ];

  /* ---- お父さんのLINE ---- */
  const replyArea = (status, actions) => (status !== 'waiting'
    ? el('p', { class: 'reply-result' }, T.requestResult(status))
    : el('div', { class: 'reply' },
      el('button', { type: 'button', 'data-key': 'reply-ok', onclick: () => actions.answer('ok') }, '足したのでOK'),
      el('button', { type: 'button', 'data-key': 'reply-no', onclick: () => actions.answer('no') }, '今日はなし')));

  const fatherList = ({ state, freshId }, actions) => {
    if (!state.requests.length) return [el('li', { class: 'talk-empty' }, 'まだ申請はありません')];
    return state.requests.map((request) => {
      const { title, lines } = T.fatherMessage(request, state.rules);
      return el('li', { class: request.id === freshId ? 'talk-item is-fresh' : 'talk-item' },
        el('div', { class: 'bubble bubble-ask' },
          el('h3', {}, title), lines.map((line) => el('p', {}, line)), replyArea(request.status, actions)),
        el('time', { class: 'num' }, R.clock(request.at)));
    });
  };

  /* ---- 3人で決める条件 ---- */
  const RULE_ROWS = [
    { name: 'base', label: 'ふだんの時間', unit: '（週）', step: 60, show: R.span },
    { name: 'minutes', label: '延長の長さ', unit: '（1回）', step: 30, show: R.span },
    { name: 'perWeek', label: '延長の回数', unit: '（週）', step: 1, show: (v) => `${v}回` },
    { name: 'wait', label: '返事を待つ時間', unit: '', step: 15, show: R.span },
  ];

  const ruleRow = (rules, actions) => ({ name, label, unit, step, show }) => {
    const value = rules[name];
    const { min, max } = R.RULE_RANGE[name];
    const fullLabel = `${label}${unit}`;
    const button = (text, next, hint) => el('button', {
      type: 'button', 'data-key': `${name}${text}`, 'aria-label': `${fullLabel}を${hint}`,
      'aria-disabled': next < min || next > max ? 'true' : undefined,
      onclick: () => actions.setRule(name, next),
    }, text);
    return el('div', { class: 'rule' },
      el('span', { class: 'rule-label' }, label, unit && el('span', { class: 'rule-unit' }, unit)),
      button('−', value - step, '減らす'), num(show(value), 'rule-value'), button('＋', value + step, '増やす'));
  };

  const rulesList = ({ state }, actions) => [
    ...RULE_ROWS.map(ruleRow(state.rules, actions)),
    el('p', { class: 'rule-total' }, '申請は1日1回まで。使えるのは、多くても',
      el('strong', {}, `1週間で${R.span(R.weeklyTotal(state.rules))}`), 'です（特別なお願いを除く）。'),
  ];

  globalThis.InviteViews = { sonTop, sonMain, sonLog, fatherList, rulesList, RULE_ROWS };
})();
