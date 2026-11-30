
// Configure Supabase below. Leave blank for a local-only playable demo.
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

let stack = [];
let moving = null;
let score = 0;
let running = false;
let speed = 0.8;
let raf = null;
let blockH = 22;
let localBest = Number(localStorage.getItem('stackBest') || 0);

bestEl.textContent = localBest;

function width() {
  return tower.clientWidth;
}

function makeBlock(w, x, y) {
  const e = document.createElement('div');
  e.className = 'block';
  e.style.width = w + 'px';
  e.style.left = x + 'px';
  e.style.bottom = y + 'px';
  tower.append(e);
  return { el: e, w, x, y };
}

function reset() {
  cancelAnimationFrame(raf);
  tower.innerHTML = '';
  stack = [];
  score = 0;
  speed = 0.8;
  running = false;
  moving = null;

  scoreEl.textContent = '0';
  scoreFoot.textContent = '0';

  const baseW = Math.min(180, width() * 0.62);
  const baseX = (width() - baseW) / 2;

  // Invisible foundation.
  stack.push({ w: baseW, x: baseX, y: 0, el: null });

  // First moving block.
  moving = makeBlock(baseW, -baseW, blockH);
}

function start() {
  reset();
  running = true;
  overlay.classList.add('hidden');
  tick();
}

function tick() {
  if (!running || !moving) return;

  moving.x += speed;

  if (moving.x > width()) {
    moving.x = -moving.w;
  }

  moving.el.style.left = moving.x + 'px';

  raf = requestAnimationFrame(tick);
}

function drop() {
  if (!running || !moving) return;

  const prev = stack[stack.length - 1];
  const left = Math.max(moving.x, prev.x);
  const right = Math.min(moving.x + moving.w, prev.x + prev.w);
  const overlap = right - left;

  if (overlap <= 0) {
    endGame();
    return;
  }

  moving.x = left;
  moving.w = overlap;
  moving.el.style.left = left + 'px';
  moving.el.style.width = overlap + 'px';
  moving.el.style.opacity = '1';

  stack.push(moving);

  score++;
  scoreEl.textContent = score;
  scoreFoot.textContent = score;

  if (score > localBest) {
    localBest = score;
    localStorage.setItem('stackBest', score);
    bestEl.textContent = localBest;
  }

  const newY = score * blockH;

  moving = makeBlock(overlap, -overlap, newY);
  moving.y = newY;
  moving.el.style.bottom = newY + 'px';

  // Gradual speed increase, reaching 1.35 at block 50.
  speed = 0.8 + (Math.min(score, 50) / 50) * 0.55;

  // Do NOT call tick() here.
  // The existing animation loop continues automatically.
}

function endGame() {
  running = false;
  cancelAnimationFrame(raf);

  overlay.classList.remove('hidden');
  titleEl.textContent = 'Game over';
  textEl.textContent = `You stacked ${score} blocks. Enter a name to submit your score.`;

  startBtn.textContent = 'Play again';
  showNameEntry();
}

function showNameEntry() {
  let box = document.querySelector('.namebox');

  if (box) box.remove();

  box = document.createElement('div');
  box.className = 'namebox';
  box.innerHTML = '<input maxlength="18" id="playerName" placeholder="Your name"><button id="submitScore">Submit</button>';

  overlay.querySelector('.overlaybox').append(box);
  box.querySelector('button').onclick = submitScore;
}

async function submitScore() {
  const name = (document.getElementById('playerName')?.value || 'Player')
    .trim().slice(0, 18) || 'Player';

  if (!supabaseClient) {
    textEl.textContent = 'Demo mode: configure Supabase to submit scores globally. Your local best is saved on this device.';
    return;
  }

  const btn = document.getElementById('submitScore');
  btn.disabled = true;
  btn.textContent = 'Submitting…';

  try {
    const { error } = await supabaseClient.rpc('submit_stack_score', {
      p_name: name,
      p_score: score
    });

    if (error) throw error;

    textEl.textContent = 'Score submitted!';
    await loadLeaderboard();
  } catch (e) {
    textEl.textContent = 'Score could not be submitted. Check your connection and try again.';
    console.error(e);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Submit';
  }
}

async function loadLeaderboard() {
  const list = document.getElementById('ranking');

  if (!supabaseClient) {
    list.innerHTML = '<li class="empty">Leaderboard unavailable in demo mode. Configure Supabase to enable global scores.</li>';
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
      ? data.map((p, i) => `<li><span>${i + 1}. ${escapeHTML(p.player_name)}</span><strong>${p.score}</strong></li>`).join('')
      : '<li class="empty">No scores yet.</li>';
  } catch (e) {
    list.innerHTML = '<li class="empty">Could not load rankings.</li>';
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
    } else if (overlay.classList.contains('hidden') === false) {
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
