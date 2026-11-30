
const SUPABASE_URL = "https://avisojlrrkbedskrdggs.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_eVy3vj9Xty_e0ODUZMzfBQ_O7s2FYzU";

const supabaseClient = (SUPABASE_URL && SUPABASE_ANON_KEY && window.supabase)
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const arena = document.getElementById('arena');
const tower = document.getElementById('tower');
const scoreEl = document.getElementById('score');
const scoreFoot = document.getElementById('scoreFoot');
const bestEl = document.getElementById('best');
const overlay = document.getElementById('overlay');
const startBtn = document.getElementById('start');
const titleEl = document.getElementById('overlayTitle');
const textEl = document.getElementById('overlayText');

let towerContent;
let stack = [];
let moving = null;
let score = 0;
let running = false;
let speed = 2.6;
let direction = 1;
let raf = null;
const blockH = 22;
let localBest = Number(localStorage.getItem('stackBest') || 0);

bestEl.textContent = localBest;

function width() {
  return tower.clientWidth;
}

function makeBlock(w, x, y, extraClass = '') {
  const el = document.createElement('div');
  el.className = 'block' + (extraClass ? ' ' + extraClass : '');
  el.style.width = w + 'px';
  el.style.left = x + 'px';
  el.style.bottom = y + 'px';
  towerContent.appendChild(el);

  return { el, w, x, y };
}

function updateCamera() {
  if (!moving || !towerContent) return;

  const viewportHeight = tower.clientHeight;
  const targetHeight = viewportHeight * 0.55;
  const cameraOffset = Math.max(0, moving.y - targetHeight);

  towerContent.style.transform = `translateY(${-cameraOffset}px)`;
}

function reset() {
  cancelAnimationFrame(raf);

  tower.innerHTML = '';
  towerContent = document.createElement('div');
  towerContent.className = 'tower-content';
  tower.appendChild(towerContent);

  stack = [];
  score = 0;
  speed = 2.6;
  direction = 1;
  running = false;
  moving = null;

  scoreEl.textContent = '0';
  scoreFoot.textContent = '0';

  const baseW = Math.min(180, width() * 0.62);
  const baseX = (width() - baseW) / 2;

  // Visible base block sitting on the floor.
  const base = makeBlock(baseW, baseX, 0);
  stack.push(base);

  // First moving block sits directly above the base.
  moving = makeBlock(baseW, -baseW, blockH);

  updateCamera();
}

function start() {
  reset();
  running = true;
  overlay.classList.add('hidden');
  tick();
}

function tick() {
  if (!running || !moving) return;

  moving.x += speed * direction;

  // Reverse at the right edge.
  if (moving.x + moving.w >= width()) {
    moving.x = width() - moving.w;
    direction = -1;
  }

  // Reverse at the left edge after entering the screen.
  if (moving.x <= 0 && direction === -1) {
    moving.x = 0;
    direction = 1;
  }

  moving.el.style.left = moving.x + 'px';

  raf = requestAnimationFrame(tick);
}

function animateOffcut(x, w, y, side) {
  if (w <= 0) return;

  const piece = makeBlock(w, x, y, 'offcut');
  piece.el.classList.add(side === 'left' ? 'offcut-left' : 'offcut-right');
}

function drop() {
  if (!running || !moving) return;

  const previous = stack[stack.length - 1];

  const left = Math.max(moving.x, previous.x);
  const right = Math.min(
    moving.x + moving.w,
    previous.x + previous.w
  );

  const overlap = right - left;

  if (overlap <= 0) {
    endGame();
    return;
  }

  const oldX = moving.x;
  const oldWidth = moving.w;
  const newY = moving.y;

  // Animate the part extending beyond the left edge.
  if (oldX < previous.x) {
    animateOffcut(
      oldX,
      previous.x - oldX,
      newY,
      'left'
    );
  }

  // Animate the part extending beyond the right edge.
  if (oldX + oldWidth > previous.x + previous.w) {
    animateOffcut(
      previous.x + previous.w,
      oldX + oldWidth - (previous.x + previous.w),
      newY,
      'right'
    );
  }

  // Keep only the overlapping section.
  moving.x = left;
  moving.w = overlap;

  moving.el.style.left = left + 'px';
  moving.el.style.width = overlap + 'px';

  stack.push(moving);

  score++;
  scoreEl.textContent = score;
  scoreFoot.textContent = score;

  if (score > localBest) {
    localBest = score;
    localStorage.setItem('stackBest', score);
    bestEl.textContent = localBest;
  }

  // Create the next block one level above the block just placed.
  const newY = (score + 1) * blockH;

  moving = makeBlock(overlap, -overlap, newY);

  direction = 1;

  // Gradually increase speed, reaching 4.4 at block 50.
  speed = 2.6 + (Math.min(score, 50) / 50) * 1.8;

  updateCamera();
}

