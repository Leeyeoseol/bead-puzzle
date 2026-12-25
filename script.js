const COLS = 11;
const ROWS = 5;

const PIECES = {
  O: [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ],
  V3: [
    [0, 0],
    [1, 0],
    [1, 1],
  ],
  I: [
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
  ],
  L4: [
    [0, 0],
    [1, 0],
    [2, 0],
    [0, 1],
  ],
  L5: [
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
    [0, 1],
  ],
  Y: [
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
    [1, 1],
  ],
  N: [
    [0, 0],
    [1, 0],
    [2, 0],
    [2, 1],
    [3, 1],
  ],
  P: [
    [0, 0],
    [1, 0],
    [2, 0],
    [0, 1],
    [1, 1],
  ],
  U: [
    [0, 0],
    [1, 0],
    [2, 0],
    [0, 1],
    [2, 1],
  ],
  W: [
    [0, 0],
    [1, 0],
    [1, 1],
    [2, 1],
    [2, 2],
  ],
  V5: [
    [0, 0],
    [0, 1],
    [0, 2],
    [1, 2],
    [2, 2],
  ],
  X: [
    [1, 0],
    [0, 1],
    [1, 1],
    [2, 1],
    [1, 2],
  ],
};

const COLORS = {
  O: "#cdf060",
  V3: "#ffffff",
  I: "#7a5cf0",
  L4: "#ff9a26",
  L5: "#2f86f6",
  Y: "#ffaed0",
  N: "#4cc23a",
  P: "#ff5a3c",
  U: "#ffdf2b",
  W: "#f03a9c",
  V5: "#62d4f5",
  X: "#b4b8c4",
};

let board = createBoard();
let shapes = {}; // 조각마다 지금 모양
let selectedId = null; // 고른 조각
let trayIds = []; // 남은 조각
let drag = null; //드래그 중인거
let fixedId = null; // 고정된 조각

//시계
let startTime = 0;
let timerId = null;

//힌트
let tries = 0;
let solution = null;

let history = []; //이전 상태 저장

let pausedAt = null; //일시정지 시간

let hintCount = 0; //힌트 횟수

let pressed = null; //마우스 누른거

let isShaking = false; //흔드는 중

//오디오
let audio = null;
let muted = localStorage.getItem("muted") === "true";

//전자음
function beep(freq, ms = 60, delay = 0) {
  if (!audio || muted) return;

  const osc = audio.createOscillator();
  const gain = audio.createGain();
  const start = audio.currentTime + delay / 1000;
  const end = start + ms / 1000;

  osc.type = "square";
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.05, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);

  osc.connect(gain).connect(audio.destination);
  osc.start(start);
  osc.stop(end);
}

//AudioContext 초기화
document.addEventListener("pointerdown", () => {
  audio ??= new AudioContext();
});

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createBoard() {
  //2차원 배열
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

function canPlace(board, piece, x, y) {
  //가능한지
  for (const [px, py] of piece) {
    const nx = x + px;
    const ny = y + py;

    if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) {
      return false;
    }
    if (board[ny][nx] !== null) {
      return false;
    }
  }
  return true;
}

function place(board, piece, x, y, id) {
  //조각 넣기
  for (const [px, py] of piece) {
    const nx = x + px;
    const ny = y + py;
    board[ny][nx] = id;
  }
}

function remove(board, id) {
  //id로 조각 제거
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (board[y][x] === id) {
        board[y][x] = null;
      }
    }
  }
}

function renderBoard(board) {
  //생성하고 색칠
  const gameBoard = document.querySelector("#game-board");
  gameBoard.innerHTML = ``;

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const hole = document.createElement("div");

      hole.classList.add("hole");
      hole.dataset.x = x;
      hole.dataset.y = y;

      // 데이터(board)를 확인해서 조각이 있으면 배경색 칠하기
      const id = board[y][x];
      if (id !== null) {
        hole.classList.add("filled");
        if (id === fixedId) {
          hole.classList.add("fixed");
        }
        hole.style.backgroundColor = COLORS[id];
      }
      gameBoard.appendChild(hole);
    }
  }
}

function createPieceEl(id) {
  const pieceEl = document.createElement("div");
  pieceEl.classList.add("piece");
  pieceEl.dataset.id = id;

  for (const [px, py] of shapes[id]) {
    const bead = document.createElement("div");
    bead.classList.add("bead");
    bead.style.gridColumn = px + 1;
    bead.style.gridRow = py + 1;
    bead.style.backgroundColor = COLORS[id];

    pieceEl.appendChild(bead);
  }

  return pieceEl;
}

