// Dawnlight Angler — a one-button lake fishing game written from scratch on a plain canvas.
// Hold to charge the cast, release to throw the bobber, strike the instant a fish takes the
// bait, then win the fight by reeling hard while the fish rests and easing off while it runs:
// keep the line tension out of the red or it snaps. Eight species hide in the lake, from
// common sunfish to the golden koi, each with its own weight, value and temper. Coins from
// every catch buy better bait, a stronger rod and tougher line before the sun sets.
// No libraries, no network, no assets: every pine, ripple and scale is drawn in code.
// Controls: mouse / touch / Space (hold + release), 1/2/3 buy upgrades, M mute, P pause.
// Screenshot scenes: ?shot=title|cast|fight|caught&seed=N stages a real frame of play.

const W = 1280, H = 800, WATER_Y = 470;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);

// Deterministic RNG so a seed always stages the same lake.
let seed = (parseInt(params.get('seed') || '7', 10) >>> 0) || 7;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
function rr(a, b) { return a + rnd() * (b - a); }
function pick(list) { return list[Math.floor(rnd() * list.length)]; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

const SPECIES = [
  { name: 'Sunfish',      rarity: 'Common',    wMin: 0.2, wMax: 0.8,  value: 6,   fight: 0.55, body: '#f2a541', belly: '#ffe3ae', fin: '#d97b29', odds: 30 },
  { name: 'Bluegill',     rarity: 'Common',    wMin: 0.3, wMax: 1.1,  value: 9,   fight: 0.65, body: '#4d7fb8', belly: '#cfe4f7', fin: '#33597f', odds: 24 },
  { name: 'Rainbow Trout',rarity: 'Uncommon',  wMin: 0.8, wMax: 2.6,  value: 22,  fight: 0.95, body: '#7fb069', belly: '#f4e8c1', fin: '#e07a5f', odds: 17 },
  { name: 'Channel Catfish',rarity:'Uncommon', wMin: 1.5, wMax: 4.5,  value: 30,  fight: 1.05, body: '#5d6b7a', belly: '#d9dee3', fin: '#3e4954', odds: 12 },
  { name: 'Largemouth Bass',rarity:'Rare',     wMin: 1.2, wMax: 4.0,  value: 48,  fight: 1.25, body: '#4e7a3a', belly: '#eef3d8', fin: '#33512a', odds: 8 },
  { name: 'Silver Pike',  rarity: 'Rare',      wMin: 2.0, wMax: 6.5,  value: 70,  fight: 1.45, body: '#9fb6bd', belly: '#eef4f5', fin: '#6d8a91', odds: 5 },
  { name: 'Moon Carp',    rarity: 'Epic',      wMin: 3.0, wMax: 9.0,  value: 130, fight: 1.6,  body: '#b8a6d9', belly: '#f1eafd', fin: '#7d68a8', odds: 3 },
  { name: 'Golden Koi',   rarity: 'Legendary', wMin: 2.5, wMax: 7.0,  value: 320, fight: 1.9,  body: '#f6c453', belly: '#fff3cf', fin: '#e08a1e', odds: 1 },
];
const RARITY_COLOR = { Common: '#b9c6cf', Uncommon: '#8fd18b', Rare: '#6db3f2', Epic: '#c39bf0', Legendary: '#ffd34d' };

const game = {
  state: 'title',        // title | aim | cast | wait | bite | fight | caught | escaped | dayover
  time: 0,               // seconds since load (animation clock)
  dayLeft: 240,          // one fishing day, dawn to dusk
  coins: 0, caught: [], best: 0,
  power: 0, powerDir: 1, charging: false,
  bobber: null,          // {x,y,vx,vy,landed}
  biteAt: 0, biteWindow: 0, nibbleAt: 0,
  fish: null,            // hooked fish {species, weight, dist, stamina, tension, surge, surgeT}
  card: null, cardT: 0,
  message: '', messageT: 0,
  upgrades: { bait: 0, rod: 0, line: 0 },
  paused: false, muted: false,
  shadows: [], birds: [], ripples: [], splashes: [], clouds: [],
  shake: 0,
};
const UPGRADES = [
  { key: 'bait', name: 'Glow Bait',   desc: 'rarer fish bite',     costs: [40, 90, 180] },
  { key: 'rod',  name: 'Carbon Rod',  desc: 'reel faster',         costs: [50, 110, 220] },
  { key: 'line', name: 'Braided Line',desc: 'tension forgives',    costs: [45, 100, 200] },
];

function initScenery() {
  game.shadows = [];
  for (let i = 0; i < 9; i++) game.shadows.push({ x: rr(80, 1240), y: rr(WATER_Y + 46, 740), v: rr(14, 42) * (rnd() < 0.5 ? -1 : 1), s: rr(0.6, 1.7), ph: rr(0, 6.28) });
  game.birds = [];
  for (let i = 0; i < 6; i++) game.birds.push({ x: rr(0, W), y: rr(60, 210), v: rr(18, 38), ph: rr(0, 6.28) });
  game.clouds = [];
  for (let i = 0; i < 7; i++) game.clouds.push({ x: rr(-100, W), y: rr(36, 190), s: rr(0.7, 1.8), v: rr(4, 11) });
}
initScenery();

function say(text) { game.message = text; game.messageT = 3.2; if (statusEl) statusEl.textContent = text; }

// ---- tiny synth, created on first input so browsers allow it ----
let audio = null;
function beep(freq, dur, type = 'sine', vol = 0.05, slide = 0) {
  if (game.muted) return;
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), audio.currentTime + dur);
    g.gain.setValueAtTime(vol, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
  } catch (e) { /* sound is decoration */ }
}
const sfx = {
  cast: () => beep(620, 0.22, 'sine', 0.04, -420),
  plop: () => beep(210, 0.16, 'sine', 0.07, -120),
  nibble: () => beep(880, 0.07, 'triangle', 0.035),
  bite: () => { beep(1180, 0.1, 'square', 0.045); setTimeout(() => beep(1180, 0.12, 'square', 0.045), 110); },
  reel: () => beep(340, 0.05, 'triangle', 0.02, 60),
  caught: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.22, 'triangle', 0.06), i * 95)),
  snap: () => beep(1400, 0.3, 'sawtooth', 0.05, -1250),
  buy: () => { beep(784, 0.1, 'triangle', 0.05); setTimeout(() => beep(1046, 0.16, 'triangle', 0.05), 80); },
};

