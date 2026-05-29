// -------------------------------------------------------------
// APP STATE & CONSTANTS
// -------------------------------------------------------------
let alarms = JSON.parse(localStorage.getItem('aura-alarms')) || [];
let activeRingingAlarm = null; // Currently ringing alarm object
let snoozeTimeoutId = null;

// Audio Context for Web Audio API Synth
let audioCtx = null;
let alarmIntervalId = null;

// Tab Management
const tabs = document.querySelectorAll('.nav-btn');
const tabContents = document.querySelectorAll('.tab-content');

// Clock Elements
const hourHand = document.getElementById('hour-hand');
const minuteHand = document.getElementById('minute-hand');
const secondHand = document.getElementById('second-hand');
const digitalTime = document.getElementById('digital-time');
const digitalDate = document.getElementById('digital-date');

// Alarm Form & List Elements
const alarmForm = document.getElementById('alarm-form');
const alarmTimeInput = document.getElementById('alarm-time');
const alarmLabelInput = document.getElementById('alarm-label');
const alarmSnoozeSelect = document.getElementById('alarm-snooze');
const alarmSoundSelect = document.getElementById('alarm-sound');
const weekdayBtns = document.querySelectorAll('.day-btn');
const alarmListTarget = document.getElementById('alarm-list-target');
const permissionBar = document.getElementById('permission-bar');
const requestPermissionBtn = document.getElementById('request-permission-btn');

// Alarm Overlay Elements
const alarmOverlay = document.getElementById('alarm-overlay');
const ringingAlarmTime = document.getElementById('ringing-alarm-time');
const ringingAlarmLabel = document.getElementById('ringing-alarm-label');
const ringSnoozeBtn = document.getElementById('ring-snooze-btn');
const ringDismissBtn = document.getElementById('ring-dismiss-btn');

// Stopwatch Variables & Elements
let swStartTime = 0;
let swElapsedTime = 0;
let swIntervalId = null;
let swLaps = [];
const swTime = document.getElementById('sw-time');
const swMs = document.getElementById('sw-ms');
const swStartBtn = document.getElementById('sw-start-btn');
const swLapBtn = document.getElementById('sw-lap-btn');
const swResetBtn = document.getElementById('sw-reset-btn');
const lapListTarget = document.getElementById('lap-list-target');

// Timer Variables & Elements
let timerDuration = 0; // Total duration in seconds
let timerRemaining = 0; // Remaining seconds
let timerIntervalId = null;
const timerHourInput = document.getElementById('timer-hour');
const timerMinInput = document.getElementById('timer-min');
const timerSecInput = document.getElementById('timer-sec');
const timerStartBtn = document.getElementById('timer-start-btn');
const timerPauseBtn = document.getElementById('timer-pause-btn');
const timerCancelBtn = document.getElementById('timer-cancel-btn');
const timerCountdown = document.getElementById('timer-countdown');
const timerSetupUI = document.getElementById('timer-setup-ui');
const timerRunningUI = document.getElementById('timer-running-ui');
const timerProgressCircle = document.getElementById('timer-progress');

// Progress ring circumference: 2 * PI * r = 2 * 3.14159 * 95 = 596.9
const CIRCUMFERENCE = 2 * Math.PI * 95;
timerProgressCircle.style.strokeDasharray = `${CIRCUMFERENCE} ${CIRCUMFERENCE}`;
timerProgressCircle.style.strokeDashoffset = CIRCUMFERENCE;

// -------------------------------------------------------------
// INITIALIZATION
// -------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  initTabs();
  initClock();
  initAlarms();
  initNotificationPermission();
  initStopwatch();
  initTimer();
  
  // Audio Context activation on user click anywhere
  document.body.addEventListener('click', initAudioContext, { once: true });
});

// Audio Context Lazy Loader
function initAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
}

// -------------------------------------------------------------
// TAB NAVIGATION
// -------------------------------------------------------------
function initTabs() {
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      tabContents.forEach(content => content.classList.remove('active'));
      
      tab.classList.add('active');
      const targetTabId = `tab-${tab.getAttribute('data-tab')}`;
      document.getElementById(targetTabId).classList.add('active');
    });
  });
}

// -------------------------------------------------------------
// CLOCK FUNCTIONALITY
// -------------------------------------------------------------
function initClock() {
  updateClock();
  setInterval(updateClock, 1000);
}

