const STORAGE_KEY = "kam_daily_settings_v1";
const LAST_NOTIFY_KEY = "kam_daily_last_notification_date_v1";
const API_URL = "/api/briefing";

let deferredInstallPrompt = null;

const $ = (id) => document.getElementById(id);

function loadSettings() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return structuredClone(KAM_CONFIG.defaultSettings);
  try {
    return { ...structuredClone(KAM_CONFIG.defaultSettings), ...JSON.parse(saved) };
  } catch {
    return structuredClone(KAM_CONFIG.defaultSettings);
  }
}

function saveSettings(settings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

function renderInterestList(settings) {
  const wrap = $("interestList");
  wrap.innerHTML = "";
  Object.entries(KAM_CONFIG.categories).forEach(([id, cat]) => {
    const label = document.createElement("label");
    label.className = "chip";
    label.innerHTML = `
      <input type="checkbox" value="${id}" ${settings.interests.includes(id) ? "checked" : ""} />
      <span>${cat.label}</span>
    `;
    wrap.appendChild(label);
  });
}

function hydrateSettings() {
  const settings = loadSettings();
  $("deliveryTime").value = settings.deliveryTime;
  $("timezone").value = settings.timezone;
  $("notifications").checked = Boolean(settings.notifications);
  renderInterestList(settings);
}

function readSettingsFromUI() {
  const interests = [...document.querySelectorAll("#interestList input:checked")].map((i) => i.value);
  return {
    deliveryTime: $("deliveryTime").value || "11:00",
    timezone: $("timezone").value.trim() || Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Seoul",
    notifications: $("notifications").checked,
    interests: interests.length ? interests : KAM_CONFIG.defaultSettings.interests
  };
}

function setStatus(message) {
  $("settingsStatus").textContent = message;
  window.setTimeout(() => { $("settingsStatus").textContent = ""; }, 2600);
}

function normalizeScore(n) {
  if (typeof n !== "number" || Number.isNaN(n)) return "-";
  return n.toFixed(1);
}

function aiMacro(article) {
  return `Explain this topic in 5 bullet points.\n\nFocus on:\n1. Why it matters\n2. Technical background\n3. Business or economic impact\n4. Risks or limitations\n5. What I should search next\n\nTopic: ${article.title}\nArticle link: ${article.link}`;
}

async function copyMacro(article) {
  await navigator.clipboard.writeText(aiMacro(article));
  setStatus("AI macro copied to clipboard.");
}

function googleSearchUrl(article) {
  const q = encodeURIComponent(`${article.title} ${article.source || ""}`);
  return `https://www.google.com/search?q=${q}`;
}

function renderCurrency(currency) {
  const box = $("currencyBox");
  if (!currency || !currency.rate) {
    box.classList.add("hidden");
    return;
  }
  box.classList.remove("hidden");
  box.innerHTML = `
    <span class="category">USD/KRW</span><br />
    <strong>1 USD ≈ ${Number(currency.rate).toLocaleString(undefined, { maximumFractionDigits: 2 })} KRW</strong>
    <p>Source: ${currency.source || "free FX API"}${currency.date ? ` · ${currency.date}` : ""}</p>
  `;
}

function renderArticles(articles) {
  const list = $("briefingList");
  if (!articles.length) {
    list.className = "briefing-list empty-state";
    list.innerHTML = "No articles found. Try adding more interests or editing RSS feeds in the API function.";
    return;
  }

  list.className = "briefing-list";
  list.innerHTML = "";

  articles.forEach((article, index) => {
    const card = document.createElement("article");
    card.className = "article";
    const categoryLabel = KAM_CONFIG.categories[article.category]?.label || article.category || "Topic";
    card.innerHTML = `
      <div class="article-top">
        <div>
          <span class="category">${categoryLabel}</span>
          <h3><a href="${article.link}" target="_blank" rel="noopener noreferrer">${article.title}</a></h3>
          <div class="meta">Source: ${article.source || "Unknown"} · ${article.published || "recent"}</div>
        </div>
        <div class="score" title="KAM Trust Score">T ${normalizeScore(article.kamTrustScore)}</div>
      </div>
      <div class="meta">Topic keywords: ${(article.matchedKeywords || []).slice(0, 5).join(", ") || "category match"}</div>
      <div class="article-actions">
        <a class="primary-link" href="${article.link}" target="_blank" rel="noopener noreferrer">Full article</a>
        <button data-copy="${index}">Copy AI macro</button>
        <a href="${googleSearchUrl(article)}" target="_blank" rel="noopener noreferrer">Search topic</a>
      </div>
    `;
    list.appendChild(card);
  });

  list.querySelectorAll("button[data-copy]").forEach((btn) => {
    btn.addEventListener("click", () => copyMacro(articles[Number(btn.dataset.copy)]));
  });
}

function demoArticles(settings) {
  const categories = settings.interests.slice(0, 5);
  return categories.map((category, idx) => ({
    category,
    title: `${KAM_CONFIG.categories[category]?.label || "Topic"}: example article topic`,
    source: idx === 0 ? "IEEE Spectrum" : idx === 1 ? "Nature" : "BBC",
    link: "https://example.com",
    published: "demo mode",
    matchedKeywords: KAM_CONFIG.categories[category]?.keywords?.slice(0, 3) || [],
    kamTrustScore: idx === 0 ? 9.8 : 8.1 - idx * 0.2
  }));
}

async function loadBriefing() {
  const settings = readSettingsFromUI();
  saveSettings(settings);
  $("briefingMeta").textContent = "Loading...";

  try {
    const params = new URLSearchParams({ interests: settings.interests.join(",") });
    const response = await fetch(`${API_URL}?${params.toString()}`);
    if (!response.ok) throw new Error(`API failed: ${response.status}`);
    const data = await response.json();
    renderCurrency(data.currency);
    renderArticles(data.articles || []);
    $("briefingMeta").textContent = `${(data.articles || []).length} items`;
  } catch (error) {
    console.warn("Briefing API unavailable. Using demo mode.", error);
    renderCurrency(null);
    renderArticles(demoArticles(settings));
    $("briefingMeta").textContent = "Demo mode";
    setStatus("API unavailable, showing demo mode. Deploy the Cloudflare function for live RSS.");
  }
}

async function requestNotificationPermission() {
  if (!("Notification" in window)) {
    setStatus("Notifications are not supported in this browser.");
    return false;
  }
  if (Notification.permission === "granted") return true;
  const permission = await Notification.requestPermission();
  return permission === "granted";
}

async function showLocalNotification(title, body) {
  const ok = await requestNotificationPermission();
  if (!ok) return;
  if (navigator.serviceWorker?.ready) {
    const reg = await navigator.serviceWorker.ready;
    reg.showNotification(title, { body, icon: "assets/icon-192.png", badge: "assets/icon-192.png" });
  } else {
    new Notification(title, { body });
  }
}

function startLocalReminderLoop() {
  setInterval(() => {
    const settings = loadSettings();
    if (!settings.notifications) return;

    const now = new Date();
    const timeString = new Intl.DateTimeFormat("en-GB", {
      timeZone: settings.timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(now);

    const dateString = new Intl.DateTimeFormat("en-CA", { timeZone: settings.timezone }).format(now);
    const last = localStorage.getItem(LAST_NOTIFY_KEY);

    if (timeString === settings.deliveryTime && last !== dateString) {
      localStorage.setItem(LAST_NOTIFY_KEY, dateString);
      showLocalNotification("KAM Daily Briefing", "Your article briefing time is here. Open the app to load today's topics.");
    }
  }, 30_000);
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(console.warn);
  }
}

function setupInstallPrompt() {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    $("installBtn").classList.remove("hidden");
  });

  $("installBtn").addEventListener("click", async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    $("installBtn").classList.add("hidden");
  });
}

function setupEvents() {
  $("saveBtn").addEventListener("click", async () => {
    const settings = readSettingsFromUI();
    saveSettings(settings);
    if (settings.notifications) await requestNotificationPermission();
    setStatus("Settings saved.");
  });

  $("loadBtn").addEventListener("click", loadBriefing);

  $("testNotificationBtn").addEventListener("click", () => {
    showLocalNotification("KAM Daily test", "Notifications are working on this device.");
  });
}

hydrateSettings();
setupEvents();
setupInstallPrompt();
registerServiceWorker();
startLocalReminderLoop();
