// ═══════════════════════════════════════════════
//  GRAFICADOR VECTORIAL — script.js
// ═══════════════════════════════════════════════

const canvas = document.getElementById("canvas");
const ctx    = canvas.getContext("2d");
const W = 620, H = 620;

let tracePoints = [];

// ── Vista (viewport) ─────────────────────────────────────────────────────────
const view = {
  xMin: -5, xMax: 5,
  yMin: -5, yMax: 5,

  toScreen(wx, wy) {
    const sx = (wx - this.xMin) / (this.xMax - this.xMin) * W;
    const sy = H - (wy - this.yMin) / (this.yMax - this.yMin) * H;
    return [sx, sy];
  },

  setLimits(xMin, xMax, yMin, yMax) {
    const margin = 1e-6;
    if (!isFinite(xMin) || !isFinite(xMax) || !isFinite(yMin) || !isFinite(yMax)) return false;
    if (xMax - xMin < margin || yMax - yMin < margin) return false;
    if (Math.abs(xMin) > 1e9 || Math.abs(xMax) > 1e9 || Math.abs(yMin) > 1e9 || Math.abs(yMax) > 1e9) return false;
    this.xMin = xMin; this.xMax = xMax;
    this.yMin = yMin; this.yMax = yMax;
    return true;
  }
};

// ── Lectura y validación de límites ──────────────────────────────────────────

function readViewLimits() {
  const xMin = parseFloat(document.getElementById("vxMin").value);
  const xMax = parseFloat(document.getElementById("vxMax").value);
  const yMin = parseFloat(document.getElementById("vyMin").value);
  const yMax = parseFloat(document.getElementById("vyMax").value);
  const ok = view.setLimits(xMin, xMax, yMin, yMax);
  document.getElementById("viewError").textContent = ok ? "" : "⚠ Verifica que mín < máx y sean números finitos";
  return ok;
}

// ── Helpers matemáticos ───────────────────────────────────────────────────────

function getT() {
  const tmin = parseFloat(document.getElementById("tmin").value);
  const tmax = parseFloat(document.getElementById("tmax").value);
  if (!isFinite(tmin) || !isFinite(tmax) || tmax <= tmin) return isFinite(tmin) ? tmin : 0;
  return tmin + (document.getElementById("slider").value / 1000) * (tmax - tmin);
}

function parseCurve() {
  const xFn = math.compile(document.getElementById("xExpr").value.trim());
  const yFn = math.compile(document.getElementById("yExpr").value.trim());
  return (t) => [xFn.evaluate({ t }), yFn.evaluate({ t })];
}

function parseField() {
  const pFn = math.compile(document.getElementById("pExpr").value.trim());
  const qFn = math.compile(document.getElementById("qExpr").value.trim());
  return (x, y) => [pFn.evaluate({ x, y }), qFn.evaluate({ x, y })];
}

function derivative(f, t, h = 1e-5) {
  const [x1, y1] = f(t + h);
  const [x0, y0] = f(t - h);
  return [(x1 - x0) / (2 * h), (y1 - y0) / (2 * h)];
}

// ── Flecha en px ──────────────────────────────────────────────────────────────