function updateClock() {
  const now = new Date();
  
  // 1. Digital Clock
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  digitalTime.textContent = `${hours}:${minutes}:${seconds}`;
  
  // Date options
  const options = { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' };
  digitalDate.textContent = now.toLocaleDateString('ko-KR', options);
  
  // 2. Analog Clock Hands
  const hDeg = ((now.getHours() % 12) * 30) + (now.getMinutes() * 0.5);
  const mDeg = (now.getMinutes() * 6) + (now.getSeconds() * 0.1);
  const sDeg = now.getSeconds() * 6;
  
  hourHand.style.transform = `rotate(${hDeg}deg)`;
  minuteHand.style.transform = `rotate(${mDeg}deg)`;
  secondHand.style.transform = `rotate(${sDeg}deg)`;
  
  // 3. Check Alarms (Only check at the start of a second)
  checkAlarmTrigger(now);
}

// -------------------------------------------------------------
// ALARM SYSTEM
// -------------------------------------------------------------
let activeDayBtns = new Set();

function initAlarms() {
  // Weekday selection toggler
  weekdayBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const day = parseInt(btn.getAttribute('data-day'));
      if (activeDayBtns.has(day)) {
        activeDayBtns.delete(day);
        btn.classList.remove('active');
      } else {
        activeDayBtns.add(day);
        btn.classList.add('active');
      }
    });
  });

  // Alarm Submit Form
  alarmForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const time = alarmTimeInput.value;
    const label = alarmLabelInput.value.trim() || '알람';
    const snooze = parseInt(alarmSnoozeSelect.value);
    const sound = alarmSoundSelect.value;
    const repeatDays = Array.from(activeDayBtns).sort();
    
    const newAlarm = {
      id: Date.now().toString(),
      time: time,
      label: label,
      snooze: snooze,
      sound: sound,
      repeatDays: repeatDays, // Empty means run once
      enabled: true,
      lastTriggered: null // To prevent double triggers in the same minute
    };

    alarms.push(newAlarm);
    saveAlarms();
    renderAlarms();
    
    // Reset Form
    alarmForm.reset();
    activeDayBtns.clear();
    weekdayBtns.forEach(btn => btn.classList.remove('active'));
    
    // Simple alert
    showNotification("알람 추가됨", `${time}에 알람이 설정되었습니다.`);
  });

  // Action listeners for Alarm dismissal and snooze
  ringDismissBtn.addEventListener('click', dismissActiveAlarm);
  ringSnoozeBtn.addEventListener('click', snoozeActiveAlarm);

  renderAlarms();
}

function saveAlarms() {
  localStorage.setItem('aura-alarms', JSON.stringify(alarms));
}

function renderAlarms() {
  if (alarms.length === 0) {
    alarmListTarget.innerHTML = `
      <div class="empty-state">
        <i class="fa-solid fa-bell-slash"></i>
        <p>설정된 알람이 없습니다.</p>
      </div>
    `;
    return;
  }

  alarmListTarget.innerHTML = '';
  
  alarms.forEach(alarm => {
    const card = document.createElement('div');
    card.className = `alarm-item-card ${alarm.enabled ? '' : 'disabled'}`;
    
    // Day display format
    let daysText = '한 번만 울림';
    if (alarm.repeatDays && alarm.repeatDays.length > 0) {
      const dayNames = ['일', '월', '화', '수', '목', '금', '토'];
      if (alarm.repeatDays.length === 7) {
        daysText = '매일';
      } else {
        daysText = alarm.repeatDays.map(d => dayNames[d]).join(', ') + ' 반복';
      }
    }

    // 12-hour period & time formatted
    const [hStr, mStr] = alarm.time.split(':');
    const h = parseInt(hStr);
    const period = h >= 12 ? '오후' : '오전';
    const displayH = h % 12 === 0 ? 12 : h % 12;
    const timeDisplay = `${String(displayH).padStart(2, '0')}:${mStr}`;

    card.innerHTML = `
      <div class="alarm-item-left">
        <div class="alarm-item-time-row">
          <span class="alarm-item-time">${timeDisplay}</span>
          <span class="alarm-item-period">${period}</span>
        </div>
        <div class="alarm-item-info">
          <span class="alarm-item-label">${escapeHtml(alarm.label)}</span>
          <span class="alarm-item-days">${daysText}</span>
        </div>
      </div>
      <div class="alarm-item-right">
        <label class="switch">
          <input type="checkbox" class="toggle-btn" ${alarm.enabled ? 'checked' : ''}>
          <span class="slider"></span>
        </label>
        <button class="delete-alarm-btn" title="삭제"><i class="fa-solid fa-trash-can"></i></button>
      </div>
    `;

    // Toggle switch handler
    const toggle = card.querySelector('.toggle-btn');
    toggle.addEventListener('change', () => {
      alarm.enabled = toggle.checked;
      card.className = `alarm-item-card ${alarm.enabled ? '' : 'disabled'}`;
      saveAlarms();
    });

    // Delete handler
    const deleteBtn = card.querySelector('.delete-alarm-btn');
    deleteBtn.addEventListener('click', () => {
      alarms = alarms.filter(a => a.id !== alarm.id);
      saveAlarms();
      renderAlarms();
    });

    alarmListTarget.appendChild(card);
  });
}

