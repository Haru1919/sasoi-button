/*
 * 試作品の動き。操作を受けて新しい状態を作り、画面を描き直す。
 */
{
  const R = globalThis.InviteRules;
  const V = globalThis.InviteViews;
  const LAST_MINUTE = 23 * 60 + 50;
  const PAST_DAYS = ['月', '火', '水', '木', '金', '土'];
  const $ = (id) => document.getElementById(id);

  const past = (rules, days) => ({
    ...R.initialState(), rules, used: days.length,
    log: days.map((day) => ({ day, minutes: rules.minutes, kind: 'normal' })),
  });
  const firstScene = (rules) => past(rules, ['火', '水'].slice(0, rules.perWeek - 1));

  const SCENES = {
    first: firstScene,
    sent: (rules) => R.advance(R.ask(firstScene(rules), { minutes: rules.minutes }), 10),
    empty: (rules) => ({ ...past(rules, PAST_DAYS.slice(0, rules.perWeek)), day: '日' }),
  };

  const openScene = (scene, rules, tab) => ({
    scene, tab, minutes: rules.minutes, reason: '', hasError: false, isMoreOpen: false,
    seen: 0, freshId: null, state: SCENES[scene](rules),
  });

  let model = openScene('first', { ...R.DEFAULT_RULES }, 'son');

  const drawBench = () => {
    const { state, scene, tab, seen } = model;
    $('bench-clock').textContent = R.clock(state.now);
    document.querySelectorAll('[data-scene]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.scene === scene)));
    document.querySelectorAll('[data-advance]').forEach((b) => {
      b.setAttribute('aria-disabled', String(state.now + Number(b.dataset.advance) > LAST_MINUTE));
    });
    document.querySelectorAll('[data-tab-to]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tabTo === tab)));
    document.body.dataset.tab = tab;
    const unread = state.requests.length - seen;
    $('unread').hidden = unread <= 0;
    $('unread').textContent = unread > 0 ? String(unread) : '';
    $('unread').setAttribute('aria-label', `未読${unread}件`);
  };

  const draw = (focusKey) => {
    const key = focusKey ?? document.activeElement?.dataset?.key;
    $('son-top').replaceChildren(...V.sonTop(model));
    $('son-main').replaceChildren(...V.sonMain(model, actions));
    $('son-log').replaceChildren(...V.sonLog(model));
    $('father-list').replaceChildren(...V.fatherList(model, actions));
    $('rules-list').replaceChildren(...V.rulesList(model, actions));
    drawBench();
    const target = key && document.querySelector(`[data-key="${CSS.escape(key)}"]`);
    if (target && target !== document.activeElement) target.focus({ preventScroll: !focusKey });
  };

  const say = (text) => { $('live').textContent = text; };

  const update = (patch, { focusKey, message } = {}) => {
    const next = { ...model, ...patch };
    const count = next.state.requests.length;
    const hasNew = count > model.state.requests.length;
    model = {
      ...next,
      freshId: hasNew ? count : null,
      seen: next.tab === 'father' ? count : Math.min(next.seen, count),
    };
    draw(focusKey);
    if (message) say(message);
  };

  const sendRequest = () => {
    const state = R.ask(model.state, { minutes: model.minutes, note: model.reason });
    if (state === model.state) {
      update({ hasError: true }, { focusKey: 'reason', message: '理由を書くと送れます。' });
      return;
    }
    update({ state, reason: '', hasError: false, isMoreOpen: false },
      { focusKey: 'result', message: 'お父さんに届きました。返事を待ちます。' });
  };

  const actions = {
    pick: (minutes) => update({ minutes, hasError: false }),
    write: (reason) => { model = { ...model, reason }; }, // 日本語の変換を壊さないよう、描き直さない
    openMore: () => update({ isMoreOpen: true }, { focusKey: 'form' }),
    ask: sendRequest,
    answer: (reply) => update({ state: R.answer(model.state, reply) }, {
      message: reply === 'ok' ? 'OKと返事しました。本人の画面に出ます。' : '今日はなしと返事しました。本人の画面に出ます。',
    }),
    setRule: (name, value) => {
      const { rules } = R.setRule(model.state, name, value);
      if (rules !== model.state.rules) update(openScene(model.scene, rules, model.tab));
    },
  };

  const forward = (minutes) => {
    if (model.state.now + minutes > LAST_MINUTE) return;
    const state = R.advance(model.state, minutes);
    update({ state }, { message: `${R.clock(state.now)}になりました。` });
  };

  const reopen = (scene) => update(openScene(scene, model.state.rules, model.tab), { message: '場面を最初から始めます。' });

  const bindStatic = () => {
    document.querySelectorAll('[data-scene]').forEach((b) => b.addEventListener('click', () => reopen(b.dataset.scene)));
    document.querySelectorAll('[data-advance]').forEach((b) => b.addEventListener('click', () => forward(Number(b.dataset.advance))));
    document.querySelectorAll('[data-tab-to]').forEach((b) => b.addEventListener('click', () => update({ tab: b.dataset.tabTo })));
    document.querySelector('[data-reset]').addEventListener('click', () => reopen(model.scene));
  };

  const isModel = (data) => Boolean(data?.state?.rules && Array.isArray(data.state.requests) && SCENES[data.scene] && Number.isFinite(data.minutes));

  const start = (data) => {
    if (isModel(data)) model = { ...data, freshId: null };
    draw();
  };

  bindStatic();
  window.claude?.hot?.snapshot(() => model);
  if (window.claude?.hot?.ready) window.claude.hot.ready(start);
  else start(window.claude?.hot?.data ?? {});
}
