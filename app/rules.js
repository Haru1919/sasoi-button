/*
 * 「さそいボタン」の申請の決まり。画面には触れない純粋な計算だけを置く。
 * 時刻は0時からの分で持つ（18:30 = 1110）。状態は書き換えず、新しい状態を返す。
 */
(() => {
  const DAY = 24 * 60;
  const NOTE_LIMIT = 100;

  const DEFAULT_RULES = Object.freeze({ base: 45 * 60, minutes: 60, perWeek: 5, wait: 30 });
  const RULE_RANGE = Object.freeze({
    base: { min: 20 * 60, max: 70 * 60 },
    minutes: { min: 30, max: 120 },
    perWeek: { min: 1, max: 6 },
    wait: { min: 15, max: 120 },
  });

  const initialState = () => ({
    now: 18 * 60 + 30,
    day: '金',
    used: 0,
    requests: [],
    log: [],
    rules: { ...DEFAULT_RULES },
  });

  const clock = (total) => {
    const minutes = ((total % DAY) + DAY) % DAY;
    return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
  };

  const span = (total) => {
    const hours = Math.floor(total / 60);
    const minutes = total % 60;
    return `${hours ? `${hours}時間` : ''}${minutes || !hours ? `${minutes}分` : ''}`;
  };

  const ticketsLeft = (s) => Math.max(0, s.rules.perWeek - s.used);
  const weeklyExtra = (rules) => rules.minutes * rules.perWeek;
  const weeklyTotal = (rules) => rules.base + weeklyExtra(rules);
  const latest = (s) => s.requests.at(-1) ?? null;

  const deadline = (s) => {
    const last = latest(s);
    return last ? last.at + s.rules.wait : null;
  };

  /**
   * いま送れるものを返す。
   * normal: 1日1回の申請 / special: 理由のいるお願い / waiting: 返事待ち / closed: 今日はもう送れない
   */
  const decide = (s, minutes) => {
    const last = latest(s);
    if (last?.status === 'waiting') return { type: 'waiting' };
    if (last && (last.status !== 'ok' || last.kind === 'special')) return { type: 'closed' };

    const reasons = [
      ticketsLeft(s) === 0 && 'count',
      last && 'day',
      minutes > s.rules.minutes && 'length',
    ].filter(Boolean);
    return reasons.length ? { type: 'special', reasons } : { type: 'normal' };
  };

  const cleanNote = (note) => [...String(note ?? '').trim()].slice(0, NOTE_LIMIT).join('');

  /** 送れないとき（返事待ち・今日は終わり・理由が空）は、何もせず同じ状態を返す。 */
  const ask = (s, { minutes, note }) => {
    const decision = decide(s, minutes);
    if (!['normal', 'special'].includes(decision.type)) return s;

    const isSpecial = decision.type === 'special';
    const text = isSpecial ? cleanNote(note) : '';
    if (isSpecial && !text) return s;

    const request = {
      id: s.requests.length + 1,
      kind: decision.type,
      minutes,
      at: s.now,
      nth: s.used + 1,
      reasons: decision.reasons ?? [],
      note: text,
      status: 'waiting',
    };
    return { ...s, requests: [...s.requests, request] };
  };

  const withStatus = (s, status) => ({
    ...s,
    requests: [...s.requests.slice(0, -1), { ...latest(s), status }],
  });

  /** お父さんの返事（ok / no）。週の回数が減るのは、ふつうの申請にOKが出たときだけ。 */
  const answer = (s, reply) => {
    const last = latest(s);
    if (last?.status !== 'waiting' || !['ok', 'no'].includes(reply)) return s;

    const next = withStatus(s, reply);
    if (reply === 'no') return next;
    return {
      ...next,
      used: s.used + (last.kind === 'normal' ? 1 : 0),
      log: [...s.log, { day: s.day, minutes: last.minutes, kind: last.kind }],
    };
  };

  const advance = (s, minutes) => {
    const next = { ...s, now: s.now + minutes };
    const isExpired = latest(s)?.status === 'waiting' && next.now >= deadline(s);
    return isExpired ? withStatus(next, 'expired') : next;
  };

  const setRule = (s, name, value) => {
    const range = RULE_RANGE[name];
    const isValid = range && Number.isFinite(value) && value >= range.min && value <= range.max;
    return isValid ? { ...s, rules: { ...s.rules, [name]: value } } : s;
  };

  const api = {
    DEFAULT_RULES, RULE_RANGE, NOTE_LIMIT,
    initialState, clock, span, ticketsLeft, weeklyExtra, weeklyTotal,
    latest, deadline, decide, ask, answer, advance, setRule,
  };
  globalThis.InviteRules = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