function checkAlarmTrigger(now) {
  if (activeRingingAlarm) return; // Prevent concurrent ringing UI

  const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const currentDay = now.getDay();
  const todayStr = now.toDateString();

  alarms.forEach(alarm => {
    if (!alarm.enabled) return;
    if (alarm.time !== currentHHMM) return;
    if (alarm.lastTriggered === todayStr) return; // Already rang in this minute

    // Check repeat days
    if (alarm.repeatDays && alarm.repeatDays.length > 0) {
      if (!alarm.repeatDays.includes(currentDay)) return;
    }

    // Trigger Alarm!
    triggerAlarm(alarm, todayStr);
  });
}

function triggerAlarm(alarm, todayStr) {
  activeRingingAlarm = alarm;
  if (todayStr) {
    alarm.lastTriggered = todayStr;
    saveAlarms();
  }

  // Ringing UI overlay
  ringingAlarmTime.textContent = alarm.time;
  ringingAlarmLabel.textContent = alarm.label;
  alarmOverlay.classList.remove('hidden');
  document.body.classList.add('pulse-bg-alarm');

  // Trigger web audio synthesizer
  playAlarmSound(alarm.sound);

  // Trigger browser push notification
  showNotification(`알람: ${alarm.label}`, `${alarm.time} 알람이 울립니다!`);
}

function dismissActiveAlarm() {
  stopAlarmSound();
  alarmOverlay.classList.add('hidden');
  document.body.classList.remove('pulse-bg-alarm');

  if (activeRingingAlarm) {
    // If not repeatable, auto-disable it
    if (!activeRingingAlarm.repeatDays || activeRingingAlarm.repeatDays.length === 0) {
      activeRingingAlarm.enabled = false;
      saveAlarms();
      renderAlarms();
    }
  }
  activeRingingAlarm = null;
}

function snoozeActiveAlarm() {
  if (!activeRingingAlarm) return;

  const snoozeMins = activeRingingAlarm.snooze;
  stopAlarmSound();
  alarmOverlay.classList.add('hidden');
  document.body.classList.remove('pulse-bg-alarm');

  if (snoozeMins > 0) {
    const currentAlarm = activeRingingAlarm;
    
    // Calculate new snooze trigger date
    const snoozeTime = new Date();
    snoozeTime.setMinutes(snoozeTime.getMinutes() + snoozeMins);
    
    const sH = String(snoozeTime.getHours()).padStart(2, '0');
    const sM = String(snoozeTime.getMinutes()).padStart(2, '0');
    
    const snoozedAlarm = {
      id: 'snooze-' + Date.now().toString(),
      time: `${sH}:${sM}`,
      label: `[다시울림] ${currentAlarm.label}`,
      snooze: currentAlarm.snooze,
      sound: currentAlarm.sound,
      repeatDays: [], // triggers once
      enabled: true,
      lastTriggered: null
    };

    alarms.push(snoozedAlarm);
    saveAlarms();
    renderAlarms();

    showNotification("스누즈 설정", `${snoozeMins}분 후 알람이 다시 울립니다.`);
  }

  activeRingingAlarm = null;
}

