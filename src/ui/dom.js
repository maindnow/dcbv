// Kleine DOM-Helfer. Die set*-Funktionen schreiben nur, wenn sich ein Wert ändert.
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v; // nur für eigene SVG-Konstanten
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c);
  return el;
}

export const button = (cls, attrs, ...kids) => h('button', { type: 'button', ...attrs, class: cls }, ...kids);

export function setText(el, v) { if (el._text !== v) { el._text = v; el._n = undefined; el.textContent = v; } }
export function setHTML(el, v) { if (el._html !== v) { el._html = v; el.innerHTML = v; } }
export function setCls(el, name, on) { on = !!on; if (el.classList.contains(name) !== on) el.classList.toggle(name, on); }
export function setOpacity(el, v) { v = Math.round(v * 100) / 100; if (el._op !== v) { el._op = v; el.style.opacity = v; } }
export function setScaleX(el, v) {
  v = Math.round(Math.max(0, Math.min(1, v)) * 500) / 500;
  if (el._sx !== v) { el._sx = v; el.style.transform = `scaleX(${v})`; }
}
export function setScaleY(el, v) {
  v = Math.round(Math.max(0, Math.min(1, v)) * 500) / 500;
  if (el._sy !== v) { el._sy = v; el.style.transform = `scaleY(${v})`; }
}
export function setPos(el, x, y) {
  x = Math.round(x * 2) / 2; y = Math.round(y * 2) / 2;
  if (el._x !== x || el._y !== y) { el._x = x; el._y = y; el.style.transform = `translate3d(${x}px,${y}px,0)`; }
}
export function setRot(el, deg) {
  deg = Math.round(deg * 2) / 2;
  if (el._rot !== deg) { el._rot = deg; el.style.transform = `rotate(${deg}deg)`; }
}
export function setVar(el, name, v) { const k = '_v' + name; if (el[k] !== v) { el[k] = v; el.style.setProperty(name, v); } }

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const fmtTime = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  set(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* privates Fenster */ } },
};
