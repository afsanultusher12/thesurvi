/* ======================================
   The Last Survivor – script.js
   Pure-vanilla conversion of App.tsx
   ====================================== */

// ---------- constants ----------
const CANVAS_WIDTH  = 800;
const CANVAS_HEIGHT = 450;
const GROUND_HEIGHT = 50;
const GRAVITY       = 0.25;
const JETPACK_FORCE = 0.5;
const MAX_FALL_SPEED = 6;

// ---------- DOM refs ----------
const canvas         = document.getElementById('gameCanvas');
const ctx            = canvas.getContext('2d');
const startOverlay   = document.getElementById('startOverlay');
const gameoverOverlay= document.getElementById('gameoverOverlay');
const btnStart       = document.getElementById('btnStart');
const btnRetry       = document.getElementById('btnRetry');
const elScore        = document.getElementById('finalScore');
const elDistance      = document.getElementById('finalDistance');
const elLevel        = document.getElementById('finalLevel');

// ---------- game state ----------
let gameState = 'start';   // 'start' | 'playing' | 'gameover'
let animFrameId = null;
let state = {};

function makeBubbles() {
  return Array.from({ length: 30 }, () => ({
    x: Math.random() * CANVAS_WIDTH,
    y: Math.random() * CANVAS_HEIGHT,
    size: Math.random() * 3 + 1,
    speedY: Math.random() * 1 + 0.5,
    phase: Math.random() * Math.PI * 2
  }));
}

function freshState() {
  return {
    player: { x: 100, y: 50, vy: 0, width: 34, height: 48, isGrounded: false, invulnerableUntil: 0 },
    keys: { up: false, down: false, right: false },
    obstacles: [],
    platforms: [],
    items: [],
    distance: 0, score: 0, lives: 3, level: 1, speed: 5, tick: 0,
    lastObstacleTick: 0, lastPlatformTick: 0,
    boosters: 0, isBoosting: false, boostDistanceLeft: 0,
    distanceSinceLastDamage: 0,
    brokenHeartAnim: { active: false, tick: 0, x: 0, y: 0 },
    bgDistances: { layer0: 0, layer1: 0, layer2: 0 },
    bubbles: makeBubbles()
  };
}

// ---------- collision ----------
function checkCollision(r1, r2) {
  return r1.x < r2.x + r2.w && r1.x + r1.w > r2.x &&
         r1.y < r2.y + r2.h && r1.y + r1.h > r2.y;
}

