/*
 * 「さそいボタン」のOK判定。画面には触れない純粋な計算だけを置く。
 * 時刻は0時からの分で持つ（18:30 = 1110）。状態は書き換えず、新しい状態を返す。
 */
(() => {
  const DAY = 24 * 60;
  const UNDO_LIMIT = 5;
  const REPLY_LIMIT = 30;
  const DEFAULT_RULES = Object.freeze({ minutes: 60, perWeek: 3, latest: 21 * 60 });
  const RULE_RANGE = Object.freeze({
    minutes: { min: 30, max: 120 },
    perWeek: { min: 1, max: 5 },
    latest: { min: 19 * 60, max: 22 * 60 },
  });

  const initialState = () => ({
    now: 18 * 60 + 30,
    day: '金',
    used: 0,
    usedToday: 0,
    active: null,
    request: null,
    messages: [],
    log: [],
    rules: { ...DEFAULT_RULES },
  });

  const clock = (total) => {
    const t = ((total % DAY) + DAY) % DAY;
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  };

  const span = (minutes) => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${h ? `${h}時間` : ''}${m || !h ? `${m}分` : ''}`;
  };

  const ticketsLeft = (s) => Math.max(0, s.rules.perWeek - s.used);
  const weeklyMax = (rules) => rules.minutes * rules.perWeek;

  const reasonsToAsk = (s, start, minutes) => [
    ticketsLeft(s) === 0 && 'count',
    s.usedToday > 0 && 'day',
    minutes > s.rules.minutes && 'length',
    start >= s.rules.latest && 'time',
  ].filter(Boolean);

  /** いま押したらどうなるか。ok / ask / busy / closed のどれか。 */
  const decide = (s, { delay, minutes }) => {
    if (s.active) return { type: 'busy' };
    const start = s.now + delay;
    const reasons = reasonsToAsk(s, start, minutes);
    if (reasons.length) return s.request ? { type: 'closed' } : { type: 'ask', reasons };
    const end = Math.min(start + minutes, s.rules.latest);
    return { type: 'ok', start, end, minutes: end - start, isShortened: end < start + minutes };
  };

  const withMessage = (s, message) => ({
    ...s,
    messages: [...s.messages, { id: s.messages.length + 1, at: s.now, ...message }],
  });

  const useTicket = (s, choice) => {
    const d = decide(s, choice);
    if (d.type !== 'ok') return s;
    const { start, end, minutes } = d;
    const isWaiting = s.request?.status === 'waiting';
    const next = {
      ...s,
      used: s.used + 1,
      usedToday: s.usedToday + 1,
      active: { start, end, minutes, via: 'ticket', pressedAt: s.now },
      request: isWaiting ? { ...s.request, status: 'withdrawn' } : s.request,
      log: [...s.log, { day: s.day, start, end, minutes, via: 'ticket' }],
    };
    return withMessage(next, { kind: 'notice', start, end, left: ticketsLeft(next), didWithdraw: isWaiting });
  };

  const canUndo = (s) => s.active?.via === 'ticket' && s.now - s.active.pressedAt <= UNDO_LIMIT;

  const undo = (s) => {
    if (!canUndo(s)) return s;
    const next = { ...s, used: s.used - 1, usedToday: s.usedToday - 1, active: null, log: s.log.slice(0, -1) };
    return withMessage(next, { kind: 'cancel', left: ticketsLeft(next) });
  };

  const ask = (s, choice) => {
    const d = decide(s, choice);
    if (d.type !== 'ask') return s;
    const start = s.now + choice.delay;
    const end = start + choice.minutes;
    const isPastLatest = end > s.rules.latest;
    const needsFamilyLink = isPastLatest || d.reasons.some((r) => r !== 'count');
    const request = { start, end, minutes: choice.minutes, at: s.now, status: 'waiting', reasons: d.reasons, isPastLatest, needsFamilyLink };
    return withMessage({ ...s, request }, { kind: 'ask', start, end, reasons: d.reasons, isPastLatest, needsFamilyLink });
  };

  const answer = (s, reply) => {
    if (s.request?.status !== 'waiting') return s;
    if (reply !== 'ok') return { ...s, request: { ...s.request, status: 'no' } };
    const { minutes, isPastLatest } = s.request;
    const start = Math.max(s.request.start, s.now);
    const end = isPastLatest ? start + minutes : Math.min(start + minutes, s.rules.latest);
    const slot = { start, end, minutes: end - start, via: 'request' };
    return {
      ...s,
      usedToday: s.usedToday + 1,
      active: { ...slot, pressedAt: s.now },
      request: { ...s.request, status: 'ok' },
      log: [...s.log, { day: s.day, ...slot }],
    };
  };

  const advance = (s, minutes) => {
    const now = s.now + minutes;
    const isExpired = s.request?.status === 'waiting' && now - s.request.at >= REPLY_LIMIT;
    return {
      ...s,
      now,
      active: s.active && now < s.active.end ? s.active : null,
      request: isExpired ? { ...s.request, status: 'expired' } : s.request,
    };
  };

  const setRule = (s, name, value) => {
    const range = RULE_RANGE[name];
    const isValid = range && Number.isFinite(value) && value >= range.min && value <= range.max;
    return isValid ? { ...s, rules: { ...s.rules, [name]: value } } : s;
  };

  const api = {
    DEFAULT_RULES, RULE_RANGE, UNDO_LIMIT, REPLY_LIMIT,
    initialState, clock, span, ticketsLeft, weeklyMax,
    decide, useTicket, canUndo, undo, ask, answer, advance, setRule,
  };
  globalThis.InviteRules = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