function endGame() {
  running = false;
  cancelAnimationFrame(raf);

  overlay.classList.remove('hidden');
  titleEl.textContent = 'Game over';
  textEl.textContent =
    `You stacked ${score} blocks. Enter a name to submit your score.`;

  startBtn.textContent = 'Play again';
  showNameEntry();
}

function showNameEntry() {
  let box = document.querySelector('.namebox');

  if (box) box.remove();

  box = document.createElement('div');
  box.className = 'namebox';

  box.innerHTML =
    '<input maxlength="18" id="playerName" placeholder="Your name"><button id="submitScore">Submit</button>';

  overlay.querySelector('.overlaybox').append(box);
  box.querySelector('button').onclick = submitScore;
}

async function submitScore() {
  const name = (
    document.getElementById('playerName')?.value || 'Player'
  ).trim().slice(0, 18) || 'Player';

  if (!supabaseClient) {
    textEl.textContent =
      'Demo mode: configure Supabase to submit scores globally. Your local best is saved on this device.';
    return;
  }

  const btn = document.getElementById('submitScore');
  btn.disabled = true;
  btn.textContent = 'Submitting…';

  try {
    const { error } = await supabaseClient.rpc(
      'submit_stack_score',
      { p_name: name, p_score: score }
    );

    if (error) throw error;

    textEl.textContent = 'Score submitted!';
    await loadLeaderboard();
  } catch (e) {
    textEl.textContent =
      'Score could not be submitted. Check your connection and try again.';
    console.error(e);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Submit';
  }
}

async function loadLeaderboard() {
  const list = document.getElementById('ranking');

  if (!supabaseClient) {
    list.innerHTML =
      '<li class="empty">Leaderboard unavailable in demo mode. Configure Supabase to enable global scores.</li>';
    return;
  }

  list.innerHTML = '<li class="empty">Loading…</li>';

  try {
    const { data, error } = await supabaseClient
      .from('stack_scores')
      .select('player_name,score')
      .order('score', { ascending: false })
      .limit(10);

    if (error) throw error;

    list.innerHTML = data.length
      ? data.map((p, i) =>
          `<li><span>${i + 1}. ${escapeHTML(p.player_name)}</span><strong>${p.score}</strong></li>`
        ).join('')
      : '<li class="empty">No scores yet.</li>';

  } catch (e) {
    list.innerHTML =
      '<li class="empty">Could not load rankings.</li>';
    console.error(e);
  }
}

function escapeHTML(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

startBtn.onclick = start;

arena.addEventListener('pointerdown', e => {
  if (e.target.closest('button') || !running) return;

  e.preventDefault();
  drop();
});

window.addEventListener('keydown', e => {
  if (e.code === 'Space') {
    e.preventDefault();

    if (running) {
      drop();
    } else if (!overlay.classList.contains('hidden')) {
      start();
    }
  }
});

document.getElementById('refresh').onclick = loadLeaderboard;

document.getElementById('close').onclick = () => {
  running = false;
  cancelAnimationFrame(raf);

  overlay.classList.remove('hidden');
  titleEl.textContent = 'Stack the blocks';
  textEl.textContent = 'Tap or press Space to drop a block.';
  startBtn.textContent = 'Start game';

  document.querySelector('.namebox')?.remove();
};

reset();
loadLeaderboard();
