
const SUPABASE_URL = "https://avisojlrrkbedskrdggs.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_eVy3vj9Xty_e0ODUZMzfBQ_O7s2FYzU";

let supabaseClient = null;

try {
  if (window.supabase) {
    supabaseClient = window.supabase.createClient(
      SUPABASE_URL,
      SUPABASE_ANON_KEY
    );
  }
} catch (error) {
  console.error("Supabase initialization failed:", error);
}

const arena = document.getElementById("arena");
const tower = document.getElementById("tower");
const scoreEl = document.getElementById("score");
const scoreFoot = document.getElementById("scoreFoot");
const bestEl = document.getElementById("best");
const overlay = document.getElementById("overlay");
const startBtn = document.getElementById("start");
const titleEl = document.getElementById("overlayTitle");
const textEl = document.getElementById("overlayText");

const BLOCK_HEIGHT = 22;
const SNAP_TOLERANCE = 8;
const MAX_SYNC_POINTS = 10;

let towerContent;
let stack = [];
let moving = null;

let score = 0;
let blocksStacked = 0;
let syncCombo = 0;

let running = false;
let speed = 2.6;
let direction = 1;
let nextEntrySide = "left";

let animationFrame = null;
let lastFrame = 0;
let localBest = 0;

// PLAYER ID AND SAVED NAME
let playerId = "";
let savedPlayerName = "";

try {
  playerId = localStorage.getItem("stackPlayerId") || "";

  if (!playerId) {
    playerId = crypto.randomUUID();
    localStorage.setItem("stackPlayerId", playerId);
  }

  savedPlayerName = localStorage.getItem("stackPlayerName") || "";
} catch (error) {
  console.warn("Player identity storage unavailable.");
}

// RANDOM GAME OVER MESSAGES
const ragebaitMessages = [
  "Are you playing with your elbows?",
  "Even a tutorial would be disappointed",
  "Someone get you a participation trophy",
  "Your high score is probably a typo",
  "You just lost to coloured rectangles btw",
  "The leaderboard is safer without you",
  "A new record! Not a good one, but a record",
  "10/10 confidence. 0/10 execution",
  "Well played! Just kidding",
  "WHAT WAS THAT?",
  "Npc performance",
  "Almost impressive. Almost"
];

// LOCAL BEST
try {
  localBest = Number(localStorage.getItem("stackBest") || 0);
} catch (error) {
  console.warn("Local storage unavailable.");
}

bestEl.textContent = localBest;

// LOAD PIXEL FONT
const pixelFont = document.createElement("link");
pixelFont.rel = "stylesheet";
pixelFont.href =
  "https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap";
document.head.appendChild(pixelFont);

// STYLES
const effectStyles = document.createElement("style");

effectStyles.textContent = `
  .block.sync-glow {
    animation: stackGlow .55s ease-out;
    z-index: 5;
  }

  @keyframes stackGlow {
    0% {
      background: #ffffff;
      box-shadow: 0 0 24px 9px rgba(255,255,255,.95);
    }
    100% {
      background: #111111;
      box-shadow: 0 0 0 0 rgba(255,255,255,0);
    }
  }

  @keyframes pointsFloat {
    0% {
      opacity: 0;
      transform: translate(-50%, 15px) scale(.8);
    }
    20% {
      opacity: 1;
    }
    100% {
      opacity: 0;
      transform: translate(-50%, -45px) scale(1.15);
    }
  }

  .ragebait-message {
    font-size: clamp(16px, 4vw, 23px);
    font-weight: 800;
    margin: 12px 0;
    text-align: center;
  }

  #introLoadingScreen {
    position: fixed;
    inset: 0;
    z-index: 999999;
    background: #000;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 22px;
    color: white;
    font-family: Arial, sans-serif;
  }

  #introLoadingScreen .studio-title,
  #introLoadingScreen .loading-title {
    font-family: 'Press Start 2P', monospace;
    font-size: clamp(18px, 5vw, 25px);
    color: white;
    letter-spacing: 2px;
    text-align: center;
    padding: 0 12px;
  }

  #introLoadingScreen .loading-message {
    font-size: 14px;
    font-weight: 800;
    color: white;
    text-align: center;
    padding: 0 15px;
  }

  #introLoadingScreen .loading-track {
    width: min(260px, 70vw);
    height: 12px;
    border: 1px solid white;
    padding: 2px;
    box-sizing: border-box;
  }

  #introLoadingScreen .loading-fill {
    height: 100%;
    width: 0%;
    background: white;
    animation: introProgress 5s linear forwards;
  }

  @keyframes introProgress {
    from { width: 0%; }
    to { width: 100%; }
  }
`;

