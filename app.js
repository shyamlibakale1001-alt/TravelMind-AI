/*
 * TravelMind - Frontend Application Logic
 */

import { normalizeLanguage, t, applyTranslations } from './i18n.js';
import { saveTrip, getAllTrips, updateTrip, deleteTrip } from './offlineDb.js';
import { initIntro } from './intro.js';

const PLAN_API_URL = '/api/plan';
const CHAT_API_URL = '/api/chat';
const DISCOVER_API_URL = '/api/discover';
const SEND_EMAIL_API_URL = '/api/send-email';

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

document.addEventListener('DOMContentLoaded', async () => {
  if (typeof lucide !== 'undefined') {
    lucide.createIcons();
  }

  const body = document.body;
  const navbar = document.getElementById('navbar');
  const menuToggle = document.getElementById('menu-toggle');
  const navLinks = document.getElementById('nav-links');
  const themeToggle = document.getElementById('theme-toggle');
  const heroCtaBtn = document.getElementById('hero-cta-btn');

  const plannerForm = document.getElementById('planner-form');
  const destinationInput = document.getElementById('destination-input');
  const startDateInput = document.getElementById('start-date-input');
  const endDateInput = document.getElementById('end-date-input');
  const budgetInput = document.getElementById('budget-input');
  const travelersPreset = document.getElementById('travelers-preset');
  const travelersCount = document.getElementById('travelers-count');
  const styleChipsContainer = document.getElementById('style-chips-container');
  const preferencesInput = document.getElementById('preferences-input');
  const generateBtn = document.getElementById('generate-btn');
  const loaderOverlay = document.getElementById('planner-loader');
  const loaderMsg = document.getElementById('loader-msg');

  const resultsSection = document.getElementById('results');
  const resultsTitle = document.getElementById('results-title');
  const resultsSubtitle = document.getElementById('results-subtitle');
  const resultsOverview = document.getElementById('results-overview');
  const resultsBadge = document.getElementById('results-badge');
  const itineraryContainer = document.getElementById('itinerary-timeline-container');
  const budgetListContainer = document.getElementById('budget-list-container');
  const budgetTotalCost = document.getElementById('budget-total-cost');

  // Global Application State to store dynamic data
  const appState = {
    formData: null,
    travelPlan: null,
    chatHistory: [],
    language: normalizeLanguage(localStorage.getItem('travelmind_lang') || 'en'),
    isViewingCached: false,
    editingTripId: null
  };

  const languageSelect = document.getElementById('language-select');
  const networkStatusBadge = document.getElementById('network-status-badge');
  const networkStatusText = document.getElementById('network-status-text');
  const saveItineraryBtn = document.getElementById('save-itinerary-btn');
  const emailItineraryForm = document.getElementById('email-itinerary-form');
  const emailItineraryInput = document.getElementById('email-itinerary-input');
  const sendEmailBtn = document.getElementById('send-email-btn');
  const emailStatus = document.getElementById('email-status');
  const cachedNoticeBanner = document.getElementById('cached-notice-banner');
  const savedTripsGrid = document.getElementById('saved-trips-grid');
  const discoverForm = document.getElementById('discover-form');
  const discoverInput = document.getElementById('discover-input');
  const discoverChipsContainer = document.getElementById('discover-chips-container');
  const discoverBtn = document.getElementById('discover-btn');
  const discoverStatus = document.getElementById('discover-status');
  const discoverResultsGrid = document.getElementById('discover-results-grid');
  const tripMapContainer = document.getElementById('trip-map');
  const tripMapStatus = document.getElementById('trip-map-status');
  let tripMapInstance = null;

  const weatherListContainer = document.getElementById('weather-list-container');
  const packingListContainer = document.getElementById('packing-list-container');
  const attractionsGrid = document.getElementById('attractions-grid');
  const hotelsGrid = document.getElementById('hotels-grid');
  const restaurantsGrid = document.getElementById('restaurants-grid');
  const foodsGridContainer = document.getElementById('foods-grid-container');
  const transportListContainer = document.getElementById('transport-list-container');
  const safetyListContainer = document.getElementById('safety-list-container');

  const chatMessagesContainer = document.getElementById('chat-messages-container');
  const chatSuggestionsContainer = document.getElementById('chat-suggestions-container');
  const chatInputField = document.getElementById('chat-input-field');
  const chatInputForm = document.getElementById('chat-input-form');
  const clearChatBtn = document.getElementById('clear-chat-btn');
  const chatSendBtn = document.getElementById('chat-send-btn');
  const chatFab = document.getElementById('chat-fab');
  const chatPanel = document.getElementById('chat');
  const chatCloseBtn = document.getElementById('chat-close-btn');

  const selectedStyles = new Set();

  function getInitialTheme() {
    try {
      const saved = localStorage.getItem('theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // Ignore localStorage access errors
    }
    try {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  }

  function applyTheme(theme) {
    const resolved = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', resolved);
    body.classList.toggle('light-mode', resolved === 'light');
  }

  applyTheme(getInitialTheme());

  // Initialize language from localStorage
  if (languageSelect) {
    languageSelect.value = appState.language;
    languageSelect.addEventListener('change', () => {
      appState.language = normalizeLanguage(languageSelect.value);
      localStorage.setItem('travelmind_lang', appState.language);
      applyTranslations(appState.language);
      updateNetworkStatus();
      renderSavedTrips();
    });
  }
  applyTranslations(appState.language);
  initIntro();

  function updateNetworkStatus() {
    const isOnline = navigator.onLine;
    if (networkStatusBadge && networkStatusText) {
      networkStatusBadge.classList.toggle('online', isOnline);
      networkStatusBadge.classList.toggle('offline', !isOnline);
      networkStatusText.textContent = t(appState.language, isOnline ? 'status.online' : 'status.offline');
    }
    if (cachedNoticeBanner) {
      cachedNoticeBanner.style.display = (appState.isViewingCached || !isOnline) && appState.travelPlan ? 'flex' : 'none';
    }
  }

  window.addEventListener('online', () => {
    updateNetworkStatus();
    showToast(t(appState.language, 'status.online'));
  });

  window.addEventListener('offline', () => {
    updateNetworkStatus();
    showToast(t(appState.language, 'msg.offlineLiveBlocked'));
  });

  updateNetworkStatus();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('[sw] Service Worker registration failed:', err);
    });
  }

  function showToast(message) {
    let toastContainer = document.getElementById('toast-container');
    if (!toastContainer) {
      toastContainer = document.createElement('div');
      toastContainer.id = 'toast-container';
      toastContainer.style.position = 'fixed';
      toastContainer.style.right = '20px';
      toastContainer.style.bottom = '20px';
      toastContainer.style.display = 'flex';
      toastContainer.style.flexDirection = 'column';
      toastContainer.style.gap = '10px';
      toastContainer.style.zIndex = '9999';
      document.body.appendChild(toastContainer);
    }

    const toast = document.createElement('div');
    toast.textContent = message;
    toast.style.padding = '12px 16px';
    toast.style.borderRadius = '12px';
    toast.style.color = 'var(--text)';
    toast.style.background = 'var(--surface)';
    toast.style.border = '1px solid var(--border)';
    toast.style.boxShadow = 'var(--shadow)';
    toast.style.fontSize = '14px';
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    toast.style.transition = 'opacity 200ms ease, transform 200ms ease';
    toastContainer.appendChild(toast);

    requestAnimationFrame(() => {
      toast.style.opacity = '1';
      toast.style.transform = 'translateY(0)';
    });

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      setTimeout(() => toast.remove(), 240);
    }, 2200);
  }

  themeToggle.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try {
      localStorage.setItem('theme', next);
    } catch {
      // Ignore localStorage access errors
    }
  });



  function closeMobileMenu() {
    if (navLinks.classList.contains('active')) {
      navLinks.classList.remove('active');
      menuToggle.setAttribute('aria-expanded', 'false');
    }
  }

  menuToggle.addEventListener('click', () => {
    const isExpanded = menuToggle.getAttribute('aria-expanded') === 'true';
    menuToggle.setAttribute('aria-expanded', String(!isExpanded));
    navLinks.classList.toggle('active');
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && navLinks.classList.contains('active')) {
      closeMobileMenu();
      menuToggle.focus();
    }
  });

  document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', () => {
      document.querySelectorAll('.nav-link').forEach(nl => nl.classList.remove('active'));
      link.classList.add('active');
      closeMobileMenu();
    });
  });

  window.addEventListener('scroll', () => {
    navbar.classList.toggle('scrolled', window.scrollY > 50);
  });

  const todayStr = new Date().toISOString().split('T')[0];
  startDateInput.min = todayStr;
  endDateInput.min = todayStr;

  startDateInput.addEventListener('change', () => {
    endDateInput.min = startDateInput.value;
    if (endDateInput.value && endDateInput.value < startDateInput.value) {
      endDateInput.value = startDateInput.value;
    }
  });

  // --- HOME QUICK-START, POPULAR DESTINATIONS & WIKIMEDIA PHOTOS ---
  const homeQuickstartForm = document.getElementById('home-quickstart-form');
  const homeDestInput = document.getElementById('home-dest-input');
  const homeStartInput = document.getElementById('home-start-input');
  const homeEndInput = document.getElementById('home-end-input');
  const popularGrid = document.getElementById('popular-destinations-grid');

  if (homeStartInput && homeEndInput) {
    homeStartInput.min = todayStr;
    homeEndInput.min = todayStr;
    homeStartInput.addEventListener('change', () => {
      homeEndInput.min = homeStartInput.value || todayStr;
      if (homeEndInput.value && homeEndInput.value < homeStartInput.value) {
        homeEndInput.value = homeStartInput.value;
      }
    });
  }

  if (homeQuickstartForm) {
    homeQuickstartForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (homeDestInput?.value) {
        destinationInput.value = homeDestInput.value.trim();
      }
      if (homeStartInput?.value) {
        startDateInput.value = homeStartInput.value;
        endDateInput.min = homeStartInput.value;
      }
      if (homeEndInput?.value) {
        endDateInput.value = homeEndInput.value;
      }
      window.location.hash = '#/planner';
      setTimeout(() => budgetInput.focus(), 50);
    });
  }

  if (popularGrid) {
    popularGrid.addEventListener('click', (e) => {
      const card = e.target.closest('.popular-dest-card');
      if (!card) return;
      const dest = card.dataset.destination || '';
      if (dest) {
        destinationInput.value = dest;
      }
      window.location.hash = '#/planner';
      setTimeout(() => startDateInput.focus(), 50);
    });
  }

  async function fetchWikimediaPhotoUrl(searchQuery) {
    if (!searchQuery || !navigator.onLine) return null;
    try {
      const params = new URLSearchParams({
        action: 'query',
        generator: 'search',
        gsrnamespace: '6',
        gsrsearch: `${searchQuery} filetype:bitmap`,
        gsrlimit: '4',
        prop: 'imageinfo',
        iiprop: 'url|mime',
        iiurlwidth: '800',
        origin: '*',
        format: 'json'
      });
      const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`);
      if (!res.ok) return null;
      const data = await res.json().catch(() => null);
      const pages = Object.values(data?.query?.pages || {});
      for (const page of pages) {
        const title = (page.title || '').toLowerCase();
        if (title.includes('map') || title.includes('flag') || title.includes('logo')) continue;
        const info = page.imageinfo?.[0];
        if (!info) continue;
        if (info.mime && !['image/jpeg', 'image/png', 'image/webp'].includes(info.mime)) continue;
        if (info.thumburl || info.url) {
          return info.thumburl || info.url;
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  async function loadHomeDestinationPhotos() {
    if (!navigator.onLine) return;
    const targets = document.querySelectorAll('.collage-tile[data-wiki-query], .popular-dest-card[data-wiki-query]');
    await Promise.all(
      Array.from(targets).map(async (el) => {
        const query = el.dataset.wikiQuery;
        const container = el.classList.contains('collage-tile')
          ? el
          : el.querySelector('.popular-photo');
        if (!container || !query) return;

        const url = await fetchWikimediaPhotoUrl(query);
        if (!url) return;

        const img = document.createElement('img');
        img.src = url;
        img.alt = el.dataset.destination || query;
        img.loading = 'lazy';
        img.width = Number(container.dataset.imgWidth || el.dataset.imgWidth || 400);
        img.height = Number(container.dataset.imgHeight || el.dataset.imgHeight || 260);

        const fallback = container.querySelector('.photo-fallback');
        img.addEventListener('load', () => {
          if (fallback) fallback.style.display = 'none';
        });
        img.addEventListener('error', () => {
          img.remove();
          if (fallback) fallback.style.display = 'flex';
        });

        container.appendChild(img);
      })
    );
  }

  loadHomeDestinationPhotos();

  const homeRevealEls = document.querySelectorAll('.home-reveal');
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion || !('IntersectionObserver' in window)) {
    homeRevealEls.forEach((el) => el.classList.add('visible'));
  } else {
    const homeObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1 });
    homeRevealEls.forEach((el) => homeObserver.observe(el));
  }

  travelersPreset.addEventListener('change', () => {
    const presetVal = travelersPreset.value;
    if (presetVal === 'custom') {
      travelersCount.focus();
      return;
    }
    travelersCount.value = presetVal;
  });

  travelersCount.addEventListener('input', () => {
    const count = parseInt(travelersCount.value, 10);
    if ([1, 2, 4, 6].includes(count)) {
      travelersPreset.value = count.toString();
    } else {
      travelersPreset.value = 'custom';
    }
  });

  styleChipsContainer.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip-btn');
    if (!btn) return;

    const styleVal = btn.dataset.value;
    if (selectedStyles.has(styleVal)) {
      selectedStyles.delete(styleVal);
      btn.classList.remove('active');
    } else {
      selectedStyles.add(styleVal);
      btn.classList.add('active');
    }
  });

  function setPlannerLoadingState(isLoading, message) {
    generateBtn.disabled = isLoading;
    plannerForm.closest('.planner-card').style.display = isLoading ? 'none' : 'block';
    loaderOverlay.style.display = isLoading ? 'flex' : 'none';
    loaderMsg.textContent = message || (isLoading ? "Generating your trip..." : "Finding the best attractions...");
    if (isLoading) {
      loaderOverlay.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function showPlannerResults(options = {}) {
    console.log('[planner] showPlannerResults triggered.');
    const data = appState.travelPlan;
    const formData = appState.formData;
    appState.isViewingCached = Boolean(options.cached);

    if (!data || !formData) {
      console.error('[planner] showPlannerResults called with empty appState!', appState);
      return;
    }

    if (cachedNoticeBanner) {
      cachedNoticeBanner.style.display = (appState.isViewingCached || !navigator.onLine) ? 'flex' : 'none';
    }

    const styleStr = formData.travelStyles && formData.travelStyles.length > 0
      ? formData.travelStyles.join(', ')
      : "General";

    resultsBadge.textContent = data.badge || data.status || data.label || 'Itinerary Ready';

    const dest = data.destination || data.location || formData.destination;
    resultsTitle.textContent = data.title || data.trip_title || data.name || `Your Custom Trip to ${dest}`;

    const travelersCountVal = data.travelers || data.travelers_count || formData.travelers;
    const daysCountVal = data.days || data.duration || data.days_count || formData.days;
    resultsSubtitle.textContent = data.subtitle || data.trip_subtitle
      || `${daysCountVal} Days • ${travelersCountVal} Traveler${travelersCountVal > 1 ? 's' : ''} • Styles: ${styleStr}`;

    const overviewText = data.overview || data.description || data.summary || data.overview_text || data.trip_overview || '';
    if (resultsOverview) {
      if (overviewText) {
        resultsOverview.textContent = overviewText;
        resultsOverview.style.display = 'block';
      } else {
        resultsOverview.textContent = '';
        resultsOverview.style.display = 'none';
      }
    }

    console.log('[planner] Executing component-specific rendering with isolation...');

    const renderComponents = [
      { name: 'Itinerary', fn: renderItinerary },
      { name: 'Budget', fn: renderBudget },
      { name: 'Weather', fn: renderWeather },
      { name: 'Packing', fn: renderPacking },
      { name: 'TripMap', fn: renderTripMap },
      { name: 'Attractions', fn: renderAttractions },
      { name: 'Hotels', fn: renderHotels },
      { name: 'Restaurants', fn: renderRestaurants },
      { name: 'Foods', fn: renderFoods },
      { name: 'Transport', fn: renderTransport },
      { name: 'Safety', fn: renderSafety }
    ];

    renderComponents.forEach(component => {
      try {
        console.log(`[planner] Rendering panel: ${component.name}`);
        component.fn();
      } catch (err) {
        console.error(`[planner] Failed rendering panel "${component.name}":`, err);
      }
    });

    resultsSection.classList.add('visible');
    resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

    if (typeof lucide !== 'undefined') {
      lucide.createIcons();
    }
    console.log('[planner] showPlannerResults execution completed.');
  }

  function renderItinerary() {
    try {
      itineraryContainer.innerHTML = '';
      const data = appState.travelPlan;
      const formData = appState.formData;
      if (!data || !formData) {
        itineraryContainer.innerHTML = `<p class="card-desc">Itinerary details will appear here after a trip is generated.</p>`;
        return;
      }

      const days = data.itinerary || data.itineraryDays || data.days_plan || data.days;

      if (Array.isArray(days) && days.length > 0) {
        days.forEach((dayData, index) => {
          if (!dayData) return;
          const dayEl = document.createElement('div');
          dayEl.className = 'itinerary-day';

          const dayNum = dayData.day || dayData.day_number || index + 1;
          const dayTitle = dayData.title || dayData.theme || dayData.heading || dayData.summary || 'Daily Exploration';

          // Extract morning activity details dynamically
          const morningTitle = dayData.morning_title || dayData.morningTitle || dayData.am_title || 'Morning Adventure';
          const morningDesc = (dayData.morning && typeof dayData.morning === 'object')
            ? (dayData.morning.desc || dayData.morning.description || dayData.morning.activity || '')
            : (dayData.morning || dayData.am || dayData.morning_activity || dayData.morningActivity || '');

          // Extract afternoon activity details dynamically
          const afternoonTitle = dayData.afternoon_title || dayData.afternoonTitle || dayData.pm_title || 'Midday Exploration';
          const afternoonDesc = (dayData.afternoon && typeof dayData.afternoon === 'object')
            ? (dayData.afternoon.desc || dayData.afternoon.description || dayData.afternoon.activity || '')
            : (dayData.afternoon || dayData.pm || dayData.afternoon_activity || dayData.afternoonActivity || '');

          // Extract evening activity details dynamically
          const eveningTitle = dayData.evening_title || dayData.eveningTitle || dayData.night_title || 'Evening & Dinner';
          const eveningDesc = (dayData.evening && typeof dayData.evening === 'object')
            ? (dayData.evening.desc || dayData.evening.description || dayData.evening.activity || '')
            : (dayData.evening || dayData.night || dayData.evening_activity || dayData.eveningActivity || '');

          dayEl.innerHTML = `
            <div class="day-header">
              <span class="badge badge-primary">Day ${dayNum}</span>
              <h3>${escapeHtml(dayTitle)}</h3>
            </div>
            <div class="day-timeline">
              <div class="timeline-item">
                <div class="timeline-marker"></div>
                <div class="timeline-time">Morning</div>
                <div class="timeline-title">${escapeHtml(morningTitle)}</div>
                <div class="timeline-desc">${escapeHtml(morningDesc)}</div>
              </div>
              <div class="timeline-item">
                <div class="timeline-marker"></div>
                <div class="timeline-time">Afternoon</div>
                <div class="timeline-title">${escapeHtml(afternoonTitle)}</div>
                <div class="timeline-desc">${escapeHtml(afternoonDesc)}</div>
              </div>
              <div class="timeline-item">
                <div class="timeline-marker"></div>
                <div class="timeline-time">Evening</div>
                <div class="timeline-title">${escapeHtml(eveningTitle)}</div>
                <div class="timeline-desc">${escapeHtml(eveningDesc)}</div>
              </div>
            </div>
          `;
          itineraryContainer.appendChild(dayEl);
        });
        return;
      }

      const planText = data.plan || data.message || data.output || data.itineraryText;
      const fallbackText = planText
        || `Your ${formData.days}-day trip to ${formData.destination} is ready.`;

      itineraryContainer.innerHTML = `
        <div class="itinerary-day">
          <div class="day-header">
            <span class="badge badge-primary">Plan</span>
            <h3>TravelMind Plan</h3>
          </div>
          <div class="day-timeline">
            <div class="timeline-item">
              <div class="timeline-marker"></div>
              <div class="timeline-desc" style="white-space: pre-wrap;">${escapeHtml(String(fallbackText))}</div>
            </div>
          </div>
        </div>
      `;
    } catch (err) {
      console.error('[renderItinerary] Critical error:', err);
      itineraryContainer.innerHTML = `<p class="card-desc" style="color: var(--danger);">Failed to render itinerary panel: ${escapeHtml(err.message)}</p>`;
    }
  }

  function renderBudget() {
    try {
      budgetListContainer.innerHTML = '';
      const data = appState.travelPlan;
      const formData = appState.formData;
      if (!data || !formData) {
        budgetListContainer.innerHTML = `<p class="card-desc">Budget breakdown will appear here after a trip is generated.</p>`;
        budgetTotalCost.textContent = '';
        return;
      }

      let breakdown = data.budgetBreakdown || data.expenses || data.cost_breakdown || data.cost || data.budget;
      const total = data.totalBudget || data.budgetTotal || data.total_cost || (data.budget && data.budget.total) || formData.budget;

      if (typeof breakdown === 'number' || typeof breakdown === 'string') {
        breakdown = null;
      }

      let displayTotal = '';
      if (typeof total === 'number') {
        displayTotal = `₹${total.toLocaleString('en-IN')}`;
      } else if (typeof total === 'string') {
        displayTotal = total.trim().startsWith('₹') ? total.trim() : `₹${total.trim()}`;
      } else {
        displayTotal = `₹0`;
      }
      budgetTotalCost.textContent = displayTotal;

      const parsedTotal = total ? (typeof total === 'number' ? total : parseInt(String(total).replace(/[^\d]/g, ''), 10)) : formData.budget;

      if (Array.isArray(breakdown) && breakdown.length > 0) {
        breakdown.forEach(item => {
          if (!item) return;
          const label = item.category || item.label || item.name || item.expense || 'Expense';
          const value = item.cost || item.amount || item.value || item.price || 0;
          const amount = typeof value === 'number' ? value : parseInt(String(value).replace(/[^\d]/g, ''), 10);
          const pct = parsedTotal ? Math.min(100, Math.round((amount / parsedTotal) * 100)) : 0;

          const divItem = document.createElement('div');
          divItem.className = 'budget-item';
          divItem.innerHTML = `
            <div class="budget-label-row">
                <span class="budget-cat">${escapeHtml(label)}</span>
                <span class="budget-val">₹${amount.toLocaleString('en-IN')} (${pct}%)</span>
            </div>
            <div class="progress-track">
                <div class="progress-bar" data-value="${pct}%"></div>
            </div>
          `;
          budgetListContainer.appendChild(divItem);
        });
      } else if (breakdown && typeof breakdown === 'object' && Object.keys(breakdown).length > 0) {
        Object.entries(breakdown).forEach(([label, value]) => {
          if (label.toLowerCase() === 'total') return;

          const amount = typeof value === 'number' ? value : parseInt(String(value).replace(/[^\d]/g, ''), 10);
          const pct = parsedTotal ? Math.min(100, Math.round((amount / parsedTotal) * 100)) : 0;

          const divItem = document.createElement('div');
          divItem.className = 'budget-item';
          divItem.innerHTML = `
            <div class="budget-label-row">
                <span class="budget-cat">${escapeHtml(label)}</span>
                <span class="budget-val">₹${amount.toLocaleString('en-IN')} (${pct}%)</span>
            </div>
            <div class="progress-track">
                <div class="progress-bar" data-value="${pct}%"></div>
            </div>
          `;
          budgetListContainer.appendChild(divItem);
        });
      } else {
        budgetListContainer.innerHTML = `<p class="card-desc">Detailed expenses breakdown is not available.</p>`;
      }

      setTimeout(() => {
        document.querySelectorAll('.progress-bar').forEach(bar => {
          bar.style.width = bar.getAttribute('data-value');
        });
      }, 300);
    } catch (err) {
      console.error('[renderBudget] Critical error:', err);
      budgetListContainer.innerHTML = `<p class="card-desc" style="color: var(--danger);">Failed to render budget panel: ${escapeHtml(err.message)}</p>`;
    }
  }

  function renderWeather() {
    try {
      weatherListContainer.innerHTML = '';
      const data = appState.travelPlan;
      if (!data) {
        weatherListContainer.innerHTML = `<p class="card-desc">Weather details will appear here after a trip is generated.</p>`;
        return;
      }
      const weather = data.weather || data.weatherForecast || data.forecast || data.weather_forecast || data.weather_details;
      const weatherMeta = data.weatherMeta || null;

      if (!Array.isArray(weather) || weather.length === 0) {
        const unavailableMsg = weatherMeta?.message || 'Real-time weather forecast is not available for the selected dates.';
        weatherListContainer.innerHTML = `<p class="card-desc">${escapeHtml(unavailableMsg)}</p>`;
        return;
      }

      weather.forEach(w => {
        if (!w) return;
        const card = document.createElement('div');
        card.className = 'weather-day-card';
        const dayName = w.day || w.date || w.name || w.day_name || 'Day';
        const temp = w.temp || w.temperature || w.avg_temp || w.temp_range || '';
        const condition = w.cond || w.condition || w.weather || w.sky || '';
        const icon = w.icon || w.weather_icon || 'cloud-sun';

        card.innerHTML = `
          <div class="weather-name">${escapeHtml(dayName)}</div>
          <div class="weather-icon"><i data-lucide="${escapeHtml(icon)}"></i></div>
          <div class="weather-temp">${escapeHtml(temp)}</div>
          <div class="weather-desc">${escapeHtml(condition)}</div>
        `;
        weatherListContainer.appendChild(card);
      });

      if (weatherMeta?.message) {
        const note = document.createElement('p');
        note.className = 'card-desc';
        note.style.gridColumn = '1 / -1';
        note.style.marginTop = '8px';
        note.textContent = appState.isViewingCached || !navigator.onLine
          ? `${weatherMeta.message} (Cached snapshot — live weather requires internet.)`
          : weatherMeta.message;
        weatherListContainer.appendChild(note);
      }
    } catch (err) {
      console.error('[renderWeather] Critical error:', err);
      weatherListContainer.innerHTML = `<p class="card-desc" style="color: var(--danger);">Failed to render weather panel: ${escapeHtml(err.message)}</p>`;
    }
  }

  function renderPacking() {
    try {
      packingListContainer.innerHTML = '';
      const data = appState.travelPlan;
      if (!data) {
        packingListContainer.innerHTML = `<p class="card-desc">Packing checklist will appear here after a trip is generated.</p>`;
        return;
      }
      const packing = data.packing || data.packingList || data.checklist || data.packing_list || data.packing_checklist || data.items_to_pack;
      if (!Array.isArray(packing) || packing.length === 0) {
        packingListContainer.innerHTML = `<p class="card-desc">Packing checklist is empty.</p>`;
        return;
      }
      packing.forEach((item, idx) => {
        if (!item) return;
        const label = document.createElement('label');
        label.className = 'packing-item';
        const name = typeof item === 'string' ? item : (item.name || item.item || item.title || '');
        label.innerHTML = `
          <input type="checkbox" id="pack-chk-${idx}">
          <span>${escapeHtml(name)}</span>
        `;
        packingListContainer.appendChild(label);
      });
    } catch (err) {
      console.error('[renderPacking] Critical error:', err);
      packingListContainer.innerHTML = `<p class="card-desc" style="color: var(--danger);">Failed to render packing panel: ${escapeHtml(err.message)}</p>`;
    }
  }

  function buildDirectionsUrl(item, destination) {
    if (typeof item?.lat === 'number' && typeof item?.lng === 'number') {
      return `https://www.google.com/maps/dir/?api=1&destination=${item.lat},${item.lng}`;
    }
    const query = [item?.name, destination].filter(Boolean).join(', ');
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  }

  function renderTripMap() {
    if (!tripMapContainer) return;

    if (tripMapInstance) {
      tripMapInstance.remove();
      tripMapInstance = null;
    }

    if (tripMapStatus) {
      tripMapStatus.style.display = 'none';
      tripMapStatus.textContent = '';
    }

    const data = appState.travelPlan;
    const destination = data?.destination || appState.formData?.destination || '';

    if (typeof L === 'undefined') {
      tripMapContainer.style.display = 'none';
      if (tripMapStatus) {
        tripMapStatus.textContent = 'Interactive map library could not be loaded (offline or blocked).';
        tripMapStatus.style.display = 'block';
      }
      return;
    }

    const attractions = Array.isArray(data?.attractions) ? data.attractions : [];
    const hotels = Array.isArray(data?.hotels) ? data.hotels : [];

    const markerPoints = [];
    attractions.forEach((attr) => {
      if (typeof attr?.lat === 'number' && typeof attr?.lng === 'number') {
        markerPoints.push({ type: 'attraction', item: attr });
      }
    });
    hotels.forEach((hotel) => {
      if (typeof hotel?.lat === 'number' && typeof hotel?.lng === 'number') {
        markerPoints.push({ type: 'hotel', item: hotel });
      }
    });

    const fallbackCenter =
      typeof data?.coordinates?.lat === 'number' && typeof data?.coordinates?.lng === 'number'
        ? [data.coordinates.lat, data.coordinates.lng]
        : null;

    if (markerPoints.length === 0 && !fallbackCenter) {
      tripMapContainer.style.display = 'none';
      if (tripMapStatus) {
        tripMapStatus.textContent = 'Map coordinates are unavailable for this destination.';
        tripMapStatus.style.display = 'block';
      }
      return;
    }

    tripMapContainer.style.display = 'block';
    const initialCenter = markerPoints.length > 0
      ? [markerPoints[0].item.lat, markerPoints[0].item.lng]
      : fallbackCenter;

    tripMapInstance = L.map(tripMapContainer).setView(initialCenter, 12);

    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: 'Tiles &copy; Esri &mdash; Source: Esri, DeLorme, NAVTEQ, USGS, and the GIS user community'
    }).addTo(tripMapInstance);

    const bounds = [];

    markerPoints.forEach(({ type, item }) => {
      const isHotel = type === 'hotel';
      const color = isHotel ? '#10b981' : '#8b5cf6';
      const label = isHotel ? t(appState.language, 'results.mapHotels') : t(appState.language, 'results.mapAttractions');
      const dirUrl = buildDirectionsUrl(item, destination);
      const extraInfo = isHotel && item.price
        ? `<div><strong>${escapeHtml(item.price)}</strong></div>`
        : item.rating
          ? `<div>★ ${escapeHtml(String(item.rating))}</div>`
          : '';

      const popupHtml = `
        <div style="min-width:180px;">
          <div style="font-size:0.72rem;font-weight:700;color:${color};margin-bottom:2px;">${escapeHtml(label)}</div>
          <div style="font-weight:700;margin-bottom:4px;">${escapeHtml(item.name || '')}</div>
          ${extraInfo}
          ${item.address ? `<div style="font-size:0.78rem;color:var(--text-muted);margin-top:2px;">${escapeHtml(item.address)}</div>` : ''}
          <div style="margin-top:6px;">
            <a href="${escapeHtml(dirUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t(appState.language, 'results.directions'))} ↗</a>
          </div>
        </div>
      `;

      L.circleMarker([item.lat, item.lng], {
        radius: 8,
        color: '#ffffff',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.92
      })
        .bindPopup(popupHtml)
        .addTo(tripMapInstance);

      bounds.push([item.lat, item.lng]);
    });

    if (bounds.length > 1) {
      tripMapInstance.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    } else if (bounds.length === 1) {
      tripMapInstance.setView(bounds[0], 14);
    } else if (fallbackCenter) {
      L.marker(fallbackCenter)
        .bindPopup(`<strong>${escapeHtml(destination)}</strong>`)
        .addTo(tripMapInstance);
      if (tripMapStatus) {
        tripMapStatus.textContent = 'Showing destination center; exact place markers could not be geocoded.';
        tripMapStatus.style.display = 'block';
      }
    }

    setTimeout(() => {
      if (tripMapInstance) {
        tripMapInstance.invalidateSize();
      }
    }, 250);
  }

  function renderAttractions() {
    try {
      attractionsGrid.innerHTML = '';
      const data = appState.travelPlan;
      if (!data) {
        attractionsGrid.innerHTML = `<p class="card-desc">Attraction recommendations will appear here after a trip is generated.</p>`;
        return;
      }
      const attractions = data.attractions || data.recommendedAttractions || data.places_to_visit || data.sightseeing || data.points_of_interest;
      if (!Array.isArray(attractions) || attractions.length === 0) {
        attractionsGrid.innerHTML = `<p class="card-desc">No attractions found for this destination.</p>`;
        return;
      }
      attractions.forEach(attr => {
        if (!attr) return;
        const card = document.createElement('div');
        card.className = 'glass-panel attraction-card';

        const imgUrl = attr.image || attr.image_url || attr.imageUrl || attr.photo || '';
        const imgHtml = imgUrl
          ? `<div class="card-img-wrapper"><img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(attr.name || 'Attraction')}"></div>`
          : '';

        const ratingVal = attr.rating || attr.stars || '';
        const reviewsVal = attr.reviews || attr.reviews_count || '';
        const ratingHtml = ratingVal
          ? `<div class="card-rating-row">
              <div class="card-rating">
                <i data-lucide="star" style="width: 14px; height: 14px; fill: #fbbf24; color: #fbbf24;"></i> 
                <span>${escapeHtml(String(ratingVal))}</span>
                ${reviewsVal ? `<span style="color: var(--text-muted); font-size: 0.8rem; font-weight: normal; margin-left: 4px;">(${escapeHtml(String(reviewsVal))})</span>` : ''}
              </div>
             </div>`
          : '';

        const dest = data.destination || appState.formData?.destination || '';
        const dirUrl = buildDirectionsUrl(attr, dest);

        card.innerHTML = `
          ${imgHtml}
          <div class="card-content">
            ${ratingHtml}
            <h4 class="card-title">${escapeHtml(attr.name || attr.title || attr.attraction_name || 'Attraction')}</h4>
            <p class="card-desc">${escapeHtml(attr.desc || attr.description || attr.info || '')}</p>
            <a href="${escapeHtml(dirUrl)}" target="_blank" rel="noopener noreferrer" class="card-directions-link">
              <i data-lucide="navigation" style="width:13px;height:13px;"></i>
              <span>${escapeHtml(t(appState.language, 'results.directions'))}</span>
            </a>
          </div>
        `;
        attractionsGrid.appendChild(card);
      });
    } catch (err) {
      console.error('[renderAttractions] Critical error:', err);
      attractionsGrid.innerHTML = `<p class="card-desc" style="color: var(--danger);">Failed to render attractions panel: ${escapeHtml(err.message)}</p>`;
    }
  }

  function renderHotels() {
    try {
      hotelsGrid.innerHTML = '';
      const data = appState.travelPlan;
      if (!data) {
        hotelsGrid.innerHTML = `<p class="card-desc">Hotel recommendations will appear here after a trip is generated.</p>`;
        return;
      }
      const hotels = data.hotels || data.recommendedStays || data.accommodations || data.stays;
      if (!Array.isArray(hotels) || hotels.length === 0) {
        hotelsGrid.innerHTML = `<p class="card-desc">No hotel recommendations found.</p>`;
        return;
      }
      hotels.forEach(hotel => {
        if (!hotel) return;
        const card = document.createElement('div');
        card.className = 'glass-panel hotel-card';

        const imgUrl = hotel.image || hotel.image_url || hotel.imageUrl || hotel.photo || '';
        const imgHtml = imgUrl
          ? `<div class="card-img-wrapper"><img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(hotel.name || 'Hotel')}"></div>`
          : '';

        const ratingVal = hotel.rating || hotel.stars || '';
        const reviewsVal = hotel.reviews || hotel.reviews_count || '';
        const ratingHtml = ratingVal
          ? `<div class="card-rating-row">
              <div class="card-rating">
                <i data-lucide="star" style="width: 14px; height: 14px; fill: #fbbf24; color: #fbbf24;"></i> 
                <span>${escapeHtml(String(ratingVal))}</span>
                ${reviewsVal ? `<span style="color: var(--text-muted); font-size: 0.8rem; font-weight: normal; margin-left: 4px;">(${escapeHtml(String(reviewsVal))})</span>` : ''}
              </div>
             </div>`
          : '';

        const priceVal = hotel.price || hotel.cost || hotel.price_per_night || '';
        const descVal = hotel.desc || hotel.description || hotel.info || '';
        const dest = data.destination || appState.formData?.destination || '';
        const dirUrl = buildDirectionsUrl(hotel, dest);
        const verifiedBadge = hotel.verifiedPlace
          ? `<span class="badge badge-primary" style="align-self:flex-start;margin-bottom:8px;"><i data-lucide="check" style="width:14px;height:14px;"></i> ${escapeHtml(t(appState.language, 'results.verifiedPlace'))}</span>`
          : '';

        card.innerHTML = `
          ${imgHtml}
          <div class="card-content">
            ${ratingHtml}
            ${verifiedBadge}
            <h4 class="card-title">${escapeHtml(hotel.name || hotel.hotel_name || hotel.title || 'Hotel')}</h4>
            ${hotel.address ? `<p class="card-desc" style="font-size:0.82rem;opacity:0.85;">${escapeHtml(hotel.address)}</p>` : ''}
            <p class="card-desc">${escapeHtml(descVal)}</p>
            ${priceVal ? `<div class="hotel-price">${escapeHtml(priceVal)} <span style="display:block;font-size:0.74rem;font-weight:400;color:var(--text-muted);">${escapeHtml(t(appState.language, 'results.estimatedPrice'))}</span></div>` : ''}
            <a href="${escapeHtml(dirUrl)}" target="_blank" rel="noopener noreferrer" class="card-directions-link">
              <i data-lucide="navigation" style="width:13px;height:13px;"></i>
              <span>${escapeHtml(t(appState.language, 'results.directions'))}</span>
            </a>
          </div>
        `;
        hotelsGrid.appendChild(card);
      });
    } catch (err) {
      console.error('[renderHotels] Critical error:', err);
      hotelsGrid.innerHTML = `<p class="card-desc" style="color: var(--danger);">Failed to render hotels panel: ${escapeHtml(err.message)}</p>`;
    }
  }

  function renderRestaurants() {
    if (!restaurantsGrid) return;
    try {
      restaurantsGrid.innerHTML = '';
      const data = appState.travelPlan;
      if (!data) {
        restaurantsGrid.innerHTML = `<p class="card-desc">Restaurant recommendations will appear here after a trip is generated.</p>`;
        return;
      }

      const restaurants = data.restaurants;
      if (!Array.isArray(restaurants) || restaurants.length === 0) {
        const msg = data.restaurantsMeta?.message || 'No live restaurant recommendations found for this destination.';
        restaurantsGrid.innerHTML = `<p class="card-desc">${escapeHtml(msg)}</p>`;
        return;
      }

      const dest = data.destination || appState.formData?.destination || '';

      restaurants.forEach((rest) => {
        if (!rest) return;
        const card = document.createElement('div');
        card.className = 'glass-panel hotel-card';

        const ratingHtml = rest.rating
          ? `<div class="card-rating-row">
              <div class="card-rating">
                <i data-lucide="star" style="width: 14px; height: 14px; fill: #fbbf24; color: #fbbf24;"></i>
                <span>${escapeHtml(String(rest.rating))}</span>
                ${rest.reviews ? `<span style="color: var(--text-muted); font-size: 0.8rem; font-weight: normal; margin-left: 4px;">(${escapeHtml(String(rest.reviews))})</span>` : ''}
              </div>
             </div>`
          : '';

        const vegBadge = rest.vegetarianFriendly
          ? `<span class="badge badge-primary" style="align-self:flex-start;margin-bottom:8px;"><i data-lucide="leaf" style="width:14px;height:14px;"></i> ${escapeHtml(t(appState.language, 'results.vegFriendly'))}</span>`
          : '';

        const dirUrl = buildDirectionsUrl(rest, dest);

        card.innerHTML = `
          <div class="card-content">
            ${ratingHtml}
            ${vegBadge}
            <h4 class="card-title">${escapeHtml(rest.name || 'Restaurant')}</h4>
            ${rest.address ? `<p class="card-desc">${escapeHtml(rest.address)}</p>` : ''}
            <a href="${escapeHtml(dirUrl)}" target="_blank" rel="noopener noreferrer" class="card-directions-link">
              <i data-lucide="navigation" style="width:13px;height:13px;"></i>
              <span>${escapeHtml(t(appState.language, 'results.directions'))}</span>
            </a>
          </div>
        `;
        restaurantsGrid.appendChild(card);
      });
    } catch (err) {
      console.error('[renderRestaurants] Critical error:', err);
      restaurantsGrid.innerHTML = `<p class="card-desc" style="color: var(--danger);">Failed to render restaurants panel: ${escapeHtml(err.message)}</p>`;
    }
  }

  function renderFoods() {
    try {
      foodsGridContainer.innerHTML = '';
      const data = appState.travelPlan;
      if (!data) {
        foodsGridContainer.innerHTML = `<p class="card-desc">Food recommendations will appear here after a trip is generated.</p>`;
        return;
      }
      const foods = data.foods || data.localCuisine || data.food_recommendations || data.dishes || data.local_foods;
      if (!Array.isArray(foods) || foods.length === 0) {
        foodsGridContainer.innerHTML = `<p class="card-desc">No local foods recommendations found.</p>`;
        return;
      }
      foods.forEach(food => {
        if (!food) return;
        const card = document.createElement('div');
        card.className = 'glass-panel food-item-card';

        const emojiVal = food.emoji || food.icon || '🍽️';

        card.innerHTML = `
          <span class="food-emoji">${escapeHtml(emojiVal)}</span>
          <h4 class="food-title">${escapeHtml(food.name || food.dish_name || food.title || 'Local Dish')}</h4>
          <p class="food-desc">${escapeHtml(food.desc || food.description || food.info || '')}</p>
        `;
        foodsGridContainer.appendChild(card);
      });
    } catch (err) {
      console.error('[renderFoods] Critical error:', err);
      foodsGridContainer.innerHTML = `<p class="card-desc" style="color: var(--danger);">Failed to render local foods panel: ${escapeHtml(err.message)}</p>`;
    }
  }

  function renderTransport() {
    try {
      transportListContainer.innerHTML = '';
      const data = appState.travelPlan;
      if (!data) {
        transportListContainer.innerHTML = `<p class="card-desc">Transport guide will appear here after a trip is generated.</p>`;
        return;
      }
      const transport = data.transport || data.transportation || data.travel_modes || data.transport_guide;
      if (!Array.isArray(transport) || transport.length === 0) {
        transportListContainer.innerHTML = `<p class="card-desc">No transport guide found.</p>`;
        return;
      }
      transport.forEach(t => {
        if (!t) return;
        const item = document.createElement('div');
        item.className = 'transport-item';
        const typeVal = t.type || t.name || t.mode || 'Transport';
        const noteVal = t.efficiency || t.note || t.details || t.description || 'Recommended';
        item.innerHTML = `
          <div class="transport-label"><span>${escapeHtml(typeVal)}</span></div>
          <span class="badge badge-primary">${escapeHtml(noteVal)}</span>
        `;
        transportListContainer.appendChild(item);
      });
    } catch (err) {
      console.error('[renderTransport] Critical error:', err);
      transportListContainer.innerHTML = `<p class="card-desc" style="color: var(--danger);">Failed to render transport panel: ${escapeHtml(err.message)}</p>`;
    }
  }

  function renderSafety() {
    try {
      safetyListContainer.innerHTML = '';
      const data = appState.travelPlan;
      if (!data) {
        safetyListContainer.innerHTML = `<p class="card-desc">Safety tips will appear here after a trip is generated.</p>`;
        return;
      }
      const safety = data.safety || data.safetyTips || data.safety_tips || data.tips || data.advice;
      if (!Array.isArray(safety) || safety.length === 0) {
        safetyListContainer.innerHTML = `<p class="card-desc">No safety tips found.</p>`;
        return;
      }
      safety.forEach(tip => {
        if (!tip) return;
        const item = document.createElement('div');
        item.className = 'safety-item';
        const iconVal = tip.icon || tip.emoji || '💡';
        const titleVal = tip.title || tip.name || tip.heading || 'Tip';
        const descVal = tip.desc || tip.description || tip.detail || '';
        item.innerHTML = `
          <span class="safety-icon">${escapeHtml(iconVal)}</span>
          <div class="safety-item-content">
            <h4 class="safety-item-title">${escapeHtml(titleVal)}</h4>
            <p class="safety-item-desc">${escapeHtml(descVal)}</p>
          </div>
        `;
        safetyListContainer.appendChild(item);
      });
    } catch (err) {
      console.error('[renderSafety] Critical error:', err);
      safetyListContainer.innerHTML = `<p class="card-desc" style="color: var(--danger);">Failed to render safety panel: ${escapeHtml(err.message)}</p>`;
    }
  }

  async function postJson(url, payload) {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const data = await response.json().catch(() => null);
    console.log(`[api] Response from ${url}. Status: ${response.status} ${response.statusText}`);

    if (!response.ok) {
      const errorMsg = data?.error || `Server returned status ${response.status}: ${response.statusText}`;
      throw new Error(errorMsg);
    }

    return data;
  }

  async function handleGenerateTrip() {
    console.log('[planner] Form submitted. Extracting input values...');
    const destVal = destinationInput.value.trim();
    const startVal = startDateInput.value;
    const endVal = endDateInput.value;
    const budgetVal = parseInt(budgetInput.value, 10);
    const travelersVal = parseInt(travelersCount.value, 10);
    const preferencesVal = preferencesInput.value.trim();

    if (!destVal || !startVal || !endVal || Number.isNaN(budgetVal) || Number.isNaN(travelersVal)) {
      console.warn('[planner] Validation failed: missing required inputs.');
      alert(t(appState.language, 'msg.fillRequired'));
      return;
    }

    if (new Date(endVal) < new Date(startVal)) {
      console.warn('[planner] Validation failed: end date is before start date.');
      alert(t(appState.language, 'msg.invalidDates'));
      return;
    }

    const date1 = new Date(startVal);
    const date2 = new Date(endVal);
    const diffDays = Math.ceil(Math.abs(date2 - date1) / (1000 * 60 * 60 * 24)) + 1;
    const travelStyles = Array.from(selectedStyles);
    const interests = [...travelStyles, preferencesVal].filter(Boolean).join(', ');

    const formData = {
      destination: destVal,
      startDate: startVal,
      endDate: endVal,
      budget: budgetVal,
      days: diffDays,
      travelers: travelersVal,
      travelStyles,
      interests: interests || 'general',
      preferences: preferencesVal,
      language: appState.language
    };

    if (!navigator.onLine) {
      showToast(t(appState.language, 'msg.offlineLiveBlocked'));
      return;
    }

    console.log('[planner] Sending request to backend...', { url: PLAN_API_URL, payload: formData });
    setPlannerLoadingState(true, t(appState.language, 'loader.generating'));

    try {
      const travelPlan = await postJson(PLAN_API_URL, formData);
      console.log('[planner] Travel plan received:', travelPlan);

      // Save to application state
      console.log('[planner] Storing results in application state (appState)...');
      appState.formData = formData;
      appState.travelPlan = travelPlan;

      setPlannerLoadingState(false);
      console.log('[planner] Triggering UI results rendering...');
      showPlannerResults({ cached: false });
      showToast(t(appState.language, 'msg.tripGenerated'));
    } catch (err) {
      setPlannerLoadingState(false);
      console.error('[planner] Trip generation failed:', err);
      showToast(`Network/API error: ${err.message}`);
    }
  }

  // --- OFFLINE SAVED TRIPS (IndexedDB) ---
  async function renderSavedTrips() {
    if (!savedTripsGrid) return;
    try {
      const trips = await getAllTrips();
      savedTripsGrid.innerHTML = '';

      if (trips.length === 0) {
        savedTripsGrid.innerHTML = `
          <div class="glass-panel saved-empty-state" style="grid-column: 1 / -1;">
            <p class="card-desc">${escapeHtml(t(appState.language, 'saved.empty'))}</p>
            <a href="#/planner" class="premium-btn-secondary">${escapeHtml(t(appState.language, 'hero.ctaStart'))}</a>
          </div>
        `;
        return;
      }

      trips.forEach((trip) => {
        const card = document.createElement('div');
        card.className = 'glass-panel saved-trip-card';

        if (appState.editingTripId === trip.id) {
          card.innerHTML = `
            <form class="saved-trip-edit-form" data-id="${escapeHtml(trip.id)}">
              <input type="text" class="edit-trip-title" value="${escapeHtml(trip.title || '')}" required>
              <textarea rows="3" class="edit-trip-notes" placeholder="${escapeHtml(t(appState.language, 'saved.notesPlaceholder'))}">${escapeHtml(trip.notes || '')}</textarea>
              <div class="saved-trip-actions">
                <button type="submit" class="saved-action-btn primary">${escapeHtml(t(appState.language, 'saved.saveChanges'))}</button>
                <button type="button" class="saved-action-btn cancel-edit-btn">${escapeHtml(t(appState.language, 'saved.cancel'))}</button>
              </div>
            </form>
          `;

          const form = card.querySelector('.saved-trip-edit-form');
          form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const newTitle = form.querySelector('.edit-trip-title').value.trim();
            const newNotes = form.querySelector('.edit-trip-notes').value.trim();
            if (!newTitle) return;
            await updateTrip(trip.id, { title: newTitle, notes: newNotes });
            appState.editingTripId = null;
            showToast(t(appState.language, 'msg.tripUpdated'));
            await renderSavedTrips();
          });

          card.querySelector('.cancel-edit-btn').addEventListener('click', () => {
            appState.editingTripId = null;
            renderSavedTrips();
          });
        } else {
          const savedDate = trip.savedAt ? new Date(trip.savedAt).toLocaleDateString() : '';
          card.innerHTML = `
            <div>
              <div class="saved-trip-badges">
                <span class="badge badge-primary">${escapeHtml(trip.destination)}</span>
                <span class="badge badge-primary">${escapeHtml(t(appState.language, 'saved.badge'))}</span>
              </div>
              <h4 class="card-title">${escapeHtml(trip.title)}</h4>
              <p class="saved-trip-meta">${escapeHtml(String(trip.days))} Days • ${escapeHtml(String(trip.travelers))} Traveler(s) • ₹${Number(trip.budget || 0).toLocaleString('en-IN')}</p>
              <p class="saved-trip-meta">${escapeHtml(trip.startDate || '')} → ${escapeHtml(trip.endDate || '')}${savedDate ? ` • Saved ${escapeHtml(savedDate)}` : ''}</p>
              ${trip.notes ? `<div class="saved-trip-notes">${escapeHtml(trip.notes)}</div>` : ''}
            </div>
            <div class="saved-trip-actions">
              <button type="button" class="saved-action-btn open-trip-btn"><i data-lucide="folder-open" style="width:14px;height:14px;"></i> ${escapeHtml(t(appState.language, 'saved.open'))}</button>
              <button type="button" class="saved-action-btn edit-trip-btn"><i data-lucide="pencil" style="width:14px;height:14px;"></i> ${escapeHtml(t(appState.language, 'saved.edit'))}</button>
              <button type="button" class="saved-action-btn danger delete-trip-btn"><i data-lucide="trash-2" style="width:14px;height:14px;"></i> ${escapeHtml(t(appState.language, 'saved.delete'))}</button>
            </div>
          `;

          card.querySelector('.open-trip-btn').addEventListener('click', () => {
            appState.formData = trip.formData;
            appState.travelPlan = trip.travelPlan;
            window.location.hash = '#/planner';
            showPlannerResults({ cached: true });
          });

          card.querySelector('.edit-trip-btn').addEventListener('click', () => {
            appState.editingTripId = trip.id;
            renderSavedTrips();
          });

          card.querySelector('.delete-trip-btn').addEventListener('click', async () => {
            await deleteTrip(trip.id);
            showToast(t(appState.language, 'msg.tripDeleted'));
            await renderSavedTrips();
          });
        }

        savedTripsGrid.appendChild(card);
      });

      if (typeof lucide !== 'undefined') {
        lucide.createIcons();
      }
    } catch (err) {
      console.error('[offlineDb] Failed to render saved trips:', err);
      savedTripsGrid.innerHTML = `<p class="card-desc" style="color: var(--danger);">${escapeHtml(err.message)}</p>`;
    }
  }

  if (saveItineraryBtn) {
    saveItineraryBtn.addEventListener('click', async () => {
      if (!appState.travelPlan || !appState.formData) return;
      try {
        await saveTrip({
          formData: appState.formData,
          travelPlan: appState.travelPlan
        });
        showToast(t(appState.language, 'msg.tripSaved'));
        await renderSavedTrips();
      } catch (err) {
        console.error('[offlineDb] Save failed:', err);
        showToast(`Save failed: ${err.message}`);
      }
    });
  }

  function setEmailStatus(message, type) {
    if (!emailStatus) return;
    if (!message) {
      emailStatus.textContent = '';
      emailStatus.style.display = 'none';
      emailStatus.classList.remove('success', 'error');
      return;
    }
    emailStatus.textContent = message;
    emailStatus.style.display = 'block';
    emailStatus.classList.toggle('success', type === 'success');
    emailStatus.classList.toggle('error', type === 'error');
  }

  if (emailItineraryForm) {
    emailItineraryForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!appState.travelPlan) return;

      const email = emailItineraryInput ? emailItineraryInput.value.trim() : '';
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        setEmailStatus(t(appState.language, 'email.invalid'), 'error');
        return;
      }

      if (!navigator.onLine) {
        setEmailStatus(t(appState.language, 'msg.offlineLiveBlocked'), 'error');
        showToast(t(appState.language, 'msg.offlineLiveBlocked'));
        return;
      }

      const btnLabel = sendEmailBtn ? sendEmailBtn.querySelector('span') : null;
      if (sendEmailBtn) sendEmailBtn.disabled = true;
      if (btnLabel) btnLabel.textContent = t(appState.language, 'email.sending');
      setEmailStatus('', '');

      try {
        const res = await postJson(SEND_EMAIL_API_URL, {
          email,
          travelPlan: appState.travelPlan,
          formData: appState.formData
        });
        const successMsg = res?.message || t(appState.language, 'email.sentSuccess');
        setEmailStatus(t(appState.language, 'email.sentSuccess'), 'success');
        showToast(successMsg);
      } catch (err) {
        console.error('[email] Failed to send itinerary:', err);
        setEmailStatus(err.message, 'error');
        showToast(`Email error: ${err.message}`);
      } finally {
        if (sendEmailBtn) sendEmailBtn.disabled = false;
        if (btnLabel) btnLabel.textContent = t(appState.language, 'email.sendBtn');
      }
    });
  }

  renderSavedTrips();

  // --- AI VISUAL DESTINATION DISCOVERY ---
  const selectedDiscoverPrefs = new Set();

  if (discoverChipsContainer) {
    discoverChipsContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('.chip-btn');
      if (!btn) return;
      const val = btn.dataset.value;
      if (selectedDiscoverPrefs.has(val)) {
        selectedDiscoverPrefs.delete(val);
        btn.classList.remove('active');
      } else {
        selectedDiscoverPrefs.add(val);
        btn.classList.add('active');
      }
    });
  }

  function renderDiscoverResults(destinations) {
    if (!discoverResultsGrid) return;
    discoverResultsGrid.innerHTML = '';

    if (!Array.isArray(destinations) || destinations.length === 0) {
      if (discoverStatus) {
        discoverStatus.textContent = 'No matching destinations found. Try adjusting your description.';
        discoverStatus.style.display = 'block';
      }
      return;
    }

    destinations.forEach((dest) => {
      const card = document.createElement('div');
      card.className = 'glass-panel discover-dest-card';

      const imgHtml = dest.imageUrl
        ? `<div class="card-img-wrapper">
             <img src="${escapeHtml(dest.imageUrl)}" alt="${escapeHtml(dest.name)}" loading="lazy">
           </div>`
        : `<div class="discover-img-fallback"><i data-lucide="image-off"></i><span>Photo unavailable</span></div>`;

      card.innerHTML = `
        ${imgHtml}
        <div class="card-content">
          <div class="discover-location">${escapeHtml(dest.location || '')}</div>
          <h4 class="card-title">${escapeHtml(dest.name)}</h4>
          <p class="card-desc">${escapeHtml(dest.description || '')}</p>
          ${dest.matchReason ? `<div class="discover-match"><strong>${escapeHtml(t(appState.language, 'discover.whyMatches'))}</strong> ${escapeHtml(dest.matchReason)}</div>` : ''}
          <button type="button" class="premium-btn-secondary discover-plan-btn">
            <i data-lucide="compass" style="width:16px;height:16px;"></i>
            <span>${escapeHtml(t(appState.language, 'discover.planBtn'))}</span>
          </button>
        </div>
      `;

      // Graceful image failure fallback
      const imgEl = card.querySelector('img');
      if (imgEl) {
        imgEl.addEventListener('error', () => {
          const wrapper = imgEl.closest('.card-img-wrapper');
          if (wrapper) {
            wrapper.outerHTML = `<div class="discover-img-fallback"><i data-lucide="image-off"></i><span>Photo unavailable</span></div>`;
            if (typeof lucide !== 'undefined') lucide.createIcons();
          }
        });
      }

      card.querySelector('.discover-plan-btn').addEventListener('click', () => {
        destinationInput.value = dest.plannerQuery || dest.name;
        window.location.hash = '#/planner';
        setTimeout(() => destinationInput.focus(), 50);
        showToast(`Selected ${dest.name}`);
      });

      discoverResultsGrid.appendChild(card);
    });

    if (typeof lucide !== 'undefined') {
      lucide.createIcons();
    }
  }

  if (discoverForm) {
    discoverForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const query = discoverInput ? discoverInput.value.trim() : '';
      const preferences = Array.from(selectedDiscoverPrefs);

      if (!query && preferences.length === 0) {
        showToast(t(appState.language, 'discover.empty'));
        return;
      }

      if (!navigator.onLine) {
        showToast(t(appState.language, 'msg.offlineLiveBlocked'));
        return;
      }

      if (discoverBtn) discoverBtn.disabled = true;
      if (discoverStatus) {
        discoverStatus.textContent = t(appState.language, 'discover.loading');
        discoverStatus.style.display = 'block';
      }
      if (discoverResultsGrid) discoverResultsGrid.innerHTML = '';

      try {
        const data = await postJson(DISCOVER_API_URL, {
          query,
          preferences,
          language: appState.language
        });
        if (discoverStatus) discoverStatus.style.display = 'none';
        renderDiscoverResults(data?.destinations || []);
      } catch (err) {
        console.error('[discover] Error:', err);
        if (discoverStatus) {
          discoverStatus.textContent = `Discovery error: ${err.message}`;
          discoverStatus.style.display = 'block';
        }
        showToast(`Discovery error: ${err.message}`);
      } finally {
        if (discoverBtn) discoverBtn.disabled = false;
      }
    });
  }

  plannerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    await handleGenerateTrip();
  });

  clearChatBtn.addEventListener('click', () => {
    appState.chatHistory = [];
    chatMessagesContainer.innerHTML = `
      <div class="chat-msg chat-msg-bot">
        <div class="chat-avatar"><i data-lucide="bot"></i></div>
        <div class="chat-msg-bubble">
          ${escapeHtml(t(appState.language, 'chat.cleared'))}
        </div>
      </div>
    `;
    if (typeof lucide !== 'undefined') {
      lucide.createIcons();
    }
  });

  async function sendChatMessage(rawText) {
    const text = rawText.trim();
    if (!text) return;

    if (!navigator.onLine) {
      showToast(t(appState.language, 'msg.offlineLiveBlocked'));
      return;
    }

    const userMsg = document.createElement('div');
    userMsg.className = 'chat-msg chat-msg-user';
    userMsg.innerHTML = `
      <div class="chat-avatar"><i data-lucide="user"></i></div>
      <div class="chat-msg-bubble">${escapeHtml(text)}</div>
    `;
    chatMessagesContainer.appendChild(userMsg);

    const botMsg = document.createElement('div');
    botMsg.className = 'chat-msg chat-msg-bot';
    botMsg.innerHTML = `
      <div class="chat-avatar"><i data-lucide="bot"></i></div>
      <div class="chat-msg-bubble" style="white-space: pre-wrap;">${escapeHtml(t(appState.language, 'chat.thinking'))}</div>
    `;
    chatMessagesContainer.appendChild(botMsg);
    chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;

    if (typeof lucide !== 'undefined') {
      lucide.createIcons();
    }

    const botBubble = botMsg.querySelector('.chat-msg-bubble');
    chatSendBtn.disabled = true;
    chatInputField.disabled = true;

    try {
      const data = await postJson(CHAT_API_URL, {
        message: text,
        language: appState.language,
        history: appState.chatHistory,
        tripContext: {
          formData: appState.formData,
          travelPlan: appState.travelPlan
        }
      });

      const reply = data?.reply || 'Sorry, I could not generate a response.';
      botBubble.textContent = reply;

      appState.chatHistory.push({ role: 'user', content: text });
      appState.chatHistory.push({ role: 'assistant', content: reply });
    } catch (err) {
      console.error('[chat] Error:', err);
      botBubble.textContent = `Sorry, something went wrong: ${err.message}`;
      showToast(`Chat error: ${err.message}`);
    } finally {
      chatSendBtn.disabled = false;
      chatInputField.disabled = false;
      chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
      chatInputField.focus();
    }
  }

  chatSuggestionsContainer.addEventListener('click', (e) => {
    const chip = e.target.closest('.suggestion-chip');
    if (!chip) return;
    sendChatMessage(chip.textContent.trim() || chip.dataset.query || '');
  });

  chatInputForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = chatInputField.value.trim();
    if (!text) return;
    chatInputField.value = '';
    sendChatMessage(text);
  });

  // --- FLOATING CHAT WIDGET TOGGLE (WITH FOCUS TRAP & ESCAPE) ---
  function getFocusableInChat() {
    if (!chatPanel) return [];
    return Array.from(
      chatPanel.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => el.offsetParent !== null);
  }

  function handleChatKeydown(e) {
    if (!chatPanel?.classList.contains('open')) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      setChatOpen(false);
      if (chatFab) chatFab.focus();
      return;
    }

    if (e.key === 'Tab') {
      const focusable = getFocusableInChat();
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  function setChatOpen(isOpen) {
    if (!chatPanel || !chatFab) return;
    chatPanel.classList.toggle('open', isOpen);
    chatPanel.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
    chatFab.setAttribute('aria-expanded', isOpen ? 'true' : 'false');

    if (isOpen) {
      document.addEventListener('keydown', handleChatKeydown);
      if (chatInputField) {
        setTimeout(() => chatInputField.focus(), 50);
      }
    } else {
      document.removeEventListener('keydown', handleChatKeydown);
    }
  }

  if (chatFab) {
    chatFab.addEventListener('click', () => {
      const isOpen = chatPanel?.classList.contains('open');
      setChatOpen(!isOpen);
    });
  }

  if (chatCloseBtn) {
    chatCloseBtn.addEventListener('click', () => {
      setChatOpen(false);
      if (chatFab) chatFab.focus();
    });
  }

  if (heroCtaBtn) {
    heroCtaBtn.addEventListener('click', (e) => {
      e.preventDefault();
      window.location.hash = '#/planner';
    });
  }

  const backToTopBtn = document.getElementById('back-to-top-btn');
  window.addEventListener('scroll', () => {
    if (window.scrollY > 300) {
      backToTopBtn.classList.add('visible');
    } else {
      backToTopBtn.classList.remove('visible');
    }
  });

  backToTopBtn.addEventListener('click', () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  });

  // --- HASH ROUTER (#/, #/planner, #/saved, #/discover) ---
  const VALID_ROUTES = ['/', '/planner', '/saved', '/discover'];
  const routeViews = document.querySelectorAll('.route-view');
  const routeNavLinks = document.querySelectorAll('.nav-link[data-route]');

  function parseHashRoute() {
    const raw = window.location.hash.replace(/^#/, '') || '/';
    const normalized = raw.startsWith('/') ? raw : `/${raw}`;
    return VALID_ROUTES.includes(normalized) ? normalized : '/';
  }

  function renderRoute() {
    const route = parseHashRoute();

    // Ensure unknown hashes fall back cleanly to #/
    if (window.location.hash && window.location.hash !== `#${route}`) {
      history.replaceState(null, '', `#${route}`);
    }

    routeViews.forEach((view) => {
      view.classList.toggle('active', view.dataset.route === route);
    });

    routeNavLinks.forEach((link) => {
      link.classList.toggle('active', link.dataset.route === route);
    });

    window.scrollTo(0, 0);

    if (route === '/saved') {
      renderSavedTrips();
    }

    if (route === '/planner' && tripMapInstance) {
      setTimeout(() => tripMapInstance.invalidateSize(), 150);
    }
  }

  window.addEventListener('hashchange', renderRoute);
  renderRoute();
});