function renderTray() {
  //남은 조각 그리기
  const tray = document.querySelector("#tray");
  tray.innerHTML = ``;

  for (const id of Object.keys(PIECES)) {
    if (!trayIds.includes(id)) {
      const emptySlot = document.createElement("div");
      tray.appendChild(emptySlot);
      continue;
    }

    const pieceEl = createPieceEl(id);
    if (id === selectedId) {
      pieceEl.classList.add("selected");
    }

    tray.appendChild(pieceEl);
  }
}

function placeRandom(board, piece, id) {
  while (true) {
    const x = Math.floor(Math.random() * COLS);
    const y = Math.floor(Math.random() * ROWS);

    if (canPlace(board, piece, x, y)) {
      place(board, piece, x, y, id);
      break;
    }
  }
}

function normalize(piece) {
  //0,0기준 정렬
  const minX = Math.min(...piece.map(([x, y]) => x));
  const minY = Math.min(...piece.map(([x, y]) => y));

  return piece
    .map(([x, y]) => [x - minX, y - minY])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

function rotate(piece) {
  //90도 회전
  return normalize(piece.map(([x, y]) => [-y, x]));
}

function flip(piece) {
  //좌우
  return normalize(piece.map(([x, y]) => [-x, y]));
}

function getRandomTransform(piece) {
  let result = Math.random() < 0.5 ? flip(piece) : piece;
  const times = Math.floor(Math.random() * 4);
  for (let i = 0; i < times; i++) {
    result = rotate(result);
  }
  return result;
}
function orientations(piece) {
  //조각 당 모든 모양
  const unique = [];
  const seen = new Set();

  let current = normalize(piece);
  for (let f = 0; f < 2; f++) {
    for (let r = 0; r < 4; r++) {
      const key = JSON.stringify(current);
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(current);
      }
      current = rotate(current);
    }
    current = flip(current);
  }
  return unique;
}

const ORIENTATIONS = Object.fromEntries(
  //모양 계산
  Object.entries(PIECES).map(([id, piece]) => [id, orientations(piece)]),
);

function findEmpty(board) {
  //첫 빈칸
  for (let x = 0; x < COLS; x++) {
    for (let y = 0; y < ROWS; y++) {
      if (board[y][x] === null) {
        return [x, y];
      }
    }
  }
  return null;
}

function solve(board, ids) {
  //풀이 탐색
  const empty = findEmpty(board);
  if (!empty) return true; //빈칸이 없으면 true

  if (++tries > 20000) return null; //시도 횟수 초과 포기

  const [ex, ey] = empty;

  for (const id of ids) {
    const restIds = ids.filter((item) => item !== id);

    for (const shape of ORIENTATIONS[id]) {
      const x = ex - shape[0][0];
      const y = ey - shape[0][1];

      if (!canPlace(board, shape, x, y)) continue;

      place(board, shape, x, y, id);
      const res = solve(board, restIds);

      if (res !== false) return res;

      remove(board, id);
    }
  }

  return false;
}

function say(text) {
  //텍스트 변경
  document.querySelector("#message").textContent = text;
}

