'use strict';

// ════════════════════════════════════════════════
// TAB SWITCHING
// ════════════════════════════════════════════════

document.querySelectorAll('.tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.simulator').forEach(s => s.classList.remove('active'));
    btn.classList.add('active');

    const tabId = btn.dataset.tab;
    document.getElementById('sim-' + tabId).classList.add('active');

    // Lazy-init pendulum on first visit (canvas needs visible parent for width)
    if (tabId === 'pendulum' && !PEND.initialized) {
      pendInit();
    }
  });
});


// ════════════════════════════════════════════════
// PROJECTILE MOTION SIMULATOR
// ════════════════════════════════════════════════

const PROJ = {
  canvas:    null,
  ctx:       null,
  chart:     null,
  animId:    null,
  running:   false,

  // Physics params
  v0:       30,    // m/s
  angle:    45,    // degrees
  gravity:  9.8,   // m/s²

  // Animation state
  t:         0,
  totalTime: 0,

  // Precomputed trajectory (array of {x, y} in meters)
  traj: [],

  // Canvas coordinate mapping
  padL: 52, padR: 24, padT: 24, padB: 44,
  scaleX: 1, scaleY: 1,
};

// ── Physics calculations ──────────────────────

function projCalc(v0, angleDeg, g) {
  const a   = angleDeg * Math.PI / 180;
  const vx  = v0 * Math.cos(a);
  const vy  = v0 * Math.sin(a);
  const T   = (2 * vy) / g;
  const R   = vx * T;
  const H   = (vy * vy) / (2 * g);
  return { vx, vy, T, R, H };
}

function projBuildTrajectory(v0, angleDeg, g, steps) {
  const { vx, vy, T } = projCalc(v0, angleDeg, g);
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * T;
    pts.push({
      x: vx * t,
      y: vy * t - 0.5 * g * t * t,
    });
  }
  return pts;
}

// ── Canvas coordinate helpers ─────────────────

function projPx(physX) {
  return PROJ.padL + physX * PROJ.scaleX;
}

function projPy(physY) {
  return PROJ.canvas.height - PROJ.padB - physY * PROJ.scaleY;
}

// ── Compute trajectory & update UI ───────────

function projCompute() {
  const { T, R, H } = projCalc(PROJ.v0, PROJ.angle, PROJ.gravity);
  PROJ.totalTime = T;
  PROJ.traj = projBuildTrajectory(PROJ.v0, PROJ.angle, PROJ.gravity, 300);

  // Update result badges
  document.getElementById('proj-range').textContent = R.toFixed(1) + ' m';
  document.getElementById('proj-maxh').textContent  = H.toFixed(1) + ' m';
  document.getElementById('proj-time').textContent  = T.toFixed(2) + ' s';

  // Recompute canvas scale
  const drawW = PROJ.canvas.width  - PROJ.padL - PROJ.padR;
  const drawH = PROJ.canvas.height - PROJ.padT - PROJ.padB;
  PROJ.scaleX = drawW / (R || 1);
  PROJ.scaleY = drawH / (H || 1);
}

// ── Draw frame ────────────────────────────────

