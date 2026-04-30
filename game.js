const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const hud = document.getElementById("hud");
const refreshArenaBtn = document.getElementById("refreshArenaBtn");

const WORLD_SIZE = 22;
const FOV = Math.PI / 3;
const MAX_VIEW_DISTANCE = 26;

const state = {
  keys: {
    ArrowUp: false,
    ArrowDown: false,
    ArrowLeft: false,
    ArrowRight: false,
    Space: false,
  },
  player: {
    x: 4,
    y: 4,
    angle: 0.35,
    hp: 100,
    fireCooldown: 0,
    score: 0,
    shots: 0,
    hits: 0,
    evades: 0,
    lastX: 4,
    lastY: 4,
    moveMomentum: 0,
  },
  bot: {
    x: 16,
    y: 16,
    hp: 100,
    fireCooldown: 0,
    respawnTimer: 0,
    hitFlash: 0,
    flinch: 0,
    aimLock: 0,
  },
  effects: {
    hitMarker: 0,
    muzzleFlash: 0,
    screenShake: 0,
    particles: [],
    enemyTracer: null,
    damageOverlay: 0,
    evadeText: "",
    evadeTextTimer: 0,
    incomingHint: 0,
  },
  gameOver: false,
  time: 0,
  difficultyLabel: "HARD",
};

function resetGame() {
  state.player.x = 4;
  state.player.y = 4;
  state.player.angle = 0.35;
  state.player.hp = 100;
  state.player.fireCooldown = 0;
  state.player.score = 0;
  state.player.shots = 0;
  state.player.hits = 0;
  state.player.evades = 0;
  state.player.lastX = 4;
  state.player.lastY = 4;
  state.player.moveMomentum = 0;

  state.bot.x = 16;
  state.bot.y = 16;
  state.bot.hp = 100;
  state.bot.fireCooldown = 0;
  state.bot.respawnTimer = 0;
  state.bot.hitFlash = 0;
  state.bot.flinch = 0;
  state.bot.aimLock = 0;

  state.effects.hitMarker = 0;
  state.effects.muzzleFlash = 0;
  state.effects.screenShake = 0;
  state.effects.particles = [];
  state.effects.enemyTracer = null;
  state.effects.damageOverlay = 0;
  state.effects.evadeText = "";
  state.effects.evadeTextTimer = 0;
  state.effects.incomingHint = 0;

  state.time = 0;
  state.gameOver = false;
}