document.head.appendChild(effectStyles);

// FIVE SECOND INTRO LOADING SCREEN
function showIntroLoading() {
  const screen = document.createElement("div");

  screen.id = "introLoadingScreen";

  screen.innerHTML = `
    <div class="studio-title">Sxngularity Studios</div>

    <div class="loading-message">
      add mr.sxngularity on snap for updates
    </div>

    <div class="loading-title">LOADING</div>

    <div class="loading-track">
      <div class="loading-fill"></div>
    </div>
  `;

  document.body.appendChild(screen);

  setTimeout(() => {
    screen.style.transition = "opacity .2s ease";
    screen.style.opacity = "0";

    setTimeout(() => screen.remove(), 200);
  }, 5000);
}

function arenaWidth() {
  return tower.clientWidth;
}

function makeBlock(w, x, y, extraClass = "") {
  const el = document.createElement("div");

  el.className = "block " + extraClass;
  el.style.width = `${w}px`;
  el.style.left = `${x}px`;
  el.style.bottom = `${y}px`;

  towerContent.appendChild(el);

  return { el, w, x, y };
}

function updateWorldHeight(y) {
  towerContent.style.height =
    `${Math.max(tower.clientHeight, y + tower.clientHeight)}px`;
}

function updateCamera() {
  if (!moving || !towerContent) return;

  const target = tower.clientHeight * 0.55;
  const offset = Math.max(0, moving.y - target);

  towerContent.style.transform = `translateY(${offset}px)`;
}

function createMovingBlock(w, y) {
  if (nextEntrySide === "left") {
    direction = 1;
    moving = makeBlock(w, -w, y);
  } else {
    direction = -1;
    moving = makeBlock(w, arenaWidth(), y);
  }
}

function reset() {
  if (animationFrame !== null) {
    cancelAnimationFrame(animationFrame);
  }

  animationFrame = null;
  lastFrame = 0;

  tower.innerHTML = "";

  towerContent = document.createElement("div");
  towerContent.className = "tower-content";
  tower.appendChild(towerContent);

  stack = [];
  moving = null;

  score = 0;
  blocksStacked = 0;
  syncCombo = 0;

  speed = 2.6;
  direction = 1;
  nextEntrySide = "left";
  running = false;

  scoreEl.textContent = "0";
  scoreFoot.textContent = "0";
  bestEl.textContent = localBest;

  document.querySelector(".namebox")?.remove();
  document.querySelector(".ragebait-message")?.remove();

  const baseWidth = Math.min(180, arenaWidth() * 0.62);
  const baseX = (arenaWidth() - baseWidth) / 2;

  const base = makeBlock(baseWidth, baseX, 0);
  stack.push(base);

  createMovingBlock(baseWidth, BLOCK_HEIGHT);

  updateWorldHeight(BLOCK_HEIGHT);
  updateCamera();
}

function start() {
  reset();

  overlay.classList.add("hidden");
  running = true;

  animationFrame = requestAnimationFrame(tick);
}

function tick(timestamp) {
  if (!running || !moving) return;

  if (!lastFrame) lastFrame = timestamp;

  const delta = Math.min(timestamp - lastFrame, 40);
  lastFrame = timestamp;

  moving.x += speed * (delta / 16.67) * direction;

  if (moving.x + moving.w >= arenaWidth()) {
    moving.x = arenaWidth() - moving.w;
    direction = -1;
  }

  if (moving.x <= 0 && direction === -1) {
    moving.x = 0;
    direction = 1;
  }

  moving.el.style.left = `${moving.x}px`;

  animationFrame = requestAnimationFrame(tick);
}