function projDraw(animT) {
  const ctx = PROJ.ctx;
  const W   = PROJ.canvas.width;
  const H   = PROJ.canvas.height;

  // Background
  ctx.fillStyle = '#07091a';
  ctx.fillRect(0, 0, W, H);

  // Grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 1;
  for (let gx = PROJ.padL; gx <= W - PROJ.padR; gx += 60) {
    ctx.beginPath(); ctx.moveTo(gx, PROJ.padT); ctx.lineTo(gx, H - PROJ.padB); ctx.stroke();
  }
  for (let gy = PROJ.padT; gy <= H - PROJ.padB; gy += 45) {
    ctx.beginPath(); ctx.moveTo(PROJ.padL, gy); ctx.lineTo(W - PROJ.padR, gy); ctx.stroke();
  }

  // Axes
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); // X axis (ground)
  ctx.moveTo(PROJ.padL, H - PROJ.padB);
  ctx.lineTo(W - PROJ.padR, H - PROJ.padB);
  ctx.stroke();
  ctx.beginPath(); // Y axis
  ctx.moveTo(PROJ.padL, PROJ.padT);
  ctx.lineTo(PROJ.padL, H - PROJ.padB);
  ctx.stroke();

  // Axis labels
  ctx.fillStyle = 'rgba(148,163,184,0.55)';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Distance (m)', W / 2, H - 8);
  ctx.save();
  ctx.translate(13, H / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('Height (m)', 0, 0);
  ctx.restore();

  // Ghost trajectory (full path, faint)
  if (PROJ.traj.length > 1) {
    ctx.beginPath();
    ctx.moveTo(projPx(PROJ.traj[0].x), projPy(PROJ.traj[0].y));
    for (let i = 1; i < PROJ.traj.length; i++) {
      ctx.lineTo(projPx(PROJ.traj[i].x), projPy(PROJ.traj[i].y));
    }
    ctx.strokeStyle = 'rgba(59,130,246,0.15)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (animT !== undefined) {
    // Active animation: draw trail up to current time
    const { vx, vy } = projCalc(PROJ.v0, PROJ.angle, PROJ.gravity);
    const frac = animT / PROJ.totalTime;
    const stopIdx = Math.floor(frac * (PROJ.traj.length - 1));

    // Trail
    if (stopIdx > 0) {
      ctx.beginPath();
      ctx.moveTo(projPx(PROJ.traj[0].x), projPy(PROJ.traj[0].y));
      for (let i = 1; i <= stopIdx; i++) {
        ctx.lineTo(projPx(PROJ.traj[i].x), projPy(PROJ.traj[i].y));
      }
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // Projectile ball
    const curX = vx * animT;
    const curY = Math.max(0, vy * animT - 0.5 * PROJ.gravity * animT * animT);
    const cx   = projPx(curX);
    const cy   = projPy(curY);

    // Glow
    const grd = ctx.createRadialGradient(cx, cy, 0, cx, cy, 18);
    grd.addColorStop(0, 'rgba(59,130,246,0.5)');
    grd.addColorStop(1, 'rgba(59,130,246,0)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();

    // Ball
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.fill();

  } else {
    // Static state: show cannon + angle guide
    const ox = projPx(0);
    const oy = projPy(0);
    const a  = PROJ.angle * Math.PI / 180;

    // Cannon body
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(ox, oy, 8, 0, Math.PI * 2);
    ctx.fill();

    // Launch angle guide
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + 55 * Math.cos(a), oy - 55 * Math.sin(a));
    ctx.stroke();
    ctx.setLineDash([]);

    // Angle label
    ctx.fillStyle = '#f59e0b';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(PROJ.angle + '°', ox + 60 * Math.cos(a) + 4, oy - 60 * Math.sin(a) + 4);
  }
}

// ── Launch animation ──────────────────────────

function projLaunch() {
  if (PROJ.running) return;
  projCompute();
  PROJ.running = true;
  PROJ.t = 0;

  const dt = 1 / 60;

  function step() {
    PROJ.t += dt * 1.5;   // 1.5× real-time speed

    if (PROJ.t >= PROJ.totalTime) {
      PROJ.t = PROJ.totalTime;
      projDraw(PROJ.t);
      PROJ.running = false;
      return;
    }

    projDraw(PROJ.t);
    PROJ.animId = requestAnimationFrame(step);
  }

  PROJ.animId = requestAnimationFrame(step);
}

function projReset() {
  cancelAnimationFrame(PROJ.animId);
  PROJ.running = false;
  PROJ.t = 0;
  projCompute();
  projDraw();           // static view
  projUpdateChart();
}

// ── Sliders ───────────────────────────────────

function projBindSliders() {
  const ids = ['proj-vel', 'proj-angle', 'proj-gravity'];

  ids.forEach(id => {
    document.getElementById(id).addEventListener('input', () => {
      PROJ.v0      = +document.getElementById('proj-vel').value;
      PROJ.angle   = +document.getElementById('proj-angle').value;
      PROJ.gravity = +document.getElementById('proj-gravity').value;

      document.getElementById('proj-vel-val').textContent     = PROJ.v0;
      document.getElementById('proj-angle-val').textContent   = PROJ.angle;
      document.getElementById('proj-gravity-val').textContent = PROJ.gravity;

      if (!PROJ.running) {
        projCompute();
        projDraw();
        projUpdateChart();
      }
    });
  });
}

// ── Chart.js trajectory chart ─────────────────

function projInitChart() {
  const ctx = document.getElementById('proj-chart').getContext('2d');
  const pts = projBuildTrajectory(PROJ.v0, PROJ.angle, PROJ.gravity, 100);

  PROJ.chart = new Chart(ctx, {
    type: 'line',
    data: {
      datasets: [{
        label: 'Height (m)',
        data: pts.map(p => ({ x: +p.x.toFixed(2), y: +p.y.toFixed(2) })),
        borderColor: '#3b82f6',
        backgroundColor: 'rgba(59,130,246,0.08)',
        borderWidth: 2,
        pointRadius: 0,
        fill: true,
        tension: 0.3,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#0d1226',
          borderColor: 'rgba(255,255,255,0.1)',
          borderWidth: 1,
          titleColor: '#94a3b8',
          bodyColor: '#e2e8f0',
          callbacks: {
            label: ctx => `x: ${ctx.raw.x} m,  y: ${ctx.raw.y} m`,
          }
        }
      },
      scales: {
        x: {
          type: 'linear',
          title: { display: true, text: 'Distance (m)', color: '#64748b', font: { size: 11 } },
          grid:  { color: 'rgba(255,255,255,0.05)' },
          ticks: { color: '#475569', font: { size: 10 } },
        },
        y: {
          min: 0,
          title: { display: true, text: 'Height (m)', color: '#64748b', font: { size: 11 } },
          grid:  { color: 'rgba(255,255,255,0.05)' },
          ticks: { color: '#475569', font: { size: 10 } },
        }
      }
    },
    plugins: [{
      id: 'darkBg',
      beforeDraw(chart) {
        const c = chart.canvas.getContext('2d');
        c.save();
        c.globalCompositeOperation = 'destination-over';
        c.fillStyle = '#0d1226';
        c.fillRect(0, 0, chart.width, chart.height);
        c.restore();
      }
    }]
  });
}

function projUpdateChart() {
  if (!PROJ.chart) return;
  const pts = projBuildTrajectory(PROJ.v0, PROJ.angle, PROJ.gravity, 100);
  PROJ.chart.data.datasets[0].data = pts.map(p => ({
    x: +p.x.toFixed(2),
    y: +p.y.toFixed(2),
  }));
  PROJ.chart.update('none');
}

// ── Init ──────────────────────────────────────

function projInit() {
  PROJ.canvas        = document.getElementById('proj-canvas');
  PROJ.ctx           = PROJ.canvas.getContext('2d');
  PROJ.canvas.width  = PROJ.canvas.offsetWidth || 800;
  PROJ.canvas.height = 330;

  projBindSliders();
  projCompute();
  projDraw();
  projInitChart();

  document.getElementById('proj-launch').addEventListener('click', projLaunch);
  document.getElementById('proj-reset').addEventListener('click', projReset);
}


// ════════════════════════════════════════════════
// PENDULUM SIMULATOR
// ════════════════════════════════════════════════

const PEND = {
  canvas:      null,
  ctx:         null,
  animId:      null,
  running:     false,
  initialized: false,

  // Physics params
  L:       1.0,    // meters
  theta0:  30 * Math.PI / 180,   // initial angle (radians)
  gravity: 9.8,    // m/s²

  // Integration state
  theta: 30 * Math.PI / 180,
  omega: 0,        // angular velocity (rad/s)
  dt:    1 / 120,  // time step
};

// ── Physics ───────────────────────────────────

function pendPeriod() {
  return 2 * Math.PI * Math.sqrt(PEND.L / PEND.gravity);
}

function pendStep() {
  // 4th-order Runge-Kutta for accuracy (exact equation, not small-angle approx)
  const k = PEND.gravity / PEND.L;
  const dt = PEND.dt;

  function deriv(th, om) {
    return { dth: om, dom: -k * Math.sin(th) };
  }

  const d1 = deriv(PEND.theta, PEND.omega);
  const d2 = deriv(PEND.theta + 0.5 * dt * d1.dth, PEND.omega + 0.5 * dt * d1.dom);
  const d3 = deriv(PEND.theta + 0.5 * dt * d2.dth, PEND.omega + 0.5 * dt * d2.dom);
  const d4 = deriv(PEND.theta + dt * d3.dth, PEND.omega + dt * d3.dom);

  PEND.theta += (dt / 6) * (d1.dth + 2 * d2.dth + 2 * d3.dth + d4.dth);
  PEND.omega += (dt / 6) * (d1.dom + 2 * d2.dom + 2 * d3.dom + d4.dom);
}

// ── Draw ──────────────────────────────────────

function pendDraw() {
  const ctx = PEND.ctx;
  const W   = PEND.canvas.width;
  const H   = PEND.canvas.height;

  // Background
  ctx.fillStyle = '#07091a';
  ctx.fillRect(0, 0, W, H);

  const pivotX = W / 2;
  const pivotY = 70;

  // Scale so pendulum always fits: visual length fits in available space
  const availH  = H - pivotY - 55;
  const maxSwing = Math.max(Math.abs(PEND.theta0), 0.05);
  const availW   = (W / 2 - 40) / Math.sin(maxSwing);
  const scale    = Math.min(availH / PEND.L, availW / PEND.L, 200);

  const armLen = PEND.L * scale;  // pixels

  // Bob position
  const bobX = pivotX + Math.sin(PEND.theta) * armLen;
  const bobY = pivotY + Math.cos(PEND.theta) * armLen;

  // Ceiling bar
  ctx.fillStyle = 'rgba(148,163,184,0.2)';
  ctx.fillRect(pivotX - 50, pivotY - 8, 100, 8);

  // Vertical dashed reference line
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(pivotX, pivotY);
  ctx.lineTo(pivotX, pivotY + armLen + 20);
  ctx.stroke();
  ctx.setLineDash([]);

  // Angle arc (shows initial angle range)
  if (Math.abs(PEND.theta0) > 0.02) {
    ctx.beginPath();
    ctx.arc(pivotX, pivotY, 50, Math.PI / 2 - Math.abs(PEND.theta0), Math.PI / 2);
    ctx.strokeStyle = 'rgba(245,158,11,0.25)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Pendulum string / rod
  ctx.beginPath();
  ctx.moveTo(pivotX, pivotY);
  ctx.lineTo(bobX, bobY);
  ctx.strokeStyle = 'rgba(148,163,184,0.65)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Bob glow
  const grd = ctx.createRadialGradient(bobX, bobY, 0, bobX, bobY, 22);
  grd.addColorStop(0, 'rgba(6,182,212,0.45)');
  grd.addColorStop(1, 'rgba(6,182,212,0)');
  ctx.fillStyle = grd;
  ctx.beginPath();
  ctx.arc(bobX, bobY, 22, 0, Math.PI * 2);
  ctx.fill();

  // Bob
  const bobR = Math.max(10, Math.min(16, armLen * 0.06 + 10));
  ctx.fillStyle = '#06b6d4';
  ctx.beginPath();
  ctx.arc(bobX, bobY, bobR, 0, Math.PI * 2);
  ctx.fill();

  // Bob highlight
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.arc(bobX - bobR * 0.28, bobY - bobR * 0.3, bobR * 0.3, 0, Math.PI * 2);
  ctx.fill();

  // Pivot pin
  ctx.fillStyle = '#64748b';
  ctx.beginPath();
  ctx.arc(pivotX, pivotY, 5, 0, Math.PI * 2);
  ctx.fill();

  // On-canvas readout
  const thetaDeg = (PEND.theta * 180 / Math.PI).toFixed(1);
  const T = pendPeriod();
  ctx.fillStyle = 'rgba(148,163,184,0.55)';
  ctx.font = '11px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('T = ' + T.toFixed(3) + ' s', 14, H - 30);
  ctx.fillText('θ = ' + thetaDeg + '°',       14, H - 14);
}

// ── Update result panel ───────────────────────

function pendUpdateResults() {
  const T  = pendPeriod();
  const deg = (PEND.theta * 180 / Math.PI).toFixed(1);
  document.getElementById('pend-period').textContent    = T.toFixed(3) + ' s';
  document.getElementById('pend-freq').textContent      = (1 / T).toFixed(3) + ' Hz';
  document.getElementById('pend-angle-now').textContent = deg + '°';
}

// ── Animation loop ────────────────────────────

function pendLoop() {
  // Run multiple steps per frame for smoother physics at high gravity/short L
  const stepsPerFrame = 4;
  for (let i = 0; i < stepsPerFrame; i++) pendStep();
  pendDraw();
  pendUpdateResults();
  PEND.animId = requestAnimationFrame(pendLoop);
}

function pendStart() {
  if (PEND.running) return;
  PEND.running = true;
  PEND.animId = requestAnimationFrame(pendLoop);
  document.getElementById('pend-start').textContent = '⏸ Pause';
}

function pendPause() {
  cancelAnimationFrame(PEND.animId);
  PEND.running = false;
  document.getElementById('pend-start').textContent = '▶ Resume';
}

function pendReset() {
  cancelAnimationFrame(PEND.animId);
  PEND.running = false;
  PEND.theta   = PEND.theta0;
  PEND.omega   = 0;
  document.getElementById('pend-start').textContent = '▶ Start';
  pendDraw();
  pendUpdateResults();
}

// ── Sliders ───────────────────────────────────

function pendBindSliders() {
  const sliderIds = ['pend-length', 'pend-angle', 'pend-gravity'];

  sliderIds.forEach(id => {
    document.getElementById(id).addEventListener('input', () => {
      const wasRunning = PEND.running;
      if (wasRunning) pendPause();

      PEND.L       = +document.getElementById('pend-length').value;
      PEND.theta0  = +document.getElementById('pend-angle').value * Math.PI / 180;
      PEND.gravity = +document.getElementById('pend-gravity').value;

      // Reset to new initial conditions
      PEND.theta = PEND.theta0;
      PEND.omega = 0;

      document.getElementById('pend-length-val').textContent =
        parseFloat(document.getElementById('pend-length').value).toFixed(1);
      document.getElementById('pend-angle-val').textContent  =
        document.getElementById('pend-angle').value;
      document.getElementById('pend-gravity-val').textContent =
        document.getElementById('pend-gravity').value;

      pendDraw();
      pendUpdateResults();

      if (wasRunning) pendStart();
    });
  });
}

// ── Init ──────────────────────────────────────

function pendInit() {
  PEND.canvas        = document.getElementById('pend-canvas');
  PEND.ctx           = PEND.canvas.getContext('2d');
  PEND.canvas.width  = PEND.canvas.offsetWidth || 700;
  PEND.canvas.height = 400;
  PEND.initialized   = true;

  pendBindSliders();
  pendDraw();
  pendUpdateResults();

  document.getElementById('pend-start').addEventListener('click', () => {
    if (PEND.running) pendPause(); else pendStart();
  });

  document.getElementById('pend-reset').addEventListener('click', pendReset);
}


// ════════════════════════════════════════════════
// BOOT
// ════════════════════════════════════════════════

window.addEventListener('load', () => {
  projInit();
  // Pendulum inits lazily on first tab click
});

window.addEventListener('resize', () => {
  if (PROJ.canvas) {
    const w = PROJ.canvas.parentElement.clientWidth;
    if (w > 0) {
      PROJ.canvas.width = w;
      projCompute();
      projDraw(PROJ.running ? PROJ.t : undefined);
    }
  }
  if (PEND.canvas && PEND.initialized) {
    const w = PEND.canvas.parentElement.clientWidth;
    if (w > 0) {
      PEND.canvas.width = w;
      pendDraw();
    }
  }
});