// ============================================================
//  UPDATE
// ============================================================
function update() {
  const s = state;
  s.tick++;

  // parallax
  s.bgDistances.layer0 += s.speed * 0.05;
  s.bgDistances.layer1 += s.speed * 0.15;
  s.bgDistances.layer2 += s.speed * 0.4;

  // bubbles
  s.bubbles.forEach(b => {
    b.y -= b.speedY;
    b.x -= s.speed * 0.2;
    if (b.y < -10) { b.y = CANVAS_HEIGHT + 10; b.x = Math.random() * CANVAS_WIDTH; }
    if (b.x < -10) { b.x = CANVAS_WIDTH + 10; }
  });

  // boost activation via ArrowRight / d key
  if (s.keys.right && s.boosters > 0 && !s.isBoosting) {
    s.isBoosting = true;
    s.boostDistanceLeft = 25;
    s.boosters--;
    s.keys.right = false;
  }

  // physics (same with or without boost)
  if (s.keys.up) s.player.vy -= JETPACK_FORCE;
  else            s.player.vy += GRAVITY;
  if (s.player.vy > MAX_FALL_SPEED)  s.player.vy = MAX_FALL_SPEED;
  if (s.player.vy < -MAX_FALL_SPEED) s.player.vy = -MAX_FALL_SPEED;
  s.player.y += s.player.vy;
  s.player.isGrounded = false;

  // ground
  if (s.player.y + s.player.height >= CANVAS_HEIGHT - GROUND_HEIGHT) {
    s.player.y = CANVAS_HEIGHT - GROUND_HEIGHT - s.player.height;
    if (s.tick > s.player.invulnerableUntil) {
      s.lives -= 2;
      s.player.invulnerableUntil = s.tick + 60;
      s.distanceSinceLastDamage = 0;
      s.brokenHeartAnim = { active: true, tick: s.tick, x: CANVAS_WIDTH / 2, y: 100 };
      s.items.push({ type: 'heart', x: CANVAS_WIDTH + 100, y: Math.random() * (CANVAS_HEIGHT - GROUND_HEIGHT - 100) + 50, width: 16, height: 16 });
    }
    s.player.vy = -8;
    s.player.isGrounded = false;
  }
  if (s.player.y < 0) { s.player.y = 0; s.player.vy = 0; }

  // platform landing
  s.platforms.forEach(p => {
    if (s.player.vy >= 0 &&
        s.player.y + s.player.height >= p.y &&
        s.player.y + s.player.height <= p.y + 15 &&
        s.player.x + s.player.width > p.x &&
        s.player.x < p.x + p.width) {
      s.player.y = p.y - s.player.height;
      s.player.vy = 0;
      s.player.isGrounded = true;
    }
  });

  // scroll everything leftward
  const moveSpeed = s.speed;
  s.obstacles.forEach(o => o.x -= moveSpeed);
  s.platforms.forEach(p => p.x -= moveSpeed);
  s.items.forEach(i => i.x -= moveSpeed);

  s.obstacles = s.obstacles.filter(o => o.x + o.width > -100);
  s.platforms = s.platforms.filter(p => p.x + p.width > -100);
  s.items     = s.items.filter(i => i.x + i.width > -100);

  // distance & score
  const distAdded = moveSpeed / 50;
  s.distance += distAdded;
  s.score    += moveSpeed / 10;

  // boost tracking
  if (s.isBoosting) {
    s.boostDistanceLeft -= distAdded;
    if (s.boostDistanceLeft <= 0) s.isBoosting = false;
  } else {
    s.distanceSinceLastDamage += distAdded;
    if (s.distanceSinceLastDamage >= 50) {
      if (s.lives === 3 && s.boosters < 5) s.boosters++;
      s.distanceSinceLastDamage = 0;
    }
  }

  // levelling
  const newLevel = Math.floor(s.distance / 50) + 1;
  if (newLevel > s.level) {
    s.level = newLevel;
    s.speed = Math.min(12, 5 + s.level * 0.4);
  }

  // spawn obstacles
  const obstacleInterval = Math.max(40, 100 - s.level * 5);
  if (s.tick - s.lastObstacleTick > obstacleInterval) {
    const r = Math.random();
    if (r < 0.35)
      s.obstacles.push({ type: 'mine', x: CANVAS_WIDTH, y: CANVAS_HEIGHT - GROUND_HEIGHT - 20, width: 30, height: 20 });
    else if (r < 0.7) {
      const yOff = Math.random() > 0.6 ? 70 : 30;
      s.obstacles.push({ type: 'fire', x: CANVAS_WIDTH, y: CANVAS_HEIGHT - GROUND_HEIGHT - yOff, width: 30, height: 30 });
    } else
      s.obstacles.push({ type: 'skull', x: CANVAS_WIDTH, y: Math.random() * (CANVAS_HEIGHT - GROUND_HEIGHT - 100) + 30, width: 35, height: 35 });
    s.lastObstacleTick = s.tick;
  }

  // spawn platforms & hearts
  if (s.tick - s.lastPlatformTick > 150) {
    if (Math.random() > 0.4)
      s.platforms.push({ x: CANVAS_WIDTH, y: Math.random() * 150 + 150, width: 120, height: 15 });
    if (Math.random() > 0.7)
      s.items.push({ type: 'heart', x: CANVAS_WIDTH + 60, y: Math.random() * (CANVAS_HEIGHT - GROUND_HEIGHT - 100) + 50, width: 16, height: 16 });
    s.lastPlatformTick = s.tick;
  }

  // collisions – obstacles
  const pr = { x: s.player.x, y: s.player.y, w: s.player.width, h: s.player.height };
  s.obstacles = s.obstacles.filter(obs => {
    if (checkCollision(pr, { x: obs.x + 5, y: obs.y + 5, w: obs.width - 10, h: obs.height - 10 })) {
      if (s.isBoosting) return false;  // destroy & no damage
      if (s.tick > s.player.invulnerableUntil) {
        if (obs.type === 'mine')       s.lives -= 3;
        else if (obs.type === 'skull') s.lives -= 2;
        else                           s.lives -= 1;
        s.player.invulnerableUntil = s.tick + 60;
        s.distanceSinceLastDamage = 0;
        s.brokenHeartAnim = { active: true, tick: s.tick, x: CANVAS_WIDTH / 2, y: 100 };
      }
      return false;
    }
    return true;
  });

  // collisions – items
  s.items = s.items.filter(item => {
    if (checkCollision(pr, { x: item.x, y: item.y, w: item.width, h: item.height })) {
      if (item.type === 'heart') s.lives = Math.min(3, s.lives + 1);
      return false;
    }
    return true;
  });
}

