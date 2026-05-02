(() => {
  const STORAGE_KEY = 'alarms_v1';

  let alarms = loadAlarms();
  let audioCtx = null;
  let ringingId = null;
  let ringInterval = null;

  const timeEl = document.getElementById('current-time');
  const dateEl = document.getElementById('current-date');
  const form = document.getElementById('alarm-form');
  const timeInput = document.getElementById('alarm-time');
  const labelInput = document.getElementById('alarm-label');
  const listEl = document.getElementById('alarm-list');
  const noAlarmsEl = document.getElementById('no-alarms');
  const countEl = document.getElementById('alarm-count');
  const overlay = document.getElementById('ring-overlay');
  const ringLabelEl = document.getElementById('ring-label');
  const ringTimeEl = document.getElementById('ring-time');
  const dismissBtn = document.getElementById('dismiss-btn');

  function loadAlarms() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch {
      return [];
    }
  }

  function saveAlarms() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(alarms));
  }

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function tickClock() {
    const now = new Date();
    const h = pad(now.getHours());
    const m = pad(now.getMinutes());
    const s = pad(now.getSeconds());
    timeEl.textContent = `${h}:${m}:${s}`;

    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    dateEl.textContent = `${days[now.getDay()]}, ${months[now.getMonth()]} ${now.getDate()} ${now.getFullYear()}`;

    checkAlarms(now);
  }

  function checkAlarms(now) {
    if (ringingId !== null) return;

    const hhmm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const sec = now.getSeconds();

    for (const alarm of alarms) {
      if (alarm.enabled && alarm.time === hhmm && sec === 0) {
        triggerAlarm(alarm);
        break;
      }
    }
  }

  function triggerAlarm(alarm) {
    ringingId = alarm.id;
    ringLabelEl.textContent = alarm.label || '';
    ringTimeEl.textContent = alarm.time;
    overlay.classList.remove('hidden');

    const item = document.querySelector(`[data-id="${alarm.id}"]`);
    if (item) item.classList.add('ringing');

    startBeeping();
  }

  function dismissAlarm() {
    overlay.classList.add('hidden');
    stopBeeping();

    if (ringingId !== null) {
      const item = document.querySelector(`[data-id="${ringingId}"]`);
      if (item) item.classList.remove('ringing');

      const alarm = alarms.find(a => a.id === ringingId);
      if (alarm) {
        alarm.enabled = false;
        saveAlarms();
        renderList();
      }
      ringingId = null;
    }
  }

  function startBeeping() {
    beep();
    ringInterval = setInterval(beep, 1200);
  }

  function stopBeeping() {
    clearInterval(ringInterval);
    ringInterval = null;
  }

  function beep() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();

      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, audioCtx.currentTime);
      osc.frequency.setValueAtTime(660, audioCtx.currentTime + 0.1);

      gain.gain.setValueAtTime(0.4, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.5);

      osc.start(audioCtx.currentTime);
      osc.stop(audioCtx.currentTime + 0.5);
    } catch (e) {
      // AudioContext unavailable (e.g. file:// protocol without user gesture)
    }
  }

  function addAlarm(time, label) {
    const alarm = {
      id: Date.now().toString(),
      time,
      label: label.trim(),
      enabled: true,
    };
    alarms.push(alarm);
    alarms.sort((a, b) => a.time.localeCompare(b.time));
    saveAlarms();
    renderList();
  }

  function deleteAlarm(id) {
    alarms = alarms.filter(a => a.id !== id);
    saveAlarms();
    renderList();
  }

  function toggleAlarm(id, enabled) {
    const alarm = alarms.find(a => a.id === id);
    if (alarm) {
      alarm.enabled = enabled;
      saveAlarms();
      updateItemClass(id, enabled);
    }
  }

  function updateItemClass(id, enabled) {
    const item = document.querySelector(`[data-id="${id}"]`);
    if (!item) return;
    item.classList.toggle('active', enabled);
    item.classList.toggle('inactive', !enabled);
  }

  function renderList() {
    listEl.innerHTML = '';

    const active = alarms.filter(a => a.enabled).length;
    countEl.innerHTML = alarms.length > 0
      ? `<span class="alarm-count-badge">${active} / ${alarms.length}</span>`
      : '';

    noAlarmsEl.style.display = alarms.length === 0 ? 'block' : 'none';

    for (const alarm of alarms) {
      const li = document.createElement('li');
      li.className = `alarm-item ${alarm.enabled ? 'active' : 'inactive'}`;
      li.dataset.id = alarm.id;

      li.innerHTML = `
        <span class="alarm-time-display">${alarm.time}</span>
        <div class="alarm-info">
          <div class="alarm-label-text">${escHtml(alarm.label) || '&nbsp;'}</div>
        </div>
        <label class="toggle" title="${alarm.enabled ? 'Disable' : 'Enable'}">
          <input type="checkbox" ${alarm.enabled ? 'checked' : ''} data-id="${alarm.id}">
          <span class="toggle-slider"></span>
        </label>
        <button class="delete-btn" data-id="${alarm.id}" title="Delete">✕</button>
      `;

      listEl.appendChild(li);
    }

    listEl.querySelectorAll('.toggle input').forEach(cb => {
      cb.addEventListener('change', () => toggleAlarm(cb.dataset.id, cb.checked));
    });

    listEl.querySelectorAll('.delete-btn').forEach(btn => {
      btn.addEventListener('click', () => deleteAlarm(btn.dataset.id));
    });
  }

  function escHtml(str) {
    return str.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    const time = timeInput.value;
    const label = labelInput.value;
    if (!time) return;
    addAlarm(time, label);
    labelInput.value = '';
    timeInput.focus();
  });

  dismissBtn.addEventListener('click', dismissAlarm);

  overlay.addEventListener('click', e => {
    if (e.target === overlay) dismissAlarm();
  });

  renderList();
  tickClock();
  setInterval(tickClock, 1000);
})();
