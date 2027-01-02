(() => {
  'use strict';

  const RANKS = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const MAX_RANK_INDEX = RANKS.length - 1;
  const MIN_PLAYERS = 4;
  const MAX_PLAYERS = 8;
  const DEFAULT_PLAYERS = 6;
  const MAX_REBEL_COUNT = 2;
  const UNSET_PLAYER_NAME = '新玩家';
  const STORAGE_KEY = 'poker_zhaopengyou_state_v1';
  const TAP_WINDOW_MS = 320;
  const DRAG_THRESHOLD_PX = 14;

  // 预设玩家名（严格按字母排序）
  const PRESET_NAMES = ['Angely', 'Colt', 'Doris', 'Michael', 'Sam', 'Shirley', 'Spring', 'Taylor'];

  const REBEL_ICON_SVG = `
    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M14.5 4L20 4L20 9.5L10.5 19L5 13.5L14.5 4Z" fill="#fecaca" stroke="#fef2f2" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M4 20L7.5 16.5M3.5 16.5L7.5 20.5" stroke="#fde68a" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M9.5 4L4 4L4 9.5L13.5 19L19 13.5L9.5 4Z" fill="#fca5a5" fill-opacity="0.7" stroke="#fef2f2" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M20 20L16.5 16.5M20.5 16.5L16.5 20.5" stroke="#fde68a" stroke-width="1.8" stroke-linecap="round"/>
    </svg>
  `;

  const NOTRUMP_SVG = `
    <svg class="notrump-svg" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="18" cy="18" r="11.5" stroke="currentColor" stroke-width="3.6"/>
      <line x1="9.5" y1="26.5" x2="26.5" y2="9.5" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/>
    </svg>
  `;

  const TRUMP_SUITS = {
    spade: { symbol: '♠', label: '黑桃', isRed: false, isNoTrump: false },
    heart: { symbol: '♥', label: '红桃', isRed: true, isNoTrump: false },
    club: { symbol: '♣', label: '梅花', isRed: false, isNoTrump: false },
    diamond: { symbol: '♦', label: '方块', isRed: true, isNoTrump: false },
    notrump: { symbol: '∅', label: '无主', isRed: false, isNoTrump: true },
  };

  const OUTCOME_CONFIG = {
    banker_win: { label: '庄+跟庄获胜', target: 'banker_and_friends', delta: 1 },
    banker_jump1: { label: '庄+跟庄跳级', target: 'banker_and_friends', delta: 2 },
    banker_jump2: { label: '庄+跟庄跳两级', target: 'banker_and_friends', delta: 3 },
    idle_win: { label: '闲家获胜', target: 'none', delta: 0 },
    idle_jump1: { label: '闲家跳级', target: 'idles', delta: 1 },
    idle_jump2: { label: '闲家跳两级', target: 'idles', delta: 2 },
  };

  const BANKER_CROWN_SVG = `
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M8 46L5 20L21 31L32 12L43 31L59 20L56 46H8Z" fill="url(#crownGrad)" stroke="#fef08a" stroke-width="2.5" stroke-linejoin="round"/>
      <rect x="9" y="48" width="46" height="7" rx="3.5" fill="url(#crownGrad)" stroke="#fef08a" stroke-width="2"/>
      <circle cx="5" cy="18" r="3.5" fill="#fde047"/>
      <circle cx="32" cy="10" r="4" fill="#fef08a"/>
      <circle cx="59" cy="18" r="3.5" fill="#fde047"/>
      <circle cx="32" cy="36" r="4" fill="#ef4444" stroke="#fef08a" stroke-width="1.5"/>
      <defs>
        <linearGradient id="crownGrad" x1="32" y1="10" x2="32" y2="55" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#fde047"/>
          <stop offset="60%" stop-color="#f59e0b"/>
          <stop offset="100%" stop-color="#b45309"/>
        </linearGradient>
      </defs>
    </svg>
  `;

  const FOLLOWER_EMBLEM_SVG = `
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M32 7L53 15V31C53 43.5 43.8 53.6 32 57C20.2 53.6 11 43.5 11 31V15L32 7Z" fill="url(#followGrad)" stroke="#99f6e4" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M22 33L29 26L22 19M33 33L40 26L33 19" stroke="#042f2e" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M23 42H41" stroke="#ccfbf1" stroke-width="3.5" stroke-linecap="round"/>
      <defs>
        <linearGradient id="followGrad" x1="32" y1="7" x2="32" y2="57" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#5eead4"/>
          <stop offset="60%" stop-color="#14b8a6"/>
          <stop offset="100%" stop-color="#0f766e"/>
        </linearGradient>
      </defs>
    </svg>
  `;

  function createDefaultState() {
    return {
      players: Array.from({ length: DEFAULT_PLAYERS }, (_, i) => ({
        id: i,
        name: UNSET_PLAYER_NAME,
        rankIndex: 0,
        rebelCount: 0,
      })),
      bankerId: null,
      friendIds: [],
      trumpSuit: null,
      trumpPlayerId: null,
      history: [],
      undoStack: [],
    };
  }

  function clampRank(index) {
    return Math.max(0, Math.min(MAX_RANK_INDEX, index));
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed.players) || parsed.players.length < MIN_PLAYERS || parsed.players.length > MAX_PLAYERS) {
        return createDefaultState();
      }
      return {
        players: parsed.players.map((p, i) => ({
          id: typeof p.id === 'number' ? p.id : i,
          name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : UNSET_PLAYER_NAME,
          rankIndex: clampRank(Number(p.rankIndex) || 0),
          rebelCount: Math.max(0, Math.min(MAX_REBEL_COUNT, Number(p.rebelCount) || 0)),
        })),
        bankerId: typeof parsed.bankerId === 'number' ? parsed.bankerId : null,
        friendIds: Array.isArray(parsed.friendIds) ? parsed.friendIds : [],
        trumpSuit: typeof parsed.trumpSuit === 'string' && TRUMP_SUITS[parsed.trumpSuit] ? parsed.trumpSuit : null,
        trumpPlayerId: typeof parsed.trumpPlayerId === 'number' ? parsed.trumpPlayerId : null,
        history: Array.isArray(parsed.history) ? parsed.history : [],
        undoStack: Array.isArray(parsed.undoStack) ? parsed.undoStack : [],
      };
    } catch {
      return createDefaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }

  function getPlayerById(id) {
    return state.players.find((p) => p.id === id) || null;
  }

  function snapshotForUndo() {
    return {
      players: state.players.map((p) => ({ ...p })),
      bankerId: state.bankerId,
      friendIds: [...state.friendIds],
      trumpSuit: state.trumpSuit,
      trumpPlayerId: state.trumpPlayerId,
      history: state.history.map((h) => ({ ...h })),
    };
  }

  let state = loadState();
  let editingNamePlayerId = null;
  let pendingTrumpPlayerId = null;
  let isHistoryOpen = false;
  let suppressNextClick = false;

  // 多击手势状态：单击打开统一浮层（改名/主花色），双击朋友，三击庄家
  const tapTrackers = new Map();
  function getTapTracker(playerId) {
    if (!tapTrackers.has(playerId)) {
      tapTrackers.set(playerId, { count: 0, timer: null });
    }
    return tapTrackers.get(playerId);
  }

  // 拖拽换位状态（独立兼容触屏 Touch Events 与桌面 Mouse Events）
  const dragState = {
    active: false,
    mode: null, // 'touch' | 'mouse'
    touchId: null,
    moving: false,
    sourceId: null,
    targetId: null,
    startX: 0,
    startY: 0,
    ghostEl: null,
  };

  // DOM 引用
  const playersBoard = document.getElementById('playersBoard');
  const addPlayerLeftBtn = document.getElementById('addPlayerLeftBtn');
  const addPlayerRightBtn = document.getElementById('addPlayerRightBtn');
  const toastBanner = document.getElementById('toastBanner');
  const undoBtn = document.getElementById('undoBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const helpModal = document.getElementById('helpModal');
  const helpCloseBtn = document.getElementById('helpCloseBtn');
  const outcomeButtons = Array.from(document.querySelectorAll('.outcome-btn'));

  const historyToggle = document.getElementById('historyToggle');
  const historyTitle = document.getElementById('historyTitle');
  const historyArrow = document.getElementById('historyArrow');
  const historyPanel = document.getElementById('historyPanel');
  const historyThead = document.getElementById('historyThead');
  const historyTbody = document.getElementById('historyTbody');
  const historyEmpty = document.getElementById('historyEmpty');

  const trumpModal = document.getElementById('trumpModal');
  const trumpModalTitle = document.getElementById('trumpModalTitle');
  const trumpOptions = Array.from(document.querySelectorAll('.trump-option'));
  const trumpClearBtn = document.getElementById('trumpClearBtn');
  const trumpCancelBtn = document.getElementById('trumpCancelBtn');
  const rebelQuotaBadge = document.getElementById('rebelQuotaBadge');
  const rebelBtn = document.getElementById('rebelBtn');

  const resetModal = document.getElementById('resetModal');
  const resetCancelBtn = document.getElementById('resetCancelBtn');
  const resetConfirmBtn = document.getElementById('resetConfirmBtn');

  const unnamedModal = document.getElementById('unnamedModal');
  const unnamedModalDesc = document.getElementById('unnamedModalDesc');
  const unnamedCloseBtn = document.getElementById('unnamedCloseBtn');
  const unnamedGoBtn = document.getElementById('unnamedGoBtn');

  const ascendOverlay = document.getElementById('ascendOverlay');
  const fireworksCanvas = document.getElementById('fireworksCanvas');
  const confettiLayer = document.getElementById('confettiLayer');
  const ascendList = document.getElementById('ascendList');
  const ascendCloseBtn = document.getElementById('ascendCloseBtn');

  let fireworksRafId = null;
  let fireworksTimerId = null;

  function ensureAllPlayersNamed(actionLabel) {
    const unnamedPlayers = state.players.filter(isUnnamedPlayer);
    if (unnamedPlayers.length > 0) {
      unnamedModalDesc.textContent = `当前还有 ${unnamedPlayers.length} 位「${UNSET_PLAYER_NAME}」未设置名字，请先设置全部玩家名字后再${actionLabel}。`;
      unnamedModal.hidden = false;
      return false;
    }
    return true;
  }

  // 核心身份操作
  function toggleBanker(playerId) {
    if (!ensureAllPlayersNamed('设置庄家')) return;
    if (state.bankerId === playerId) {
      state.bankerId = null;
    } else {
      state.bankerId = playerId;
      state.friendIds = state.friendIds.filter((id) => id !== playerId);
    }
    saveState();
    render();
  }

  function getMaxFollowers(playerCount = state.players.length) {
    return Math.max(0, Math.floor(playerCount / 2 - 1));
  }

  function toggleFriend(playerId) {
    if (!ensureAllPlayersNamed('设置跟庄')) return;
    if (state.bankerId === playerId) {
      return; // 庄家不能同时设为跟庄
    }
    if (state.friendIds.includes(playerId)) {
      state.friendIds = state.friendIds.filter((id) => id !== playerId);
    } else {
      const maxFollowers = getMaxFollowers();
      if (state.friendIds.length >= maxFollowers) {
        showToast(`${state.players.length}人局最多只能有 ${maxFollowers} 位跟庄`);
        return;
      }
      state.friendIds = [...state.friendIds, playerId];
    }
    saveState();
    render();
  }

  function handlePlayerTopTap(playerId) {
    if (suppressNextClick) {
      suppressNextClick = false;
      return;
    }

    const tracker = getTapTracker(playerId);
    tracker.count += 1;

    if (tracker.timer) {
      clearTimeout(tracker.timer);
      tracker.timer = null;
    }

    if (tracker.count >= 3) {
      tracker.count = 0;
      toggleBanker(playerId);
      return;
    }

    tracker.timer = setTimeout(() => {
      const finalCount = tracker.count;
      tracker.count = 0;
      tracker.timer = null;
      if (finalCount === 2) {
        toggleFriend(playerId);
      } else if (finalCount === 1) {
        openTrumpModal(playerId);
      }
    }, TAP_WINDOW_MS);
  }

  function reorderPlayers(sourceId, targetId) {
    if (sourceId === targetId) return;
    const fromIdx = state.players.findIndex((p) => p.id === sourceId);
    const toIdx = state.players.findIndex((p) => p.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const [moved] = state.players.splice(fromIdx, 1);
    state.players.splice(toIdx, 0, moved);
    saveState();
    render();
  }

  let toastTimer = null;
  function showToast(msg) {
    toastBanner.textContent = msg;
    toastBanner.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastBanner.hidden = true;
      toastTimer = null;
    }, 2400);
  }

  function isUnnamedPlayer(player) {
    const trimmed = (player.name || '').trim();
    return !trimmed || trimmed === UNSET_PLAYER_NAME;
  }

  function isNameTakenByOther(name, currentPlayerId) {
    const trimmed = name.trim();
    if (!trimmed || trimmed === UNSET_PLAYER_NAME) return false; // 多个未命名「新玩家」允许共存
    const target = trimmed.toLowerCase();
    return state.players.some((p) => p.id !== currentPlayerId && p.name.trim().toLowerCase() === target);
  }

  function addPlayerAt(side) {
    if (state.players.length >= MAX_PLAYERS) return;
    const maxId = state.players.reduce((m, p) => Math.max(m, p.id), -1);
    const maxHistId = state.history.reduce((m, h) => {
      if (!h.ranksAfterById) return m;
      const ids = Object.keys(h.ranksAfterById).map(Number);
      return ids.length ? Math.max(m, ...ids) : m;
    }, -1);
    const newPlayer = {
      id: Math.max(maxId, maxHistId) + 1,
      name: UNSET_PLAYER_NAME,
      rankIndex: 0,
      rebelCount: 0,
    };
    if (side === 'left') {
      state.players.unshift(newPlayer);
    } else {
      state.players.push(newPlayer);
    }
    saveState();
    render();
  }

  function removePlayerById(playerId) {
    if (state.players.length <= MIN_PLAYERS) return;
    const idx = state.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return;

    const [removed] = state.players.splice(idx, 1);
    if (state.bankerId === removed.id) state.bankerId = null;
    state.friendIds = state.friendIds.filter((id) => id !== removed.id);
    const maxFollowers = getMaxFollowers();
    if (state.friendIds.length > maxFollowers) {
      state.friendIds = state.friendIds.slice(0, maxFollowers);
    }
    if (state.trumpPlayerId === removed.id) {
      state.trumpPlayerId = null;
      state.trumpSuit = null;
    }
    if (editingNamePlayerId === removed.id) editingNamePlayerId = null;

    saveState();
    render();
  }

  function findNextIdleBankerId(prevBankerId, friendSet) {
    const count = state.players.length;
    const bankerIdx = state.players.findIndex((p) => p.id === prevBankerId);
    if (bankerIdx === -1 || count === 0) return null;

    for (let offset = 1; offset < count; offset += 1) {
      const candidate = state.players[(bankerIdx + offset) % count];
      if (!friendSet.has(candidate.id)) {
        return candidate.id;
      }
    }
    return state.players[(bankerIdx + 1) % count].id;
  }

  // 触发造反（手牌分值 ≤ 20，每名玩家最多 2 次）
  function triggerRebel(playerId) {
    if (!ensureAllPlayersNamed('发起造反')) return;
    const player = getPlayerById(playerId);
    if (!player) return;
    if ((player.rebelCount || 0) >= MAX_REBEL_COUNT) {
      showToast(`${player.name} 已达到造反上限（${MAX_REBEL_COUNT} 次）`);
      return;
    }

    state.undoStack.push(snapshotForUndo());
    if (state.undoStack.length > 30) {
      state.undoStack.shift();
    }

    player.rebelCount = (player.rebelCount || 0) + 1;

    const ranksById = {};
    const playerNamesById = {};
    state.players.forEach((p) => {
      ranksById[p.id] = p.rankIndex;
      playerNamesById[p.id] = p.name;
    });

    const normalRoundCount = state.history.filter((h) => h.outcomeKey !== 'rebel').length;
    state.history.push({
      round: normalRoundCount + 1,
      outcomeKey: 'rebel',
      outcomeLabel: `${player.name} 造反（重新抢庄）`,
      rebelPlayerId: player.id,
      bankerId: state.bankerId,
      friendIds: [...state.friendIds],
      trumpSuit: state.trumpSuit,
      ranksBeforeById: ranksById,
      ranksAfterById: ranksById,
      playerNamesById,
    });

    // 取消现有庄家/跟庄/主花色，重新抢庄，所有玩家级别不变
    state.bankerId = null;
    state.friendIds = [];
    state.trumpSuit = null;
    state.trumpPlayerId = null;

    saveState();
    render();
    closeTrumpModal();
    showToast(`⚔ ${player.name} 造反！请重新抢庄`);
  }

  // 结算一局
  function applyOutcome(outcomeKey) {
    if (state.bankerId === null) return;
    if (!ensureAllPlayersNamed('进行结算')) return;

    const config = OUTCOME_CONFIG[outcomeKey];
    if (!config) return;

    state.undoStack.push(snapshotForUndo());
    if (state.undoStack.length > 30) {
      state.undoStack.shift();
    }

    const ranksBeforeById = {};
    state.players.forEach((p) => {
      ranksBeforeById[p.id] = p.rankIndex;
    });

    const friendSet = new Set(state.friendIds);
    const ascendedNames = [];

    state.players.forEach((player) => {
      let shouldUpgrade = false;
      if (config.target === 'banker_and_friends') {
        shouldUpgrade = player.id === state.bankerId || friendSet.has(player.id);
      } else if (config.target === 'idles') {
        shouldUpgrade = player.id !== state.bankerId && !friendSet.has(player.id);
      }

      if (shouldUpgrade && config.delta > 0) {
        const rawNext = player.rankIndex + config.delta;
        if (rawNext > MAX_RANK_INDEX) {
          ascendedNames.push(player.name);
        }
        player.rankIndex = clampRank(rawNext);
      }
    });

    const ranksAfterById = {};
    const playerNamesById = {};
    state.players.forEach((p) => {
      ranksAfterById[p.id] = p.rankIndex;
      playerNamesById[p.id] = p.name;
    });

    const normalRoundCount = state.history.filter((h) => h.outcomeKey !== 'rebel').length;
    state.history.push({
      round: normalRoundCount + 1,
      outcomeKey,
      outcomeLabel: config.label,
      bankerId: state.bankerId,
      friendIds: [...state.friendIds],
      trumpSuit: state.trumpSuit,
      ranksBeforeById,
      ranksAfterById,
      playerNamesById,
    });

    // 前三个按钮（庄+朋友胜）：庄家不变（连庄）；后三个按钮（闲家胜）：从上把庄家左到右的下一个闲家自动设庄
    if (!outcomeKey.startsWith('banker_')) {
      state.bankerId = findNextIdleBankerId(state.bankerId, friendSet);
    }
    state.friendIds = [];
    state.trumpSuit = null;
    state.trumpPlayerId = null;

    saveState();
    render();

    if (ascendedNames.length > 0) {
      showAscendOverlay(ascendedNames);
    }
  }

  function showAscendOverlay(names) {
    ascendList.innerHTML = '';
    names.forEach((name) => {
      const line = document.createElement('div');
      line.className = 'ascend-item';
      line.appendChild(document.createTextNode('恭喜'));
      const nameSpan = document.createElement('span');
      nameSpan.className = 'ascend-gold-name';
      nameSpan.textContent = name;
      line.appendChild(nameSpan);
      line.appendChild(document.createTextNode('飞升！'));
      ascendList.appendChild(line);
    });

    ascendOverlay.hidden = false;
    launchConfetti();
    startFireworks();
  }

  function hideAscendOverlay() {
    ascendOverlay.hidden = true;
    confettiLayer.innerHTML = '';
    stopFireworks();
  }

  function launchConfetti() {
    confettiLayer.innerHTML = '';
    const colors = ['#fde047', '#f59e0b', '#ef4444', '#2dd4bf', '#38bdf8', '#f472b6', '#a78bfa'];
    const count = 110;
    for (let i = 0; i < count; i += 1) {
      const piece = document.createElement('span');
      piece.className = 'confetti-piece';
      piece.style.left = `${Math.random() * 100}%`;
      piece.style.backgroundColor = colors[i % colors.length];
      piece.style.animationDelay = `${(Math.random() * 1.4).toFixed(2)}s`;
      piece.style.setProperty('--fall-duration', `${(2.4 + Math.random() * 2.0).toFixed(2)}s`);
      piece.style.setProperty('--drift-x', `${Math.round((Math.random() - 0.5) * 260)}px`);
      piece.style.setProperty('--spin', `${Math.round(420 + Math.random() * 900)}deg`);
      confettiLayer.appendChild(piece);
    }
  }

  function stopFireworks() {
    if (fireworksRafId !== null) {
      cancelAnimationFrame(fireworksRafId);
      fireworksRafId = null;
    }
    if (fireworksTimerId !== null) {
      clearInterval(fireworksTimerId);
      fireworksTimerId = null;
    }
    if (fireworksCanvas) {
      const ctx = fireworksCanvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, fireworksCanvas.width, fireworksCanvas.height);
    }
  }

  function startFireworks() {
    stopFireworks();
    if (!fireworksCanvas) return;
    const ctx = fireworksCanvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      fireworksCanvas.width = window.innerWidth;
      fireworksCanvas.height = window.innerHeight;
    };
    resize();

    const palettes = [
      ['#fde047', '#f59e0b', '#fffbeb'],
      ['#ef4444', '#fb7185', '#fde68a'],
      ['#38bdf8', '#2dd4bf', '#e0f2fe'],
      ['#f472b6', '#c084fc', '#fae8ff'],
      ['#4ade80', '#fde047', '#dcfce7'],
    ];

    const particles = [];

    const spawnBurst = (cx, cy) => {
      const palette = palettes[Math.floor(Math.random() * palettes.length)];
      const count = 64 + Math.floor(Math.random() * 34);
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
        const speed = 2.2 + Math.random() * 7.8;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          decay: 0.012 + Math.random() * 0.014,
          radius: 2.2 + Math.random() * 3.4,
          color: palette[i % palette.length],
          gravity: 0.065,
        });
      }
    };

    const fireSalvo = (burstCount) => {
      const w = fireworksCanvas.width;
      const h = fireworksCanvas.height;
      for (let b = 0; b < burstCount; b += 1) {
        const cx = w * (0.1 + Math.random() * 0.8);
        const cy = h * (0.12 + Math.random() * 0.56);
        spawnBurst(cx, cy);
      }
    };

    // 开场瞬间 5 朵齐放 + 持续连环烟花
    fireSalvo(5);
    fireworksTimerId = setInterval(() => {
      fireSalvo(2 + Math.floor(Math.random() * 2));
    }, 680);

    const tick = () => {
      if (ascendOverlay.hidden) {
        stopFireworks();
        return;
      }
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.fillRect(0, 0, fireworksCanvas.width, fireworksCanvas.height);

      ctx.globalCompositeOperation = 'lighter';
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.vx *= 0.985;
        p.vy = p.vy * 0.985 + p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.alpha -= p.decay;

        if (p.alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }

        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      fireworksRafId = requestAnimationFrame(tick);
    };

    fireworksRafId = requestAnimationFrame(tick);
  }

  function undoLastRound() {
    if (state.undoStack.length === 0) return;
    const prev = state.undoStack.pop();
    state.players = prev.players;
    state.bankerId = prev.bankerId;
    state.friendIds = prev.friendIds;
    state.trumpSuit = prev.trumpSuit ?? null;
    state.trumpPlayerId = typeof prev.trumpPlayerId === 'number' ? prev.trumpPlayerId : null;
    state.history = prev.history;
    saveState();
    render();
  }

  function resetGame() {
    state.players.forEach((p) => {
      p.rankIndex = 0;
      p.rebelCount = 0;
    });
    state.bankerId = null;
    state.friendIds = [];
    state.trumpSuit = null;
    state.trumpPlayerId = null;
    state.history = [];
    state.undoStack = [];
    saveState();
    render();
  }

  // 渲染函数
  function render() {
    renderHeader();
    renderPlayersBoard();
    renderOutcomeButtons();
    renderHistory();
  }

  function renderHeader() {
    const count = state.players.length;
    const isFull = count >= MAX_PLAYERS;
    addPlayerLeftBtn.hidden = isFull;
    addPlayerRightBtn.hidden = isFull;
    undoBtn.disabled = state.undoStack.length === 0;
  }

  function clearDragHighlights() {
    playersBoard.querySelectorAll('.player-unit').forEach((el) => {
      el.classList.remove('is-dragging', 'is-drag-over');
    });
  }

  function renderPlayersBoard() {
    const friendSet = new Set(state.friendIds);
    playersBoard.style.setProperty('--player-count', String(state.players.length));
    playersBoard.innerHTML = '';

    state.players.forEach((player) => {
      const isBanker = state.bankerId === player.id;
      const isFriend = friendSet.has(player.id);
      const isAce = player.rankIndex === MAX_RANK_INDEX;

      // 合并外框：玩家与对应级别为一体从属卡片
      const unit = document.createElement('div');
      unit.className = 'player-unit';
      unit.dataset.playerId = String(player.id);
      if (isBanker) unit.classList.add('is-banker');
      else if (isFriend) unit.classList.add('is-friend');
      if (isAce) unit.classList.add('is-ace');

      // 上半部分：玩家身份、名字、主花色角标（支持拖拽换位 + 点名字内联改名 + 单击选主 + 双击朋友 + 三击庄家）
      const top = document.createElement('div');
      top.className = 'player-top';

      const badge = document.createElement('span');
      badge.className = 'role-badge';
      badge.textContent = isBanker ? '庄家' : isFriend ? '跟庄' : '闲家';

      // 锚定在身份标签正上方，保持与标签-名字相同间距且不影响垂直居中
      if (isBanker || isFriend) {
        const emblem = document.createElement('span');
        emblem.className = `role-emblem ${isBanker ? 'role-emblem-banker' : 'role-emblem-friend'}`;
        emblem.innerHTML = isBanker ? BANKER_CROWN_SVG : FOLLOWER_EMBLEM_SVG;
        badge.appendChild(emblem);
      }

      top.appendChild(badge);

      if (editingNamePlayerId === player.id) {
        const wrap = document.createElement('div');
        wrap.className = 'inline-name-wrap';

        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'inline-name-input';
        input.maxLength = 12;
        input.value = player.name;

        const dropdown = document.createElement('div');
        dropdown.className = 'inline-name-dropdown';

        const commitName = (val) => {
          const trimmed = (val || '').trim();
          if (!trimmed) {
            player.name = UNSET_PLAYER_NAME;
            saveState();
          } else if (isNameTakenByOther(trimmed, player.id)) {
            showToast(`名字「${trimmed}」已被其他玩家使用`);
          } else {
            player.name = trimmed;
            saveState();
          }
          editingNamePlayerId = null;
          render();
        };

        PRESET_NAMES.forEach((presetName) => {
          if (isNameTakenByOther(presetName, player.id)) return;

          const opt = document.createElement('button');
          opt.type = 'button';
          opt.className = 'inline-name-option';
          if (player.name === presetName) opt.classList.add('is-selected');
          opt.textContent = presetName;
          opt.addEventListener('mousedown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            commitName(presetName);
          });
          opt.addEventListener('touchstart', (e) => {
            e.stopPropagation();
          }, { passive: true });
          opt.addEventListener('click', (e) => {
            e.stopPropagation();
            commitName(presetName);
          });
          dropdown.appendChild(opt);
        });

        ['mousedown', 'touchstart', 'click'].forEach((evt) => {
          wrap.addEventListener(evt, (e) => e.stopPropagation(), evt === 'touchstart' ? { passive: true } : undefined);
        });

        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commitName(input.value);
          } else if (e.key === 'Escape') {
            editingNamePlayerId = null;
            render();
          }
        });

        input.addEventListener('blur', () => {
          setTimeout(() => {
            if (editingNamePlayerId === player.id) {
              commitName(input.value);
            }
          }, 150);
        });

        wrap.append(input, dropdown);
        top.appendChild(wrap);

        setTimeout(() => {
          input.focus();
          input.select();
        }, 0);
      } else {
        const nameEl = document.createElement('div');
        nameEl.className = 'player-name';
        if (isUnnamedPlayer(player)) nameEl.classList.add('is-unnamed');
        nameEl.title = '点击修改名字';
        nameEl.textContent = player.name;

        nameEl.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
        nameEl.addEventListener('mousedown', (e) => e.stopPropagation());
        nameEl.addEventListener('click', (e) => {
          e.stopPropagation();
          editingNamePlayerId = player.id;
          render();
        });

        top.appendChild(nameEl);
      }

      top.addEventListener('touchstart', (e) => {
        if (editingNamePlayerId === player.id) return;
        if (e.touches.length !== 1) return;
        const touch = e.touches[0];
        beginDrag('touch', player.id, touch.clientX, touch.clientY, touch.identifier);
      }, { passive: true });

      top.addEventListener('mousedown', (e) => {
        if (editingNamePlayerId === player.id) return;
        if (e.button !== 0) return;
        beginDrag('mouse', player.id, e.clientX, e.clientY, null);
      });

      top.addEventListener('click', () => {
        if (editingNamePlayerId === player.id) return;
        handlePlayerTopTap(player.id);
      });

      // 主花色显眼角标（放在玩家区右下角）
      if (state.trumpSuit && state.trumpPlayerId === player.id && TRUMP_SUITS[state.trumpSuit]) {
        const suit = TRUMP_SUITS[state.trumpSuit];
        const trumpBadge = document.createElement('div');
        const badgeTone = suit.isNoTrump ? 'is-notrump' : suit.isRed ? 'is-red' : 'is-black';
        trumpBadge.className = `trump-corner-badge ${badgeTone}`;
        trumpBadge.setAttribute('aria-label', `主花色 ${suit.label}`);
        if (suit.isNoTrump) {
          trumpBadge.innerHTML = NOTRUMP_SVG;
        } else {
          trumpBadge.textContent = suit.symbol;
        }
        top.appendChild(trumpBadge);
      }

      // 造反角标（放在玩家区左下角，最多展示 2 个）
      const rebelCount = Math.max(0, Math.min(MAX_REBEL_COUNT, player.rebelCount || 0));
      if (rebelCount > 0) {
        const rebelWrap = document.createElement('div');
        rebelWrap.className = 'rebel-badges';
        rebelWrap.setAttribute('aria-label', `已造反 ${rebelCount} 次`);
        for (let r = 0; r < rebelCount; r += 1) {
          const icon = document.createElement('span');
          icon.className = 'rebel-badge-icon';
          icon.innerHTML = REBEL_ICON_SVG;
          rebelWrap.appendChild(icon);
        }
        top.appendChild(rebelWrap);
      }

      // 超过4个玩家时，右上角显示删除图标
      if (state.players.length > MIN_PLAYERS) {
        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'remove-player-btn';
        removeBtn.title = `删除 ${player.name}`;
        removeBtn.setAttribute('aria-label', `删除 ${player.name}`);
        removeBtn.textContent = '×';
        removeBtn.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
        removeBtn.addEventListener('mousedown', (e) => e.stopPropagation());
        removeBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          removePlayerById(player.id);
        });
        unit.appendChild(removeBtn);
      }

      // 下半部分：对应当前级别（禁止手动修改，仅展示）
      const bottom = document.createElement('div');
      bottom.className = 'rank-bottom';

      const rVal = document.createElement('div');
      rVal.className = 'rank-value';
      rVal.textContent = RANKS[player.rankIndex];

      bottom.appendChild(rVal);
      unit.append(top, bottom);
      playersBoard.appendChild(unit);
    });
  }

  function renderOutcomeButtons() {
    const banker = state.bankerId !== null ? getPlayerById(state.bankerId) : null;
    const hasBanker = banker !== null;
    outcomeButtons.forEach((btn) => {
      btn.disabled = !hasBanker;
    });
  }

  function renderHistory() {
    const total = state.history.length;
    const normalRoundCount = state.history.filter((h) => h.outcomeKey !== 'rebel').length;
    let trumpHtml = '';
    if (state.trumpSuit && TRUMP_SUITS[state.trumpSuit]) {
      const suit = TRUMP_SUITS[state.trumpSuit];
      const tone = suit.isNoTrump ? 'is-notrump' : suit.isRed ? 'is-red' : 'is-black';
      trumpHtml = `<span class="current-trump-tag ${tone}">· 主：${suit.symbol} ${suit.label}</span>`;
    }
    historyTitle.innerHTML = `对局记录（共 ${normalRoundCount} 局${total > normalRoundCount ? ` · ${total - normalRoundCount} 次造反` : ''}） 当前第 <span class="current-round-num">${normalRoundCount + 1}</span> 局${trumpHtml}`;
    historyArrow.textContent = isHistoryOpen ? '收起 ▼' : '展开查看 ▲';
    historyToggle.setAttribute('aria-expanded', String(isHistoryOpen));
    historyPanel.hidden = !isHistoryOpen;

    if (total === 0) {
      historyThead.innerHTML = '';
      historyTbody.innerHTML = '';
      historyEmpty.hidden = false;
      return;
    }

    historyEmpty.hidden = true;

    // 构建记录表列：当前在场玩家（按当前顺序）+ 曾参与过但已移除的玩家
    const currentIdSet = new Set(state.players.map((p) => p.id));
    const historyColumns = state.players.map((p) => ({
      id: p.id,
      name: p.name,
      isLeft: false,
    }));
    const seenDeparted = new Set();
    for (let i = total - 1; i >= 0; i -= 1) {
      const item = state.history[i];
      if (!item.ranksAfterById) continue;
      Object.keys(item.ranksAfterById).forEach((rawId) => {
        const pid = Number(rawId);
        if (!currentIdSet.has(pid) && !seenDeparted.has(pid)) {
          seenDeparted.add(pid);
          const recordedName = item.playerNamesById?.[pid] || `玩家${pid + 1}`;
          historyColumns.push({ id: pid, name: recordedName, isLeft: true });
        }
      });
    }

    const headRow = document.createElement('tr');
    ['局次', '主花色', '胜负结果'].forEach((text) => {
      const th = document.createElement('th');
      th.textContent = text;
      headRow.appendChild(th);
    });
    historyColumns.forEach((col) => {
      const th = document.createElement('th');
      th.appendChild(document.createTextNode(col.name));
      if (col.isLeft) {
        const tag = document.createElement('span');
        tag.className = 'history-left-tag';
        tag.textContent = '已离';
        th.appendChild(tag);
      }
      headRow.appendChild(th);
    });
    historyThead.innerHTML = '';
    historyThead.appendChild(headRow);

    historyTbody.innerHTML = '';
    for (let i = 0; i < total; i += 1) {
      const item = state.history[i];
      const isRebel = item.outcomeKey === 'rebel';
      const tr = document.createElement('tr');
      if (isRebel) tr.className = 'history-row-rebel';

      const tdRound = document.createElement('td');
      tdRound.textContent = isRebel ? '⚔ 造反' : `第 ${item.round} 局`;
      tr.appendChild(tdRound);

      const tdTrump = document.createElement('td');
      if (item.trumpSuit && TRUMP_SUITS[item.trumpSuit]) {
        const suit = TRUMP_SUITS[item.trumpSuit];
        const tone = suit.isNoTrump ? 'is-notrump' : suit.isRed ? 'is-red' : 'is-black';
        tdTrump.className = `history-trump-cell ${tone}`;
        tdTrump.textContent = `${suit.symbol} ${suit.label}`;
      } else {
        tdTrump.className = 'history-absent';
        tdTrump.textContent = '—';
      }
      tr.appendChild(tdTrump);

      const tdOutcome = document.createElement('td');
      tdOutcome.textContent = item.outcomeLabel;
      tr.appendChild(tdOutcome);

      const friendSet = new Set(item.friendIds || []);
      historyColumns.forEach((col, pIdx) => {
        const td = document.createElement('td');
        let before;
        let after;

        if (item.ranksAfterById) {
          if (!Object.prototype.hasOwnProperty.call(item.ranksAfterById, col.id)) {
            td.className = 'history-absent';
            td.textContent = '—';
            tr.appendChild(td);
            return;
          }
          before = item.ranksBeforeById?.[col.id] ?? item.ranksAfterById[col.id];
          after = item.ranksAfterById[col.id];
        } else {
          // 兼容旧版按数组存储的历史记录
          before = item.ranksBefore?.[pIdx] ?? 0;
          after = item.ranksAfter?.[pIdx] ?? 0;
        }

        const delta = after - before;

        td.appendChild(document.createTextNode(RANKS[after]));

        if (delta > 0) {
          const deltaSpan = document.createElement('span');
          deltaSpan.className = 'history-delta';
          deltaSpan.textContent = `(+${delta})`;
          td.appendChild(deltaSpan);
        }

        if (isRebel && item.rebelPlayerId === col.id) {
          const tag = document.createElement('span');
          tag.className = 'history-role-tag history-role-rebel';
          tag.textContent = '反';
          td.appendChild(tag);
        } else if (item.bankerId === col.id) {
          const tag = document.createElement('span');
          tag.className = 'history-role-tag history-role-banker';
          tag.textContent = '庄';
          td.appendChild(tag);
        } else if (friendSet.has(col.id)) {
          const tag = document.createElement('span');
          tag.className = 'history-role-tag history-role-friend';
          tag.textContent = '跟';
          td.appendChild(tag);
        }

        tr.appendChild(td);
      });

      historyTbody.appendChild(tr);
    }
  }

  // 全局拖拽事件（Touch + Mouse 双通道）
  function beginDrag(mode, sourceId, clientX, clientY, touchId) {
    dragState.active = true;
    dragState.mode = mode;
    dragState.touchId = touchId;
    dragState.moving = false;
    dragState.sourceId = sourceId;
    dragState.targetId = null;
    dragState.startX = clientX;
    dragState.startY = clientY;
    removeDragGhost();
  }

  function createDragGhost(sourceUnit, clientX, clientY) {
    removeDragGhost();
    const rect = sourceUnit.getBoundingClientRect();
    const ghost = sourceUnit.cloneNode(true);
    ghost.classList.remove('is-dragging', 'is-drag-over');
    ghost.classList.add('drag-ghost');
    ghost.style.width = `${rect.width}px`;
    ghost.style.height = `${rect.height}px`;
    ghost.style.left = `${clientX}px`;
    ghost.style.top = `${clientY}px`;
    document.body.appendChild(ghost);
    dragState.ghostEl = ghost;
  }

  function removeDragGhost() {
    if (dragState.ghostEl && dragState.ghostEl.parentNode) {
      dragState.ghostEl.parentNode.removeChild(dragState.ghostEl);
    }
    dragState.ghostEl = null;
  }

  function findTargetUnitByX(clientX) {
    const units = Array.from(playersBoard.querySelectorAll('.player-unit'));
    for (let i = 0; i < units.length; i += 1) {
      const rect = units[i].getBoundingClientRect();
      if (clientX >= rect.left && clientX <= rect.right) {
        return units[i];
      }
    }
    if (units.length > 0) {
      if (clientX < units[0].getBoundingClientRect().left) return units[0];
      if (clientX > units[units.length - 1].getBoundingClientRect().right) return units[units.length - 1];
    }
    return null;
  }

  function moveDrag(clientX, clientY) {
    const dx = clientX - dragState.startX;
    const dy = clientY - dragState.startY;

    if (!dragState.moving && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
      dragState.moving = true;
      const tracker = getTapTracker(dragState.sourceId);
      if (tracker.timer) {
        clearTimeout(tracker.timer);
        tracker.timer = null;
      }
      tracker.count = 0;

      const sourceUnit = playersBoard.querySelector(`.player-unit[data-player-id="${dragState.sourceId}"]`);
      if (sourceUnit) {
        sourceUnit.classList.add('is-dragging');
        createDragGhost(sourceUnit, clientX, clientY);
      }
    }

    if (!dragState.moving) return;

    if (dragState.ghostEl) {
      dragState.ghostEl.style.left = `${clientX}px`;
      dragState.ghostEl.style.top = `${clientY}px`;
    }

    const targetUnit = findTargetUnitByX(clientX);
    const nextTargetId = targetUnit ? Number(targetUnit.dataset.playerId) : null;

    if (dragState.targetId !== nextTargetId) {
      playersBoard.querySelectorAll('.player-unit.is-drag-over').forEach((el) => el.classList.remove('is-drag-over'));
      if (targetUnit && nextTargetId !== dragState.sourceId) {
        targetUnit.classList.add('is-drag-over');
      }
      dragState.targetId = nextTargetId;
    }
  }

  function finishDrag() {
    if (!dragState.active) return;
    const wasMoving = dragState.moving;
    const sourceId = dragState.sourceId;
    const targetId = dragState.targetId;

    dragState.active = false;
    dragState.mode = null;
    dragState.touchId = null;
    dragState.moving = false;
    dragState.sourceId = null;
    dragState.targetId = null;
    removeDragGhost();
    clearDragHighlights();

    if (wasMoving) {
      suppressNextClick = true;
      setTimeout(() => {
        suppressNextClick = false;
      }, 350);
      if (targetId !== null && targetId !== sourceId) {
        reorderPlayers(sourceId, targetId);
      }
    }
  }

  document.addEventListener('touchmove', (e) => {
    if (!dragState.active || dragState.mode !== 'touch') return;
    const touch = Array.from(e.touches).find((t) => t.identifier === dragState.touchId);
    if (!touch) return;
    e.preventDefault();
    moveDrag(touch.clientX, touch.clientY);
  }, { passive: false });

  document.addEventListener('touchend', () => {
    if (dragState.active && dragState.mode === 'touch') finishDrag();
  }, { passive: true });

  document.addEventListener('touchcancel', () => {
    if (dragState.active && dragState.mode === 'touch') finishDrag();
  }, { passive: true });

  document.addEventListener('mousemove', (e) => {
    if (!dragState.active || dragState.mode !== 'mouse') return;
    moveDrag(e.clientX, e.clientY);
  });

  document.addEventListener('mouseup', () => {
    if (dragState.active && dragState.mode === 'mouse') finishDrag();
  });

  // 玩家操作浮层（主花色 + 造反）
  function openTrumpModal(playerId) {
    if (!ensureAllPlayersNamed('设置主花色或造反')) return;
    pendingTrumpPlayerId = playerId;
    const player = getPlayerById(playerId);
    const used = player ? Math.max(0, Math.min(MAX_REBEL_COUNT, player.rebelCount || 0)) : 0;

    trumpModalTitle.textContent = player ? `${player.name} · 操作` : '本局操作';
    rebelQuotaBadge.textContent = `已用 ${used}/${MAX_REBEL_COUNT}`;
    rebelBtn.disabled = used >= MAX_REBEL_COUNT;
    rebelBtn.textContent = used >= MAX_REBEL_COUNT ? '已达上限' : '发起造反';

    trumpOptions.forEach((btn) => {
      btn.classList.toggle('is-selected', btn.dataset.suit === state.trumpSuit);
    });
    trumpModal.hidden = false;
  }

  function closeTrumpModal() {
    pendingTrumpPlayerId = null;
    trumpModal.hidden = true;
  }

  trumpOptions.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!ensureAllPlayersNamed('设置主花色')) return;
      state.trumpSuit = btn.dataset.suit;
      state.trumpPlayerId = pendingTrumpPlayerId;
      saveState();
      render();
      closeTrumpModal();
    });
  });

  trumpClearBtn.addEventListener('click', () => {
    state.trumpSuit = null;
    state.trumpPlayerId = null;
    saveState();
    render();
    closeTrumpModal();
  });

  trumpCancelBtn.addEventListener('click', closeTrumpModal);

  rebelBtn.addEventListener('click', () => {
    if (pendingTrumpPlayerId !== null) {
      triggerRebel(pendingTrumpPlayerId);
    }
  });

  // 结算、撤销、重置、历史浮层事件
  outcomeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const outcomeKey = btn.dataset.outcome;
      applyOutcome(outcomeKey);
    });
  });

  addPlayerLeftBtn.addEventListener('click', () => addPlayerAt('left'));
  addPlayerRightBtn.addEventListener('click', () => addPlayerAt('right'));

  undoBtn.addEventListener('click', undoLastRound);

  resetBtn.addEventListener('click', () => {
    resetModal.hidden = false;
  });

  resetCancelBtn.addEventListener('click', () => {
    resetModal.hidden = true;
  });

  resetConfirmBtn.addEventListener('click', () => {
    resetModal.hidden = true;
    resetGame();
  });

  historyToggle.addEventListener('click', () => {
    isHistoryOpen = !isHistoryOpen;
    renderHistory();
  });

  document.addEventListener('click', (e) => {
    if (!isHistoryOpen) return;
    const drawer = document.getElementById('historyDrawer');
    if (!drawer.contains(e.target)) {
      isHistoryOpen = false;
      renderHistory();
    }
  });

  unnamedCloseBtn.addEventListener('click', () => {
    unnamedModal.hidden = true;
  });

  unnamedGoBtn.addEventListener('click', () => {
    unnamedModal.hidden = true;
    const firstUnnamed = state.players.find(isUnnamedPlayer);
    if (firstUnnamed) {
      editingNamePlayerId = firstUnnamed.id;
      render();
    }
  });

  helpBtn.addEventListener('click', () => {
    helpModal.hidden = false;
  });

  helpCloseBtn.addEventListener('click', () => {
    helpModal.hidden = true;
  });

  [trumpModal, resetModal, unnamedModal, helpModal].forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        backdrop.hidden = true;
      }
    });
  });

  ascendCloseBtn.addEventListener('click', hideAscendOverlay);
  ascendOverlay.addEventListener('click', (e) => {
    if (e.target === ascendOverlay || e.target === confettiLayer) {
      hideAscendOverlay();
    }
  });

  // 初始渲染
  render();
})();
