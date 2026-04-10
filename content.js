/**
 * Satiety Edge — Background Service Worker
 * Fix: Manifest V3 state persistence
 */

const TAB_SWITCH_WINDOW_MS   = 60 * 1000; // 1 minute window for fast resetting
const TAB_SWITCH_THRESHOLD   = 3;         // Hackathon mode: 3 switches equals stress
const TYPING_SPIKE_FACTOR    = 1.20;
const HISTORY_MAX_POINTS     = 60;

const STATE_KEYS = { NORMAL: "STATE_NORMAL", ELEVATED: "STATE_ELEVATED", STRESS_SPIKE: "STATE_STRESS_SPIKE" };

// Helper to get state
async function getState() {
  return new Promise((resolve) => {
    chrome.storage.local.get({
      tabSwitchTimestamps: [],
      idleState: "active",
      currentState: STATE_KEYS.NORMAL,
      lastTabId: null,
      scoreHistory: [],
      baselineWpm: null,
      baselineSamples: []
    }, resolve);
  });
}

// Helper to save state
async function saveState(state) {
  return new Promise((resolve) => {
    chrome.storage.local.set(state, resolve);
  });
}

// Helper to broadcast update explicitly to popup and content scripts
function broadcastUpdate(state) {
  const payload = {
    currentState: state.currentState,
    idleState: state.idleState,
    tabSwitches: state.tabSwitchTimestamps.length,
    baselineWpm: state.baselineWpm ? Math.round(state.baselineWpm) : null,
    scoreHistory: state.scoreHistory,
    latestScore: state.scoreHistory.length > 0 ? state.scoreHistory[state.scoreHistory.length - 1].score : 0,
    timestamp: Date.now()
  };
  chrome.runtime.sendMessage({ type: "STATE_UPDATE", payload }).catch(() => {});
}

// ─────────────────────────────────────────────
//  Tab Switch Tracking
// ─────────────────────────────────────────────
chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  let state = await getState();
  if (state.lastTabId !== null && state.lastTabId !== tabId) {
    state.tabSwitchTimestamps.push(Date.now());
    console.log(`[Satiety Edge] TAB SWITCH DETECTED! Total switches in 2m window: ${state.tabSwitchTimestamps.length}`);
  }
  state.lastTabId = tabId;
  await recomputeScore(state, 0, true);
});

// ─────────────────────────────────────────────
//  Idle State Tracking
// ─────────────────────────────────────────────
chrome.idle.setDetectionInterval(60);

chrome.idle.onStateChanged.addListener(async (newState) => {
  let state = await getState();
  state.idleState = newState;
  if (newState === "idle" || newState === "locked") {
    state.tabSwitchTimestamps = [];
    state.currentState = STATE_KEYS.NORMAL;
  }
  await saveState(state);
  broadcastUpdate(state);
});

// ─────────────────────────────────────────────
//  Message Handlers
// ─────────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "TYPING_SAMPLE") {
    (async () => {
      let state = await getState();
      console.log(`[Satiety Edge] TYPING REPORT RECEIVED: ${msg.wpm} WPM. Current Baseline: ${state.baselineWpm ? Math.round(state.baselineWpm) : 'learning'}`);
      
      if (state.baselineWpm === null || state.baselineSamples.length < 30) {
        if (msg.wpm > 0) {
          state.baselineSamples.push(msg.wpm);
          // Hackathon Mode: Establish baseline instantly on first sample
          if (state.baselineSamples.length >= 1) {
            state.baselineWpm = state.baselineSamples.reduce((a, b) => a + b, 0) / state.baselineSamples.length;
          }
        }
      }
      await recomputeScore(state, msg.wpm, false);
      sendResponse({ ok: true });
    })();
    return true; 
  }

  if (msg.type === "GET_STATE") {
    getState().then(state => {
      sendResponse({ ...state, tabSwitches: state.tabSwitchTimestamps.length });
    });
    return true;
  }

  if (msg.type === "SIMULATE_SPIKE") {
    (async () => {
      let state = await getState();
      // Force thresholds to maximum for instant visualization
      const tenAgo = Date.now() - 1000;
      state.tabSwitchTimestamps = new Array(15).fill(tenAgo);
      state.baselineWpm = 40;
      state.currentState = STATE_KEYS.NORMAL; // Force state change to guarantee popup
      await saveState(state);
      await recomputeScore(state, 120, true);
    })();
    return true;
  }
});

// ─────────────────────────────────────────────
//  Scoring Engine & Overlay
// ─────────────────────────────────────────────
async function recomputeScore(state, currentWpm = 0, isTabSwitch = false) {
  const now = Date.now();

  // Prune timestamps
  state.tabSwitchTimestamps = state.tabSwitchTimestamps.filter(t => now - t <= TAB_SWITCH_WINDOW_MS);

  const recentSwitches = state.tabSwitchTimestamps.length;
  const typingRatio    = (state.baselineWpm && currentWpm > 0) ? currentWpm / state.baselineWpm : 1;

  const switchScore  = Math.min((recentSwitches / TAB_SWITCH_THRESHOLD) * 50, 50);
  const typingScore  = Math.min(Math.max(typingRatio - 1, 0) * 100, 50);
  const cortisolScore = Math.round(switchScore + typingScore);

  const tabsOverThreshold   = recentSwitches > TAB_SWITCH_THRESHOLD;
  const typingOverThreshold = state.baselineWpm && currentWpm > state.baselineWpm * TYPING_SPIKE_FACTOR;

  let nextState = STATE_KEYS.NORMAL;
  // Hackathon Mode logic: trigger easily on either fast typing OR erratic switching
  if ((tabsOverThreshold && typingOverThreshold) || currentWpm > 60 || recentSwitches >= 4) {
    nextState = STATE_KEYS.STRESS_SPIKE;
  } else if (cortisolScore > 25) {
    nextState = STATE_KEYS.ELEVATED;
  }

  const stateChanged = nextState !== state.currentState;
  state.currentState = nextState;

  // Add to history if there's meaningful data or an event happened
  if (isTabSwitch || currentWpm > 0) {
    state.scoreHistory.push({ ts: now, score: cortisolScore, tabSwitches: recentSwitches, typingRatio });
    if (state.scoreHistory.length > HISTORY_MAX_POINTS) state.scoreHistory.shift();
  }

  await saveState(state);
  broadcastUpdate(state);

  // Hackathon Mode: Repeatedly inject the overlay if they stay in stress spike, not just on state change
  if (state.currentState === STATE_KEYS.STRESS_SPIKE) {
    injectOverlay(state.scoreHistory[state.scoreHistory.length - 1]?.score ?? 100);
    // Auto-decay back to normal to allow repeated triggers easily
    state.currentState = STATE_KEYS.NORMAL;
    await saveState(state);
  }
}

const SNACK_SUGGESTIONS = [
  "Grab a handful of almonds — they steady cortisol and blood sugar.",
  "A few walnuts + dark chocolate: omega-3s meet antioxidants.",
  "Greek yoghurt with berries: protein + slow-release glucose."
];

function injectOverlay(score) {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs[0]) return;
    const snack = SNACK_SUGGESTIONS[Math.floor(Math.random() * SNACK_SUGGESTIONS.length)];
    chrome.tabs.sendMessage(tabs[0].id, { type: "SHOW_OVERLAY", snack, score }).catch(() => {});
  });
}