// ============================================================
//  DRAW HELPERS
// ============================================================
function drawPlayer(p, tick, boosting) {
  ctx.save(); ctx.translate(p.x, p.y);

  if (boosting) {
    ctx.beginPath();
    ctx.arc(p.width / 2, p.height / 2, p.width + 10 + Math.random() * 5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,255,255,0.15)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,255,255,0.8)'; ctx.stroke();
    ctx.fillStyle = '#00ffff';
    for (let i = 0; i < 6; i++) ctx.fillRect(p.width + 15 + Math.random() * 50, Math.random() * p.height, Math.random() * 30 + 10, 2);
    ctx.fillStyle = '#00ffff';
    ctx.beginPath(); ctx.moveTo(-20, p.height / 2); ctx.lineTo(p.width / 2, -15 - Math.random() * 20); ctx.lineTo(p.width + 20, p.height / 2); ctx.lineTo(p.width / 2, p.height + 15 + Math.random() * 20); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(-10, p.height / 2); ctx.lineTo(p.width / 2, -5 - Math.random() * 10); ctx.lineTo(p.width + 10, p.height / 2); ctx.lineTo(p.width / 2, p.height + 5 + Math.random() * 10); ctx.fill();
  }

  // cape
  ctx.fillStyle = '#ff0055';
  ctx.beginPath(); ctx.moveTo(10, 15);
  const capeFlap = Math.sin(tick * 0.4) * 8;
  ctx.lineTo(-20 + capeFlap, 45); ctx.lineTo(-5 + capeFlap, 48); ctx.lineTo(15, 25); ctx.fill();

  // body armor
  ctx.fillStyle = '#1a1a1a'; ctx.fillRect(10, 15, 16, 20);
  ctx.fillStyle = '#00ffff'; ctx.fillRect(12, 18, 4, 10); ctx.fillRect(20, 18, 4, 10);

  // head/hood
  ctx.fillStyle = '#0d0d0d'; ctx.fillRect(8, 0, 20, 18);
  ctx.fillStyle = '#00ffff'; ctx.fillRect(14, 6, 16, 4);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(18, 6, 8, 4);

  // legs
  ctx.fillStyle = '#1a1a1a';
  const legOff = Math.sin(tick * 0.4) * 8;
  ctx.fillRect(12 + legOff, 35, 6, 13);
  ctx.fillRect(18 - legOff, 35, 6, 13);

  // weapon
  ctx.fillStyle = '#333'; ctx.fillRect(20, 22, 20, 6);
  ctx.fillStyle = '#00ffff'; ctx.fillRect(40, 23, 10, 4);

  ctx.restore();
}

function drawMine(obs) {
  ctx.save(); ctx.translate(obs.x, obs.y);
  ctx.fillStyle = '#111'; ctx.fillRect(4, 8, 22, 12); ctx.fillRect(8, 4, 14, 4);
  ctx.fillStyle = '#888';
  ctx.fillRect(2, 10, 2, 4); ctx.fillRect(26, 10, 2, 4);
  ctx.fillRect(10, 0, 2, 4); ctx.fillRect(18, 0, 2, 4);
  if (Math.floor(Date.now() / 150) % 2 === 0) {
    ctx.fillStyle = '#ff0000'; ctx.fillRect(12, 6, 6, 4);
    ctx.fillStyle = 'rgba(255,0,0,0.4)'; ctx.fillRect(10, 4, 10, 8);
  } else {
    ctx.fillStyle = '#550000'; ctx.fillRect(12, 6, 6, 4);
  }
  ctx.restore();
}