function rollSpecies() {
  // Better bait shifts the odds toward the rare end of the table.
  const bait = game.upgrades.bait;
  let total = 0;
  const weights = SPECIES.map((s, i) => { const w = s.odds * (1 + bait * 0.55 * (i / (SPECIES.length - 1))); total += w; return w; });
  let roll = rnd() * total;
  for (let i = 0; i < SPECIES.length; i++) { roll -= weights[i]; if (roll <= 0) return SPECIES[i]; }
  return SPECIES[0];
}

function startDay() {
  game.state = 'aim'; game.dayLeft = 240; game.coins = 0; game.caught = []; game.best = 0;
  game.upgrades = { bait: 0, rod: 0, line: 0 };
  game.bobber = null; game.fish = null; game.card = null; game.power = 0;
  say('Hold to charge your cast — release to throw!');
}

function castLine() {
  const p = game.power;
  game.state = 'cast';
  game.bobber = { x: 318, y: 318, vx: 260 + p * 620, vy: -(300 + p * 260), landed: false };
  sfx.cast();
}

function scheduleBite() {
  game.state = 'wait';
  const bait = game.upgrades.bait;
  game.biteAt = game.time + rr(2.2, 6.5) * (1 - bait * 0.12);
  game.nibbleAt = game.time + rr(0.8, 1.8);
  say('Watch the bobber… strike when it plunges!');
}

function hookFish() {
  const species = rollSpecies();
  const weight = rr(species.wMin, species.wMax);
  game.fish = {
    species, weight,
    dist: clamp((game.bobber.x - 330) / 8, 26, 95),  // metres of line out
    stamina: 0.55 + species.fight * 0.5 + weight * 0.06,
    tension: 0.25, surge: false, surgeT: rr(0.8, 1.6), restT: 0,
    x: game.bobber.x, y: WATER_Y + 60, leap: 0,
  };
  game.state = 'fight';
  game.shake = 6;
  say(`Hooked! Something ${species.rarity.toLowerCase()} is on…`);
  beep(520, 0.18, 'triangle', 0.06, 260);
}

function landFish() {
  const f = game.fish;
  const value = Math.round(f.species.value * (0.7 + (f.weight - f.species.wMin) / Math.max(0.01, f.species.wMax - f.species.wMin) * 0.9));
  game.coins += value;
  game.caught.push({ name: f.species.name, rarity: f.species.rarity, weight: f.weight, value });
  game.best = Math.max(game.best, f.weight);
  game.card = { species: f.species, weight: f.weight, value };
  game.cardT = 3.4;
  game.state = 'caught';
  game.fish = null; game.bobber = null;
  splash(360, WATER_Y + 6, 26);
  sfx.caught();
  say(`${f.species.name}! ${f.weight.toFixed(2)} kg — sold for ${value} coins.`);
}

function loseFish(why) {
  game.state = 'escaped'; game.cardT = 1.8; game.fish = null; game.bobber = null;
  if (why === 'snap') { sfx.snap(); say('The line snapped! Ease off while it runs.'); }
  else say('It slipped the hook…');
}

function splash(x, y, n) {
  for (let i = 0; i < n; i++) game.splashes.push({ x, y, vx: rr(-90, 90), vy: rr(-190, -40), life: rr(0.35, 0.8) });
  game.ripples.push({ x, y: y + 4, r: 6, life: 1 });
}

function buyUpgrade(index) {
  const up = UPGRADES[index];
  const lvl = game.upgrades[up.key];
  if (lvl >= 3) { say(`${up.name} is already maxed.`); return; }
  const cost = up.costs[lvl];
  if (game.coins < cost) { say(`Need ${cost} coins for ${up.name} Lv${lvl + 1}.`); return; }
  game.coins -= cost; game.upgrades[up.key] += 1;
  sfx.buy();
  say(`${up.name} upgraded to Lv${lvl + 1} — ${up.desc}.`);
}

