/**
 * Satiety Edge — Popup Controller
 * Optimized with requestAnimationFrame for UI rendering
 */

(function () {
  "use strict";

  const stateBanner   = document.getElementById("stateBanner");
  const stateIcon     = document.getElementById("stateIcon");
  const stateLabel    = document.getElementById("stateLabel");
  const stateSub      = document.getElementById("stateSub");
  const stateScore    = document.getElementById("stateScore");
  const tabSwitchVal  = document.getElementById("tabSwitchVal");
  const typingVal     = document.getElementById("typingVal");
  const sparkLine     = document.getElementById("sparkLine");
  const sparkFill     = document.getElementById("sparkFill");
  const sparkDot      = document.getElementById("sparkDot");
  const resetBtn      = document.getElementById("resetBtn");
  const snapSnackBtn  = document.getElementById("snapSnackBtn");
  const visionResult  = document.getElementById("visionResult");

  const STATE_CONFIG = {
    STATE_NORMAL       : { label: "Baseline State",     sub: "Satiety intact",     cls: "normal",   icon: "●", color: "#10b981" },
    STATE_ELEVATED     : { label: "Elevated Stress",    sub: "Cortisol rising",    cls: "elevated", icon: "◈", color: "#f59e0b" },
    STATE_STRESS_SPIKE : { label: "Cortisol Spike!",    sub: "At-risk of cravings",cls: "spike",    icon: "⚡", color: "#ef4444" },
  };

  const SVG_W = 320, SVG_H = 80;

  // ─────────────────────────────────────────────
  //  Simulate Stress Spike 
  // ─────────────────────────────────────────────
  const simulateSpikeBtn = document.getElementById("simulateSpikeBtn");
  if (simulateSpikeBtn) {
    simulateSpikeBtn.addEventListener("click", () => {
      chrome.runtime.sendMessage({ type: "SIMULATE_SPIKE" });
    });
  }

  // ─────────────────────────────────────────────
  //  Google Vision API Mock Setup
  // ─────────────────────────────────────────────
  snapSnackBtn.addEventListener("click", () => {
    snapSnackBtn.disabled = true;
    snapSnackBtn.innerHTML = "Processing via Cloud Vision...";
    
    // Mock network latency for API call
    setTimeout(() => {
      snapSnackBtn.style.display = "none";
      visionResult.hidden = false;
      visionResult.innerHTML = "✅ Vision API Analysis: <br/>Low Glycemic Index detected (Almonds). Excellent choice for cortisol management.";
    }, 1500);
  });

  // ─────────────────────────────────────────────
  //  Rendering Engine using rAF
  // ─────────────────────────────────────────────
  let pendingRenderData = null;
  let isRenderScheduled = false;

  function scheduleRender(data) {
    pendingRenderData = data;
    if (!isRenderScheduled) {
      isRenderScheduled = true;
      requestAnimationFrame(renderDashboard);
    }
  }

  function renderSparkline(history) {
    if (!history || history.length < 2) {
      sparkLine.setAttribute("d", "");
      sparkFill.setAttribute("d", `M0,${SVG_H} L0,${SVG_H} L${SVG_W},${SVG_H} Z`);
      sparkDot.setAttribute("cx", SVG_W);
      sparkDot.setAttribute("cy", SVG_H / 2);
      return;
    }

    const n = history.length;
    const xStep = SVG_W / Math.max(n - 1, 1);

    function scoreToY(s) {
      return SVG_H - ((Math.min(Math.max(s, 0), 100) / 100) * (SVG_H - 8)) - 4;
    }

    const points = history.map((d, i) => ({ x: i * xStep, y: scoreToY(d.score) }));

    let d = `M${points[0].x},${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const curr = points[i];
      const cx = (prev.x + curr.x) / 2;
      d += ` C${cx},${prev.y} ${cx},${curr.y} ${curr.x},${curr.y}`;
    }

    sparkLine.setAttribute("d", d);
    const last = points.at(-1);
    const fillD = `${d} L${last.x},${SVG_H} L${points[0].x},${SVG_H} Z`;
    sparkFill.setAttribute("d", fillD);
    sparkDot.setAttribute("cx", last.x);
    sparkDot.setAttribute("cy", last.y);
  }

  function renderDashboard() {
    isRenderScheduled = false;
    const data = pendingRenderData;
    if (!data) return;

    const {
      currentState = "STATE_NORMAL",
      tabSwitches = 0,
      baselineWpm = null,
      scoreHistory = [],
      latestScore = 0,
    } = data;

    const cfg = STATE_CONFIG[currentState] || STATE_CONFIG.STATE_NORMAL;
    stateBanner.className  = `state-banner ${cfg.cls}`;
    stateIcon.textContent  = cfg.icon;
    stateLabel.textContent = cfg.label;
    stateSub.textContent   = cfg.sub;
    
    stateScore.textContent = latestScore;
    stateScore.style.color = cfg.color;

    tabSwitchVal.textContent = tabSwitches;

    if (baselineWpm !== null) {
      typingVal.innerHTML = `${baselineWpm} <span class="unit">wpm</span>`;
    } else {
      typingVal.innerHTML = `— <span class="unit">wpm</span>`;
    }

    renderSparkline(scoreHistory);
  }

  resetBtn.addEventListener("click", () => {
    chrome.storage.local.clear();
    location.reload();
  });

  // ─────────────────────────────────────────────
  //  Data Fetching 
  // ─────────────────────────────────────────────
  function loadInitial() {
    chrome.storage.local.get(null, (data) => {
      if (!chrome.runtime.lastError) scheduleRender(data);
    });
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === "STATE_UPDATE") scheduleRender(msg.payload);
  });

  loadInitial();
})();