function drawArrow(sx, sy, dxPx, dyPx, color, headLen = 7) {
  const len = Math.sqrt(dxPx * dxPx + dyPx * dyPx);
  if (len < 0.5) return;
  const ux = dxPx / len, uy = dyPx / len;
  const ex = sx + dxPx, ey = sy + dyPx;
  const angle = Math.atan2(uy, ux);

  ctx.strokeStyle = color;
  ctx.fillStyle   = color;
  ctx.lineWidth   = 1.8;

  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(ex, ey);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(ex, ey);
  ctx.lineTo(ex - headLen * Math.cos(angle - Math.PI / 6), ey - headLen * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(ex - headLen * Math.cos(angle + Math.PI / 6), ey - headLen * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
}

// ── Cuadrícula y ejes ─────────────────────────────────────────────────────────

function niceStep(range, maxTicks = 8) {
  if (!isFinite(range) || range <= 0) return 1;
  const raw  = range / maxTicks;
  const mag  = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = norm < 1.5 ? 1 : norm < 3.5 ? 2 : norm < 7.5 ? 5 : 10;
  return step * mag;
}

function fmtLabel(v) {
  if (Math.abs(v) < 1e-10) return "0";
  const a = Math.abs(v);
  if (a >= 10000 || (a < 0.01 && a > 0)) return v.toExponential(1);
  const d = a < 1 ? 2 : a < 10 ? 1 : 0;
  return parseFloat(v.toFixed(d)).toString(); // elimina trailing zeros
}

function drawGrid() {
  const { xMin, xMax, yMin, yMax } = view;

  ctx.font = "10px 'SF Mono', 'Fira Code', monospace";

  const xStep = niceStep(xMax - xMin);
  const yStep = niceStep(yMax - yMin);

  // Posición del origen en pantalla (puede estar fuera del canvas)
  const [ox, oy] = view.toScreen(0, 0);
  const oxClamped = Math.max(0, Math.min(ox, W));
  const oyClamped = Math.max(0, Math.min(oy, H));

  // ── Líneas verticales + etiquetas X ──────────────────────────────────────
  const xStart = Math.ceil(xMin / xStep) * xStep;
  for (let wx = xStart; wx <= xMax + xStep * 0.001; wx += xStep) {
    const rounded = parseFloat(wx.toPrecision(10));
    const [sx] = view.toScreen(rounded, 0);
    if (sx < -1 || sx > W + 1) continue;

    const isYAxis = Math.abs(rounded) < xStep * 0.001;

    ctx.strokeStyle = isYAxis ? "rgba(255,255,255,0.28)" : "rgba(255,255,255,0.055)";
    ctx.lineWidth   = isYAxis ? 1.5 : 0.5;
    ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, H); ctx.stroke();

    if (!isYAxis) {
      // tick corto sobre el eje X
      ctx.strokeStyle = "rgba(255,255,255,0.4)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(sx, oyClamped - 4); ctx.lineTo(sx, oyClamped + 4); ctx.stroke();

      // etiqueta: junto al eje X si visible, si no en el borde
      const labelY = (oy >= 10 && oy <= H - 4) ? oy - 6 : (oy < 10 ? 12 : H - 4);
      ctx.fillStyle = "rgba(255,255,255,0.30)";
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(fmtLabel(rounded), sx, labelY);
    }
  }

  // ── Líneas horizontales + etiquetas Y ────────────────────────────────────
  const yStart = Math.ceil(yMin / yStep) * yStep;
  for (let wy = yStart; wy <= yMax + yStep * 0.001; wy += yStep) {
    const rounded = parseFloat(wy.toPrecision(10));
    const [, sy] = view.toScreen(0, rounded);
    if (sy < -1 || sy > H + 1) continue;

    const isXAxis = Math.abs(rounded) < yStep * 0.001;

    ctx.strokeStyle = isXAxis ? "rgba(255,255,255,0.28)" : "rgba(255,255,255,0.055)";
    ctx.lineWidth   = isXAxis ? 1.5 : 0.5;
    ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(W, sy); ctx.stroke();

    if (!isXAxis) {
      // tick corto sobre el eje Y
      ctx.strokeStyle = "rgba(255,255,255,0.4)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(oxClamped - 4, sy); ctx.lineTo(oxClamped + 4, sy); ctx.stroke();

      // etiqueta: junto al eje Y
      const labelX = (ox >= 4 && ox <= W - 30) ? ox + 6 : (ox < 4 ? 4 : W - 30);
      ctx.fillStyle = "rgba(255,255,255,0.30)";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(fmtLabel(rounded), labelX, sy);
    }
  }

  // ── Eje X (flecha) ────────────────────────────────────────────────────────
  if (oy >= 0 && oy <= H) {
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, oy); ctx.lineTo(W - 10, oy); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.beginPath();
    ctx.moveTo(W - 2, oy);
    ctx.lineTo(W - 10, oy - 4);
    ctx.lineTo(W - 10, oy + 4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.font = "bold 11px 'SF Mono', monospace";
    ctx.fillText("x", W - 9, oy - 5);
  }

  // ── Eje Y (flecha) ────────────────────────────────────────────────────────
  if (ox >= 0 && ox <= W) {
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(ox, H); ctx.lineTo(ox, 10); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.beginPath();
    ctx.moveTo(ox, 2);
    ctx.lineTo(ox - 4, 10);
    ctx.lineTo(ox + 4, 10);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.font = "bold 11px 'SF Mono', monospace";
    ctx.fillText("y", ox + 5, 13);
  }

  // ── Origen ────────────────────────────────────────────────────────────────
  if (ox >= 0 && ox <= W && oy >= 0 && oy <= H) {
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.font = "10px 'SF Mono', monospace";
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.fillText("0", ox + 4, oy - 4);
  }

  ctx.font = "10px 'SF Mono', 'Fira Code', monospace";
}

// ── Render principal ──────────────────────────────────────────────────────────

function update() {
  readViewLimits(); // actualiza view.xMin/xMax/yMin/yMax si son válidos

  const tmin    = parseFloat(document.getElementById("tmin").value);
  const tmax    = parseFloat(document.getElementById("tmax").value);
  const t       = getT();
  const density = Math.max(1, Math.min(10, parseInt(document.getElementById("density").value) || 4));

  document.getElementById("tDisplay").textContent    = t.toFixed(3);
  document.getElementById("densityDisplay").textContent = density;

  let curve, field;
  document.getElementById("curveError").textContent = "";
  document.getElementById("fieldError").textContent = "";

  try { curve = parseCurve(); }
  catch { document.getElementById("curveError").textContent = "⚠ Expresión inválida"; return; }

  try { field = parseField(); }
  catch { document.getElementById("fieldError").textContent = "⚠ Expresión inválida"; return; }

  // Fondo
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#0f0f13";
  ctx.fillRect(0, 0, W, H);

  drawGrid();

  const { xMin, xMax, yMin, yMax } = view;

  // ── Campo vectorial ───────────────────────────────────────────────────────
  if (document.getElementById("showField").checked) {
    const nx = density * 2 + 1;
    const ny = density * 2 + 1;
    const arrowPx = Math.min(W / (nx + 1) * 0.65, 22);

    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < ny; j++) {
        const wx = xMin + (i / (nx - 1)) * (xMax - xMin);
        const wy = yMin + (j / (ny - 1)) * (yMax - yMin);
        try {
          const [u, v] = field(wx, wy);
          if (!isFinite(u) || !isFinite(v)) continue;
          const mag = Math.sqrt(u * u + v * v);
          if (mag < 1e-10) continue;
          const [sx, sy] = view.toScreen(wx, wy);
          const dxPx =  (u / mag) * arrowPx;
          const dyPx = -(v / mag) * arrowPx;
          drawArrow(sx - dxPx / 2, sy - dyPx / 2, dxPx, dyPx, "rgba(180,180,220,0.28)", 5);
        } catch {}
      }
    }
  }

  // ── Traza ─────────────────────────────────────────────────────────────────
  if (document.getElementById("showTrace").checked && tracePoints.length > 1) {
    ctx.beginPath();
    ctx.strokeStyle = "rgba(248,113,113,0.25)";
    ctx.lineWidth = 1.5;
    for (let i = 0; i < tracePoints.length; i++) {
      const [sx, sy] = view.toScreen(tracePoints[i][0], tracePoints[i][1]);
      i === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy);
    }
    ctx.stroke();
  }

  // ── Curva ─────────────────────────────────────────────────────────────────
  if (isFinite(tmin) && isFinite(tmax) && tmax > tmin) {
    ctx.beginPath();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#60a5fa";
    let penDown = false;
    for (let i = 0; i <= 800; i++) {
      const tt = tmin + (i / 800) * (tmax - tmin);
      try {
        const [wx, wy] = curve(tt);
        if (!isFinite(wx) || !isFinite(wy)) { penDown = false; continue; }
        const [sx, sy] = view.toScreen(wx, wy);
        if (!penDown) { ctx.moveTo(sx, sy); penDown = true; }
        else ctx.lineTo(sx, sy);
      } catch { penDown = false; }
    }
    ctx.stroke();
  }

  // ── Punto actual ──────────────────────────────────────────────────────────
  let px, py, sx, sy;
  try {
    [px, py] = curve(t);
    if (!isFinite(px) || !isFinite(py)) throw new Error("fuera de rango");
    [sx, sy] = view.toScreen(px, py);

    const grd = ctx.createRadialGradient(sx, sy, 0, sx, sy, 18);
    grd.addColorStop(0, "rgba(248,113,113,0.45)");
    grd.addColorStop(1, "rgba(248,113,113,0)");
    ctx.beginPath(); ctx.arc(sx, sy, 18, 0, Math.PI * 2);
    ctx.fillStyle = grd; ctx.fill();

    ctx.beginPath(); ctx.arc(sx, sy, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#f87171";
    ctx.shadowBlur = 8; ctx.shadowColor = "#f87171";
    ctx.fill(); ctx.shadowBlur = 0;
  } catch {}

  // ── Vector tangente ───────────────────────────────────────────────────────
  let tx = 0, ty = 0;
  if (document.getElementById("showTangent").checked && sx != null) {
    try {
      [tx, ty] = derivative(curve, t);
      if (isFinite(tx) && isFinite(ty)) {
        const len = Math.sqrt(tx * tx + ty * ty);
        if (len > 1e-10) {
          drawArrow(sx, sy, (tx / len) * 32, -(ty / len) * 32, "#34d399", 8);
        }
      }
    } catch {}
  }

  // ── Vector normal ─────────────────────────────────────────────────────────
  if (document.getElementById("showNormal").checked && sx != null) {
    try {
      const [dtx, dty] = derivative(curve, t);
      if (isFinite(dtx) && isFinite(dty)) {
        const len = Math.sqrt(dtx * dtx + dty * dty);
        if (len > 1e-10) {
          // normal en mundo: (-dty, dtx) → en pantalla y está invertida: (dty, dtx)
          drawArrow(sx, sy, (dty / len) * 28, (dtx / len) * 28, "#fb923c", 8);
        }
      }
    } catch {}
  }

  // ── Campo en el punto ─────────────────────────────────────────────────────
  let fx = 0, fy = 0;
  if (document.getElementById("showFieldAtPoint").checked && sx != null) {
    try {
      [fx, fy] = field(px, py);
      if (isFinite(fx) && isFinite(fy)) {
        const mag = Math.sqrt(fx * fx + fy * fy);
        if (mag > 1e-10) {
          drawArrow(sx, sy, (fx / mag) * 32, -(fy / mag) * 32, "#c084fc", 8);
        }
      }
    } catch {}
  }

  // ── Estadísticas ──────────────────────────────────────────────────────────
  try {
    const speed = Math.sqrt(tx * tx + ty * ty);
    const fmag  = Math.sqrt(fx * fx + fy * fy);
    const dot   = tx * fx + ty * fy;
    const denom = speed * fmag;

    document.getElementById("infoX").textContent        = isFinite(px) ? px.toFixed(3) : "—";
    document.getElementById("infoY").textContent        = isFinite(py) ? py.toFixed(3) : "—";
    document.getElementById("infoSpeed").textContent    = speed.toFixed(3);
    document.getElementById("infoFieldMag").textContent = fmag.toFixed(3);

    const dotNorm = denom > 1e-10 ? (dot / denom).toFixed(3) : "—";
    document.getElementById("infoDot").textContent = dotNorm;
    document.getElementById("infoDot").style.color =
      parseFloat(dotNorm) > 0 ? "var(--green)" :
      parseFloat(dotNorm) < 0 ? "var(--red)"   : "var(--text2)";
  } catch {}
}