// ---- input: one button does everything, keys buy upgrades ----
let held = false;
function press() {
  if (game.paused) return;
  held = true;
  if (game.state === 'title' || game.state === 'dayover') { startDay(); return; }
  if (game.state === 'aim') { game.charging = true; game.power = 0; game.powerDir = 1; }
  else if (game.state === 'bite') hookFish();
  else if (game.state === 'wait') { say('Too soon — you scared it off!'); game.biteAt = game.time + rr(2.5, 5); }
  else if (game.state === 'caught' || game.state === 'escaped') { if (game.cardT < 2.6) nextCast(); }
}
function release() {
  held = false;
  if (game.state === 'aim' && game.charging) { game.charging = false; castLine(); }
}
function nextCast() {
  game.card = null;
  if (game.dayLeft <= 0) { game.state = 'dayover'; return; }
  game.state = 'aim'; game.power = 0;
  say('Cast again — hold, aim for deep water, release.');
}
canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); press(); });
window.addEventListener('pointerup', release);
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); press(); }
  else if (e.key === '1' || e.key === '2' || e.key === '3') buyUpgrade(Number(e.key) - 1);
  else if (e.key === 'm' || e.key === 'M') { game.muted = !game.muted; say(game.muted ? 'Sound off.' : 'Sound on.'); }
  else if (e.key === 'p' || e.key === 'P') { game.paused = !game.paused; say(game.paused ? 'Paused.' : 'Back to the lake.'); }
});
window.addEventListener('keyup', (e) => { if (e.code === 'Space' || e.code === 'Enter') release(); });

// ---- simulation ----
function update(dt) {
  game.time += dt;
  if (game.messageT > 0) game.messageT -= dt;
  if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 14);
  for (const s of game.shadows) {
    s.x += s.v * dt; s.ph += dt * 3;
    if (s.x < -90) { s.x = W + 90; s.y = rr(WATER_Y + 46, 740); }
    if (s.x > W + 90) { s.x = -90; s.y = rr(WATER_Y + 46, 740); }
  }
  for (const b of game.birds) { b.x += b.v * dt; b.ph += dt * 7; if (b.x > W + 40) { b.x = -40; b.y = rr(60, 210); } }
  for (const c of game.clouds) { c.x += c.v * dt; if (c.x > W + 220) c.x = -220; }
  game.ripples = game.ripples.filter((r) => (r.life -= dt * 0.55) > 0).map((r) => (r.r += dt * 46, r));
  game.splashes = game.splashes.filter((p) => (p.life -= dt) > 0);
  for (const p of game.splashes) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 620 * dt; }
  if (rnd() < dt * 0.7) game.ripples.push({ x: rr(420, 1240), y: rr(WATER_Y + 18, 760), r: 4, life: 1 });

  const fishing = ['aim', 'cast', 'wait', 'bite', 'fight', 'caught', 'escaped'].includes(game.state);
  if (fishing && game.dayLeft > 0) {
    game.dayLeft -= dt;
    if (game.dayLeft <= 0 && game.state !== 'fight') { game.state = 'dayover'; say('The sun has set on the lake.'); }
  }

  if (game.state === 'aim' && game.charging) {
    game.power += game.powerDir * dt * 1.15;
    if (game.power >= 1) { game.power = 1; game.powerDir = -1; }
    if (game.power <= 0) { game.power = 0; game.powerDir = 1; }
  }

  if (game.state === 'cast' && game.bobber) {
    const b = game.bobber;
    b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 780 * dt;
    if (b.y >= WATER_Y + 8 && b.vy > 0) {
      b.y = WATER_Y + 8; b.landed = true;
      splash(b.x, WATER_Y + 8, 14); sfx.plop();
      // A shadow glides over to inspect the bait.
      const near = game.shadows[0]; near.x = b.x - 130; near.y = WATER_Y + 74; near.v = 34;
      scheduleBite();
    }
  }

  if (game.state === 'wait') {
    if (game.time >= game.nibbleAt && game.time < game.biteAt - 0.4) {
      game.nibbleAt = game.time + rr(0.7, 1.6);
      if (game.bobber) game.ripples.push({ x: game.bobber.x, y: WATER_Y + 12, r: 5, life: 0.8 });
      sfx.nibble();
    }
    if (game.time >= game.biteAt) {
      game.state = 'bite'; game.biteWindow = 0.85;
      if (game.bobber) splash(game.bobber.x, WATER_Y + 6, 10);
      sfx.bite();
    }
  }

  if (game.state === 'bite') {
    game.biteWindow -= dt;
    if (game.biteWindow <= 0) { say('It took the bait and left…'); game.state = 'escaped'; game.cardT = 1.6; game.bobber = null; }
  }

  if (game.state === 'fight' && game.fish) updateFight(dt);

  if (game.state === 'caught' || game.state === 'escaped') {
    game.cardT -= dt;
    if (game.cardT <= 0) nextCast();
  }
}

