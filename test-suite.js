/**
 * Satiety Edge — Lightweight Test Suite
 * Validates Threshold Logic and Preemptive Intervention Triggers
 */

// Simple testing framework
const testResults = [];
function test(name, fn) {
  try {
    fn();
    testResults.push({ name, passed: true });
    console.log(`✅ [PASS] ${name}`);
  } catch (error) {
    testResults.push({ name, passed: false, error: error.message });
    console.error(`❌ [FAIL] ${name}\n   ${error.message}`);
  }
}

function expect(actual) {
  return {
    toBe: (expected) => {
      if (actual !== expected) {
        throw new Error(`Expected ${expected}, but got ${actual}`);
      }
    },
    toBeGreaterThan: (expected) => {
      if (actual <= expected) {
        throw new Error(`Expected > ${expected}, but got ${actual}`);
      }
    }
  };
}

// ─────────────────────────────────────────────
// Mocks for Logic testing
// ─────────────────────────────────────────────

// Mock constants
const TAB_SWITCH_THRESHOLD = 10;
const TYPING_SPIKE_FACTOR = 1.20;

const STATE_KEYS = {
  NORMAL: "STATE_NORMAL",
  ELEVATED: "STATE_ELEVATED",
  STRESS_SPIKE: "STATE_STRESS_SPIKE",
};

// Pure function representation of the scoring engine
function computeCortisolProxy(recentSwitches, wpm, baselineWpm) {
  let typingRatio = 1;
  if (baselineWpm && baselineWpm > 0) {
    typingRatio = wpm / baselineWpm;
  }

  const switchScore = Math.min((recentSwitches / TAB_SWITCH_THRESHOLD) * 50, 50);
  const typingScore = Math.min(Math.max(typingRatio - 1, 0) * 100, 50);
  const cortisolScore = Math.round(switchScore + typingScore);
  
  const tabsOverThreshold = recentSwitches > TAB_SWITCH_THRESHOLD;
  const typingOverThreshold = baselineWpm && wpm > baselineWpm * TYPING_SPIKE_FACTOR;

  let state = STATE_KEYS.NORMAL;
  if (tabsOverThreshold && typingOverThreshold) {
    state = STATE_KEYS.STRESS_SPIKE;
  } else if (cortisolScore > 25) {
    state = STATE_KEYS.ELEVATED;
  }

  return { state, score: cortisolScore };
}

// ─────────────────────────────────────────────
// Tests
// ─────────────────────────────────────────────

test("State normal when metrics are below thresholds", () => {
  const result = computeCortisolProxy(5, 40, 40);
  expect(result.state).toBe(STATE_KEYS.NORMAL);
});

test("State transitions to ELEVATED when tab switching is high but typing is normal", () => {
  const result = computeCortisolProxy(12, 40, 40);
  expect(result.state).toBe(STATE_KEYS.ELEVATED);
});

test("State transitions to ELEVATED when typing is significantly high but tabs are normal", () => {
  const result = computeCortisolProxy(2, 60, 40); // 1.5x typing ratio -> 50 score
  expect(result.state).toBe(STATE_KEYS.ELEVATED);
  expect(result.score).toBeGreaterThan(25);
});

test("State triggers STRESS_SPIKE when both tabs and typing exceed threshold", () => {
  const result = computeCortisolProxy(11, 60, 40); // >10 tabs, 1.5x wpm
  expect(result.state).toBe(STATE_KEYS.STRESS_SPIKE);
});

test("Cortisol Proxy Score correctly caps at 100", () => {
  // Extreme inputs to test bounds
  const result = computeCortisolProxy(50, 200, 30);
  expect(result.score).toBe(100);
});

console.log(`\nTest Summary: ${testResults.filter(r => r.passed).length}/${testResults.length} passed.`);