function formatTime(sec) {
  const mins = String(Math.floor(sec / 60)).padStart(2, "0");
  const secs = String(sec % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function updateTimer() {
  //시간 업데이트
  const elapsedSec = Math.floor((Date.now() - startTime) / 1000);
  document.querySelector("#game-time").textContent = formatTime(elapsedSec);
}

async function shake() {
  if (isShaking) return;

  const allIds = Object.keys(PIECES);
  let pickedId = null;

  while (true) {
    board = createBoard();
    pickedId = allIds[Math.floor(Math.random() * allIds.length)];
    placeRandom(board, getRandomTransform(PIECES[pickedId]), pickedId);

    trayIds = allIds.filter((id) => id !== pickedId);

    const copy = board.map((row) => [...row]);
    const shuffledIds = [...trayIds].sort(() => Math.random() - 0.5);

    tries = 0;
    const result = solve(copy, shuffledIds);

    if (result === true) {
      solution = copy; //힌트용저장
      break;
    }
  }
  shapes = { ...PIECES };
  selectedId = null;
  history = [];

  hintCount = 0;
  say("조각을 끌어서 판을 채우세요");

  //일시정지 초기화
  pausedAt = null;
  renderPause();

  fixedId = pickedId;

  //시작 구간
  isShaking = true;
  renderPause();
  renderTray();

  clearInterval(timerId);
  document.querySelector("#game-time").textContent = formatTime(0);
  say("흔드는 중…");

  for (let i = 0; i < 12; i++) {
    const tempBoard = createBoard();
    placeRandom(tempBoard, getRandomTransform(PIECES[pickedId]), pickedId);
    renderBoard(tempBoard);
    beep(200 + Math.random() * 600);
    await wait(100);
  }
  //종료 및 시작
  isShaking = false;
  renderPause();
  renderBoard(board);

  startTime = Date.now();
  updateTimer();
  timerId = setInterval(updateTimer, 200);
  say("조각을 끌어서 판을 채우세요");
}

function moveGhost(clientX, clientY) {
  if (!drag) return;
  drag.el.style.left = `${clientX - drag.el.offsetWidth / 2}px`;
  drag.el.style.top = `${clientY - drag.el.offsetHeight / 2}px`;
}

function startDrag(id, x, y, saved) {
  const ghostEl = createPieceEl(id);
  ghostEl.classList.add("ghost");
  document.querySelector("#game-container").appendChild(ghostEl);
  drag = { id, el: ghostEl, saved };
  moveGhost(x, y);
}

function rotateCurrent() {
  //선택한 조각 회전
  const id = drag ? drag.id : selectedId;
  if (!id || pausedAt !== null || isShaking) return;

  if (!drag || !drag.saved) saveHistory();
  shapes[id] = rotate(shapes[id]);
  renderTray();

  if (drag) {
    const rect = drag.el.getBoundingClientRect();
    const { saved } = drag;
    drag.el.remove();
    startDrag(
      id,
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
      saved,
    );
  }
}

function checkWin() {
  //완성 체크
  if (trayIds.length !== 0) return;

  [523, 659, 784, 1047].forEach((freq, i) => {
    beep(freq, 120, i * 120);
  });

  clearInterval(timerId);
  const sec = Math.floor((Date.now() - startTime) / 1000);
  const timeStr = formatTime(sec);

  if (hintCount > 0) {
    say(`완성! ${timeStr} · 힌트 ${hintCount}번`);
  } else {
    const best = localStorage.getItem("best");
    if (best === null || sec < Number(best)) {
      localStorage.setItem("best", sec);
      say(`완성! ${timeStr} · 최고 기록!`);
    } else {
      say(`완성! ${timeStr}`);
    }
  }
}

function saveHistory() {
  //이전 상태 저장
  history.push({
    board: board.map((row) => [...row]),
    trayIds: [...trayIds],
    shapes: { ...shapes },
  });
}

function undo() {
  //이전 상태 복원
  if (trayIds.length === 0 || history.length === 0) return;

  const prev = history.pop();
  board = prev.board;
  trayIds = prev.trayIds;
  shapes = prev.shapes;
  selectedId = null;

  renderBoard(board);
  renderTray();
}

function renderPause() {
  //일시정지 화면
  const isPaused = pausedAt !== null;
  const container = document.querySelector("#game-container");

  container.classList.toggle("paused", isPaused);
  container.classList.toggle("shaking", isShaking); // 흔들림 애니메이션 토글

  for (const selector of ["#rotate", "#flip", "#undo", "#hint"]) {
    document.querySelector(selector).disabled = isPaused || isShaking;
  }

  document.querySelector("#pause").disabled = isShaking;
  document.querySelector("#shake").disabled = isShaking;

  document
    .querySelector("#pause")
    .setAttribute("aria-label", isPaused ? "계속하기" : "일시정지");
}

function togglePause() {
  //일시정지 다시 시작
  if (trayIds.length === 0) return;

  if (pausedAt === null) {
    pausedAt = Date.now();
    clearInterval(timerId);
  } else {
    //다시 시작
    startTime += Date.now() - pausedAt;
    pausedAt = null;
    updateTimer();
    timerId = setInterval(updateTimer, 200);
  }

  renderPause();
}

function giveHint() {
  //힌트
  if (trayIds.length === 0) return;

  //모두 일치확인
  let isCompatible = true;
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (board[y][x] !== null && board[y][x] !== solution[y][x]) {
        isCompatible = false;
        break;
      }
    }
    if (!isCompatible) break;
  }

  //새 풀이 탐색
  if (!isCompatible) {
    const copy = board.map((row) => [...row]);
    const shuffledIds = [...trayIds].sort(() => Math.random() - 0.5);

    tries = 0;
    const result = solve(copy, shuffledIds);

    if (result === true) {
      solution = copy;
    } else {
      say("조각을 몇 개 빼 보세요");
      return;
    }
  }

  //랜덤으로정답 자리 배치
  const id = trayIds[Math.floor(Math.random() * trayIds.length)];
  const cells = [];

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (solution[y][x] === id) {
        cells.push([x, y]);
      }
    }
  }
  saveHistory();

  place(board, cells, 0, 0, id);
  shapes[id] = normalize(cells);
  trayIds = trayIds.filter((item) => item !== id);
  selectedId = null;

  hintCount++;
  beep(660);

  renderBoard(board);
  renderTray();
  checkWin();
}

