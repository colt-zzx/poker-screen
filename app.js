(() => {
  'use strict';

  const RANKS = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const MAX_RANK_INDEX = RANKS.length - 1;
  const PLAYER_COUNT = 8;
  const STORAGE_KEY = 'poker_zhaopengyou_state_v1';
  const TAP_WINDOW_MS = 320;

  const OUTCOME_CONFIG = {
    banker_win: { label: '庄+朋友获胜', target: 'banker_and_friends', delta: 1 },
    banker_jump1: { label: '庄+朋友跳级', target: 'banker_and_friends', delta: 2 },
    banker_jump2: { label: '庄+朋友跳两级', target: 'banker_and_friends', delta: 3 },
    idle_win: { label: '闲家获胜', target: 'none', delta: 0 },
    idle_jump1: { label: '闲家跳级', target: 'idles', delta: 1 },
    idle_jump2: { label: '闲家跳两级', target: 'idles', delta: 2 },
  };

  function createDefaultState() {
    return {
      players: Array.from({ length: PLAYER_COUNT }, (_, i) => ({
        id: i,
        name: `玩家${i + 1}`,
        rankIndex: 0,
      })),
      bankerId: null,
      friendIds: [],
      history: [],
      undoStack: [],
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed.players) || parsed.players.length !== PLAYER_COUNT) {
        return createDefaultState();
      }
      return {
        players: parsed.players.map((p, i) => ({
          id: i,
          name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : `玩家${i + 1}`,
          rankIndex: clampRank(Number(p.rankIndex) || 0),
        })),
        bankerId: typeof parsed.bankerId === 'number' ? parsed.bankerId : null,
        friendIds: Array.isArray(parsed.friendIds) ? parsed.friendIds : [],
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

  function clampRank(index) {
    return Math.max(0, Math.min(MAX_RANK_INDEX, index));
  }

  function snapshotForUndo() {
    return {
      players: state.players.map((p) => ({ ...p })),
      bankerId: state.bankerId,
      friendIds: [...state.friendIds],
      history: state.history.map((h) => ({ ...h })),
    };
  }

  let state = loadState();
  let editingNamePlayerId = null;
  let isHistoryOpen = false;

  // 多击手势状态：区分双击（朋友）与三击（庄家）
  const tapTrackers = Array.from({ length: PLAYER_COUNT }, () => ({
    count: 0,
    timer: null,
  }));

  // DOM 引用
  const roundPill = document.getElementById('roundPill');
  const playersRow = document.getElementById('playersRow');
  const ranksRow = document.getElementById('ranksRow');
  const undoBtn = document.getElementById('undoBtn');
  const resetBtn = document.getElementById('resetBtn');
  const actionsStatus = document.getElementById('actionsStatus');
  const outcomeButtons = Array.from(document.querySelectorAll('.outcome-btn'));

  const historyToggle = document.getElementById('historyToggle');
  const historyTitle = document.getElementById('historyTitle');
  const historyArrow = document.getElementById('historyArrow');
  const historyPanel = document.getElementById('historyPanel');
  const historyThead = document.getElementById('historyThead');
  const historyTbody = document.getElementById('historyTbody');
  const historyEmpty = document.getElementById('historyEmpty');

  const nameModal = document.getElementById('nameModal');
  const nameInput = document.getElementById('nameInput');
  const nameCancelBtn = document.getElementById('nameCancelBtn');
  const nameSaveBtn = document.getElementById('nameSaveBtn');

  const resetModal = document.getElementById('resetModal');
  const resetCancelBtn = document.getElementById('resetCancelBtn');
  const resetConfirmBtn = document.getElementById('resetConfirmBtn');

  const ascendOverlay = document.getElementById('ascendOverlay');
  const confettiLayer = document.getElementById('confettiLayer');
  const ascendList = document.getElementById('ascendList');
  const ascendCloseBtn = document.getElementById('ascendCloseBtn');

  // 核心身份操作
  function toggleBanker(playerId) {
    if (state.bankerId === playerId) {
      state.bankerId = null;
    } else {
      state.bankerId = playerId;
      state.friendIds = state.friendIds.filter((id) => id !== playerId);
    }
    saveState();
    render();
  }

  function toggleFriend(playerId) {
    if (state.bankerId === playerId) {
      return; // 庄家不能同时设为朋友
    }
    if (state.friendIds.includes(playerId)) {
      state.friendIds = state.friendIds.filter((id) => id !== playerId);
    } else {
      state.friendIds = [...state.friendIds, playerId];
    }
    saveState();
    render();
  }

  function handlePlayerCardTap(playerId) {
    const tracker = tapTrackers[playerId];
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
      }
    }, TAP_WINDOW_MS);
  }

  // 结算一局
  function applyOutcome(outcomeKey) {
    if (state.bankerId === null) return;
    const config = OUTCOME_CONFIG[outcomeKey];
    if (!config) return;

    state.undoStack.push(snapshotForUndo());
    if (state.undoStack.length > 30) {
      state.undoStack.shift();
    }

    const ranksBefore = state.players.map((p) => p.rankIndex);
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

    const ranksAfter = state.players.map((p) => p.rankIndex);

    state.history.push({
      round: state.history.length + 1,
      outcomeKey,
      outcomeLabel: config.label,
      bankerId: state.bankerId,
      friendIds: [...state.friendIds],
      ranksBefore,
      ranksAfter,
    });

    // 前三个按钮（庄+朋友胜）：庄家不变（连庄），仅取消朋友设置；后三个按钮（闲家胜）：庄家与朋友均取消
    if (!outcomeKey.startsWith('banker_')) {
      state.bankerId = null;
    }
    state.friendIds = [];

    saveState();
    render();

    if (ascendedNames.length > 0) {
      showAscendOverlay(ascendedNames);
    }
  }

  function showAscendOverlay(names) {
    ascendList.innerHTML = '';
    names.forEach((name) => {
      const badge = document.createElement('div');
      badge.className = 'ascend-item';
      badge.textContent = `🎉 ${name}飞升`;
      ascendList.appendChild(badge);
    });

    launchConfetti();
    ascendOverlay.hidden = false;
  }

  function hideAscendOverlay() {
    ascendOverlay.hidden = true;
    confettiLayer.innerHTML = '';
  }

  function launchConfetti() {
    confettiLayer.innerHTML = '';
    const colors = ['#f59e0b', '#ef4444', '#2dd4bf', '#38bdf8', '#fde047', '#f472b6'];
    const count = 70;
    for (let i = 0; i < count; i += 1) {
      const piece = document.createElement('span');
      piece.className = 'confetti-piece';
      piece.style.left = `${Math.random() * 100}%`;
      piece.style.backgroundColor = colors[i % colors.length];
      piece.style.animationDelay = `${(Math.random() * 0.7).toFixed(2)}s`;
      piece.style.setProperty('--fall-duration', `${(2.0 + Math.random() * 1.4).toFixed(2)}s`);
      piece.style.setProperty('--drift-x', `${Math.round((Math.random() - 0.5) * 180)}px`);
      piece.style.setProperty('--spin', `${Math.round(360 + Math.random() * 720)}deg`);
      confettiLayer.appendChild(piece);
    }
  }

  function undoLastRound() {
    if (state.undoStack.length === 0) return;
    const prev = state.undoStack.pop();
    state.players = prev.players;
    state.bankerId = prev.bankerId;
    state.friendIds = prev.friendIds;
    state.history = prev.history;
    saveState();
    render();
  }

  function resetGame() {
    state.players.forEach((p) => {
      p.rankIndex = 0;
    });
    state.bankerId = null;
    state.friendIds = [];
    state.history = [];
    state.undoStack = [];
    saveState();
    render();
  }

  // 渲染函数
  function render() {
    renderHeader();
    renderPlayersAndRanks();
    renderOutcomeButtons();
    renderHistory();
  }

  function renderHeader() {
    roundPill.textContent = `第 ${state.history.length + 1} 局`;
    undoBtn.disabled = state.undoStack.length === 0;
  }

  function renderPlayersAndRanks() {
    const friendSet = new Set(state.friendIds);
    playersRow.innerHTML = '';
    ranksRow.innerHTML = '';

    state.players.forEach((player) => {
      const isBanker = state.bankerId === player.id;
      const isFriend = friendSet.has(player.id);
      const isAce = player.rankIndex === MAX_RANK_INDEX;

      // 第1行：玩家卡
      const pCard = document.createElement('div');
      pCard.className = 'player-card';
      if (isBanker) pCard.classList.add('is-banker');
      else if (isFriend) pCard.classList.add('is-friend');

      const badge = document.createElement('span');
      badge.className = 'role-badge';
      badge.textContent = isBanker ? '👑 庄家' : isFriend ? '🤝 朋友' : '闲家';

      const nameEl = document.createElement('div');
      nameEl.className = 'player-name';
      nameEl.textContent = player.name;

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'edit-name-btn';
      editBtn.title = '修改名字';
      editBtn.textContent = '✎';
      editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openNameModal(player.id);
      });

      pCard.addEventListener('click', () => handlePlayerCardTap(player.id));

      pCard.append(badge, nameEl, editBtn);
      playersRow.appendChild(pCard);

      // 第2行：级别卡（直接通过上下按钮单独修改）
      const rCard = document.createElement('div');
      rCard.className = 'rank-card';
      if (isBanker) rCard.classList.add('is-banker');
      else if (isFriend) rCard.classList.add('is-friend');
      if (isAce) rCard.classList.add('is-ace');

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'rank-step-btn rank-up-btn';
      upBtn.title = '升一级';
      upBtn.setAttribute('aria-label', `${player.name} 升一级`);
      upBtn.textContent = '▲';
      upBtn.disabled = player.rankIndex >= MAX_RANK_INDEX;
      upBtn.addEventListener('click', () => {
        player.rankIndex = clampRank(player.rankIndex + 1);
        saveState();
        render();
      });

      const rVal = document.createElement('div');
      rVal.className = 'rank-value';
      rVal.textContent = RANKS[player.rankIndex];

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'rank-step-btn rank-down-btn';
      downBtn.title = '降一级';
      downBtn.setAttribute('aria-label', `${player.name} 降一级`);
      downBtn.textContent = '▼';
      downBtn.disabled = player.rankIndex <= 0;
      downBtn.addEventListener('click', () => {
        player.rankIndex = clampRank(player.rankIndex - 1);
        saveState();
        render();
      });

      rCard.append(upBtn, rVal, downBtn);
      ranksRow.appendChild(rCard);
    });
  }

  function renderOutcomeButtons() {
    const hasBanker = state.bankerId !== null;
    outcomeButtons.forEach((btn) => {
      btn.disabled = !hasBanker;
    });

    if (!hasBanker) {
      actionsStatus.textContent = '请先「三击」任意玩家设置为本局庄家，即可点亮结算按钮';
      actionsStatus.classList.remove('is-ready');
    } else {
      const bankerName = state.players[state.bankerId].name;
      const friendNames = state.friendIds.map((id) => state.players[id].name);
      const friendText = friendNames.length > 0 ? friendNames.join('、') : '暂未指定（可双击玩家设为朋友）';
      actionsStatus.textContent = `当前庄家：${bankerName} ｜ 朋友：${friendText}`;
      actionsStatus.classList.add('is-ready');
    }
  }

  function renderHistory() {
    const total = state.history.length;
    historyTitle.textContent = `对局记录（共 ${total} 局）`;
    historyArrow.textContent = isHistoryOpen ? '收起 ▲' : '展开查看 ▼';
    historyToggle.setAttribute('aria-expanded', String(isHistoryOpen));
    historyPanel.hidden = !isHistoryOpen;

    if (total === 0) {
      historyThead.innerHTML = '';
      historyTbody.innerHTML = '';
      historyEmpty.hidden = false;
      return;
    }

    historyEmpty.hidden = true;

    // 表头
    const headRow = document.createElement('tr');
    ['局次', '胜负结果', ...state.players.map((p) => p.name)].forEach((text) => {
      const th = document.createElement('th');
      th.textContent = text;
      headRow.appendChild(th);
    });
    historyThead.innerHTML = '';
    historyThead.appendChild(headRow);

    // 表体（最新一局在最上方）
    historyTbody.innerHTML = '';
    for (let i = total - 1; i >= 0; i -= 1) {
      const item = state.history[i];
      const tr = document.createElement('tr');

      const tdRound = document.createElement('td');
      tdRound.textContent = `第 ${item.round} 局`;
      tr.appendChild(tdRound);

      const tdOutcome = document.createElement('td');
      tdOutcome.textContent = item.outcomeLabel;
      tr.appendChild(tdOutcome);

      const friendSet = new Set(item.friendIds || []);
      for (let pIdx = 0; pIdx < PLAYER_COUNT; pIdx += 1) {
        const td = document.createElement('td');
        const before = item.ranksBefore[pIdx];
        const after = item.ranksAfter[pIdx];
        const delta = after - before;

        td.appendChild(document.createTextNode(RANKS[after]));

        if (delta > 0) {
          const deltaSpan = document.createElement('span');
          deltaSpan.className = 'history-delta';
          deltaSpan.textContent = `(+${delta})`;
          td.appendChild(deltaSpan);
        }

        if (item.bankerId === pIdx) {
          const tag = document.createElement('span');
          tag.className = 'history-role-tag history-role-banker';
          tag.textContent = '庄';
          td.appendChild(tag);
        } else if (friendSet.has(pIdx)) {
          const tag = document.createElement('span');
          tag.className = 'history-role-tag history-role-friend';
          tag.textContent = '友';
          td.appendChild(tag);
        }

        tr.appendChild(td);
      }

      historyTbody.appendChild(tr);
    }
  }

  // 弹窗逻辑：改名
  function openNameModal(playerId) {
    editingNamePlayerId = playerId;
    nameInput.value = state.players[playerId].name;
    nameModal.hidden = false;
    setTimeout(() => {
      nameInput.focus();
      nameInput.select();
    }, 30);
  }

  function closeNameModal() {
    editingNamePlayerId = null;
    nameModal.hidden = true;
  }

  function savePlayerName() {
    if (editingNamePlayerId === null) return;
    const trimmed = nameInput.value.trim();
    if (trimmed) {
      state.players[editingNamePlayerId].name = trimmed;
      saveState();
      render();
    }
    closeNameModal();
  }

  // 事件绑定
  outcomeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const outcomeKey = btn.dataset.outcome;
      applyOutcome(outcomeKey);
    });
  });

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

  // 点击浮层外部自动收起
  document.addEventListener('click', (e) => {
    if (!isHistoryOpen) return;
    const drawer = document.getElementById('historyDrawer');
    if (!drawer.contains(e.target)) {
      isHistoryOpen = false;
      renderHistory();
    }
  });

  nameCancelBtn.addEventListener('click', closeNameModal);
  nameSaveBtn.addEventListener('click', savePlayerName);
  nameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') savePlayerName();
    if (e.key === 'Escape') closeNameModal();
  });

  // 点击弹窗遮罩关闭
  [nameModal, resetModal].forEach((backdrop) => {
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