function drawFire(obs, tick) {
  ctx.save(); ctx.translate(obs.x, obs.y);
  const h = obs.height, w = obs.width;
  ctx.fillStyle = '#ff0000'; ctx.fillRect(0, h - 8, w, 8);
  ctx.fillStyle = '#ff6600'; ctx.fillRect(4, h - 16, w - 8, 8);
  ctx.fillStyle = '#ffff00'; ctx.fillRect(8, h - 24 + Math.sin(tick * 0.5) * 4, w - 16, 8);
  ctx.fillStyle = '#ffcc00';
  if (tick % 10 < 5)  ctx.fillRect(4, h - 28, 4, 4);
  if (tick % 15 < 7)  ctx.fillRect(20, h - 32, 4, 4);
  ctx.restore();
}

function drawSkull(obs) {
  ctx.save(); ctx.translate(obs.x, obs.y);
  ctx.fillStyle = '#eee'; ctx.fillRect(6, 4, 22, 16); ctx.fillRect(10, 20, 14, 6);
  ctx.fillStyle = '#000'; ctx.fillRect(10, 10, 6, 6); ctx.fillRect(20, 10, 6, 6);
  ctx.fillStyle = '#a855f7'; ctx.fillRect(12, 12, 2, 2); ctx.fillRect(22, 12, 2, 2);
  ctx.fillStyle = '#000'; ctx.fillRect(16, 16, 4, 4);
  ctx.fillRect(12, 20, 2, 6); ctx.fillRect(16, 20, 2, 6); ctx.fillRect(20, 20, 2, 6);
  ctx.restore();
}

function drawHeart(item) {
  ctx.save(); ctx.translate(item.x, item.y);
  ctx.fillStyle = '#f43f5e';
  ctx.fillRect(2, 4, 4, 4); ctx.fillRect(10, 4, 4, 4);
  ctx.fillRect(0, 8, 16, 4); ctx.fillRect(2, 12, 12, 4); ctx.fillRect(6, 16, 4, 4);
  ctx.fillStyle = '#fff'; ctx.fillRect(2, 8, 2, 2);
  ctx.restore();
}

function drawBrokenHeart(x, y) {
  ctx.save(); ctx.translate(x - 20, y - 20); ctx.scale(2, 2);
  ctx.fillStyle = '#f43f5e';
  ctx.fillRect(0, 4, 4, 4); ctx.fillRect(-2, 8, 8, 4); ctx.fillRect(0, 12, 6, 4); ctx.fillRect(2, 16, 2, 4);
  ctx.fillRect(12, 6, 4, 4); ctx.fillRect(10, 10, 8, 4); ctx.fillRect(10, 14, 6, 4); ctx.fillRect(10, 18, 2, 4);
  ctx.restore();
}

function drawBoosterIcon(x, y) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#00ffff'; ctx.fillRect(4, 0, 8, 16);
  ctx.fillStyle = '#0088ff'; ctx.fillRect(6, 2, 4, 12);
  ctx.restore();
}

