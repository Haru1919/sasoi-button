/*
 * 状態から画面の部品を組み立てる。状態は変えず、操作は actions に渡す。
 */
(() => {
  const R = globalThis.InviteRules;
  const T = globalThis.InviteTexts;
  const { el, ticket } = globalThis.InviteDom;

  const DELAYS = [
    { value: 0, label: '今から' },
    { value: 30, label: '30分後' },
    { value: 60, label: '1時間後' },
  ];
  const LENGTHS = [30, 60, 90, 120];
  const STEP = 30;

  const num = (text, className = '') => el('span', { class: `num ${className}`.trim() }, text);

  /* ---- 本人のスマホ ---- */

  const sonTop = ({ state }) => {
    const left = R.ticketsLeft(state);
    const tickets = Array.from({ length: state.rules.perWeek }, (_, i) => ticket(i >= left));
    return [
      el('p', { class: 'phone-status' }, el('span', {}, `${state.day}曜日`), num(R.clock(state.now))),
      el('div', { class: 'stock' },
        el('p', { class: 'stock-count' }, '今週はあと', num(String(left), 'stock-num'), '回'),
        el('div', { class: 'stock-tickets' }, tickets),
        el('p', { class: 'small' }, '1日1回まで。毎週月曜に元の回数へ戻ります。')),
    ];
  };

  const radio = ({ name, value, label, isChecked, mark, onPick }) =>
    el('label', { class: 'chip' },
      el('input', {
        type: 'radio', name, value, checked: isChecked, 'data-key': `${name}-${value}`,
        onchange: () => onPick(value),
      }),
      el('span', { class: 'chip-face' }, label, mark && el('span', { class: 'chip-mark' }, mark)));

  const choices = ({ state, choice }, actions) => [
    el('fieldset', { class: 'chips chips-3' },
      el('legend', {}, 'いつから'),
      DELAYS.map(({ value, label }) => radio({
        name: 'delay', value, label, isChecked: choice.delay === value,
        onPick: (delay) => actions.choose({ delay }),
      }))),
    el('fieldset', { class: 'chips chips-2' },
      el('legend', {}, 'どのくらい'),
      LENGTHS.map((value) => radio({
        name: 'minutes', value, label: R.span(value), isChecked: choice.minutes === value,
        mark: value > state.rules.minutes && '聞く',
        onPick: (minutes) => actions.choose({ minutes }),
      }))),
  ];

  const okPreview = (d, state) => [
    el('p', { class: 'preview' }, num(T.range(d))),
    d.isShortened && el('p', { class: 'small' }, `約束が${R.clock(state.rules.latest)}までなので、${R.span(d.minutes)}になります。`),
  ];

  const askPreview = (d, { state, choice }) => {
    const start = state.now + choice.delay;
    const end = start + choice.minutes;
    const why = T.reasonLines({ reasons: d.reasons, isPastLatest: end > state.rules.latest }, state.rules);
    return [
      el('p', { class: 'preview' }, num(T.range({ start, end }))),
      el('div', { class: 'why' },
        el('p', {}, '約束の外なので、お父さんに聞きます。'),
        el('ul', {}, why.map((line) => el('li', {}, line))),
        el('p', {}, `聞けるのは1日1回。${R.REPLY_LIMIT}分返事がなければ、今日はなしです。`)),
    ];
  };

  const closedPreview = (state) => {
    const canStillUse = R.decide(state, { delay: 0, minutes: STEP }).type === 'ok';
    return el('p', { class: 'small' }, canStillUse
      ? '今日のお願いはもう使いました。約束の中の長さなら、まだ使えます。'
      : '今日のお願いはもう使いました。また明日。');
  };

  const pushButton = (d, { choice }, actions) => {
    if (d.type === 'closed') {
      return el('button', { type: 'button', class: 'push', disabled: true }, '今日はもう聞けません');
    }
    const isOk = d.type === 'ok';
    const from = choice.delay ? `${R.clock(d.start)}から` : '';
    return el('button', {
      type: 'button', 'data-key': 'push', class: isOk ? 'push' : 'push push-ask',
      onclick: isOk ? actions.use : actions.ask,
    }, isOk ? `${from}${R.span(d.minutes)}使う` : 'お父さんに聞く');
  };

  const form = (model, actions) => {
    const d = R.decide(model.state, model.choice);
    return el('div', { class: 'form' },
      el('h3', {}, '急な誘いに使う'),
      el('p', { class: 'small' }, 'ふだんの時間とは別に使えます。'),
      choices(model, actions),
      d.type === 'ok' && okPreview(d, model.state),
      d.type === 'ask' && askPreview(d, model),
      d.type === 'closed' && closedPreview(model.state),
      pushButton(d, model, actions));
  };

  const activeNotes = (state) => {
    if (state.active.via === 'ticket') {
      return [`今週はあと${R.ticketsLeft(state)}回`, 'お父さんには、お知らせだけ送りました'];
    }
    return [
      'お父さんからOKが出ました',
      state.request?.needsFamilyLink && 'お父さんがファミリーリンクで時間を足したら使えます',
    ].filter(Boolean);
  };

  const activeCard = ({ state }, actions) => {
    const { start, end } = state.active;
    const isLater = start > state.now;
    return el('div', { class: 'result result-ok' },
      el('h3', { tabindex: '-1', 'data-key': 'result' }, 'OK'),
      el('p', { class: 'result-until' }, num(R.clock(end)), 'まで'),
      el('p', { class: 'result-rest' }, isLater ? `${R.clock(start)}から使えます` : `のこり${R.span(end - state.now)}`),
      el('ul', {}, activeNotes(state).map((line) => el('li', {}, line))),
      R.canUndo(state) && el('button', { type: 'button', class: 'plain', 'data-key': 'undo', onclick: actions.undo },
        `押しまちがえたので取り消す（${R.UNDO_LIMIT}分以内）`));
  };

  const REQUEST_CARDS = {
    waiting: (s) => ['お父さんの返事を待っています', `${R.clock(s.request.at + R.REPLY_LIMIT)}までに返事がなければ、今日はなしです。`],
    no: () => ['今日はなしになりました', 'お父さんから返事が来ました。'],
    expired: () => ['今日はなしになりました', `${R.REPLY_LIMIT}分たっても返事がなかったので、ここまでです。`],
  };

  const requestCard = (state) => {
    const make = REQUEST_CARDS[state.request?.status];
    if (!make) return null;
    const [title, line] = make(state);
    return el('div', { class: 'result' },
      el('h3', { tabindex: '-1', 'data-key': 'result' }, title),
      el('p', {}, line));
  };

  const sonMain = (model, actions) => {
    if (model.state.active) return [activeCard(model, actions)];
    return [
      requestCard(model.state),
      model.state.usedToday > 0 && el('p', { class: 'done' }, '今日の急な誘いの時間は終わりました。'),
      form(model, actions),
    ].filter(Boolean);
  };

  const sonLog = ({ state }) => [
    el('h3', {}, '今週の使い方'),
    state.log.length
      ? el('ul', { class: 'log' }, state.log.map((item) => el('li', {},
        el('span', {}, `${item.day}曜日`), num(T.range(item)), el('span', {}, item.via === 'request' ? '聞いてOK' : R.span(item.minutes)))))
      : el('p', { class: 'small' }, 'まだ使っていません。'),
  ];

  /* ---- お父さんのLINE ---- */

  const replyArea = (state, actions) => {
    if (state.request?.status !== 'waiting') {
      return el('p', { class: 'reply-result' }, T.requestResult(state.request?.status));
    }
    return el('div', { class: 'reply' },
      el('button', { type: 'button', 'data-key': 'reply-ok', onclick: () => actions.answer('ok') }, 'OK'),
      el('button', { type: 'button', 'data-key': 'reply-no', onclick: () => actions.answer('no') }, '今日はなし'));
  };

  const fatherList = ({ state, freshId }, actions) => {
    if (!state.messages.length) return [el('li', { class: 'talk-empty' }, 'まだお知らせはありません')];
    return state.messages.map((message) => {
      const { title, lines } = T.fatherMessage(message, state.rules);
      return el('li', { class: message.id === freshId ? 'talk-item is-fresh' : 'talk-item' },
        el('div', { class: message.kind === 'ask' ? 'bubble bubble-ask' : 'bubble' },
          el('h3', {}, title),
          lines.map((line) => el('p', {}, line)),
          message.kind === 'ask' && replyArea(state, actions)),
        el('time', { class: 'num' }, R.clock(message.at)));
    });
  };

  /* ---- 3人で決める条件 ---- */

  const RULE_ROWS = [
    { name: 'minutes', label: '1回の長さ', step: STEP, show: R.span },
    { name: 'perWeek', label: '週の回数', step: 1, show: (v) => `${v}回` },
    { name: 'latest', label: '終わりの時刻', step: STEP, show: R.clock },
  ];

  const ruleRow = (rules, actions) => ({ name, label, step, show }) => {
    const value = rules[name];
    const { min, max } = R.RULE_RANGE[name];
    const button = (text, next, hint) => el('button', {
      type: 'button', 'data-key': `${name}${text}`, 'aria-label': `${label}を${hint}`,
      'aria-disabled': next < min || next > max ? 'true' : undefined,
      onclick: () => actions.setRule(name, next),
    }, text);
    return el('div', { class: 'rule' },
      el('span', { class: 'rule-label' }, label),
      button('−', value - step, '減らす'),
      num(show(value), 'rule-value'),
      button('＋', value + step, '増やす'));
  };

  const rulesList = ({ state }, actions) => [
    RULE_ROWS.map(ruleRow(state.rules, actions)),
    el('p', { class: 'rule-total' }, '使えるのは1日1回まで。ふだんより増えるのは、多くても', el('strong', {}, `週に${R.span(R.weeklyMax(state.rules))}`), 'です。'),
  ].flat();

  globalThis.InviteViews = { sonTop, sonMain, sonLog, fatherList, rulesList };
})();
