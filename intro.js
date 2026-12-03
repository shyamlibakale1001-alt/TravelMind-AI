/**
 * Intro screen controller for TravelMind AI.
 * Plays once per session when landing on Home (#/ or empty hash).
 */

const SESSION_KEY = 'travelmind_intro_seen';

function hasSeenIntro() {
  try {
    return sessionStorage.getItem(SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function markIntroSeen() {
  try {
    sessionStorage.setItem(SESSION_KEY, '1');
  } catch {
    // Ignore sessionStorage errors
  }
}

function isHomeLanding() {
  const hash = window.location.hash;
  return !hash || hash === '#' || hash === '#/';
}

function prefersReducedMotion() {
  try {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

export function initIntro() {
  const overlay = document.getElementById('intro');
  if (!overlay) return;

  const skipBtn = document.getElementById('intro-skip-btn');
  const brandEl = document.getElementById('intro-brand');
  const planeGroup = document.getElementById('intro-plane');
  const flightPath = document.getElementById('intro-flight-path');
  const trailMaskPath = document.getElementById('intro-trail-mask-path');

  function hideImmediately() {
    overlay.classList.add('intro-hidden');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('intro-lock');
  }

  if (hasSeenIntro() || !isHomeLanding()) {
    hideImmediately();
    return;
  }

  let finished = false;
  let rafId = null;
  let brandTimer = null;
  let exitTimer = null;
  let cleanupTimer = null;

  function finishIntro() {
    if (finished) return;
    finished = true;
    markIntroSeen();

    if (rafId) cancelAnimationFrame(rafId);
    if (brandTimer) clearTimeout(brandTimer);
    if (exitTimer) clearTimeout(exitTimer);
    if (cleanupTimer) clearTimeout(cleanupTimer);
    document.removeEventListener('keydown', onKeyDown);

    overlay.classList.add('intro-exit');
    document.body.classList.remove('intro-lock');

    setTimeout(() => {
      hideImmediately();
    }, 450);
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      finishIntro();
    }
  }

  document.body.classList.add('intro-lock');
  document.addEventListener('keydown', onKeyDown);

  if (skipBtn) {
    skipBtn.addEventListener('click', finishIntro);
  }

  // Respect prefers-reduced-motion: skip flight, show quick fade
  if (prefersReducedMotion()) {
    if (brandEl) brandEl.classList.add('visible');
    markIntroSeen();
    exitTimer = setTimeout(finishIntro, 400);
    return;
  }

  // Animate plane & dashed trail along the curved SVG path over ~2.6s
  const durationMs = 2600;
  let startTime = null;

  const totalLength = flightPath && typeof flightPath.getTotalLength === 'function'
    ? flightPath.getTotalLength()
    : 0;

  if (trailMaskPath && totalLength > 0) {
    trailMaskPath.style.strokeDasharray = `${totalLength}`;
    trailMaskPath.style.strokeDashoffset = `${totalLength}`;
  }

  function step(timestamp) {
    if (finished) return;
    if (!startTime) startTime = timestamp;

    const elapsed = timestamp - startTime;
    const rawProgress = Math.min(elapsed / durationMs, 1);
    // Smooth ease-in-out cubic
    const progress = rawProgress < 0.5
      ? 4 * rawProgress * rawProgress * rawProgress
      : 1 - Math.pow(-2 * rawProgress + 2, 3) / 2;

    if (flightPath && planeGroup && totalLength > 0) {
      const dist = progress * totalLength;
      const pt = flightPath.getPointAtLength(dist);
      const ahead = flightPath.getPointAtLength(Math.min(dist + 2, totalLength));
      const angleDeg = (Math.atan2(ahead.y - pt.y, ahead.x - pt.x) * 180) / Math.PI;

      planeGroup.setAttribute('transform', `translate(${pt.x}, ${pt.y}) rotate(${angleDeg})`);
      if (trailMaskPath) {
        trailMaskPath.style.strokeDashoffset = `${Math.max(0, totalLength - dist)}`;
      }
    }

    if (rawProgress < 1) {
      rafId = requestAnimationFrame(step);
    }
  }

  rafId = requestAnimationFrame(step);

  // Fade in TravelMind AI wordmark + tagline as plane passes center (~1.2s)
  brandTimer = setTimeout(() => {
    if (brandEl) brandEl.classList.add('visible');
  }, 1200);

  // Slide up & fade out overlay at ~3.4s (total <= 3.85s)
  exitTimer = setTimeout(finishIntro, 3400);
}