// ── Presets ───────────────────────────────────────────────────────────────────

function setPreset(type, a, b) {
  if (type === "curve") {
    document.getElementById("xExpr").value = a;
    document.getElementById("yExpr").value = b;
  } else {
    document.getElementById("pExpr").value = a;
    document.getElementById("qExpr").value = b;
  }
  tracePoints = [];
  update();
}

// ── Slider con traza ──────────────────────────────────────────────────────────

document.getElementById("slider").addEventListener("input", () => {
  try {
    const curve = parseCurve();
    const [wx, wy] = curve(getT());
    if (isFinite(wx) && isFinite(wy)) {
      tracePoints.push([wx, wy]);
      if (tracePoints.length > 600) tracePoints.shift();
    }
  } catch {}
  update();
});

// ── Event listeners ───────────────────────────────────────────────────────────

["xExpr","yExpr","pExpr","qExpr","tmin","tmax","density","vxMin","vxMax","vyMin","vyMax"]
  .forEach(id => {
    document.getElementById(id).addEventListener("input", () => {
      if (["xExpr","yExpr","tmin","tmax","vxMin","vxMax","vyMin","vyMax"].includes(id)) tracePoints = [];
      update();
    });
  });

["showTangent","showField","showFieldAtPoint","showNormal","showTrace"]
  .forEach(id => document.getElementById(id).addEventListener("change", update));

// ── Inicio ────────────────────────────────────────────────────────────────────

update();
