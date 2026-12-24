const INK = '#eef4f8';
const ALIGNS = ['left', 'center', 'right', 'start', 'end'];
const num = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
const widthOf = (v, fallback = 1) => Math.max(0.1, num(v, fallback));
const dashOf = (d) => (Array.isArray(d) ? d : []).map(Number).filter((v) => Number.isFinite(v) && v >= 0);
const pointsOf = (p) => (Array.isArray(p) ? p : []).filter((v) => Array.isArray(v) && Number.isFinite(v[0]) && Number.isFinite(v[1]));

function strokePath(c, pts, color, width, dash) {
  c.save(); c.beginPath(); c.setLineDash(dashOf(dash));
  c.strokeStyle = color || INK; c.lineWidth = widthOf(width); c.lineCap = c.lineJoin = 'round';
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.stroke(); c.restore();
}

export function graphics(canvas) {
  const c = canvas.getContext('2d');
  if (!c) throw new Error('2D canvas context unavailable');
  const g = {
    c, w: 0, h: 0,
    mint: '#86efd1', gold: '#ffc477', violet: '#b6a2ff', blue: '#77bcff', ink: INK,
    dim: '#a0afbe', grid: '#253240', bg: '#0c131b',
    fit() {
      const dpr = Math.max(1, num(globalThis.devicePixelRatio, 1));
      const box = canvas.getBoundingClientRect?.();
      const w = Math.max(1, Math.round(box?.width || canvas.clientWidth || g.w || canvas.width || 1));
      const h = Math.max(1, Math.round(box?.height || canvas.clientHeight || g.h || canvas.height || 1));
      const pw = Math.max(1, Math.round(w * dpr)), ph = Math.max(1, Math.round(h * dpr));
      g.w = w; g.h = h;
      if (canvas.width !== pw) canvas.width = pw;
      if (canvas.height !== ph) canvas.height = ph;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      return g;
    },
    line(x1, y1, x2, y2, color, width = 1, dash = []) {
      if ([x1, y1, x2, y2].every(Number.isFinite)) strokePath(c, [[x1, y1], [x2, y2]], color, width, dash);
    },
    dot(x, y, r, color) {
      if (![x, y, r].every(Number.isFinite) || r <= 0) return;
      c.save(); c.fillStyle = color || INK; c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2); c.fill(); c.restore();
    },
    text(str, x, y, color = INK, size = 13, align = 'center', weight = 500) {
      if (![x, y].every(Number.isFinite)) return;
      c.save();
      c.font = `${num(weight, 500)} ${Math.max(1, num(size, 13))}px "Ubuntu Sans", system-ui, -apple-system, "Segoe UI", sans-serif`;
      c.fillStyle = color || INK; c.textAlign = ALIGNS.includes(align) ? align : 'center';
      c.textBaseline = 'middle'; c.fillText(String(str ?? ''), x, y); c.restore();
    },
    path(points, color, width = 2, dash = []) {
      const pts = pointsOf(points);
      if (pts.length >= 2) strokePath(c, pts, color, width, dash);
    },
    rect(x, y, w, h, fill, radius = 0) {
      if (![x, y, w, h].every(Number.isFinite) || !w || !h) return;
      const rx = Math.min(x, x + w), ry = Math.min(y, y + h), rw = Math.abs(w), rh = Math.abs(h);
      const r = Math.min(Math.max(0, num(radius, 0)), rw / 2, rh / 2);
      c.save(); c.fillStyle = fill || INK; c.beginPath(); c.moveTo(rx + r, ry);
      c.arcTo(rx + rw, ry, rx + rw, ry + rh, r); c.arcTo(rx + rw, ry + rh, rx, ry + rh, r);
      c.arcTo(rx, ry + rh, rx, ry, r); c.arcTo(rx, ry, rx + rw, ry, r);
      c.closePath(); c.fill(); c.restore();
    },
    arrow(x1, y1, x2, y2, color, width = 2) {
      if (![x1, y1, x2, y2].every(Number.isFinite)) return;
      const dx = x2 - x1, dy = y2 - y1, dist = Math.hypot(dx, dy);
      if (dist < 0.01) return;
      const ux = dx / dist, uy = dy / dist, sw = widthOf(width, 2);
      const hl = Math.min(Math.max(8, sw * 3.5), dist * 0.5);
      const hw = Math.min(Math.max(3.5, sw * 1.8), hl * 0.85);
      const bx = x2 - ux * hl, by = y2 - uy * hl, paint = color || INK;
      strokePath(c, [[x1, y1], [bx, by]], paint, sw, []);
      c.save(); c.fillStyle = paint; c.beginPath(); c.moveTo(x2, y2);
      c.lineTo(bx - uy * hw, by + ux * hw); c.lineTo(bx + uy * hw, by - ux * hw);
      c.closePath(); c.fill(); c.restore();
    },
  };
  return g.fit();
}
