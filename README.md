# Satiety Edge — AMD Slingshot Hackathon

**Satiety Edge** is a Contextual Satiety & Cortisol Prediction Engine packaged as a Manifest V3 Chrome Extension. It aggregates typing velocity and tab-switching frequency locally to deduce high-stress, low-satiety moments ("cortisol spikes") and preemptively recommend targeted, low-glycemic snacks to help maintain focus.

### Mission Statement Alignment
> **"Predicting acute stress to prevent hyper-palatable food cravings."** 
Cortisol drives poor nutritional choices. Satiety Edge solves this by sensing when your context-switching and typing patterns indicate acute stress, intervening gracefully *before* you reach for hyper-palatable (sugary/processed) fallback foods.

---

## 🏆 Evaluation Alignment

### 1. Google Services Integration & Local Edge Computing
- **Mock Google Cloud Vision API:** The extension popup includes a "Snap Snack" feature utilizing a mocked Google Cloud Vision hook. In production, this allows users to analyze a snack immediately; the Vision API determines if it possesses a low Glycemic Index suitable for dropping cortisol levels.
- **Edge Inference Phase:** Core scoring evaluates completely client-side. The dashboard explicitly features a "Local Processing Only" badge, securing user privacy.

### 2. Efficiency & Code Quality
- **Event-Driven Architecture:** The `background.js` Service Worker was completely refactored from persistent polling (`setInterval`) to an event-based architecture using `chrome.alarms`, eliminating background CPU overhead.
- **UI Performance Engine:** The `popup.js` Chart and UI rendering pipeline leverages `requestAnimationFrame (rAF)` to batch DOM updates seamlessly and ensure maximum GPU/CPU efficiency when rendering the dynamic timelines.

### 3. Accessibility (A11y)
- **High Contrast Theme:** Implements the custom AMD Slingshot palette. Using Dark Slate Gray (`#0f172a`, `#1e293b`) & Amber (`#f59e0b`), the UI easily passes the 4.5:1 contrast ratio required by WCAG guidelines.
- **Screen Reader Support:** Deep ARIA compliance with `role="region"`, `role="alertdialog"`, `aria-live="polite"`, and `aria-label` tags embedded across the entire popup and the injected frosted-glass content overlays.
- **Keyboard Navigation:** Fully focusable components and `tabindex` flows ensure that users can navigate metrics, dismiss overlays intuitively, and interact with the Vision API via keyboard alone. Clear Focus Rings are implemented.

### 4. Testing Suite
- **Lightweight Mocking Framework:** Contains a fully standalone `./test-suite.js` implementing a lightweight "Jest-like" runner.
- **Logic Validation:** Runs tests verifying the "Cortisol Proxy Score" state machine correctly pivots through `STATE_NORMAL`, `STATE_ELEVATED`, and `STATE_STRESS_SPIKE` thresholds, preventing regressions in the core algorithmic logic.

## Technical Details & Installation

- **Platform:** Chrome Extension (Manifest V3).
- **Core Stacks:** Vanilla JavaScript, HTML5 Local Storage, SVG for charting. No external library bloat.

**To Run Locally:**
1. Navigate to `chrome://extensions/`
2. Enable **Developer mode**.
3. Choose **Load unpacked** and select the `satiety-edge` directory.
4. Pin the extension. Simulate frantic tab switching and rapid typing, or click the Vision API button in the popup to explore the features. 

To execute the test suite, you can run: `node test-suite.js` (or run it via browser console).