function normalizeAngle(a) {
  while (a < -Math.PI) a += Math.PI * 2;
  while (a > Math.PI) a -= Math.PI * 2;
  return a;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function isWall(x, y) {
  if (x < 1 || y < 1 || x > WORLD_SIZE - 1 || y > WORLD_SIZE - 1) return true;
  return false;
}

function canMoveTo(x, y) {
  return !isWall(x, y);
}

function lineHitsTarget(shooter, target, range = 18) {
  const dx = target.x - shooter.x;
  const dy = target.y - shooter.y;
  const dist = Math.hypot(dx, dy);
  if (dist > range) return false;

  const aimAngle = shooter.angle;
  const targetAngle = Math.atan2(dy, dx);
  const diff = Math.abs(normalizeAngle(targetAngle - aimAngle));
  return diff < 0.09;
}

function damagePlayer(amount) {
  state.player.hp = clamp(state.player.hp - amount, 0, 100);
  state.effects.screenShake = Math.max(state.effects.screenShake, 0.2);
  state.effects.damageOverlay = Math.max(state.effects.damageOverlay, 0.32);
  if (state.player.hp === 0) {
    state.gameOver = true;
  }
}

function damageBot(amount) {
  state.bot.hitFlash = 0.22;
  state.bot.flinch = 0.2;
  state.effects.hitMarker = 0.2;
  state.effects.screenShake = Math.max(state.effects.screenShake, 0.13);
  state.bot.hp = clamp(state.bot.hp - amount, 0, 100);
  if (state.bot.hp === 0) {
    state.player.score += 1;
    state.bot.respawnTimer = 1.8;
    state.bot.x = 16;
    state.bot.y = 16;
    state.bot.hp = 100;
    state.bot.hitFlash = 0;
    state.bot.flinch = 0;
  }
}

function spawnHitParticles(target) {
  for (let i = 0; i < 9; i += 1) {
    const spread = (Math.random() - 0.5) * 0.9;
    state.effects.particles.push({
      x: target.x + spread * 0.16,
      y: target.y + spread * 0.16,
      vx: (Math.random() - 0.5) * 3.5,
      vy: (Math.random() - 0.5) * 3.5,
      life: 0.35 + Math.random() * 0.3,
      maxLife: 0.65,
    });
  }
}

function updatePlayer(dt) {
  const moveSpeed = 4.2;
  const turnSpeed = 2.3;
  const player = state.player;

  if (state.keys.ArrowLeft) player.angle -= turnSpeed * dt;
  if (state.keys.ArrowRight) player.angle += turnSpeed * dt;

  let move = 0;
  if (state.keys.ArrowUp) move += 1;
  if (state.keys.ArrowDown) move -= 1;

  const nx = player.x + Math.cos(player.angle) * move * moveSpeed * dt;
  const ny = player.y + Math.sin(player.angle) * move * moveSpeed * dt;

  if (canMoveTo(nx, player.y)) player.x = nx;
  if (canMoveTo(player.x, ny)) player.y = ny;

  player.x = clamp(player.x, 1.01, WORLD_SIZE - 1.01);
  player.y = clamp(player.y, 1.01, WORLD_SIZE - 1.01);
  player.fireCooldown = Math.max(0, player.fireCooldown - dt);
  const movedDist = distance(player.lastX, player.lastY, player.x, player.y);
  const moveSpeedNow = movedDist / Math.max(dt, 0.0001);
  player.moveMomentum = clamp(moveSpeedNow / 4.4, 0, 1);
  player.lastX = player.x;
  player.lastY = player.y;
  state.effects.hitMarker = Math.max(0, state.effects.hitMarker - dt);
  state.effects.muzzleFlash = Math.max(0, state.effects.muzzleFlash - dt);
  state.effects.screenShake = Math.max(0, state.effects.screenShake - dt);
  state.effects.damageOverlay = Math.max(0, state.effects.damageOverlay - dt);
  state.effects.evadeTextTimer = Math.max(0, state.effects.evadeTextTimer - dt);
  state.effects.incomingHint = Math.max(0, state.effects.incomingHint - dt);

  if (state.keys.Space && player.fireCooldown <= 0 && !state.gameOver) {
    player.fireCooldown = 0.22;
    player.shots += 1;
    state.effects.muzzleFlash = 0.09;
    state.effects.screenShake = Math.max(state.effects.screenShake, 0.08);
    if (lineHitsTarget(player, state.bot)) {
      player.hits += 1;
      damageBot(25);
      spawnHitParticles(state.bot);
    }
  }
}

function updateBot(dt) {
  const bot = state.bot;
  if (bot.respawnTimer > 0) {
    bot.respawnTimer -= dt;
    return;
  }

  const dx = state.player.x - bot.x;
  const dy = state.player.y - bot.y;
  const dist = Math.hypot(dx, dy);
  const desiredAngle = Math.atan2(dy, dx);
  const phase = state.time;

  // Hard mode movement: faster pressure, irregular strafing, and fewer idle moments.
  const orbitAngle = desiredAngle + Math.sin(phase * 2.6) * 1.25 + Math.cos(phase * 1.3) * 0.35;
  const moveSpeed = dist > 7 ? 4.2 : 3.1;
  const nx = bot.x + Math.cos(orbitAngle) * moveSpeed * dt;
  const ny = bot.y + Math.sin(orbitAngle) * moveSpeed * dt;

  if (canMoveTo(nx, bot.y)) bot.x = nx;
  if (canMoveTo(bot.x, ny)) bot.y = ny;

  bot.x = clamp(bot.x, 1.1, WORLD_SIZE - 1.1);
  bot.y = clamp(bot.y, 1.1, WORLD_SIZE - 1.1);
  bot.fireCooldown = Math.max(0, bot.fireCooldown - dt);
  bot.hitFlash = Math.max(0, bot.hitFlash - dt);
  bot.flinch = Math.max(0, bot.flinch - dt);
  bot.aimLock = Math.max(0, bot.aimLock - dt);

  if (dist < 15.5 && bot.fireCooldown <= 0) {
    bot.fireCooldown = dist < 6 ? 0.34 : 0.52;
    bot.aimLock = 0.25;
    state.effects.incomingHint = 0.28;
    // Hard mode accuracy: stronger tracking, especially at close range.
    const accuracy = clamp(1.1 - dist / 14, 0.35, 0.93);
    const dodgeChance = clamp(state.player.moveMomentum * 0.75 + 0.08, 0.08, 0.78);
    const wasDodged = Math.random() < dodgeChance;
    state.effects.enemyTracer = {
      life: 0.12,
      maxLife: 0.12,
      hit: !wasDodged,
      missOffset: wasDodged ? (Math.random() - 0.5) * 220 : 0,
      fromSide: Math.sign(normalizeAngle(Math.atan2(dy, dx) - state.player.angle)) || 1,
    };

    if (!wasDodged && Math.random() < accuracy) {
      damagePlayer(dist < 7 ? 22 : 16);
    } else if (wasDodged) {
      state.player.evades += 1;
      state.effects.evadeText = "Evaded!";
      state.effects.evadeTextTimer = 0.45;
      state.effects.screenShake = Math.max(state.effects.screenShake, 0.05);
    }
  }
}

function updateParticles(dt) {
  const next = [];
  for (const p of state.effects.particles) {
    p.life -= dt;
    if (p.life <= 0) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    next.push(p);
  }
  state.effects.particles = next;
  if (state.effects.enemyTracer) {
    state.effects.enemyTracer.life -= dt;
    if (state.effects.enemyTracer.life <= 0) {
      state.effects.enemyTracer = null;
    }
  }
}

function castRay(rayAngle) {
  const step = 0.03;
  let depth = 0;
  while (depth < MAX_VIEW_DISTANCE) {
    const x = state.player.x + Math.cos(rayAngle) * depth;
    const y = state.player.y + Math.sin(rayAngle) * depth;
    if (isWall(x, y)) {
      return depth;
    }
    depth += step;
  }
  return MAX_VIEW_DISTANCE;
}

function renderWorld() {
  const w = canvas.width;
  const h = canvas.height;
  const horizon = Math.floor(h * 0.5);

  ctx.fillStyle = "#111827";
  ctx.fillRect(0, 0, w, horizon);
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(0, horizon, w, h - horizon);

  for (let x = 0; x < w; x++) {
    const cameraX = (x / w) * 2 - 1;
    const rayAngle = state.player.angle + cameraX * (FOV / 2);
    const dist = castRay(rayAngle);

    const corrected = dist * Math.cos(rayAngle - state.player.angle);
    const wallHeight = Math.min(h, h / Math.max(corrected, 0.001));
    const yStart = (h - wallHeight) / 2;
    const shade = clamp(220 - corrected * 16, 30, 220);
    ctx.fillStyle = `rgb(${shade}, ${shade}, ${shade + 8})`;
    ctx.fillRect(x, yStart, 1, wallHeight);
  }
}

function renderBot() {
  const bot = state.bot;
  if (bot.respawnTimer > 0) return;

  const dx = bot.x - state.player.x;
  const dy = bot.y - state.player.y;
  const dist = Math.hypot(dx, dy);
  const angleToBot = Math.atan2(dy, dx);
  const rel = normalizeAngle(angleToBot - state.player.angle);
  if (Math.abs(rel) > FOV / 2 + 0.1) return;

  const screenX = ((rel / (FOV / 2)) * 0.5 + 0.5) * canvas.width;
  const size = clamp(420 / dist, 18, 300);
  const flinchOffset = state.bot.flinch > 0 ? size * 0.09 : 0;
  const y = canvas.height * 0.5 - size * 0.5 + flinchOffset;
  const pulse = Math.sin(state.time * 11) * size * 0.018;
  const hitMix = state.bot.hitFlash / 0.22;

  // Legs
  ctx.fillStyle = "#7f1d1d";
  ctx.fillRect(screenX - size * 0.2, y + size * 0.64, size * 0.12, size * 0.34);
  ctx.fillRect(screenX + size * 0.08, y + size * 0.64, size * 0.12, size * 0.34);

  // Torso and armor
  ctx.fillStyle = hitMix > 0 ? "#f87171" : "#b91c1c";
  ctx.fillRect(screenX - size * 0.24, y + size * 0.22, size * 0.48, size * 0.47);
  ctx.fillStyle = "#6b7280";
  ctx.fillRect(screenX - size * 0.2, y + size * 0.3, size * 0.4, size * 0.27);
  ctx.fillStyle = "#ef4444";
  ctx.fillRect(screenX - size * 0.025, y + size * 0.31, size * 0.05, size * 0.25);

  // Shoulders/arms
  ctx.fillStyle = "#991b1b";
  ctx.fillRect(screenX - size * 0.34, y + size * 0.3, size * 0.1, size * 0.31);
  ctx.fillRect(screenX + size * 0.24, y + size * 0.3, size * 0.1, size * 0.31);

  // Weapon in enemy hand
  ctx.fillStyle = "#111827";
  ctx.fillRect(screenX + size * 0.26, y + size * 0.42, size * 0.18, size * 0.07);
  ctx.fillStyle = "#374151";
  ctx.fillRect(screenX + size * 0.42, y + size * 0.44, size * 0.11, size * 0.03);

  // Head and face
  ctx.fillStyle = hitMix > 0 ? "#fee2e2" : "#fca5a5";
  ctx.fillRect(screenX - size * 0.12, y + size * 0.04, size * 0.24, size * 0.2);
  ctx.fillStyle = "#111827";
  ctx.fillRect(screenX - size * 0.07, y + size * 0.11, size * 0.04, size * 0.03);
  ctx.fillRect(screenX + size * 0.03, y + size * 0.11, size * 0.04, size * 0.03);
  ctx.fillStyle = "#7f1d1d";
  ctx.fillRect(screenX - size * 0.08, y + size * 0.17 + pulse, size * 0.16, size * 0.018);

  // Health bar above enemy.
  ctx.fillStyle = "#334155";
  ctx.fillRect(screenX - 34, y - 14, 68, 8);
  ctx.fillStyle = "#22c55e";
  ctx.fillRect(screenX - 34, y - 14, 68 * (bot.hp / 100), 8);
}

function renderHitParticles() {
  for (const p of state.effects.particles) {
    const dx = p.x - state.player.x;
    const dy = p.y - state.player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.2) continue;
    const rel = normalizeAngle(Math.atan2(dy, dx) - state.player.angle);
    if (Math.abs(rel) > FOV / 2 + 0.12) continue;
    const screenX = ((rel / (FOV / 2)) * 0.5 + 0.5) * canvas.width;
    const screenY = canvas.height * 0.5 - 50 / dist;
    const size = clamp(14 / dist, 1.5, 8);
    const alpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = `rgba(239, 68, 68, ${alpha})`;
    ctx.fillRect(screenX - size / 2, screenY - size / 2, size, size);
  }
}

