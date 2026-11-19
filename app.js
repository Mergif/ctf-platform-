// Static, dependency-free UI logic. Player and solve state are stored only in localStorage.
(() => {
  'use strict';

  const STORAGE_KEY = 'ctfhub.local.v1';
  const ITERATIONS = 250000;
  const encoder = new TextEncoder();
  let cooldownUntil = 0;

  const defaults = { username: '', solved: {}, unlockedHints: {} };
  let state = loadState();

  const $ = (selector) => document.querySelector(selector);
  const nameModal = $('#nameModal');
  const challengeModal = $('#challengeModal');

  function loadState() {
    try { return { ...defaults, ...(JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}) }; }
    catch { return { ...defaults }; }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>'"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', "'":'&#39;', '"':'&quot;' })[c]);
  }

  function fromBase64(value) {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  async function pbkdf2(value, salt) {
    const key = await crypto.subtle.importKey('raw', encoder.encode(value), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: fromBase64(salt), iterations: ITERATIONS, hash: 'SHA-256' },
      key,
      256
    );
    return [...new Uint8Array(bits)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  }

  function challengeScore(challenge) {
    const hintCost = (state.unlockedHints[challenge.id] || []).reduce((sum, index) => {
      return sum + (challenge.hints[index]?.cost || 0);
    }, 0);
    return Math.max(0, challenge.points - hintCost);
  }

  function totalScore() {
    return CHALLENGES.reduce((sum, challenge) => state.solved[challenge.id] ? sum + challengeScore(challenge) : sum, 0);
  }

  function toast(message, kind) {
    const element = $('#toast');
    element.textContent = message;
    element.className = `toast show ${kind}`;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { element.className = 'toast'; }, 2600);
  }

  function setupFilters() {
    const categories = [...new Set(CHALLENGES.map(item => item.category))].sort();
    const categoryFilter = $('#categoryFilter');
    for (const category of categories) {
      categoryFilter.insertAdjacentHTML('beforeend', `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`);
    }
  }

  function renderChallenges() {
    const search = $('#searchInput').value.trim().toLowerCase();
    const category = $('#categoryFilter').value;
    const difficulty = $('#difficultyFilter').value;
    const hideSolved = $('#hideSolved').checked;

    const visible = CHALLENGES.filter(challenge => {
      if (hideSolved && state.solved[challenge.id]) return false;
      if (category !== 'all' && challenge.category !== category) return false;
      if (difficulty !== 'all' && challenge.difficulty !== difficulty) return false;
      return !search || `${challenge.title} ${challenge.description}`.toLowerCase().includes(search);
    });

    const grouped = {};
    visible.forEach(challenge => (grouped[challenge.category] ||= []).push(challenge));
    const grid = $('#challengeGrid');

    if (!visible.length) {
      grid.innerHTML = '<p class="description">No challenges match these filters.</p>';
      updateSummary();
      return;
    }

    grid.innerHTML = Object.keys(grouped).sort().map(name => `
      <section class="category-section">
        <h2 class="category-heading">${escapeHtml(name)} <span>${grouped[name].length} challenge${grouped[name].length === 1 ? '' : 's'}</span></h2>
        <div class="challenge-grid">
          ${grouped[name].map(challenge => `
            <button class="challenge-card ${state.solved[challenge.id] ? 'solved' : ''}" data-challenge="${escapeHtml(challenge.id)}" type="button">
              ${state.solved[challenge.id] ? '<span class="solved-mark" aria-label="Solved">✓</span>' : ''}
              <div class="badges"><span class="badge">${escapeHtml(challenge.difficulty)}</span></div>
              <h3>${escapeHtml(challenge.title)}</h3>
              <div class="points"><strong>${challenge.points}</strong> pts</div>
            </button>`).join('')}
        </div>
      </section>`).join('');

    grid.querySelectorAll('[data-challenge]').forEach(card => {
      card.addEventListener('click', () => openChallenge(card.dataset.challenge));
    });
    updateSummary();
  }

  function openChallenge(id) {
    const challenge = CHALLENGES.find(item => item.id === id);
    if (!challenge) return;

    const hints = (challenge.hints || []).map((hint, index) => {
      const unlocked = (state.unlockedHints[id] || []).includes(index);
      return `<div class="hint"><span>${unlocked ? escapeHtml(hint.text) : 'Hint locked'}</span><button type="button" data-hint="${index}" ${unlocked ? 'disabled' : ''}>${unlocked ? 'Unlocked' : `${hint.cost} pts`}</button></div>`;
    }).join('');

    const files = (challenge.files || []).map(file => `<a class="file-link" href="${escapeHtml(file.url)}" download="${escapeHtml(file.name)}">Download: ${escapeHtml(file.name)}</a>`).join('');

    $('#challengeDetails').innerHTML = `
      <p class="eyebrow">${escapeHtml(challenge.category)} · ${escapeHtml(challenge.difficulty)}</p>
      <h2 id="challengeTitle">${escapeHtml(challenge.title)}</h2>
      <div class="detail-meta"><span class="badge">${challenge.points} points</span>${state.solved[id] ? '<span class="badge" style="color:var(--green)">Solved</span>' : ''}</div>
      <p class="description">${escapeHtml(challenge.description)}</p>
      ${challenge.connection ? `<div class="connection-box">${escapeHtml(challenge.connection)}</div>` : ''}
      ${hints ? `<h3>Hints</h3><div class="hint-list">${hints}</div>` : ''}
      ${files ? `<h3>Files</h3><div class="file-list">${files}</div>` : ''}
      <form class="submit-form" id="flagForm">
        <input id="flagInput" type="text" placeholder="Enter flag" autocomplete="off" spellcheck="false" required>
        <button id="submitFlag" class="primary-btn" type="submit">Submit</button>
      </form>`;

    challengeModal.querySelectorAll('[data-hint]').forEach(button => {
      button.addEventListener('click', () => unlockHint(id, Number(button.dataset.hint)));
    });
    $('#flagForm').addEventListener('submit', event => submitFlag(event, challenge));
    challengeModal.classList.add('open');
  }

  function unlockHint(id, index) {
    const challenge = CHALLENGES.find(item => item.id === id);
    if (!challenge) return;
    state.unlockedHints[id] ||= [];
    if (state.unlockedHints[id].includes(index)) return;
    state.unlockedHints[id].push(index);
    saveState();
    openChallenge(id);
  }

  async function submitFlag(event, challenge) {
    event.preventDefault();
    const now = Date.now();
    if (now < cooldownUntil) {
      toast('Please wait before submitting', 'wrong');
      return;
    }

    const input = $('#flagInput');
    const guess = input.value.trim();
    if (!guess) return;

    cooldownUntil = now + 2000;
    const submit = $('#submitFlag');
    submit.disabled = true;

    try {
      const hash = await pbkdf2(guess, challenge.salt);
      if (hash === challenge.flagHash.toLowerCase()) {
        state.solved[challenge.id] = true;
        saveState();
        toast('Correct', 'correct');
        input.value = '';
        openChallenge(challenge.id);
        renderChallenges();
        renderScoreboard();
      } else {
        toast('Wrong', 'wrong');
      }
    } catch {
      toast('Wrong', 'wrong');
    } finally {
      setTimeout(() => { if ($('#submitFlag')) $('#submitFlag').disabled = false; }, 2000);
    }
  }

  function updateSummary() {
    const solvedCount = CHALLENGES.filter(challenge => state.solved[challenge.id]).length;
    $('#headerScore').textContent = totalScore();
    $('#headerSolved').textContent = `${solvedCount} solved`;
  }

  function renderScoreboard() {
    const solvedCount = CHALLENGES.filter(challenge => state.solved[challenge.id]).length;
    $('#statScore').textContent = totalScore();
    $('#statSolved').textContent = solvedCount;
    $('#statTotal').textContent = CHALLENGES.length;

    const categories = [...new Set(CHALLENGES.map(challenge => challenge.category))].sort();
    $('#categoryProgress').innerHTML = categories.map(category => {
      const total = CHALLENGES.filter(challenge => challenge.category === category);
      const solved = total.filter(challenge => state.solved[challenge.id]).length;
      const percent = total.length ? Math.round(solved / total.length * 100) : 0;
      return `<article class="progress-card"><div class="progress-head"><strong>${escapeHtml(category)}</strong><span>${solved}/${total.length}</span></div><div class="progress-track"><div style="width:${percent}%"></div></div></article>`;
    }).join('');
  }

  function openNameModal(required) {
    if (!required && state.username) return;
    $('#usernameInput').value = state.username || '';
    nameModal.classList.add('open');
  }

  function switchView(view) {
    document.querySelectorAll('.view').forEach(section => section.classList.toggle('active', section.id === `${view}View`));
    document.querySelectorAll('.tab').forEach(tab => tab.classList.toggle('active', tab.dataset.view === view));
    if (view === 'scoreboard') renderScoreboard();
  }

  document.querySelectorAll('.tab').forEach(tab => tab.addEventListener('click', () => switchView(tab.dataset.view)));
  $('#homeBtn').addEventListener('click', () => switchView('challenges'));
  $('#changeNameBtn').addEventListener('click', () => openNameModal(true));
  $('#searchInput').addEventListener('input', renderChallenges);
  $('#categoryFilter').addEventListener('change', renderChallenges);
  $('#difficultyFilter').addEventListener('change', renderChallenges);
  $('#hideSolved').addEventListener('change', renderChallenges);
  $('#closeChallenge').addEventListener('click', () => challengeModal.classList.remove('open'));
  challengeModal.addEventListener('click', event => { if (event.target === challengeModal) challengeModal.classList.remove('open'); });
  document.querySelectorAll('[data-close-name]').forEach(button => button.addEventListener('click', () => { if (state.username) nameModal.classList.remove('open'); }));
  nameModal.addEventListener('click', event => { if (event.target === nameModal && state.username) nameModal.classList.remove('open'); });

  $('#nameForm').addEventListener('submit', event => {
    event.preventDefault();
    const username = $('#usernameInput').value.trim();
    if (!username) return;
    state.username = username.slice(0, 24);
    saveState();
    $('#playerName').textContent = state.username;
    nameModal.classList.remove('open');
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      challengeModal.classList.remove('open');
      if (state.username) nameModal.classList.remove('open');
    }
  });

  setupFilters();
  $('#playerName').textContent = state.username || 'Guest';
  renderChallenges();
  renderScoreboard();
  if (!state.username) openNameModal(true);
})();