function updateFight(dt) {
  const f = game.fish;
  const rod = game.upgrades.rod, line = game.upgrades.line;
  // The fish alternates: surging runs (danger) and tired rests (your chance).
  f.surgeT -= dt;
  if (f.surgeT <= 0) {
    f.surge = !f.surge;
    f.surgeT = f.surge ? rr(0.7, 1.5) * (0.7 + f.species.fight * 0.3) : rr(0.9, 1.9);
    if (f.surge && rnd() < 0.45) { f.leap = 1; splash(f.x, WATER_Y + 8, 18); }
  }
  if (f.leap > 0) f.leap = Math.max(0, f.leap - dt * 1.6);

  const reeling = held;
  if (reeling) {
    const gain = (5.2 + rod * 1.7) * (f.surge ? 0.32 : 1);
    f.dist -= gain * dt;
    f.tension += dt * (f.surge ? 0.62 : 0.16) * f.species.fight * (1 - line * 0.16);
    f.stamina -= dt * (f.surge ? 0.05 : 0.16);
    if (rnd() < dt * 9) sfx.reel();
  } else {
    f.tension -= dt * (0.55 + line * 0.12);
    if (f.surge) { f.dist += dt * 3.4 * f.species.fight; f.stamina -= dt * 0.1; }
    else f.stamina = Math.min(1.6, f.stamina + dt * 0.03);
  }
  f.tension = clamp(f.tension, 0, 1.15);
  f.dist = clamp(f.dist, 0, 120);
  f.x = 330 + f.dist * 8.2 + Math.sin(game.time * (f.surge ? 9 : 4)) * (f.surge ? 26 : 10);
  f.y = WATER_Y + 58 + Math.sin(game.time * 2.6) * 16 - Math.sin(f.leap * Math.PI) * 96;
  if (f.surge && rnd() < dt * 6) game.ripples.push({ x: f.x, y: WATER_Y + 12, r: 6, life: 0.9 });

  if (f.tension >= 1) loseFish('snap');
  else if (f.dist <= 1.5 || f.stamina <= 0) landFish();
  else if (f.dist >= 118) loseFish('slip');
}

// ---- drawing ----
function skyColors() {
  // Dawn (240s left) -> bright morning -> golden dusk (0s). Title sits at dawn.
  const t = game.state === 'title' ? 0.12 : clamp(1 - game.dayLeft / 240, 0, 1);
  const stops = [
    { top: '#2e4a7a', mid: '#e8907c', low: '#ffd9a0', water: '#2b6a7d', deep: '#14404f', sun: '#ffb36b' },
    { top: '#4a90c4', mid: '#9fd0e8', low: '#e8f6f2', water: '#2e8aa5', deep: '#175b73', sun: '#fff3b0' },
    { top: '#3b3f6e', mid: '#c65d7b', low: '#ffb36b', water: '#33566e', deep: '#16283d', sun: '#ff8c5a' },
  ];
  const a = t < 0.5 ? stops[0] : stops[1], b = t < 0.5 ? stops[1] : stops[2], k = t < 0.5 ? t * 2 : (t - 0.5) * 2;
  const mix = (h1, h2) => {
    const p = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const c1 = p(h1), c2 = p(h2);
    return `rgb(${c1.map((v, i) => Math.round(lerp(v, c2[i], k))).join(',')})`;
  };
  return { t, top: mix(a.top, b.top), mid: mix(a.mid, b.mid), low: mix(a.low, b.low), water: mix(a.water, b.water), deep: mix(a.deep, b.deep), sun: mix(a.sun, b.sun) };
}

function pine(x, y, s, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x - 3 * s, y - 26 * s, 6 * s, 26 * s);
  for (let i = 0; i < 3; i++) {
    const wdt = (46 - i * 11) * s, top = y - (96 - i * 30) * s;
    ctx.beginPath(); ctx.moveTo(x - wdt / 2, top + 44 * s); ctx.lineTo(x, top); ctx.lineTo(x + wdt / 2, top + 44 * s); ctx.closePath(); ctx.fill();
  }
}