function renderWeapon() {
  const w = canvas.width;
  const h = canvas.height;
  const recoilKick = state.effects.muzzleFlash > 0 ? 18 : 0;
  const sway = Math.sin(state.time * 4.8) * 2.4;
  const gunX = w * 0.57;
  const gunY = h * 0.72 + recoilKick + sway;

  const bodyGrad = ctx.createLinearGradient(gunX - 90, gunY, gunX + 170, gunY + 80);
  bodyGrad.addColorStop(0, "#111827");
  bodyGrad.addColorStop(0.55, "#374151");
  bodyGrad.addColorStop(1, "#0b1220");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(gunX - 165, gunY + 142);
  ctx.lineTo(gunX - 72, gunY + 92);
  ctx.lineTo(gunX + 145, gunY + 82);
  ctx.lineTo(gunX + 180, gunY + 122);
  ctx.lineTo(gunX - 82, gunY + 182);
  ctx.closePath();
  ctx.fill();

  const upperGrad = ctx.createLinearGradient(gunX - 30, gunY + 50, gunX + 170, gunY + 48);
  upperGrad.addColorStop(0, "#4b5563");
  upperGrad.addColorStop(1, "#1f2937");
  ctx.fillStyle = upperGrad;
  ctx.beginPath();
  ctx.moveTo(gunX - 12, gunY + 72);
  ctx.lineTo(gunX + 165, gunY + 69);
  ctx.lineTo(gunX + 190, gunY + 92);
  ctx.lineTo(gunX + 2, gunY + 98);
  ctx.closePath();
  ctx.fill();

  // Barrel with perspective taper.
  const barrelGrad = ctx.createLinearGradient(gunX + 120, gunY + 82, gunX + 250, gunY + 84);
  barrelGrad.addColorStop(0, "#6b7280");
  barrelGrad.addColorStop(1, "#1f2937");
  ctx.fillStyle = barrelGrad;
  ctx.beginPath();
  ctx.moveTo(gunX + 135, gunY + 85);
  ctx.lineTo(gunX + 248, gunY + 82);
  ctx.lineTo(gunX + 248, gunY + 96);
  ctx.lineTo(gunX + 132, gunY + 102);
  ctx.closePath();
  ctx.fill();

  // Front sight and muzzle opening.
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(gunX + 241, gunY + 84, 14, 10);
  ctx.fillStyle = "#94a3b8";
  ctx.fillRect(gunX + 160, gunY + 67, 12, 8);

  // Grip and trigger guard.
  ctx.fillStyle = "#0b1220";
  ctx.beginPath();
  ctx.moveTo(gunX - 16, gunY + 118);
  ctx.lineTo(gunX + 20, gunY + 113);
  ctx.lineTo(gunX + 14, gunY + 187);
  ctx.lineTo(gunX - 26, gunY + 194);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#64748b";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(gunX + 30, gunY + 120, 14, Math.PI * 0.1, Math.PI * 1.25);
  ctx.stroke();

  // Ejection port accent.
  ctx.fillStyle = "#111827";
  ctx.fillRect(gunX + 48, gunY + 92, 36, 8);
  ctx.fillStyle = "#9ca3af";
  ctx.fillRect(gunX + 84, gunY + 92, 6, 8);

  if (state.effects.muzzleFlash > 0) {
    const alpha = clamp(state.effects.muzzleFlash / 0.09, 0, 1);
    ctx.fillStyle = `rgba(253, 224, 71, ${alpha * 0.95})`;
    ctx.beginPath();
    ctx.moveTo(gunX + 255, gunY + 88);
    ctx.lineTo(gunX + 288, gunY + 70);
    ctx.lineTo(gunX + 288, gunY + 104);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.85})`;
    ctx.fillRect(gunX + 251, gunY + 85, 9, 8);
  }
}

function renderCrosshair() {
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const recoil = state.effects.muzzleFlash > 0 ? 12 : 0;
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 8 - recoil, cy);
  ctx.lineTo(cx - 2, cy);
  ctx.moveTo(cx + 2, cy);
  ctx.lineTo(cx + 8 + recoil, cy);
  ctx.moveTo(cx, cy - 8 - recoil);
  ctx.lineTo(cx, cy - 2);
  ctx.moveTo(cx, cy + 2);
  ctx.lineTo(cx, cy + 8 + recoil);
  ctx.stroke();
}

function renderHitMarker() {
  if (state.effects.hitMarker <= 0) return;
  const alpha = clamp(state.effects.hitMarker / 0.2, 0, 1);
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const s = 11;
  ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - s, cy - s);
  ctx.lineTo(cx - s * 0.35, cy - s * 0.35);
  ctx.moveTo(cx + s, cy - s);
  ctx.lineTo(cx + s * 0.35, cy - s * 0.35);
  ctx.moveTo(cx - s, cy + s);
  ctx.lineTo(cx - s * 0.35, cy + s * 0.35);
  ctx.moveTo(cx + s, cy + s);
  ctx.lineTo(cx + s * 0.35, cy + s * 0.35);
  ctx.stroke();
}

function renderEnemyShotFeedback() {
  const tracer = state.effects.enemyTracer;
  if (!tracer) return;
  const alpha = clamp(tracer.life / tracer.maxLife, 0, 1);
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const endX = tracer.hit ? cx : cx + tracer.missOffset;
  const endY = tracer.hit ? cy : cy + (Math.random() - 0.5) * 60;

  ctx.strokeStyle = tracer.hit
    ? `rgba(248, 113, 113, ${alpha})`
    : `rgba(251, 191, 36, ${alpha})`;
  ctx.lineWidth = tracer.hit ? 3 : 2;
  ctx.beginPath();
  ctx.moveTo(
    tracer.fromSide > 0 ? canvas.width * 0.92 : canvas.width * 0.08,
    canvas.height * 0.3
  );
  ctx.lineTo(endX, endY);
  ctx.stroke();

  if (state.effects.incomingHint > 0) {
    const hintAlpha = clamp(state.effects.incomingHint / 0.28, 0, 1);
    ctx.fillStyle = `rgba(251, 191, 36, ${hintAlpha * 0.85})`;
    ctx.font = "bold 18px Arial";
    ctx.textAlign = "center";
    ctx.fillText("INCOMING FIRE - MOVE!", cx, canvas.height * 0.22);
  }

  if (state.effects.evadeTextTimer > 0) {
    const eAlpha = clamp(state.effects.evadeTextTimer / 0.45, 0, 1);
    ctx.fillStyle = `rgba(134, 239, 172, ${eAlpha})`;
    ctx.font = "bold 20px Arial";
    ctx.textAlign = "center";
    ctx.fillText(state.effects.evadeText, cx, cy + 42);
  }
}

function renderDamageOverlay() {
  if (state.effects.damageOverlay <= 0) return;
  const a = clamp(state.effects.damageOverlay / 0.32, 0, 1) * 0.42;
  ctx.fillStyle = `rgba(239, 68, 68, ${a})`;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function renderGameOver() {
  if (!state.gameOver) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#f8fafc";
  ctx.textAlign = "center";
  ctx.font = "bold 44px Arial";
  ctx.fillText("GAME OVER", w / 2, h / 2 - 10);
  ctx.font = "20px Arial";
  ctx.fillText("Refresh to play again", w / 2, h / 2 + 32);
}

function render() {
  const shakeMag = state.effects.screenShake * 7;
  const shakeX = (Math.random() - 0.5) * shakeMag;
  const shakeY = (Math.random() - 0.5) * shakeMag;
  ctx.save();
  ctx.translate(shakeX, shakeY);
  renderWorld();
  renderBot();
  renderHitParticles();
  renderCrosshair();
  renderHitMarker();
  renderEnemyShotFeedback();
  renderWeapon();
  renderDamageOverlay();
  renderGameOver();
  ctx.restore();
}

function updateHud() {
  const playerHp = state.player.hp;
  const enemyHp = state.bot.hp;
  const accuracy = state.player.shots > 0 ? Math.round((state.player.hits / state.player.shots) * 100) : 0;
  const enemyState = state.bot.respawnTimer > 0 ? "Respawning" : enemyHp < 35 ? "Enraged" : "Hunting";
  const defense = Math.round(state.player.moveMomentum * 100);
  const lockText = state.bot.aimLock > 0 ? "Locked" : "Searching";

  hud.innerHTML = `
    <div class="hud-panel hud-main">
      <div class="hud-stats">
        <div><span class="hud-label">Score</span>${state.player.score}</div>
        <div><span class="hud-label">Time</span>${Math.floor(state.time)}s</div>
        <div><span class="hud-label">Aim</span>${accuracy}%</div>
        <div><span class="hud-label">Evades</span>${state.player.evades}</div>
      </div>
      <div class="bar-row">
        <div class="bar-caption">Player HP: ${playerHp}</div>
        <div class="bar-bg"><div class="bar-fill bar-fill-player" style="width:${playerHp}%"></div></div>
      </div>
      <div class="bar-row">
        <div class="bar-caption">Enemy HP: ${enemyHp}</div>
        <div class="bar-bg"><div class="bar-fill bar-fill-enemy" style="width:${enemyHp}%"></div></div>
      </div>
    </div>
    <div class="hud-right">
      <div class="hud-panel">Difficulty: <strong>${state.difficultyLabel}</strong></div>
      <div class="hud-panel ${enemyHp < 35 ? "danger" : ""}">Enemy State: <strong>${enemyState}</strong></div>
      <div class="hud-panel">Enemy Aim: <strong>${lockText}</strong></div>
      <div class="hud-panel">Defense Window: <strong>${defense}%</strong></div>
    </div>
  `;
}

function tick(timestamp) {
  if (!tick.lastTime) tick.lastTime = timestamp;
  const dt = Math.min(0.04, (timestamp - tick.lastTime) / 1000);
  tick.lastTime = timestamp;

  state.time += dt;
  if (!state.gameOver) {
    updatePlayer(dt);
    updateBot(dt);
    updateParticles(dt);
  }

  render();
  updateHud();
  requestAnimationFrame(tick);
}

window.addEventListener("keydown", (event) => {
  if (event.code === "Space") {
    state.keys.Space = true;
    event.preventDefault();
  }
  if (event.key in state.keys) {
    state.keys[event.key] = true;
    event.preventDefault();
  }
});

window.addEventListener("keyup", (event) => {
  if (event.code === "Space") {
    state.keys.Space = false;
    event.preventDefault();
  }
  if (event.key in state.keys) {
    state.keys[event.key] = false;
    event.preventDefault();
  }
});

refreshArenaBtn.addEventListener("click", () => {
  resetGame();
});

requestAnimationFrame(tick);