// -------------------------------------------------------------
// WEB AUDIO SYNTHESIZER
// -------------------------------------------------------------
function playAlarmSound(type) {
  initAudioContext();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }

  let beat = 0;
  
  alarmIntervalId = setInterval(() => {
    if (!audioCtx) return;
    
    const now = audioCtx.currentTime;
    
    if (type === 'classic') {
      // Classic Alarm: Double beep every second
      // Beat 0: beep, Beat 1: beep, Beat 2: silence, Beat 3: silence
      const subBeat = beat % 4;
      if (subBeat === 0 || subBeat === 1) {
        beep(880, 0.15, 'square');
      }
    } else if (type === 'digital') {
      // Digital Melody: Upbeat notes
      const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
      const note = notes[beat % notes.length];
      beep(note, 0.2, 'triangle');
    } else if (type === 'ambient') {
      // Ambient Echo Pluck
      const chord = [329.63, 440.00, 554.37, 659.25]; // E4, A4, C#5, E5
      const note = chord[Math.floor(Math.random() * chord.length)];
      
      const osc = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();
      
      osc.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note, now);
      
      gainNode.gain.setValueAtTime(0, now);
      gainNode.gain.linearRampToValueAtTime(0.3, now + 0.1);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
      
      osc.start(now);
      osc.stop(now + 1.3);
    }
    
    beat++;
  }, 350); // Speed of pulses
}

function beep(freq, duration, type = 'sine') {
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();
  
  osc.connect(gainNode);
  gainNode.connect(audioCtx.destination);
  
  osc.type = type;
  osc.frequency.value = freq;
  
  gainNode.gain.setValueAtTime(0.4, now);
  gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);
  
  osc.start(now);
  osc.stop(now + duration + 0.05);
}

function stopAlarmSound() {
  if (alarmIntervalId) {
    clearInterval(alarmIntervalId);
    alarmIntervalId = null;
  }
}

// -------------------------------------------------------------
// BROWSER NOTIFICATIONS
// -------------------------------------------------------------
function initNotificationPermission() {
  if (!('Notification' in window)) {
    return;
  }

  if (Notification.permission === 'default') {
    permissionBar.classList.remove('hidden');
    requestPermissionBtn.addEventListener('click', () => {
      Notification.requestPermission().then(permission => {
        if (permission === 'granted') {
          permissionBar.classList.add('hidden');
        }
      });
    });
  }
}

function showNotification(title, body) {
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, {
      body: body,
      icon: 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/svgs/solid/clock.svg'
    });
  }
}

// -------------------------------------------------------------
// STOPWATCH FUNCTIONALITY
// -------------------------------------------------------------
function initStopwatch() {
  swStartBtn.addEventListener('click', toggleStopwatch);
  swLapBtn.addEventListener('click', recordSwLap);
  swResetBtn.addEventListener('click', resetStopwatch);
}

function toggleStopwatch() {
  if (swIntervalId) {
    // Pause
    clearInterval(swIntervalId);
    swIntervalId = null;
    swElapsedTime += Date.now() - swStartTime;
    swStartBtn.innerHTML = '<i class="fa-solid fa-play"></i> 시작';
    swStartBtn.className = 'ctrl-btn success';
    swLapBtn.disabled = true;
  } else {
    // Start
    swStartTime = Date.now();
    swIntervalId = setInterval(updateStopwatchUI, 10); // 10ms updates
    swStartBtn.innerHTML = '<i class="fa-solid fa-pause"></i> 일시정지';
    swStartBtn.className = 'ctrl-btn warning';
    swLapBtn.disabled = false;
  }
}

function updateStopwatchUI() {
  const currentDiff = Date.now() - swStartTime + swElapsedTime;
  const timeFormatted = formatTimeMs(currentDiff);
  swTime.textContent = timeFormatted.timeStr;
  swMs.textContent = '.' + timeFormatted.msStr;
}