function animateOffcut(x, w, y, side) {
  if (w <= 0) return;

  const piece = makeBlock(w, x, y, "offcut");

  piece.el.classList.add(
    side === "left" ? "offcut-left" : "offcut-right"
  );

  piece.el.addEventListener("animationend", () => {
    piece.el.remove();
  });
}

function flashBlock(block) {
  block.el.classList.remove("sync-glow");

  void block.el.offsetWidth;

  block.el.classList.add("sync-glow");
}

function animatePoints(points) {
  const popup = document.createElement("div");

  popup.textContent = `+${points}`;

  popup.style.cssText = `
    position: absolute;
    top: 105px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 6;
    font-size: 27px;
    font-weight: bold;
    color: #111;
    pointer-events: none;
    animation: pointsFloat .8s ease-out forwards;
  `;

  arena.appendChild(popup);

  popup.addEventListener("animationend", () => {
    popup.remove();
  });
}

function drop() {
  if (!running || !moving) return;

  const previous = stack[stack.length - 1];
  const currentY = moving.y;

  const isSync =
    Math.abs(moving.x - previous.x) <= SNAP_TOLERANCE;

  if (isSync) {
    moving.x = previous.x;
  }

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

  if (!isSync) {
    if (moving.x < previous.x) {
      animateOffcut(
        moving.x,
        previous.x - moving.x,
        currentY,
        "left"
      );
    }

    if (moving.x + moving.w > previous.x + previous.w) {
      animateOffcut(
        previous.x + previous.w,
        moving.x + moving.w - (previous.x + previous.w),
        currentY,
        "right"
      );
    }
  }

  moving.x = left;
  moving.w = overlap;

  moving.el.style.left = `${left}px`;
  moving.el.style.width = `${overlap}px`;

  stack.push(moving);
  flashBlock(moving);

  blocksStacked++;

  let earnedPoints;

  if (isSync) {
    syncCombo++;
    earnedPoints = Math.min(syncCombo + 1, MAX_SYNC_POINTS);
  } else {
    syncCombo = 0;
    earnedPoints = 1;
  }

  score += earnedPoints;

  scoreEl.textContent = score;
  scoreFoot.textContent = score;

  animatePoints(earnedPoints);

  if (score > localBest) {
    localBest = score;
    bestEl.textContent = localBest;

    try {
      localStorage.setItem("stackBest", String(score));
    } catch (error) {
      console.warn("Could not save best score.");
    }
  }

  const nextY = (blocksStacked + 1) * BLOCK_HEIGHT;

  nextEntrySide =
    nextEntrySide === "left" ? "right" : "left";

  createMovingBlock(overlap, nextY);

  speed = 2.6 + (Math.min(blocksStacked, 50) / 50) * 1.8;

  updateWorldHeight(nextY);
  updateCamera();
}

function endGame() {
  running = false;

  if (animationFrame !== null) {
    cancelAnimationFrame(animationFrame);
  }

  animationFrame = null;

  overlay.classList.remove("hidden");

  titleEl.textContent = "Game over";

  document.querySelector(".ragebait-message")?.remove();

  const randomMessage =
    ragebaitMessages[
      Math.floor(Math.random() * ragebaitMessages.length)
    ];

  const messageEl = document.createElement("div");

  messageEl.className = "ragebait-message";
  messageEl.textContent = randomMessage;

  textEl.parentNode.insertBefore(messageEl, textEl);

  textEl.textContent =
    `You stacked ${blocksStacked} blocks and scored ${score} points.`;

  startBtn.textContent = "Play again";

  if (savedPlayerName) {
    textEl.textContent += " Score updating...";
    submitScore(savedPlayerName, true);
  } else {
    textEl.textContent += " Enter a name to save your leaderboard score.";
    showNameEntry();
  }
}

function showNameEntry() {
  document.querySelector(".namebox")?.remove();

  const box = document.createElement("div");
  box.className = "namebox";

  const input = document.createElement("input");
  input.id = "playerName";
  input.maxLength = 18;
  input.placeholder = "Your name";

  const button = document.createElement("button");
  button.id = "submitScore";
  button.textContent = "Submit";
  button.addEventListener("click", () => {
    submitScore(input.value, false);
  });

  box.append(input, button);

  overlay.querySelector(".overlaybox").appendChild(box);
}

