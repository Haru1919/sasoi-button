/*
 * 画面の部品を作る小さな道具。文字は必ず textContent として入れる。
 */
(() => {
  const SVG = 'http://www.w3.org/2000/svg';
  const TICKET = 'M4 3h40a3 3 0 0 1 3 3v5a5 5 0 0 0 0 10v5a3 3 0 0 1-3 3H4a3 3 0 0 1-3-3v-5a5 5 0 0 0 0-10V6a3 3 0 0 1 3-3z';

  const setProp = (node, [key, value]) => {
    if (value === undefined || value === null || value === false) return;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  };

  const isShown = (child) => child !== null && child !== undefined && child !== false;

  const build = (node, props, children) => {
    Object.entries(props).forEach((entry) => setProp(node, entry));
    node.append(...children.flat().filter(isShown));
    return node;
  };

  const el = (tag, props = {}, ...children) => build(document.createElement(tag), props, children);
  const svg = (tag, props = {}, ...children) => build(document.createElementNS(SVG, tag), props, children);

  const ticket = (isUsed) =>
    svg('svg', { class: isUsed ? 'ticket is-used' : 'ticket', viewBox: '0 0 48 32', width: 48, height: 32, 'aria-hidden': 'true' },
      svg('path', { d: TICKET }),
      isUsed
        ? svg('text', { x: 24, y: 21, 'text-anchor': 'middle' }, '済')
        : svg('path', { class: 'ticket-perf', d: 'M34 6v20' }));

  globalThis.InviteDom = { el, ticket };
})();