function recordSwLap() {
  const currentDiff = Date.now() - swStartTime + swElapsedTime;
  const lapNumber = swLaps.length + 1;
  
  // Calculate lap specific time (relative to previous lap)
  const prevLapTotal = swLaps.length > 0 ? swLaps[swLaps.length - 1].totalTime : 0;
  const lapTime = currentDiff - prevLapTotal;

  const lapItem = {
    number: lapNumber,
    lapTime: formatTimeMs(lapTime).fullStr,
    totalTime: currentDiff,
    totalTimeStr: formatTimeMs(currentDiff).fullStr
  };

  swLaps.push(lapItem);
  
  // Add row to table
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td>랩 ${lapItem.number}</td>
    <td>${lapItem.lapTime}</td>
    <td>${lapItem.totalTimeStr}</td>
  `;
  // Prepend to show latest at top
  lapListTarget.insertBefore(tr, lapListTarget.firstChild);
}

function resetStopwatch() {
  if (swIntervalId) {
    clearInterval(swIntervalId);
    swIntervalId = null;
  }
  swStartTime = 0;
  swElapsedTime = 0;
  swLaps = [];
  swTime.textContent = '00:00:00';
  swMs.textContent = '.00';
  swStartBtn.innerHTML = '<i class="fa-solid fa-play"></i> 시작';
  swStartBtn.className = 'ctrl-btn success';
  swLapBtn.disabled = true;
  lapListTarget.innerHTML = '';
}

function formatTimeMs(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const hour = Math.floor(totalSeconds / 3600);
  const min = Math.floor((totalSeconds % 3600) / 60);
  const sec = totalSeconds % 60;
  const millisecond = Math.floor((ms % 1000) / 10); // 2-digit ms

  const hStr = String(hour).padStart(2, '0');
  const mStr = String(min).padStart(2, '0');
  const sStr = String(sec).padStart(2, '0');
  const msStr = String(millisecond).padStart(2, '0');

  return {
    timeStr: `${hStr}:${mStr}:${sStr}`,
    msStr: msStr,
    fullStr: `${hStr}:${mStr}:${sStr}.${msStr}`
  };
}

// -------------------------------------------------------------
// TIMER FUNCTIONALITY
// -------------------------------------------------------------
function initTimer() {
  timerStartBtn.addEventListener('click', startTimer);
  timerPauseBtn.addEventListener('click', toggleTimerPause);
  timerCancelBtn.addEventListener('click', cancelTimer);
}

function startTimer() {
  const h = parseInt(timerHourInput.value) || 0;
  const m = parseInt(timerMinInput.value) || 0;
  const s = parseInt(timerSecInput.value) || 0;

  const totalSec = (h * 3600) + (m * 60) + s;
  if (totalSec <= 0) {
    alert("시간을 설정해주세요.");
    return;
  }

  initAudioContext();

  timerDuration = totalSec;
  timerRemaining = totalSec;
  
  // Update progress circle offset to full
  timerProgressCircle.style.strokeDashoffset = 0;
  
  updateTimerUI();
  
  timerIntervalId = setInterval(tickTimer, 1000);

  // Switch UI view
  timerSetupUI.classList.add('hidden');
  timerRunningUI.classList.remove('hidden');
  timerPauseBtn.innerHTML = '<i class="fa-solid fa-pause"></i> 일시정지';
  timerPauseBtn.className = 'ctrl-btn warning';
}

function tickTimer() {
  if (timerRemaining > 0) {
    timerRemaining--;
    updateTimerUI();
    
    // Update SVG stroke-dashoffset
    const progressPercent = timerRemaining / timerDuration;
    // Map progress from 0 (all colored) to CIRCUMFERENCE (empty)
    const offset = CIRCUMFERENCE * (1 - progressPercent);
    timerProgressCircle.style.strokeDashoffset = offset;

    if (timerRemaining === 0) {
      triggerTimerAlarm();
    }
  }
}

function updateTimerUI() {
  const h = Math.floor(timerRemaining / 3600);
  const m = Math.floor((timerRemaining % 3600) / 60);
  const s = timerRemaining % 60;

  const displayTime = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  timerCountdown.textContent = displayTime;
}

function toggleTimerPause() {
  if (timerIntervalId) {
    // Pause
    clearInterval(timerIntervalId);
    timerIntervalId = null;
    timerPauseBtn.innerHTML = '<i class="fa-solid fa-play"></i> 계속';
    timerPauseBtn.className = 'ctrl-btn success';
  } else {
    // Resume
    timerIntervalId = setInterval(tickTimer, 1000);
    timerPauseBtn.innerHTML = '<i class="fa-solid fa-pause"></i> 일시정지';
    timerPauseBtn.className = 'ctrl-btn warning';
  }
}

function cancelTimer() {
  if (timerIntervalId) {
    clearInterval(timerIntervalId);
    timerIntervalId = null;
  }
  timerDuration = 0;
  timerRemaining = 0;
  
  // Switch back UI view
  timerRunningUI.classList.add('hidden');
  timerSetupUI.classList.remove('hidden');
}

function triggerTimerAlarm() {
  cancelTimer();
  
  // Play classic sound for timer
  const mockAlarm = {
    time: "타이머 완료",
    label: "설정한 타이머 시간이 완료되었습니다.",
    sound: 'classic',
    snooze: 0
  };
  triggerAlarm(mockAlarm, null);
}

// -------------------------------------------------------------
// HELPERS
// -------------------------------------------------------------
function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
