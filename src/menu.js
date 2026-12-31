// Moving through the pages with a controller or the arrow keys: the highlight goes to the next button in that direction.
/** Which box comes next? list: boxes { left, right, top, bottom, foot }, from: the box now, dx and dy: one of them is -1 or 1. Gives an index or -1. The buttons at the bottom edge (foot) come last when going down. */
export function next(list, from, dx, dy) {
  let best = -1, low = Infinity; const gap = (a0, a1, b0, b1) => Math.max(0, b0 - a1, a0 - b1), mid = (a, b) => (a + b) / 2;
  list.forEach((b, i) => {
    if (b === from) return;
    if (from.foot && dy < 0 && b.foot || from.foot && dx && !b.foot || !from.foot && dx && b.foot) return;
    const later = b.foot && !from.foot && dy > 0, before = from.foot && !b.foot && dy < 0;
    const way = before ? 9 : dx ? dx * (mid(b.left, b.right) - mid(from.left, from.right)) : dy * (mid(b.top, b.bottom) - mid(from.top, from.bottom)); if (way < 3 && !later) return;
    const side = dx ? gap(b.top, b.bottom, from.top, from.bottom) : gap(b.left, b.right, from.left, from.right); if (dx && side > 0) return; // left and right stay in the row
    const far = before ? 5000 - b.bottom : dx ? dx > 0 ? b.left - from.right : from.left - b.right : dy > 0 ? b.top - from.bottom : from.top - b.bottom;
    const off = dx ? Math.abs(mid(b.top, b.bottom) - mid(from.top, from.bottom)) : Math.abs(mid(b.left, b.right) - mid(from.left, from.right));
    const cost = Math.max(0, far) + side * 2.5 + off * 0.12 + (later ? 1e5 : 0); if (cost < low) low = cost, best = i;
  });
  return best;
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', MORE = LETTERS + LETTERS.toLowerCase() + '0123456789 ';
/** page(): the id of the open page or null. move(x, y), turn(a): the robot on the small field, while it is picked up. */
export function menus({ page, plan, move, turn }) {
  const body = document.body.classList; let editing = null, repeat = 0, was = '';
  const show = pad => { body.toggle('pad', pad); body.add('walk'); };
  addEventListener('pointerdown', () => { body.remove('pad', 'walk'); done(); }, true);
  addEventListener('gamepaddisconnected', () => body.remove('pad'));
  addEventListener('keydown', e => { if (!/^(Meta|Control|Alt)/.test(e.key)) body.remove('pad'); }, true);
  const items = () => [...document.querySelectorAll(`#${page()} :is(button,input,[tabindex="0"])`)].filter(e => !e.disabled && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
  const at = () => { const e = document.activeElement; return page() && $in(e) ? e : null; }, $in = e => document.getElementById(page()).contains(e), text = e => e?.tagName === 'INPUT' && e.type !== 'range';
  const done = () => { if (!editing) return; editing.e.classList.remove('held'); editing = null; };
  const write = (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
  const letter = () => { const { e, i } = editing; e.focus(); e.setSelectionRange(i, i + 1); };
  const edit = (dx, dy) => {
    const { e } = editing; if (e === plan) return;
    const all = e.id === 'code' ? LETTERS : MORE, v = e.value;
    if (dx > 0 && editing.i < e.maxLength - 1 && v[editing.i]) { editing.i++; if (!v[editing.i]) write(e, v + 'A'); } else if (dx < 0) { if (editing.i === v.length - 1 && editing.i > 0) write(e, v.slice(0, -1)); editing.i = Math.max(0, editing.i - 1); }
    else if (dy) { const n = all.indexOf(v[editing.i] ?? ' '); write(e, v.slice(0, editing.i) + all[(n - dy + all.length) % all.length] + v.slice(editing.i + 1)); }
    letter();
  };
  /** One step. Gives true if something happened. */
  const go = (dx, dy, fresh) => {
    if (editing && editing.e !== plan) return edit(dx, dy); const e = at(), list = items(); if (!list.length) return;
    if (!e) return (list.find(b => b.classList.contains('go')) ?? list[0]).focus();
    if (dx && e.type === 'range') { const v = e.value; dx > 0 ? e.stepUp() : e.stepDown(); if (e.value !== v) e.dispatchEvent(new Event('input', { bubbles: true })); return; }
    const boxes = list.map(b => { const r = b.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, foot: !!b.closest('footer') }; }), i = next(boxes, boxes[list.indexOf(e)] ?? boxes[0], dx, dy);
    if (i < 0 && dy && fresh && e.closest('.menu')) { const l = list.filter(b => b.closest('.menu')); return l.at(dy > 0 ? 0 : -1).focus(); } // a menu goes around, but not while the stick is held
    if (i < 0) { document.getElementById(page()).scrollBy({ top: dy * 160 }); return; }
    let to = list[i]; if (dy && to.parentNode !== e.parentNode && to.closest('.seg,#tabs,#sides')) to = to.parentNode.querySelector('[aria-pressed=true]:not(:disabled),[aria-selected=true]') ?? to; // into a row: to the choice that is on
    to.focus({ preventScroll: true }); if (!boxes[i].foot) to.scrollIntoView({ block: 'nearest' }); if (to.getAttribute('role') === 'tab') to.click();
  };
  /** A on the controller, or Enter on the small field. */
  const press = () => {
    const e = at(); if (!e) return go(0, 1);
    if (editing) { const code = e.id === 'code' && e.value.trim().length === 4; done(); if (code) e.form.requestSubmit(); return; }
    if (text(e) || e === plan) { editing = { e, i: 0 }; e.classList.add('held'); if (e !== plan) { if (!e.value) write(e, 'A'); editing.i = e.value.length - 1; letter(); } return; }
    if (e.type !== 'range') e.click();
  };
  /** B or Esc: first lets go of what is held. */
  const release = () => { if (!editing) return false; done(); return true; };
  addEventListener('keydown', e => {
    const p = page(); if (!p) return; const el = document.activeElement, d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code];
    if (e.code === 'Enter' && el === plan) { e.preventDefault(); press(); return; }
    if (!d || e.metaKey || e.ctrlKey || e.altKey || d[0] && (text(el) || el.type === 'range')) return; e.preventDefault(); body.add('walk');
    if (editing?.e === plan) move(d[0] * 3, d[1] * 3); else { done(); go(...d, !e.repeat); }
  });
  /** Every frame. s: the controller while a page is open: x, y (left stick or D-pad, right and down), rx, ry (right stick), used. */
  const pad = (s, dt, t) => {
    if (!page()) { done(); was = ''; return; } if (editing && !$in(editing.e)) done(); if (!s) return; if (s.used) show(true);
    if (editing?.e === plan) { if (s.x || s.y) move(s.x * dt * 90, s.y * dt * 90); if (s.rx) turn(-s.rx * dt * 120); return; }
    if (Math.abs(s.ry) > 0.2) document.getElementById(page()).scrollTop += s.ry * dt * 900;
    const a = Math.abs(s.x) > Math.abs(s.y), dx = a && Math.abs(s.x) > 0.5 ? Math.sign(s.x) : 0, dy = !a && Math.abs(s.y) > 0.5 ? Math.sign(s.y) : 0, now = dx || dy ? `${dx} ${dy}` : '';
    if (now && (now !== was || t > repeat)) { show(true); repeat = t + (now !== was ? 380 : 110); go(dx, dy, now !== was); } was = now;
  };
  return { pad, press, release, get holding() { return editing?.e === plan; } };
}