async function submitScore(inputName, automatic = false) {
  const name = (inputName || "Player").trim().slice(0, 18) || "Player";

  if (!supabaseClient) {
    textEl.textContent =
      "Leaderboard connection unavailable. Your local best is saved.";
    return;
  }

  const button = document.getElementById("submitScore");

  if (button) {
    button.disabled = true;
    button.textContent = "Submitting...";
  }

  try {
    const { error } = await supabaseClient.rpc(
      "submit_stack_score",
      {
        p_player_id: playerId,
        p_name: name,
        p_score: score
      }
    );

    if (error) throw error;

    // SAVE NAME FOR FUTURE ROUNDS
    savedPlayerName = name;

    try {
      localStorage.setItem("stackPlayerName", name);
    } catch (error) {
      console.warn("Could not save player name.");
    }

    document.querySelector(".namebox")?.remove();

    textEl.textContent = automatic
      ? `You stacked ${blocksStacked} blocks and scored ${score} points. Score updated!`
      : "Score submitted successfully! Your name is saved for future rounds.";

    await loadLeaderboard();

  } catch (error) {
    console.error("Score submission failed:", error);

    textEl.textContent =
      "Score could not be submitted. Please try again.";

    if (!document.querySelector(".namebox")) {
      showNameEntry();
    }

  } finally {
    const retryButton = document.getElementById("submitScore");

    if (retryButton) {
      retryButton.disabled = false;
      retryButton.textContent = "Submit";
    }
  }
}

async function loadLeaderboard() {
  const list = document.getElementById("ranking");

  if (!supabaseClient) {
    list.innerHTML =
      '<li class="empty">Leaderboard unavailable.</li>';
    return;
  }

  list.innerHTML = '<li class="empty">Loading...</li>';

  try {
    const { data, error } = await supabaseClient
      .from("stack_scores")
      .select("player_name,score")
      .order("score", { ascending: false })
      .limit(10);

    if (error) throw error;

    list.innerHTML = "";

    if (!data || data.length === 0) {
      list.innerHTML = '<li class="empty">No scores yet.</li>';
      return;
    }

    data.forEach((player, index) => {
      const item = document.createElement("li");
      const name = document.createElement("span");
      const points = document.createElement("strong");

      name.textContent = `${index + 1}. ${player.player_name}`;
      points.textContent = player.score;

      item.append(name, points);
      list.appendChild(item);
    });

  } catch (error) {
    console.error("Leaderboard failed:", error);

    list.innerHTML =
      '<li class="empty">Could not load rankings.</li>';
  }
}

function closeGame() {
  running = false;

  if (animationFrame !== null) {
    cancelAnimationFrame(animationFrame);
  }

  animationFrame = null;

  reset();

  overlay.classList.remove("hidden");

  titleEl.textContent = "Stack the blocks";
  textEl.textContent = "Tap or press Space to drop a block.";
  startBtn.textContent = "Start game";
}

function initializeGame() {
  if (
    !arena || !tower || !scoreEl || !scoreFoot ||
    !bestEl || !overlay || !startBtn || !titleEl || !textEl
  ) {
    console.error("Missing game HTML elements.");
    return;
  }

  showIntroLoading();

  startBtn.addEventListener("click", start);

  arena.addEventListener("pointerdown", event => {
    if (event.target.closest("button")) return;
    if (!running) return;

    event.preventDefault();
    drop();
  });

  window.addEventListener("keydown", event => {
    if (event.code !== "Space") return;
    if (event.target.matches("input")) return;

    event.preventDefault();

    if (running) {
      drop();
    } else if (!overlay.classList.contains("hidden")) {
      start();
    }
  });

  document.getElementById("refresh")
    .addEventListener("click", loadLeaderboard);

  document.getElementById("close")
    .addEventListener("click", closeGame);

  reset();
  loadLeaderboard();

  console.log("Stack game initialized successfully.");
}

initializeGame();