function drawFishShape(x, y, s, species, flip, alpha = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(flip * s, s); ctx.globalAlpha = alpha;
  const wag = Math.sin(game.time * 7 + x * 0.02) * 0.16;
  ctx.fillStyle = species.fin;
  ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(-58, -20 + wag * 30); ctx.lineTo(-52, 0); ctx.lineTo(-58, 20 + wag * 30); ctx.closePath(); ctx.fill();
  const grad = ctx.createLinearGradient(0, -22, 0, 22);
  grad.addColorStop(0, species.body); grad.addColorStop(0.62, species.body); grad.addColorStop(1, species.belly);
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.ellipse(0, 0, 44, 21, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = species.fin;
  ctx.beginPath(); ctx.moveTo(-6, -18); ctx.quadraticCurveTo(8, -34, 22, -16); ctx.quadraticCurveTo(6, -12, -6, -18); ctx.fill();
  ctx.beginPath(); ctx.moveTo(4, 8); ctx.quadraticCurveTo(16, 24, 26, 10); ctx.quadraticCurveTo(14, 4, 4, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(24, 0, 15, -1.1, 1.1); ctx.stroke();
  ctx.fillStyle = '#10202b'; ctx.beginPath(); ctx.arc(32, -5, 3.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(33.4, -6.4, 1.3, 0, Math.PI * 2); ctx.fill();
  if (species.name === 'Rainbow Trout' || species.name === 'Golden Koi') {
    ctx.fillStyle = species.name === 'Golden Koi' ? 'rgba(255,255,255,0.55)' : 'rgba(224,122,95,0.75)';
    ctx.beginPath(); ctx.ellipse(2, 2, 34, 6, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawScene() {
  const c = skyColors();
  const sky = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  sky.addColorStop(0, c.top); sky.addColorStop(0.62, c.mid); sky.addColorStop(1, c.low);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, WATER_Y + 2);
  // sun travels an arc across the day
  const sunX = lerp(240, 1060, c.t), sunY = 330 - Math.sin(c.t * Math.PI) * 215;
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
  glow.addColorStop(0, c.sun); glow.addColorStop(0.25, 'rgba(255,200,130,0.45)'); glow.addColorStop(1, 'rgba(255,200,130,0)');
  ctx.fillStyle = glow; ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = c.sun; ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, Math.PI * 2); ctx.fill();
  // clouds
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  for (const cl of game.clouds) {
    ctx.beginPath();
    ctx.ellipse(cl.x, cl.y, 62 * cl.s, 17 * cl.s, 0, 0, Math.PI * 2);
    ctx.ellipse(cl.x + 38 * cl.s, cl.y + 4, 44 * cl.s, 14 * cl.s, 0, 0, Math.PI * 2);
    ctx.ellipse(cl.x - 42 * cl.s, cl.y + 6, 40 * cl.s, 12 * cl.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // birds
  ctx.strokeStyle = 'rgba(20,34,48,0.75)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (const b of game.birds) {
    const flap = Math.sin(b.ph) * 6;
    ctx.beginPath();
    ctx.moveTo(b.x - 13, b.y + flap); ctx.quadraticCurveTo(b.x - 4, b.y - 4, b.x, b.y);
    ctx.quadraticCurveTo(b.x + 4, b.y - 4, b.x + 13, b.y + flap); ctx.stroke();
  }
  // far mountains + treeline
  ctx.fillStyle = 'rgba(46,74,104,0.55)';
  ctx.beginPath(); ctx.moveTo(0, WATER_Y);
  const peaks = [[0, 392], [150, 292], [300, 372], [470, 262], [640, 366], [810, 288], [980, 380], [1130, 300], [1280, 386], [1280, WATER_Y]];
  for (const [x, y] of peaks) ctx.lineTo(x, y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (const [x, y] of [[150, 292], [470, 262], [810, 288], [1130, 300]]) {
    ctx.beginPath(); ctx.moveTo(x - 26, y + 34); ctx.lineTo(x, y); ctx.lineTo(x + 26, y + 34); ctx.lineTo(x + 9, y + 24); ctx.lineTo(x, y + 33); ctx.lineTo(x - 10, y + 23); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#22483c'; ctx.fillRect(0, WATER_Y - 42, W, 44);
  for (let i = 0; i < 26; i++) pine(24 + i * 51 + ((i * 37) % 19), WATER_Y - 6, 0.62 + ((i * 29) % 10) / 22, i % 2 ? '#1c4034' : '#27513f');
  // water
  const water = ctx.createLinearGradient(0, WATER_Y, 0, H);
  water.addColorStop(0, c.water); water.addColorStop(1, c.deep);
  ctx.fillStyle = water; ctx.fillRect(0, WATER_Y, W, H - WATER_Y);
  // sun glitter path
  ctx.fillStyle = 'rgba(255,214,150,0.35)';
  for (let i = 0; i < 34; i++) {
    const y = WATER_Y + 12 + i * 9.4;
    const wdt = 26 + i * 4.6 + Math.sin(game.time * 2.2 + i * 1.7) * 16;
    ctx.fillRect(sunX - wdt / 2 + Math.sin(game.time * 1.4 + i * 2.3) * 9, y, wdt, 3);
  }
  // fish shadows cruising below the surface
  for (const s of game.shadows) {
    const sp = SPECIES[Math.abs(Math.floor(s.x / 160)) % 5];
    drawFishShape(s.x, s.y + Math.sin(s.ph) * 5, s.s * 0.92, { ...sp, body: 'rgba(10,32,44,0.5)', belly: 'rgba(10,32,44,0.5)', fin: 'rgba(10,32,44,0.5)' }, s.v > 0 ? 1 : -1, 0.55);
  }
  // ripples + splashes
  ctx.strokeStyle = 'rgba(230,248,255,0.65)'; ctx.lineWidth = 2;
  for (const r of game.ripples) {
    ctx.globalAlpha = Math.max(0, r.life) * 0.75;
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.26, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(235,250,255,0.92)';
  for (const p of game.splashes) { ctx.beginPath(); ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2); ctx.fill(); }
  drawDockAndAngler(c);
}

function drawDockAndAngler(c) {
  // wooden dock reaching in from the left bank
  ctx.fillStyle = '#5a4030';
  ctx.fillRect(0, WATER_Y + 26, 352, 15);
  ctx.fillStyle = '#6e4f38';
  for (let x = 6; x < 346; x += 44) ctx.fillRect(x, WATER_Y + 22, 38, 8);
  ctx.fillStyle = '#46301f';
  for (const x of [38, 150, 262, 336]) ctx.fillRect(x, WATER_Y + 38, 13, 86);
  // reeds at the bank
  ctx.strokeStyle = '#2e6b4f'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const x = 8 + i * 13, sway = Math.sin(game.time * 1.3 + i) * 5;
    ctx.beginPath(); ctx.moveTo(x, WATER_Y + 44); ctx.quadraticCurveTo(x + sway, WATER_Y - 18, x + sway * 1.7, WATER_Y - 52 - (i % 4) * 12); ctx.stroke();
  }
  // angler: hat, body, arms to the rod grip
  const ax = 268, ay = WATER_Y + 22;
  const lean = game.state === 'fight' ? -7 : game.charging ? 5 : Math.sin(game.time * 1.1) * 1.6;
  ctx.strokeStyle = '#22303c'; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax - 4, ay - 52); ctx.stroke();            // legs
  ctx.beginPath(); ctx.moveTo(ax - 4, ay - 52); ctx.lineTo(ax + lean, ay - 104); ctx.stroke(); // torso
  ctx.fillStyle = '#e8b08a'; ctx.beginPath(); ctx.arc(ax + lean + 2, ay - 118, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c65d3b';
  ctx.beginPath(); ctx.ellipse(ax + lean + 2, ay - 127, 24, 6, -0.06, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(ax + lean - 11, ay - 142, 26, 16);
  ctx.strokeStyle = '#2e5e4e'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(ax + lean, ay - 96); ctx.lineTo(ax + 34, ay - 78); ctx.stroke(); // arm
  // rod: bends with charge / fight tension
  const bend = game.charging ? game.power * 46 : game.state === 'fight' ? game.fish.tension * 58 : 7;
  const tipX = ax + 168, tipY = ay - 196 + bend;
  ctx.strokeStyle = '#3a2c20'; ctx.lineWidth = 4.4;
  ctx.beginPath(); ctx.moveTo(ax + 26, ay - 82);
  ctx.quadraticCurveTo(ax + 104, ay - 176 + bend * 0.35, tipX, tipY); ctx.stroke();
  ctx.fillStyle = '#8a8f96'; ctx.beginPath(); ctx.arc(ax + 40, ay - 74, 8, 0, Math.PI * 2); ctx.fill();
  return { tipX, tipY };
}

function panel(x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(8,20,30,${alpha})`;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.4; ctx.stroke();
}
function text(str, x, y, size = 20, color = '#fff', align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillText(str, x + 1.6, y + 1.6);
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
function bar(x, y, w, h, frac, fill, dangerFrom = 2) {
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill();
  const fw = clamp(frac, 0, 1) * w;
  ctx.fillStyle = frac >= dangerFrom ? '#ff5347' : fill;
  if (fw > 2) { ctx.beginPath(); ctx.roundRect(x, y, fw, h, h / 2); ctx.fill(); }
  if (dangerFrom <= 1) { ctx.fillStyle = 'rgba(255,83,71,0.5)'; ctx.fillRect(x + dangerFrom * w, y, w * (1 - dangerFrom), h); }
}

function drawLineAndBobber(tip) {
  let target = null;
  if (game.state === 'fight' && game.fish) target = { x: game.fish.x - 38, y: game.fish.y - 6 };
  else if (game.bobber) target = game.bobber;
  if (!target) return;
  const sag = game.state === 'fight' ? 4 : 42;
  ctx.strokeStyle = 'rgba(245,250,255,0.88)'; ctx.lineWidth = 1.7;
  ctx.beginPath(); ctx.moveTo(tip.tipX, tip.tipY);
  ctx.quadraticCurveTo((tip.tipX + target.x) / 2, Math.max(tip.tipY, target.y) + sag, target.x, target.y);
  ctx.stroke();
  if (game.state !== 'fight' && game.bobber) {
    const b = game.bobber;
    const dip = game.state === 'bite' ? 13 : game.state === 'wait' ? Math.sin(game.time * 3.4) * 2.6 : 0;
    ctx.fillStyle = '#f4f6f7'; ctx.beginPath(); ctx.arc(b.x, b.y + dip, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e23b3b'; ctx.beginPath(); ctx.arc(b.x, b.y + dip, 8, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(b.x - 1.4, b.y + dip - 17, 2.8, 10);
    if (game.state === 'bite') {
      const pulse = 1 + Math.sin(game.time * 18) * 0.16;
      text('!', b.x, b.y - 46, 54 * pulse, '#ffd34d', 'center', 900);
    }
  }
  if (game.state === 'fight' && game.fish) {
    const f = game.fish;
    drawFishShape(f.x, f.y, 0.85 + f.weight * 0.11, f.species, f.surge ? 1 : -1);
  }
}

function drawHUD() {
  panel(18, 16, 356, 92);
  text(`🪙 ${game.coins}`, 38, 44, 27, '#ffd34d');
  text(`🎣 ${game.caught.length} caught`, 176, 44, 21);
  const mins = Math.max(0, Math.floor(game.dayLeft / 60)), secs = Math.max(0, Math.floor(game.dayLeft % 60));
  text(`☀ ${mins}:${String(secs).padStart(2, '0')}`, 38, 82, 20, '#cfe8f5');
  text(game.best ? `best ${game.best.toFixed(2)} kg` : 'no fish yet', 176, 82, 19, '#cfe8f5');
  // collection shelf: one pip per species found
  panel(896, 16, 366, 92);
  text('COLLECTION', 916, 38, 15, '#9fc6d8');
  SPECIES.forEach((s, i) => {
    const found = game.caught.some((c) => c.name === s.name);
    const x = 936 + i * 41, y = 76;
    ctx.globalAlpha = found ? 1 : 0.24;
    drawFishShape(x, y, 0.34, s, 1);
    ctx.globalAlpha = 1;
  });
  // upgrade shop
  panel(18, 612, 330, 170);
  text('TACKLE SHOP  (keys 1-3)', 38, 638, 16, '#9fc6d8');
  UPGRADES.forEach((up, i) => {
    const lvl = game.upgrades[up.key], y = 674 + i * 38;
    const cost = lvl >= 3 ? 'MAX' : `${up.costs[lvl]}🪙`;
    const afford = lvl < 3 && game.coins >= up.costs[lvl];
    text(`${i + 1} ${up.name} Lv${lvl}`, 38, y, 18, afford ? '#ffe9a8' : '#e8f2f7');
    text(cost, 328, y, 18, afford ? '#ffd34d' : '#8fa9b8', 'right');
    for (let p = 0; p < 3; p++) {
      ctx.fillStyle = p < lvl ? '#ffd34d' : 'rgba(255,255,255,0.22)';
      ctx.beginPath(); ctx.arc(238 + p * 17, y, 5.5, 0, Math.PI * 2); ctx.fill();
    }
  });
  if (game.messageT > 0 && game.message) {
    panel(340, 724, 600, 52, 0.55);
    text(game.message, 640, 750, 21, '#ffffff', 'center');
  }
  if (game.state === 'aim') {
    text(game.charging ? 'RELEASE TO CAST!' : 'HOLD to charge your cast', 640, 560, 30, '#ffffff', 'center', 800);
    bar(440, 592, 400, 20, game.power, game.power > 0.82 ? '#ffb36b' : '#57c785');
    text('shallow', 440, 630, 15, '#cfe8f5'); text('deep water — rarer fish', 840, 630, 15, '#cfe8f5', 'right');
  }
  if (game.state === 'fight' && game.fish) {
    const f = game.fish;
    panel(390, 520, 500, 128, 0.66);
    text(f.surge ? '⚠ IT RUNS — EASE OFF!' : 'REEL! HOLD!', 640, 548, 27, f.surge ? '#ff8a7a' : '#8fd18b', 'center', 900);
    text('tension', 420, 586, 16, '#cfe8f5');
    bar(500, 577, 350, 17, f.tension, '#57c785', 0.78);
    text('line out', 420, 620, 16, '#cfe8f5');
    bar(500, 611, 350, 17, f.dist / 100, '#6db3f2');
    text(`${Math.max(0, f.dist).toFixed(0)} m`, 640, 620, 15, '#fff', 'center', 800);
  }
}

function drawCard() {
  if (!game.card) return;
  const { species, weight, value } = game.card;
  panel(390, 196, 500, 300, 0.82);
  text(species.rarity.toUpperCase(), 640, 232, 19, RARITY_COLOR[species.rarity], 'center', 900);
  drawFishShape(640, 318, 1.65, species, 1);
  text(species.name, 640, 404, 38, '#ffffff', 'center', 900);
  text(`${weight.toFixed(2)} kg   ·   +${value} coins`, 640, 448, 24, '#ffd34d', 'center', 800);
}

function drawTitle() {
  panel(290, 128, 700, 392, 0.58);
  text('DAWNLIGHT', 640, 206, 76, '#ffffff', 'center', 900);
  text('A N G L E R', 640, 272, 54, '#ffd34d', 'center', 900);
  text('One lake. One day. Eight species — and a golden koi.', 640, 330, 22, '#e8f2f7', 'center');
  text('HOLD to charge the cast · RELEASE to throw', 640, 386, 21, '#cfe8f5', 'center');
  text('STRIKE when the bobber plunges · REEL, but ease off when it runs', 640, 420, 21, '#cfe8f5', 'center');
  const pulse = 0.72 + Math.sin(game.time * 3.4) * 0.28;
  ctx.globalAlpha = pulse;
  text('▶  CLICK OR PRESS SPACE TO FISH', 640, 478, 27, '#8fd18b', 'center', 900);
  ctx.globalAlpha = 1;
}

function drawDayOver() {
  panel(330, 168, 620, 380, 0.78);
  text('🌇 THE SUN HAS SET', 640, 224, 42, '#ffffff', 'center', 900);
  const totalKg = game.caught.reduce((a, c) => a + c.weight, 0);
  text(`${game.caught.length} fish · ${totalKg.toFixed(2)} kg · ${game.coins} coins earned`, 640, 282, 25, '#ffd34d', 'center', 800);
  const rarest = [...game.caught].sort((a, b) => b.value - a.value)[0];
  text(rarest ? `Catch of the day: ${rarest.name} (${rarest.weight.toFixed(2)} kg)` : 'The lake kept its secrets today.', 640, 330, 22, '#e8f2f7', 'center');
  text(`Species found: ${new Set(game.caught.map((c) => c.name)).size} / ${SPECIES.length}`, 640, 372, 22, '#cfe8f5', 'center');
  text('▶  CLICK TO FISH ANOTHER DAY', 640, 462, 26, '#8fd18b', 'center', 900);
}

function draw() {
  ctx.save();
  if (game.shake > 0) ctx.translate(rr(-game.shake, game.shake) * 0.4, rr(-game.shake, game.shake) * 0.4);
  drawScene();
  // rod tip matches drawDockAndAngler's geometry
  const bend = game.charging ? game.power * 46 : game.state === 'fight' && game.fish ? game.fish.tension * 58 : 7;
  drawLineAndBobber({ tipX: 436, tipY: WATER_Y + 22 - 196 + bend });
  ctx.restore();
  if (game.state === 'title') drawTitle();
  else if (game.state === 'dayover') { drawHUD(); drawDayOver(); }
  else { drawHUD(); if (game.state === 'caught') drawCard(); }
  if (game.paused) { panel(490, 330, 300, 90, 0.8); text('⏸ PAUSED', 640, 376, 34, '#fff', 'center', 900); }
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  const scale = Math.min(canvas.width / W, canvas.height / H);
  ctx.setTransform(scale, 0, 0, scale, (canvas.width - W * scale) / 2, (canvas.height - H * scale) / 2);
}
window.addEventListener('resize', resize);
resize();

// Screenshot staging: ?shot=title|cast|fight|caught&seed=N renders one real frame of play.
function stageShot(name) {
  game.dayLeft = 196; game.coins = 145;
  game.caught = [
    { name: 'Sunfish', rarity: 'Common', weight: 0.54, value: 7 },
    { name: 'Rainbow Trout', rarity: 'Uncommon', weight: 1.9, value: 26 },
    { name: 'Largemouth Bass', rarity: 'Rare', weight: 3.1, value: 61 },
  ];
  game.best = 3.1; game.upgrades = { bait: 1, rod: 1, line: 0 };
  game.time = 42;
  if (name === 'cast') {
    game.state = 'wait';
    game.bobber = { x: 902, y: WATER_Y + 8, landed: true };
    game.biteAt = game.time + 30; game.nibbleAt = game.time + 30;
    say('Watch the bobber… strike when it plunges!');
  } else if (name === 'fight') {
    game.state = 'fight';
    game.bobber = { x: 880, y: WATER_Y + 8, landed: true };
    game.fish = { species: SPECIES[5], weight: 5.4, dist: 54, stamina: 0.9, tension: 0.66, surge: true, surgeT: 9, x: 770, y: WATER_Y + 40, leap: 0.55 };
    splash(770, WATER_Y + 8, 22);
    say('Hooked! Something rare is on…');
  } else if (name === 'caught') {
    game.state = 'caught'; game.dayLeft = 74; game.cardT = 99;
    game.card = { species: SPECIES[7], weight: 5.86, value: 402 };
    game.coins = 512; game.best = 5.86;
    game.caught.push({ name: 'Golden Koi', rarity: 'Legendary', weight: 5.86, value: 402 });
    say('Golden Koi! 5.86 kg — sold for 402 coins.');
  } else {
    game.state = 'title'; game.dayLeft = 240; game.coins = 0; game.caught = [];
  }
  for (let i = 0; i < 90; i++) update(1 / 60);
  game.messageT = Math.max(game.messageT, 2);
  draw();
  requestAnimationFrame(() => { draw(); window.__shotReady = true; });
}

const shot = params.get('shot');
if (shot) {
  stageShot(shot);
} else {
  let last = performance.now(), acc = 0;
  const frame = (now) => {
    const dt = Math.min(0.25, (now - last) / 1000); last = now;
    if (!game.paused) { acc += dt; while (acc >= 1 / 60) { update(1 / 60); acc -= 1 / 60; } }
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
// Exposed for headless playtests: drive the real input handlers and read the state.
window.__angler = { game, press, release, buyUpgrade, SPECIES };