// ============================================================
//  DRAW (one frame)
// ============================================================
function draw() {
  ctx.imageSmoothingEnabled = false;
  const s = state;

  // background gradient
  const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
  grad.addColorStop(0,   '#0f0c29');
  grad.addColorStop(0.5, '#302b63');
  grad.addColorStop(1,   '#24243e');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // distant stars
  ctx.fillStyle = '#a8c0ff';
  for (let i = 0; i < 50; i++) {
    const x = (((i * 37) - s.bgDistances.layer0) % (CANVAS_WIDTH + 100) + (CANVAS_WIDTH + 100)) % (CANVAS_WIDTH + 100);
    ctx.fillRect(x - 100, (i * 97) % (CANVAS_HEIGHT - GROUND_HEIGHT), (i % 3) + 1, (i % 3) + 1);
  }

  // layer 1 – pillars
  ctx.fillStyle = '#1a1a2e';
  for (let i = 0; i < 8; i++) {
    const x = (((i * 200) - s.bgDistances.layer1) % (CANVAS_WIDTH + 200) + (CANVAS_WIDTH + 200)) % (CANVAS_WIDTH + 200);
    ctx.fillRect(x - 200, 0, 60, CANVAS_HEIGHT);
    ctx.fillStyle = '#16213e'; ctx.fillRect(x - 160, 0, 20, CANVAS_HEIGHT);
    ctx.fillStyle = '#1a1a2e';
  }

  // layer 2 – stalactites/stalagmites
  ctx.fillStyle = '#0f3460';
  for (let i = 0; i < 15; i++) {
    const x = (((i * 120) - s.bgDistances.layer2) % (CANVAS_WIDTH + 120) + (CANVAS_WIDTH + 120)) % (CANVAS_WIDTH + 120);
    const dx = x - 120;
    ctx.beginPath(); ctx.moveTo(dx, 0); ctx.lineTo(dx + 30, 80 + Math.sin(i) * 40); ctx.lineTo(dx + 60, 0); ctx.fill();
    ctx.beginPath(); ctx.moveTo(dx + 30, CANVAS_HEIGHT); ctx.lineTo(dx + 60, CANVAS_HEIGHT - 60 - Math.cos(i) * 30); ctx.lineTo(dx + 90, CANVAS_HEIGHT); ctx.fill();
  }

  // bubbles
  ctx.fillStyle = 'rgba(0,255,255,0.3)';
  s.bubbles.forEach(b => {
    ctx.beginPath();
    ctx.arc(b.x + Math.sin(s.tick * 0.05 + b.phase) * 15, b.y, b.size, 0, Math.PI * 2);
    ctx.fill();
  });

  // ground
  ctx.fillStyle = '#111'; ctx.fillRect(0, CANVAS_HEIGHT - GROUND_HEIGHT, CANVAS_WIDTH, GROUND_HEIGHT);
  ctx.fillStyle = '#e94560'; ctx.fillRect(0, CANVAS_HEIGHT - GROUND_HEIGHT, CANVAS_WIDTH, 4);

  // mist
  const mistG = ctx.createLinearGradient(0, CANVAS_HEIGHT - GROUND_HEIGHT - 60, 0, CANVAS_HEIGHT - GROUND_HEIGHT);
  mistG.addColorStop(0, 'rgba(233,69,96,0)');
  mistG.addColorStop(1, 'rgba(233,69,96,0.2)');
  ctx.fillStyle = mistG; ctx.fillRect(0, CANVAS_HEIGHT - GROUND_HEIGHT - 60, CANVAS_WIDTH, 60);

  // platforms
  s.platforms.forEach(p => {
    ctx.fillStyle = '#111'; ctx.fillRect(p.x, p.y, p.width, p.height);
    ctx.fillStyle = '#0f3460'; ctx.fillRect(p.x, p.y, p.width, 4);
  });

  // obstacles
  s.obstacles.forEach(obs => {
    if (obs.type === 'mine')      drawMine(obs);
    else if (obs.type === 'fire') drawFire(obs, s.tick);
    else if (obs.type === 'skull') drawSkull(obs);
  });

  // items
  s.items.forEach(item => { if (item.type === 'heart') drawHeart(item); });

  // player
  drawPlayer(s.player, s.tick, s.isBoosting);

  // broken-heart animation
  if (s.brokenHeartAnim.active) {
    const age = s.tick - s.brokenHeartAnim.tick;
    if (age > 90) s.brokenHeartAnim.active = false;
    else { ctx.save(); ctx.globalAlpha = 1 - (age / 90); drawBrokenHeart(s.brokenHeartAnim.x, s.brokenHeartAnim.y - age * 0.5); ctx.restore(); }
  }

  // HUD – text
  ctx.fillStyle = 'white'; ctx.font = 'bold 20px Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Score: ${Math.floor(s.score)}`, 20, 30);
  ctx.fillText(`Distance: ${Math.floor(s.distance)}m`, 20, 60);
  ctx.fillText(`Level: ${s.level}`, 20, 90);

  // HUD – hearts
  for (let i = 0; i < s.lives; i++) drawHeart({ x: 20 + i * 25, y: 105, width: 18, height: 18 });

  // HUD – booster icon
  if (s.boosters > 0) {
    drawBoosterIcon(CANVAS_WIDTH - 40, CANVAS_HEIGHT / 2 - 60);
    if (s.boosters > 1) {
      ctx.fillStyle = 'white'; ctx.font = 'bold 16px Inter';
      ctx.fillText(`x${s.boosters}`, CANVAS_WIDTH - 25, CANVAS_HEIGHT / 2 - 45);
    }
  }

  // HUD – booster progress bar
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.fillRect(CANVAS_WIDTH - 150, 20, 130, 10);
  if (s.lives === 3 && s.boosters < 5) {
    ctx.fillStyle = '#00ffff'; ctx.fillRect(CANVAS_WIDTH - 150, 20, (s.distanceSinceLastDamage / 50) * 130, 10);
    ctx.fillStyle = 'white'; ctx.font = '10px Inter'; ctx.fillText('BOOSTER PROGRESS', CANVAS_WIDTH - 150, 15);
  } else if (s.boosters >= 5) {
    ctx.fillStyle = '#00ffff'; ctx.fillRect(CANVAS_WIDTH - 150, 20, 130, 10);
    ctx.fillStyle = 'white'; ctx.font = '10px Inter'; ctx.fillText('BOOSTERS MAX', CANVAS_WIDTH - 150, 15);
  } else {
    ctx.fillStyle = '#ff0000'; ctx.font = '10px Inter'; ctx.fillText('NEED 3 LIVES FOR BOOSTER', CANVAS_WIDTH - 150, 15);
  }

  // HUD – boost button
  if (s.boosters > 0 && !s.isBoosting) {
    ctx.fillStyle = 'rgba(0,255,255,0.2)';
    ctx.beginPath(); ctx.arc(CANVAS_WIDTH - 60, CANVAS_HEIGHT - 60, 40, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#00ffff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'white'; ctx.font = 'bold 12px Inter'; ctx.textAlign = 'center';
    ctx.fillText('CLICK TO', CANVAS_WIDTH - 60, CANVAS_HEIGHT - 65);
    ctx.fillText('BOOST', CANVAS_WIDTH - 60, CANVAS_HEIGHT - 50);
    ctx.textAlign = 'left';
  }
}

// ============================================================
//  GAME LOOP
// ============================================================
function loop() {
  update();
  draw();
  if (state.lives > 0) {
    animFrameId = requestAnimationFrame(loop);
  } else {
    showGameOver();
  }
}

// ============================================================
//  SCREEN MANAGEMENT
// ============================================================
function showStart() {
  gameState = 'start';
  startOverlay.classList.add('active');
  gameoverOverlay.classList.remove('active');
}

function showGameOver() {
  gameState = 'gameover';
  elScore.textContent    = Math.floor(state.score);
  elDistance.textContent  = Math.floor(state.distance) + 'm';
  elLevel.textContent    = state.level;
  gameoverOverlay.classList.add('active');
}

function startGame() {
  state = freshState();
  startOverlay.classList.remove('active');
  gameoverOverlay.classList.remove('active');
  gameState = 'playing';
  if (animFrameId) cancelAnimationFrame(animFrameId);
  animFrameId = requestAnimationFrame(loop);
}

// ============================================================
//  INPUT
// ============================================================
function handleKeyDown(e) {
  if (e.code === 'Space' || e.code === 'ArrowUp') { e.preventDefault(); state.keys.up = true; }
  if (e.code === 'ArrowDown')  { e.preventDefault(); state.keys.down = true; }
  if (e.code === 'ArrowRight') { e.preventDefault(); state.keys.right = true; }
}

function handleKeyUp(e) {
  if (e.code === 'Space' || e.code === 'ArrowUp') { e.preventDefault(); state.keys.up = false; }
  if (e.code === 'ArrowDown')  { e.preventDefault(); state.keys.down = false; }
  if (e.code === 'ArrowRight') { e.preventDefault(); state.keys.right = false; }
}

function handlePointerDown(e) {
  e.preventDefault();
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * (CANVAS_WIDTH / rect.width);
  const y = (e.clientY - rect.top)  * (CANVAS_HEIGHT / rect.height);

  if (state.boosters > 0 && !state.isBoosting && x > CANVAS_WIDTH - 100 && y > CANVAS_HEIGHT - 100) {
    state.isBoosting = true;
    state.boostDistanceLeft = 25;
    state.boosters--;
  } else {
    state.keys.up = true;
  }
}

function handlePointerUp(e) {
  e.preventDefault();
  state.keys.up = false;
}

// ============================================================
//  BOOT
// ============================================================
window.addEventListener('keydown', handleKeyDown, { passive: false });
window.addEventListener('keyup',   handleKeyUp,   { passive: false });
canvas.addEventListener('pointerdown', handlePointerDown, { passive: false });
canvas.addEventListener('pointerup',   handlePointerUp,   { passive: false });

btnStart.addEventListener('click', startGame);
btnRetry.addEventListener('click', startGame);

// initial screen
showStart();