function renderSound() {
  //소리 버튼
  const button = document.querySelector("#sound-toggle");
  button.classList.toggle("off", muted);
  button.setAttribute("aria-label", muted ? "소리 켜기" : "소리 끄기");
}
function toggleSound() {
  muted = !muted;
  localStorage.setItem("muted", muted);
  renderSound();
  beep(660);
}

document.querySelector("#game-board").addEventListener("click", (e) => {
  //조각 제거
  if (pausedAt !== null || isShaking || trayIds.length === 0) return;

  const hole = e.target.closest(".hole");
  if (!hole) return;

  const id = board[Number(hole.dataset.y)][Number(hole.dataset.x)];
  if (id === null) return;
  if (id === fixedId) {
    say("흔들어서 놓인 조각은 못 빼요");
    return;
  }
  saveHistory();
  remove(board, id);
  beep(330);
  say("");
  trayIds.push(id);

  renderBoard(board);
  renderTray();
});

document.querySelector("#tray").addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  if (pausedAt !== null || isShaking || drag) return;
  const pieceEl = e.target.closest(".piece");
  if (!pieceEl) return;
  startDrag(pieceEl.dataset.id, e.clientX, e.clientY, false);
});

document.querySelector("#game-board").addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  if (pausedAt !== null || isShaking || drag || trayIds.length === 0) return;
  const hole = e.target.closest(".hole");
  if (!hole) return;
  const x = Number(hole.dataset.x);
  const y = Number(hole.dataset.y);
  const id = board[y][x];
  if (id === null || id === fixedId) return;
  pressed = { id, x: e.clientX, y: e.clientY };
});

document.addEventListener("pointermove", (e) => {
  if (pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > 6) {
    const { id } = pressed;
    pressed = null;

    saveHistory();
    remove(board, id);
    beep(330);
    trayIds.push(id);
    renderBoard(board);
    renderTray();

    startDrag(id, e.clientX, e.clientY, true);
  }
  if (!drag) return;
  moveGhost(e.clientX, e.clientY);
});

document.addEventListener("pointerup", (e) => {
  pressed = null;
  if (!drag) return;

  const boardRect = document
    .querySelector("#game-board")
    .getBoundingClientRect();
  const ghostRect = drag.el.getBoundingClientRect();
  const cell = boardRect.width / COLS;

  const x = Math.round((ghostRect.left - boardRect.left) / cell);
  const y = Math.round((ghostRect.top - boardRect.top) / cell);

  const piece = shapes[drag.id];

  const inside =
    e.clientX >= boardRect.left &&
    e.clientX <= boardRect.right &&
    e.clientY >= boardRect.top &&
    e.clientY <= boardRect.bottom;

  if (inside && canPlace(board, piece, x, y)) {
    if (!drag.saved) saveHistory();
    place(board, piece, x, y, drag.id);
    beep(660);
    trayIds = trayIds.filter((id) => id !== drag.id);
    selectedId = null;

    renderBoard(board);
    renderTray();
    checkWin();
  }

  drag.el.remove();
  drag = null;
});

document.addEventListener("pointercancel", () => {
  pressed = null;
  if (!drag) return;
  drag.el.remove();
  drag = null;
});

document.querySelector("#tray").addEventListener("click", (e) => {
  if (pausedAt !== null || isShaking) return;
  const pieceEl = e.target.closest(".piece");
  if (!pieceEl) return; //빈 공간을 클릭한 경우 무시

  selectedId = pieceEl.dataset.id;
  renderTray();
});

document.querySelector("#rotate").addEventListener("click", rotateCurrent);

document
  .querySelector("#game-container")
  .addEventListener("contextmenu", (e) => {
    e.preventDefault();
    if (e.pointerType === "touch") return;

    if (!drag) {
      const pieceEl = e.target.closest(".piece");
      if (!pieceEl) return;
      selectedId = pieceEl.dataset.id;
    }
    rotateCurrent();
  });

document.addEventListener("keydown", (e) => {
  if (e.code === "KeyR" && !e.ctrlKey && !e.metaKey) rotateCurrent();
});

document.querySelector("#flip").addEventListener("click", () => {
  if (!selectedId || pausedAt !== null || isShaking) return;
  saveHistory();
  shapes[selectedId] = flip(shapes[selectedId]);
  renderTray();
});

document.querySelector("#shake").addEventListener("click", shake);
document.querySelector("#hint").addEventListener("click", giveHint);
document.querySelector("#undo").addEventListener("click", undo);
document.querySelector("#pause").addEventListener("click", togglePause);
document.querySelector("#sound-toggle").addEventListener("click", toggleSound);
renderSound();
shake();
