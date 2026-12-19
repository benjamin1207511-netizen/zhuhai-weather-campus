import {
  fetchMetData,
  OFFICIAL_WEATHER_APP_TEXT,
} from './api.js';
import {
  buildCampusBrief,
  campusTips,
  getGuide,
  lifeIcon,
  suspensionWarnings,
  warningTitle,
  weatherSvg,
} from './advice.js';

const APP_VERSION = '1.0.0';
const APP_ZIP_URL = 'https://benjamin1207511-netizen.github.io/zhuhai-weather-campus/downloads/zhuhai-weather-app.zip';
const APP_APK_URL = 'https://benjamin1207511-netizen.github.io/zhuhai-weather-campus/downloads/zhuhai-weather-campus.apk';
const RADAR_BASE_URL = 'https://weather.zhuhai.gov.cn';
const NOWCAST_URL = 'https://benjamin1207511-netizen.github.io/zhuhai-weather-campus/data/rain-nowcast.json';
const NOWCAST_FALLBACK_URL = './data/rain-nowcast.json';
const IS_ANDROID_APP = /ZhuhaiWeatherCampusApp\//.test(navigator.userAgent);
const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const CACHE_KEY = 'zhuhai-weather.cache.v1';
const PREFS_KEY = 'zhuhai-weather.prefs.v1';
const WARNING_IDS_KEY = 'zhuhai-weather.warning-ids.v1';
const REFRESH_MS = 60_000;
const NOWCAST_REFRESH_MS = 5 * 60_000;
const TAB_IDS = ['home', 'alerts', 'radar', 'campus', 'me'];
const TAB_TITLES = { alerts: '预警', radar: '雷达', campus: '校园', me: '我的' };

const state = {
  data: null,
  loading: true,
  refreshing: false,
  error: null,
  offline: false,
  activeTab: 'home',
  selectedDistrict: '香洲区',
  notifyEnabled: false,
  homePanel: 'local',
  installPrompt: null,
  swRegistration: null,
  isStandalone: false,
  lastSignature: '',
  cacheSavedAt: null,
  lastCheckedAt: null,
  openGuideIds: new Set(),
  nowcast: null,
  nowcastFetchedAt: 0,
  nowcastError: false,
  radarFrameIndex: null,
  radarPlaying: false,
  radarTimer: null,
};

let toastTimer = null;

const WARNING_SVG = `
<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M12 3 2.7 20h18.6z"></path>
  <path d="M12 9v5"></path>
  <circle cx="12" cy="17" r="0.8" fill="currentColor" stroke="none"></circle>
</svg>`;

const PIN_SVG = `
<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M12 21s6.2-5.4 6.2-11.2a6.2 6.2 0 1 0-12.4 0C5.8 15.6 12 21 12 21Z"></path>
  <circle cx="12" cy="9.8" r="2.2"></circle>
</svg>`;

const SHARE_SVG = `
<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <circle cx="18" cy="5" r="2.4"></circle>
  <circle cx="6" cy="12" r="2.4"></circle>
  <circle cx="18" cy="19" r="2.4"></circle>
  <path d="m8.1 10.9 7.8-4.6"></path>
  <path d="m8.1 13.1 7.8 4.6"></path>
</svg>`;

const DOWNLOAD_SVG = `
<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M12 3v11"></path>
  <path d="m7.5 10 4.5 4.5 4.5-4.5"></path>
  <path d="M4 20h16"></path>
</svg>`;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char]);
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode / full storage: the app still works in memory.
  }
}

function notifySupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

function notificationPermission() {
  return notifySupported() ? Notification.permission : 'unsupported';
}

function loadPrefs() {
  const prefs = readJson(PREFS_KEY, {});
  state.selectedDistrict = typeof prefs.district === 'string' ? prefs.district : '香洲区';
  state.homePanel = prefs.homePanel === 'district' ? 'district' : 'local';
  state.notifyEnabled = Boolean(prefs.notifyEnabled)
    && notifySupported()
    && Notification.permission === 'granted';
}

function savePrefs() {
  writeJson(PREFS_KEY, {
    district: state.selectedDistrict,
    notifyEnabled: state.notifyEnabled,
    homePanel: state.homePanel,
  });
}

function loadCache() {
  const cached = readJson(CACHE_KEY, null);
  if (!cached || !cached.data || !Array.isArray(cached.data.warnings)) return;
  state.data = cached.data;
  state.cacheSavedAt = cached.savedAt || null;
  state.loading = false;
  state.lastSignature = dataSignature(cached.data);
}

function readWarningBaseline() {
  const raw = readJson(WARNING_IDS_KEY, null);
  if (Array.isArray(raw)) {
    // Backward-compatible with an early build that stored a bare array.
    return { initialized: raw.length > 0, ids: new Set(raw) };
  }
  return {
    initialized: Boolean(raw?.initialized),
    ids: new Set(Array.isArray(raw?.ids) ? raw.ids : []),
  };
}

function saveWarningBaseline(warnings) {
  writeJson(WARNING_IDS_KEY, {
    initialized: true,
    ids: (warnings || []).map((warning) => warning.id),
  });
}

function dataSignature(data) {
  if (!data) return '';
  const { fetchedAt, officialVersion, ...rest } = data;
  return JSON.stringify(rest);
}

function getTabFromHash() {
  const tab = (window.location.hash || '#home').replace(/^#/, '');
  return TAB_IDS.includes(tab) ? tab : 'home';
}

function getSelectedDistrict(data) {
  const list = data?.districtForecast || [];
  if (list.some((item) => item.station === state.selectedDistrict)) {
    return state.selectedDistrict;
  }
  return list[0]?.station || '珠海市';
}

function radarFrames() {
  return Array.isArray(state.data?.radarFrames) ? state.data.radarFrames : [];
}

function currentRadarIndex() {
  const frames = radarFrames();
  if (!frames.length) return -1;
  if (
    state.radarFrameIndex == null
    || state.radarFrameIndex < 0
    || state.radarFrameIndex >= frames.length
  ) {
    state.radarFrameIndex = frames.length - 1;
  }
  return state.radarFrameIndex;
}

function radarImageSrc(frame) {
  return `${RADAR_BASE_URL}${frame.uri}`;
}

function applyRadarFrame() {
  const frames = radarFrames();
  const index = currentRadarIndex();
  const frame = frames[index];
  if (!frame) return;
  const image = document.getElementById('radarImage');
  if (image) image.src = radarImageSrc(frame);
  const time = document.getElementById('radarTime');
  if (time) time.textContent = formatDateTime(frame.dt);
  const range = document.getElementById('radarFrameRange');
  if (range) {
    range.value = String(index);
    range.setAttribute('aria-valuetext', formatDateTime(frame.dt));
  }
  const live = document.getElementById('radarLive');
  if (live) live.textContent = index === frames.length - 1 ? '最新' : `第 ${index + 1} / ${frames.length} 帧`;
}

function setRadarPlaying(playing) {
  state.radarPlaying = playing;
  if (state.radarTimer) {
    window.clearInterval(state.radarTimer);
    state.radarTimer = null;
  }
  if (!playing) return;
  state.radarTimer = window.setInterval(() => {
    const frames = radarFrames();
    if (frames.length < 2) return;
    state.radarFrameIndex = (currentRadarIndex() + 1) % frames.length;
    applyRadarFrame();
  }, 650);
}

async function loadNowcast(force = false) {
  if (!force && state.nowcast && Date.now() - state.nowcastFetchedAt < NOWCAST_REFRESH_MS) return;
  const candidates = IS_ANDROID_APP
    ? [NOWCAST_URL, NOWCAST_FALLBACK_URL]
    : [NOWCAST_FALLBACK_URL, NOWCAST_URL];
  let lastError = null;
  for (const url of candidates) {
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (!data || !data.districts || !Array.isArray(data.periods)) {
        throw new Error('短时外推数据格式不正确');
      }
      state.nowcast = data;
      state.nowcastFetchedAt = Date.now();
      state.nowcastError = false;
      if (state.activeTab === 'radar') renderAll({ preserveScroll: true });
      else renderView('radar');
      return;
    } catch (error) {
      lastError = error;
    }
  }
  state.nowcastError = true;
  state.nowcastFetchedAt = Date.now();
  if (state.activeTab === 'radar') renderAll({ preserveScroll: true });
  else renderView('radar');
  if (force) showToast(`短时外推读取失败：${lastError?.message || '请稍后再试'}`, 'error');
}

function chinaHour() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  return Number(parts.find((part) => part.type === 'hour')?.value ?? 0);
}

function greeting() {
  const hour = chinaHour();
  if (hour < 5) return '夜深了';
  if (hour < 11) return '早上好';
  if (hour < 14) return '中午好';
  if (hour < 18) return '下午好';
  if (hour < 23) return '晚上好';
  return '夜深了';
}

function dateHead() {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }).format(new Date());
}

function finiteOrNull(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function formatClock(ms) {
  const n = finiteOrNull(ms);
  if (n == null) return '—';
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(n));
}

function formatMonthDay(ms) {
  const n = finiteOrNull(ms);
  if (n == null) return '—';
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    month: 'numeric',
    day: 'numeric',
  }).format(new Date(n));
}

function formatDateTime(ms) {
  return `${formatMonthDay(ms)} ${formatClock(ms)}`;
}

function formatShortDate(ms) {
  const n = finiteOrNull(ms);
  if (n == null) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(n));
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;
  return month && day ? `${Number(month)}/${Number(day)}` : '';
}

function formatDayLabel(ms, index) {
  if (index === 0) return '今天';
  if (index === 1) return '明天';
  const n = finiteOrNull(ms);
  if (n == null) return '—';
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    weekday: 'short',
  }).format(new Date(n));
}

function fmtTemp(value) {
  const n = finiteOrNull(value);
  return n == null ? '--' : n.toFixed(1);
}

function fmtInt(value) {
  const n = finiteOrNull(value);
  return n == null ? '--' : String(Math.round(n));
}

function rainText(value) {
  const n = finiteOrNull(value);
  if (n == null || n >= 9999) return '--';
  return n === 0 ? '无降雨' : `${n} mm`;
}

function sourceLine(data) {
  const status = state.offline ? '离线缓存' : '珠海市气象局';
  const updated = data?.sourceUpdatedAt
    ? `${formatMonthDay(data.sourceUpdatedAt)} ${formatClock(data.sourceUpdatedAt)} 更新`
    : '等待官方更新';
  return `
    <div class="source-line ${state.offline ? 'is-offline' : ''}">
      <span class="live-dot" aria-hidden="true"></span>
      <span>${escapeHtml(status)}</span>
      <span class="source-sep">·</span>
      <span>${updated}</span>
    </div>`;
}

function offlineBanner() {
  if (!state.offline || !state.data) return '';
  const saved = state.cacheSavedAt ? `（保存于 ${formatDateTime(state.cacheSavedAt)}）` : '';
  return `
    <div class="offline-banner" role="status">
      <span class="offline-icon" aria-hidden="true">↻</span>
      <div>
        <strong>暂时连不上珠海市气象局</strong>
        <p>正在显示上次缓存的数据${saved}，恢复网络后会自动更新。</p>
      </div>
      <button class="small-btn" type="button" data-action="refresh">重试</button>
    </div>`;
}

function officialFooter() {
  return `
    <footer class="official-footer">
      <p>数据来源：珠海市气象局；短时降雨外推：香港天文台。预报、预警和防御指引以官方最新发布为准。</p>
      <p class="fine-print">本应用为非官方学生作品，与珠海市气象局没有隶属或授权关系。</p>
    </footer>`;
}

function sectionHead(title) {
  return `
    <div class="section-head">
      <h2>${escapeHtml(title)}</h2>
    </div>`;
}

function viewHead(kicker, title, subtitle = '') {
  return `
    <div class="view-head">
      <p class="eyebrow">${escapeHtml(kicker)}</p>
      <h1>${escapeHtml(title)}</h1>
      ${subtitle ? `<p class="view-sub">${escapeHtml(subtitle)}</p>` : ''}
    </div>`;
}

function toneClass(warning) {
  const known = {
    白色: 'white',
    蓝色: 'blue',
    黄色: 'yellow',
    橙色: 'orange',
    红色: 'red',
  };
  const key = warning?.meta?.key || known[warning?.level] || 'unknown';
  return `level-${key}`;
}

function safeStrip() {
  return `
    <button class="safe-strip" type="button" data-action="go" data-tab="alerts">
      <span class="safe-strip-icon" aria-hidden="true">✓</span>
      <span><strong>当前无生效气象预警</strong><small>仍会自动关注官方更新</small></span>
      <span class="safe-strip-arrow" aria-hidden="true">›</span>
    </button>`;
}

function alertStrip(warnings) {
  if (!warnings.length) return safeStrip();
  const top = warnings[0];
  const titles = warnings.slice(0, 2).map(warningTitle).join('、');
  const more = warnings.length > 2 ? ` 等 ${warnings.length} 条` : '';
  return `
    <button class="alert-strip ${toneClass(top)}" type="button" data-action="go" data-tab="alerts">
      <span class="alert-strip-icon" aria-hidden="true">${WARNING_SVG}</span>
      <span class="alert-strip-copy">
        <strong>${warnings.length} 条预警生效中</strong>
        <small>${escapeHtml(titles + more)}</small>
      </span>
      <span class="alert-strip-arrow" aria-hidden="true">›</span>
    </button>`;
}

function heroTone(data) {
  const text = data.today?.wxDesc || '';
  const warnings = data.warnings || [];
  const minTemp = finiteOrNull(data.today?.minTemp);
  const maxTemp = finiteOrNull(data.today?.maxTemp);
  if (warnings.some((w) => ['台风', '暴雨', '雷雨大风', '强季风', '雷电'].includes(w.signal))) {
    return 'storm';
  }
  if (/雨/.test(text)) return 'rain';
  if ((minTemp != null && minTemp <= 12) || /冷|寒/.test(text)) {
    return 'cold';
  }
  if ((maxTemp != null && maxTemp >= 32) || /热|高温/.test(text)) {
    return 'hot';
  }
  if (/晴/.test(text) && !/云/.test(text)) return 'clear';
  return 'cloud';
}

function renderHero(data) {
  const station = data.station;
  const today = data.today || {};
  const icon = weatherSvg(today.wxDesc);
  const tone = heroTone(data);
  const temp = station?.temp != null ? fmtTemp(station.temp) : '--';
  const stationTime = station?.dt ? `${formatMonthDay(station.dt)} ${formatClock(station.dt)}` : '—';
  const range = finiteOrNull(today.minTemp) != null && finiteOrNull(today.maxTemp) != null
    ? `最高 ${fmtInt(today.maxTemp)}° · 最低 ${fmtInt(today.minTemp)}°`
    : '今日预报更新中';

  return `
    <article class="hero hero--${tone}" aria-label="当前天气实况">
      <div class="hero-top">
        <span class="hero-pill">${escapeHtml(station?.name || '珠海站')}实况</span>
        <span class="hero-time">${stationTime}</span>
      </div>
      <div class="hero-main">
        <div class="hero-copy">
          <div class="hero-temp">${temp}<span class="hero-degree">°</span></div>
          <p class="hero-cond">${escapeHtml(today.wxDesc || '预报更新中')}</p>
          <p class="hero-range">${range}</p>
        </div>
        <div class="hero-art" aria-hidden="true">${icon}</div>
      </div>
    </article>`;
}

function visibilityText(value) {
  const n = finiteOrNull(value);
  if (n == null || n >= 9999) return '--';
  if (n >= 1000) {
    const km = n / 1000;
    return km >= 10 ? `${Math.round(km)} 公里` : `${km.toFixed(1)} 公里`;
  }
  return `${Math.round(n)} 米`;
}

function renderDetails(data) {
  const station = data?.station;
  if (!station) return '';
  const rh = finiteOrNull(station.rh);
  const hasRh = rh != null && rh >= 0 && rh <= 100;
  const ring = hasRh
    ? `
      <div class="humidity-ring" style="--value:${Math.round(rh)}" role="img" aria-label="相对湿度 ${Math.round(rh)}%">
        <div class="humidity-ring__inner"><strong>${Math.round(rh)}%</strong><small>相对湿度</small></div>
      </div>`
    : '';
  const wind = station.windLevel != null ? `${station.windDir || ''}风 ${station.windLevel}级` : '--';
  const updated = station.dt ? `${formatMonthDay(station.dt)} ${formatClock(station.dt)} 更新` : '';
  return `
    <article class="card details-card">
      <div class="details-head">
        <div>
          <h2>今日详情</h2>
          <p>${escapeHtml(station.name || '珠海站')} · ${updated}</p>
        </div>
        <span class="chip">实况</span>
      </div>
      <div class="details-body">
        ${ring}
        <div class="detail-list">
          <div><span>风</span><strong>${escapeHtml(wind)}</strong></div>
          <div><span>近1小时雨量</span><strong>${escapeHtml(rainText(station.rf1h))}</strong></div>
          <div><span>能见度</span><strong>${escapeHtml(visibilityText(station.vis))}</strong></div>
        </div>
      </div>
    </article>`;
}

function renderLocationRow(data) {
  const district = getSelectedDistrict(data);
  const label = district === '珠海市' ? '珠海' : `珠海 · ${district.replace(/区$/, '')}`;
  return `
    <div class="location-row">
      <div class="location-name"><span class="pin-mark">${PIN_SVG}</span><span>${escapeHtml(label)}</span></div>
      <span class="location-date">${escapeHtml(greeting())} · ${escapeHtml(dateHead())}</span>
    </div>`;
}

function renderCampusCard(data) {
  const district = getSelectedDistrict(data);
  const brief = buildCampusBrief(data, district);
  const tags = brief.tags.length
    ? brief.tags.map((tag) => `<span class="tag">${escapeHtml(tag.icon)} ${escapeHtml(tag.label)}</span>`).join('')
    : '';
  return `
    <article class="card campus-card">
      <div class="card-head">
        <div class="icon-badge">🎒</div>
        <div class="card-head-copy">
          <h2>校园简报</h2>
          <p>按今日官方预报 + 当前预警整理</p>
        </div>
        <span class="chip">高中模式</span>
      </div>
      ${tags ? `<div class="tag-row">${tags}</div>` : ''}
      <div class="brief-row">
        <span class="brief-label">上学</span>
        <p>${escapeHtml(brief.schoolLine)}</p>
      </div>
      <div class="brief-row">
        <span class="brief-label">放学</span>
        <p>${escapeHtml(brief.homeLine)}</p>
      </div>
      <p class="tiny-note">自动整理，不是逐小时预报；请以官方最新发布和学校通知为准。</p>
    </article>`;
}

function homePills() {
  const current = state.homePanel;
  const pill = (panel, label) => `
    <button type="button" class="pill-btn ${current === panel ? 'is-active' : ''}"
      data-action="home-panel" data-panel="${panel}" aria-pressed="${current === panel}">${label}</button>`;
  return `
    <div class="view-pills" role="group" aria-label="预报视图">
      ${pill('local', '本地预报')}
      ${pill('district', '分区预报')}
    </div>`;
}

function renderForecast(forecast) {
  if (!forecast.length) return '';
  const cards = forecast.map((day, index) => {
    const label = formatDayLabel(day.date, index);
    const short = formatShortDate(day.date);
    return `
      <article class="day-card ${index === 0 ? 'is-today' : ''}" aria-label="${escapeHtml(label)} ${escapeHtml(day.wxDesc)}">
        <div class="day-top">
          <strong>${escapeHtml(label)}</strong>
          <span>${short}</span>
        </div>
        <div class="day-icon" aria-hidden="true">${weatherSvg(day.wxDesc)}</div>
        <p class="day-desc">${escapeHtml(day.wxDesc)}</p>
        <div class="day-temp"><span>${fmtInt(day.maxTemp)}°</span><small>${fmtInt(day.minTemp)}°</small></div>
      </article>`;
  }).join('');
  return `
    <section class="section">
      ${sectionHead('未来 7 天')}
      <div class="forecast-scroller" role="list">${cards}</div>
    </section>`;
}

function renderDistrictForecast(data) {
  const list = data.districtForecast || [];
  if (!list.length) return '';
  const selectedName = getSelectedDistrict(data);
  const selected = list.find((item) => item.station === selectedName) || list[0];
  const buttons = list.map((item) => `
    <button type="button" class="segment-btn ${item.station === selectedName ? 'is-active' : ''}"
      data-action="select-district" data-district="${escapeHtml(item.station)}"
      aria-pressed="${item.station === selectedName}">${escapeHtml(item.station.replace(/区$/, ''))}</button>`).join('');
  return `
    <section class="section">
      ${sectionHead('分区短时预报')}
      <article class="card district-card">
        <div class="segmented" role="group" aria-label="选择所在区域">${buttons}</div>
        <div class="district-main">
          <div class="district-icon" aria-hidden="true">${weatherSvg(selected.weather)}</div>
          <div>
            <p class="district-name">${escapeHtml(selected.station)}</p>
            <p class="district-weather">${escapeHtml(selected.weather)}</p>
            <p class="district-meta">${fmtInt(selected.tmin)}～${fmtInt(selected.tmax)}°C · ${escapeHtml(selected.wdDesc)} ${escapeHtml(selected.wfDesc)}</p>
          </div>
        </div>
        <p class="tiny-note">官方当前提供香洲、斗门、金湾三区短时预报；其他区域请看全市预报或以官方页面为准。</p>
      </article>
    </section>`;
}

function renderTrend(trend) {
  if (!trend?.desc) return '';
  return `
    <section class="section">
      ${sectionHead('天气趋势')}
      <article class="card trend-card">
        <span class="quote-mark" aria-hidden="true">“</span>
        <p>${escapeHtml(trend.desc)}</p>
        <div class="trend-meta">${formatDateTime(trend.issuingDt)} · 珠海市气象局</div>
      </article>
    </section>`;
}

function renderLifeIndices(indices) {
  if (!indices.length) return '';
  const picked = indices.filter((item) => /穿衣|紫外|晨练|舒适/.test(item.type)).slice(0, 4);
  const list = (picked.length ? picked : indices.slice(0, 4)).map((item) => {
    const value = item.type.includes('晨练') && item.desc
      ? item.desc
      : (item.levelDesc || item.desc || '—');
    return `
      <div class="index-card" title="${escapeHtml(item.type)}：${escapeHtml(item.levelDesc || item.desc || '')}">
        <span aria-hidden="true">${lifeIcon(item.type)}</span>
        <small>${escapeHtml(item.type.replace(/^白天|^夜间/, ''))}</small>
        <strong>${escapeHtml(value)}</strong>
      </div>`;
  }).join('');
  return `
    <section class="section">
      ${sectionHead('生活指数')}
      <div class="index-grid">${list}</div>
    </section>`;
}

function renderSunTyphoon(data) {
  const sun = data.sun;
  const sunLine = sun?.sunriseDt && sun?.sunsetDt
    ? `日出 ${formatClock(sun.sunriseDt)} · 日落 ${formatClock(sun.sunsetDt)}`
    : '日出日落暂无';
  const typhoonLine = data.typhoon ? '当前有台风活动' : '当前无活跃台风';
  return `
    <section class="section">
      <div class="mini-grid">
        <article class="mini-card">
          <span class="mini-card-icon" aria-hidden="true">🌅</span>
          <div><small>今天日照</small><strong>${sunLine}</strong></div>
        </article>
        <article class="mini-card">
          <span class="mini-card-icon" aria-hidden="true">🌀</span>
          <div>
            <small>台风动态</small>
            <strong>${typhoonLine}</strong>
          </div>
        </article>
      </div>
    </section>`;
}

function renderWarnings(warnings) {
  if (!warnings.length) {
    return `
      <div class="empty-state">
        <div class="empty-icon" aria-hidden="true">🌤️</div>
        <h2>目前没有生效预警</h2>
        <p>页面会自动刷新。遇到天气突然变化时，请再查看官方发布或学校通知。</p>
      </div>`;
  }
  return warnings.map((warning) => {
    const guide = getGuide(warning);
    const tips = campusTips(warning);
    const guideHtml = guide ? `
      <details class="guide-details" data-warning-id="${escapeHtml(warning.id)}" ${state.openGuideIds.has(warning.id) ? 'open' : ''}>
        <summary>官方防御指引</summary>
        <p class="guide-meaning">${escapeHtml(guide.meaning)}</p>
        <ul class="guide-list">
          ${guide.guide.map((line) => `<li>${escapeHtml(line.replace(/^\d+\.\s*/, ''))}</li>`).join('')}
        </ul>
        <p class="tiny-note">来源：珠海市气象局官网公开预警信号防御指引；以最新发布为准。</p>
      </details>` : '';
    return `
      <article class="warning-card ${toneClass(warning)}" id="warning-${escapeHtml(warning.id)}">
        <div class="warning-head">
          <span class="warning-icon" aria-hidden="true">${WARNING_SVG}</span>
          <div class="warning-heading">
            <p class="eyebrow">生效中 · ${escapeHtml(warning.districts)}</p>
            <h3>${escapeHtml(warningTitle(warning))}</h3>
          </div>
          <span class="warning-time">${formatDateTime(warning.issuingDt)}</span>
        </div>
        <div class="warning-section">
          <h4>给高中生的行动建议</h4>
          <ul class="action-list">
            ${tips.map((tip) => `<li>${escapeHtml(tip)}</li>`).join('')}
          </ul>
        </div>
        ${guideHtml}
      </article>`;
  }).join('');
}

function suspensionCard(data) {
  const active = suspensionWarnings(data.warnings);
  const activeNames = active.map(warningTitle).join('、');
  const activeClass = active.length ? 'is-active' : '';
  return `
    <article class="card suspension-card ${activeClass}">
      <div class="card-head">
        <div class="icon-badge">${active.length ? '🛑' : '📋'}</div>
        <div class="card-head-copy">
          <h2>停课信号速查</h2>
          <p>${active.length ? '检测到可能触发停课的预警' : '当前预警中没有停课信号'}</p>
        </div>
        <span class="chip">珠海规则</span>
      </div>
      ${active.length
        ? `<p class="suspension-active">检测到：<strong>${escapeHtml(activeNames)}</strong>。这些信号属于珠海规定的停课信号；是否适用于你，请结合影响区域、官方通知和学校安排判断。</p>`
        : '<p class="suspension-idle">如果收到台风黄色、橙色、红色或暴雨红色预警，请留意学校通知。未启程上学的同学，按官方和学校指引执行。</p>'}
      <p class="suspension-rule">珠海规定：<strong>台风黄色、橙色、红色预警信号，或暴雨红色预警信号</strong>为停课信号。具体范围与安排以官方、教育部门和学校通知为准。</p>
    </article>`;
}

function colorGuideCard() {
  return `
    <article class="card color-guide">
      <div class="card-head">
        <div class="icon-badge">🎨</div>
        <div class="card-head-copy">
          <h2>看懂颜色</h2>
          <p>同一类预警内的级别递进</p>
        </div>
      </div>
      <div class="color-pills" aria-label="预警颜色级别">
        <span class="color-pill level-blue">蓝色</span>
        <span class="color-pill level-yellow">黄色</span>
        <span class="color-pill level-orange">橙色</span>
        <span class="color-pill level-red">红色</span>
      </div>
      <p class="tiny-note">同一类气象灾害通常按蓝 → 黄 → 橙 → 红逐级加强。不同灾种的预警不要只按颜色横向比较，还要看具体标准、影响区域和官方防御指引。</p>
    </article>`;
}

function cancelledWarnings(warnings) {
  if (!warnings.length) return '';
  const items = warnings.slice(0, 5).map((warning) => `
    <li><span>${escapeHtml(warningTitle(warning))}</span><small>${formatDateTime(warning.issuingDt)}</small></li>`).join('');
  return `
    <section class="section">
      ${sectionHead('最近解除')}
      <ul class="cancelled-list">${items}</ul>
    </section>`;
}

function renderAlerts(data) {
  return `
    <div class="view-inner">
      ${viewHead('官方数据 · 自动刷新', '预警信号', '看懂颜色，也看懂该怎么做')}
      ${sourceLine(data)}
      ${offlineBanner()}
      ${renderWarnings(data.warnings)}
      ${suspensionCard(data)}
      ${cancelledWarnings(data.cancelledWarnings)}
      ${colorGuideCard()}
      ${officialFooter()}
    </div>`;
}

function renderCampus(data) {
  const brief = buildCampusBrief(data, getSelectedDistrict(data));
  const exercise = data.lifeIndices.find((item) => item.type.includes('晨练'));
  const exerciseText = exercise
    ? `${exercise.desc || exercise.levelDesc || ''}${exercise.desc && exercise.levelDesc ? `（${exercise.levelDesc}）` : ''}`
    : '请以学校体育老师的现场判断为准';
  return `
    <div class="view-inner">
      ${viewHead('高中校园模式', '校园天气', '上学、放学、体育课，都有提醒')}
      ${sourceLine(data)}
      ${offlineBanner()}
      <div class="campus-scenes">
        <article class="scene-card">
          <div class="scene-top"><span class="scene-icon" aria-hidden="true">🚌</span><span class="scene-tag">上学路上</span></div>
          <p>${escapeHtml(brief.schoolLine)}</p>
        </article>
        <article class="scene-card">
          <div class="scene-top"><span class="scene-icon" aria-hidden="true">🏠</span><span class="scene-tag">放学回家</span></div>
          <p>${escapeHtml(brief.homeLine)}</p>
        </article>
        <article class="scene-card scene-card--slim">
          <div class="scene-top"><span class="scene-icon" aria-hidden="true">🏃</span><span class="scene-tag">体育课 / 大课间</span></div>
          <p>官方晨练指数：${escapeHtml(exerciseText)}。</p>
        </article>
      </div>
      ${suspensionCard(data)}
      <article class="card emergency-card">
        <div class="card-head">
          <div class="icon-badge">☎️</div>
          <div class="card-head-copy">
            <h2>紧急联系卡</h2>
            <p>先确保自身安全，再联系老师、家长或急救部门</p>
          </div>
        </div>
        <div class="emergency-grid">
          <div class="emergency-item"><strong>110</strong><small>报警</small></div>
          <div class="emergency-item"><strong>119</strong><small>火警</small></div>
          <div class="emergency-item"><strong>120</strong><small>急救</small></div>
          <div class="emergency-item"><strong>12121</strong><small>气象服务</small></div>
        </div>
      </article>
      <article class="card share-card">
        <div class="card-head">
          <div class="icon-badge">📣</div>
          <div class="card-head-copy">
            <h2>把今天的天气告诉同学 / 家长</h2>
            <p>生成一段简明提醒，转发到班级群或家庭群</p>
          </div>
        </div>
        <button class="primary-btn" type="button" data-action="share-brief">${SHARE_SVG} 分享今日提醒</button>
      </article>
      ${officialFooter()}
    </div>`;
}

function downloadAppBlock() {
  if (IS_ANDROID_APP) return '';
  if (IS_IOS) {
    return `
      <div class="install-download">
        <p class="install-download-note">iPhone / iPad 无法安装 APK。请使用 Safari 的“分享 → 添加到主屏幕”，即可像 App 一样打开。</p>
        <button class="secondary-btn" type="button" data-action="download-app">${DOWNLOAD_SVG} 下载源码 ZIP</button>
      </div>`;
  }
  return `
    <div class="install-download">
      <p class="install-download-note">安卓手机下载 APK 后直接安装，不需要解压。源码 ZIP 仅用于保存或部署网站。</p>
      <button class="secondary-btn" type="button" data-action="download-apk">${DOWNLOAD_SVG} 下载安卓 APK</button>
      <button class="secondary-btn" type="button" data-action="download-app">${DOWNLOAD_SVG} 下载源码 ZIP</button>
    </div>`;
}

function installCard() {
  if (IS_ANDROID_APP) {
    return `
      <article class="card settings-card">
        <div class="card-head">
          <div class="icon-badge">📲</div>
          <div class="card-head-copy"><h2>安卓 App 版本</h2><p>已以独立应用方式运行</p></div>
        </div>
        <p class="settings-copy">当前正在使用安卓安装包。界面与网页版一致，天气数据仍来自珠海市气象局公开接口。</p>
      </article>`;
  }
  if (state.isStandalone) {
    return `
      <article class="card settings-card">
        <div class="card-head">
          <div class="icon-badge">📲</div>
          <div class="card-head-copy"><h2>安装到桌面</h2><p>已以独立应用方式运行</p></div>
        </div>
        <p class="settings-copy">当前窗口已经是独立应用模式。你也可以在手机浏览器菜单里把它固定到主屏幕。</p>
        ${downloadAppBlock()}
      </article>`;
  }
  const hasPrompt = Boolean(state.installPrompt);
  return `
    <article class="card settings-card">
      <div class="card-head">
        <div class="icon-badge">📲</div>
        <div class="card-head-copy"><h2>安装到桌面</h2><p>像真正的天气 App 一样打开</p></div>
      </div>
      <p class="settings-copy">${hasPrompt
        ? '点击按钮后按浏览器提示安装。安装后可以从桌面、开始菜单或手机主屏幕直接打开。'
        : '当前浏览器没有自动弹出安装提示。点击按钮查看安装方法：Chrome / Edge 可在菜单里选择“安装应用”，iPhone Safari 可选择“添加到主屏幕”。需要通过本地服务器或 HTTPS 打开。'}</p>
      <button class="secondary-btn" type="button" data-action="install-app">${IS_IOS ? '查看 iPhone 安装方法' : '安装到桌面'}</button>
      ${downloadAppBlock()}
    </article>`;
}

function notificationCard() {
  const supported = notifySupported();
  const permission = notificationPermission();
  const permissionText = !supported
    ? '当前浏览器不支持通知'
    : permission === 'granted'
      ? '已授权'
      : permission === 'denied'
        ? '已被浏览器拒绝'
        : '尚未授权';
  return `
    <article class="card settings-card">
      <div class="card-head">
        <div class="icon-badge">🔔</div>
        <div class="card-head-copy">
          <h2>预警提醒</h2>
          <p>${state.notifyEnabled ? '当你打开应用时，新预警会通过系统通知提醒' : '开启后，新预警会在应用打开时提醒你'}</p>
        </div>
        <button type="button" class="switch ${state.notifyEnabled ? 'is-on' : ''}" role="switch"
          aria-checked="${state.notifyEnabled}" aria-label="预警提醒开关" data-action="toggle-notify">
          <span></span>
        </button>
      </div>
      <div class="permission-line">
        <span>浏览器通知权限</span>
        <strong class="${permission === 'granted' ? 'ok' : permission === 'denied' ? 'bad' : ''}">${escapeHtml(permissionText)}</strong>
      </div>
      <p class="tiny-note">当前版本是网页应用：保持页面打开或安装在桌面打开时才能检查新预警。关闭应用后的锁屏推送，需要后续接入推送服务。请同时关注官方“${OFFICIAL_WEATHER_APP_TEXT}”等渠道。</p>
      ${state.notifyEnabled && permission === 'granted'
        ? '<button class="ghost-btn" type="button" data-action="test-notify">发送测试提醒</button>'
        : ''}
    </article>`;
}

function renderMe(data) {
  const permission = notificationPermission();
  const districtList = data.districtForecast || [];
  const selectedName = getSelectedDistrict(data);
  const districtButtons = districtList.map((item) => `
    <button type="button" class="segment-btn ${item.station === selectedName ? 'is-active' : ''}"
      data-action="select-district" data-district="${escapeHtml(item.station)}"
      aria-pressed="${item.station === selectedName}">${escapeHtml(item.station.replace(/区$/, ''))}</button>`).join('');
  return `
    <div class="view-inner">
      ${viewHead('设置与数据', '我的', '只保存在这台设备上')}
      ${sourceLine(data)}
      ${offlineBanner()}
      <article class="card settings-card">
        <div class="card-head">
          <div class="icon-badge">📍</div>
          <div class="card-head-copy">
            <h2>所在区域</h2>
            <p>用于首页的分区短时预报和校园提示</p>
          </div>
        </div>
        ${districtButtons ? `<div class="segmented" role="group" aria-label="所在区域">${districtButtons}</div>` : '<p class="settings-copy">官方分区预报暂未提供。</p>'}
        <p class="tiny-note">学校在其他区域？全市预报、各类预警和停课信号仍会显示，分区预报以官方覆盖范围为准。</p>
      </article>
      ${notificationCard()}
      ${installCard()}
      <article class="card settings-card">
        <div class="card-head">
          <div class="icon-badge">🔐</div>
          <div class="card-head-copy">
            <h2>数据与隐私</h2>
            <p>不收集姓名、手机号、位置或账号信息</p>
          </div>
        </div>
        <p class="settings-copy">区域偏好、提醒开关和最近一次天气缓存只保存在当前浏览器。天气实况、预报、预警和雷达图像来自珠海市气象局公开接口；短时降雨外推来自香港天文台的区域雷达临近预报。</p>
      </article>
      <article class="card settings-card">
        <div class="card-head">
          <div class="icon-badge">🌊</div>
          <div class="card-head-copy">
            <h2>关于校园版</h2>
            <p>${APP_VERSION} · 高中生气象学习原型</p>
          </div>
        </div>
        <p class="settings-copy">把官方预警翻译成高中生看得懂的校园行动建议：上学、放学、体育课和停课信号，都能一眼看到。</p>
        <p class="tiny-note">非官方学生作品，与珠海市气象局无隶属或授权关系。预警和防御措施以官方最新发布为准。</p>
      </article>
      ${officialFooter()}
    </div>`;
}

function renderHomeLocal(data) {
  return `
    ${renderLocationRow(data)}
    ${renderHero(data)}
    ${renderDetails(data)}
    ${renderForecast(data.forecast)}
    ${renderTrend(data.trend)}
    ${renderLifeIndices(data.lifeIndices)}
    ${renderSunTyphoon(data)}
  `;
}

function renderHomeDistrict(data) {
  return renderDistrictForecast(data) || `
    <div class="empty-state">
      <div class="empty-icon" aria-hidden="true">🗺️</div>
      <h2>暂无分区短时预报</h2>
      <p>官方当前未提供分区短时数据，请查看本地预报或以官方发布为准。</p>
    </div>`;
}

function renderHome(data) {
  return `
    <div class="view-inner">
      ${sourceLine(data)}
      ${offlineBanner()}
      ${alertStrip(data.warnings)}
      ${homePills()}
      ${state.homePanel === 'district' ? renderHomeDistrict(data) : renderHomeLocal(data)}
      ${renderCampusCard(data)}
      ${officialFooter()}
    </div>`;
}

function renderNowcastCard(data) {
  const nowcast = state.nowcast;
  if (!nowcast) {
    return `
      <article class="card">
        <div class="card-head">
          <div class="icon-badge">🌦️</div>
          <div class="card-head-copy"><h2>未来 2 小时降水</h2><p>雷达区域外推</p></div>
        </div>
        <p class="settings-copy">${state.nowcastError ? '短时降雨外推暂不可用，请稍后再试。' : '正在读取短时降雨外推…'}</p>
        ${state.nowcastError ? '<button class="secondary-btn" type="button" data-action="refresh-nowcast">重新读取</button>' : ''}
      </article>`;
  }

  const districts = nowcast.districts || {};
  const names = Object.keys(districts);
  if (!names.length) return '';
  const preferred = getSelectedDistrict(data);
  const selectedName = districts[preferred] ? preferred : names[0];
  const selected = districts[selectedName] || {};
  const values = Array.isArray(selected.values) ? selected.values.map((value) => Number(value) || 0) : [];
  const periods = Array.isArray(nowcast.periods) ? nowcast.periods : [];
  const total = values.reduce((sum, value) => sum + value, 0);
  const maxValue = Math.max(...values, 0.1);
  const firstWet = values.findIndex((value) => value >= 0.05);
  let headline = '未来 2 小时暂无明显降水';
  if (firstWet >= 0) {
    const ending = periods[firstWet]?.endingLocal;
    headline = ending ? `预计 ${ending} 前后有雨` : '未来 2 小时可能有雨';
  } else if (total >= 0.05) {
    headline = '未来 2 小时可能有少量降水';
  }
  const updatedMs = Date.parse(nowcast.updatedAt);
  const stale = Number.isFinite(updatedMs) && Date.now() - updatedMs > 60 * 60_000;

  const districtButtons = names.map((name) => `
    <button type="button" class="segment-btn ${name === selectedName ? 'is-active' : ''}"
      data-action="select-district" data-district="${escapeHtml(name)}"
      aria-pressed="${name === selectedName}">${escapeHtml(name.replace(/区$/, ''))}</button>`).join('');

  const bars = values.map((value, index) => {
    const ending = periods[index]?.endingLocal || `+${(index + 1) * 30}分`;
    const height = value > 0 ? Math.max(8, Math.round((value / maxValue) * 100)) : 0;
    return `
      <div class="rain-bar-col">
        <span class="rain-bar-value">${value.toFixed(1)}</span>
        <div class="rain-bar"><span class="rain-bar-fill" style="height:${height}%"></span></div>
        <span class="rain-bar-label">${escapeHtml(ending)}</span>
      </div>`;
  }).join('');

  return `
    <article class="card nowcast-card">
      <div class="card-head">
        <div class="icon-badge">🌦️</div>
        <div class="card-head-copy"><h2>未来 2 小时降水</h2><p>雷达区域外推 · 每 30 分钟一个时段</p></div>
      </div>
      <div class="segmented" role="group" aria-label="选择区域">${districtButtons}</div>
      <div class="nowcast-headline">
        <strong>${escapeHtml(headline)}</strong>
        <span>预测累计 ${total.toFixed(1)} mm</span>
      </div>
      <div class="rain-bars" role="img" aria-label="${escapeHtml(selectedName)}未来两小时每半小时预测雨量">
        ${bars}
      </div>
      <p class="tiny-note">每柱为截至所示时间的 30 分钟累计预测雨量（mm）。</p>
      <p class="tiny-note">短时外推：香港天文台区域降雨临近预报（覆盖珠江口及珠海所在区域），更新于 ${escapeHtml(formatDateTime(updatedMs))}${stale ? ' · 数据可能已过期' : ''}。</p>
    </article>`;
}

function renderRadar(data) {
  const frames = data.radarFrames || [];
  const index = currentRadarIndex();
  const frame = frames[index];
  if (frames.length && frame && state.radarFrameIndex == null) state.radarFrameIndex = frames.length - 1;
  const radarCard = frames.length && frame
    ? `
      <article class="card">
        <div class="card-head">
          <div class="icon-badge">📡</div>
          <div class="card-head-copy"><h2>雷达回波</h2><p>珠海市气象局 · 每 6 分钟更新</p></div>
        </div>
        <div class="radar-stage">
          <img class="radar-image" id="radarImage" src="${escapeHtml(radarImageSrc(frame))}" alt="珠海市气象局最新雷达回波图">
        </div>
        <div class="radar-meta">
          <span><span id="radarTime">${escapeHtml(formatDateTime(frame.dt))}</span> · <span id="radarLive">${index === frames.length - 1 ? '最新' : `第 ${index + 1} / ${frames.length} 帧`}</span></span>
          <span class="radar-legend" aria-hidden="true">弱 <i></i> 强</span>
        </div>
        <input class="radar-range" id="radarFrameRange" type="range" min="0" max="${Math.max(0, frames.length - 1)}" value="${Math.max(0, index)}" step="1" aria-label="选择雷达时间">
        <div class="radar-controls">
          <button class="secondary-btn" type="button" data-action="radar-toggle">${state.radarPlaying ? '暂停雷达动画' : '播放雷达动画'}</button>
          <button class="ghost-btn" type="button" data-action="radar-latest">最新</button>
        </div>
        <p class="tiny-note">雷达图为珠海市气象局公开的 3 km 高度 CAPPI 回波图。</p>
      </article>`
    : `
      <article class="card">
        <div class="card-head">
          <div class="icon-badge">📡</div>
          <div class="card-head-copy"><h2>雷达回波</h2><p>珠海市气象局 · 每 6 分钟更新</p></div>
        </div>
        <p class="settings-copy">雷达图像暂时不可用，请稍后再试。</p>
      </article>`;

  return `
    <div class="view-inner">
      ${viewHead('雷达监测 · 短时外推', '短时降水', '看雷达回波，提前判断未来两小时')}
      ${sourceLine(data)}
      ${offlineBanner()}
      ${radarCard}
      ${renderNowcastCard(data)}
      <p class="radar-disclaimer">短时降雨外推由香港天文台的区域雷达临近预报数据整理，属于实验性参考，不是官方预警；珠海本地预警和预报请以珠海市气象局发布为准。雷达图像来自珠海市气象局公开接口。</p>
    </div>`;
}

function renderLoading() {
  return `
    <div class="view-inner">
      <div class="state-card loading-card">
        <div class="spinner" aria-hidden="true"></div>
        <h2>正在连接珠海市气象局</h2>
        <p>获取最新预报和预警信息，请稍候…</p>
      </div>
    </div>`;
}

function renderError() {
  return `
    <div class="view-inner">
      <div class="state-card error-card">
        <div class="empty-icon" aria-hidden="true">🌧️</div>
        <h2>暂时连不上官方天气数据</h2>
        <p>${escapeHtml(state.error || '请检查网络后重试。')}</p>
        <div class="state-actions">
          <button class="primary-btn" type="button" data-action="refresh">重新连接</button>
        </div>
        <p class="tiny-note">也可以稍后再试。应用会在网络恢复后自动更新。</p>
      </div>
    </div>`;
}

function renderView(name) {
  const target = document.querySelector(`[data-view="${name}"]`);
  if (!target) return;
  if (state.loading && !state.data) {
    target.innerHTML = renderLoading();
    return;
  }
  if (!state.data) {
    target.innerHTML = renderError();
    return;
  }
  switch (name) {
    case 'home':
      target.innerHTML = renderHome(state.data);
      break;
    case 'alerts':
      target.innerHTML = renderAlerts(state.data);
      break;
    case 'radar':
      target.innerHTML = renderRadar(state.data);
      break;
    case 'campus':
      target.innerHTML = renderCampus(state.data);
      break;
    case 'me':
      target.innerHTML = renderMe(state.data);
      break;
    default:
      target.innerHTML = '';
  }
}

function applyTabVisibility() {
  document.querySelectorAll('[data-view]').forEach((view) => {
    const isActive = view.dataset.view === state.activeTab;
    view.hidden = !isActive;
  });
}

function updateNav() {
  document.querySelectorAll('.tab[data-tab]').forEach((tab) => {
    const active = tab.dataset.tab === state.activeTab;
    tab.classList.toggle('is-active', active);
    if (active) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });
  const badge = document.getElementById('alertBadge');
  const count = state.data?.warnings?.length || 0;
  if (badge) {
    badge.hidden = count === 0;
    badge.textContent = count > 9 ? '9+' : String(count);
  }
  document.title = state.activeTab === 'home'
    ? '珠海天气 · 校园版'
    : `${TAB_TITLES[state.activeTab] || '我的'} · 珠海天气校园版`;
}

function updateHeader() {
  const dot = document.getElementById('syncDot');
  const button = document.getElementById('refreshButton');
  if (dot) {
    dot.classList.toggle('is-loading', state.loading || state.refreshing);
    dot.classList.toggle('is-offline', state.offline);
    dot.title = state.offline
      ? '离线缓存'
      : state.loading || state.refreshing
        ? '正在更新官方数据'
        : '官方数据已连接';
  }
  if (button) {
    button.disabled = state.refreshing;
    button.classList.toggle('is-spinning', state.refreshing);
    button.setAttribute('aria-busy', state.refreshing ? 'true' : 'false');
  }
}

function renderAll({ preserveScroll = false } = {}) {
  const y = window.scrollY;
  TAB_IDS.forEach(renderView);
  applyTabVisibility();
  updateNav();
  updateHeader();
  if (preserveScroll) {
    requestAnimationFrame(() => window.scrollTo(0, y));
  }
}

function showToast(message, type = 'info') {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.className = `toast is-visible toast--${type}`;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast.classList.remove('is-visible');
  }, 4200);
}

function setTab(tab, { scrollTop = true } = {}) {
  if (!TAB_IDS.includes(tab)) tab = 'home';
  if (tab !== 'radar' && state.radarPlaying) {
    setRadarPlaying(false);
    renderView('radar');
  }
  state.activeTab = tab;
  applyTabVisibility();
  updateNav();
  if (scrollTop) window.scrollTo({ top: 0, behavior: 'auto' });
  if (tab === 'radar') loadNowcast();
}

async function showSystemNotification(title, body, tag = 'zh-warning') {
  if (!notifySupported() || Notification.permission !== 'granted') return false;
  const icon = new URL('./assets/icons/icon-192.png', window.location.href).href;
  const badge = new URL('./assets/icons/favicon-32.png', window.location.href).href;
  const options = {
    body,
    icon,
    badge,
    tag,
    renotify: true,
    data: { url: new URL('./#alerts', window.location.href).href },
  };
  try {
    if (state.swRegistration) {
      await state.swRegistration.showNotification(title, options);
    } else if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification(title, options);
    } else {
      new Notification(title, options);
    }
    return true;
  } catch {
    return false;
  }
}

function notifyFreshWarnings(fresh) {
  if (!fresh.length) return;
  const titles = fresh.map(warningTitle).join('、');
  showToast(`新增预警：${titles}`, 'warning');
  if (state.notifyEnabled && Notification.permission === 'granted') {
    showSystemNotification('珠海发布新预警', `${titles}。点击查看官方详情和校园行动建议。`);
  }
}

async function refresh({ manual = false } = {}) {
  if (state.refreshing) return;
  state.refreshing = true;
  if (!state.data) state.loading = true;
  state.error = null;
  updateHeader();
  if (manual && state.data) renderAll({ preserveScroll: true });

  const beforeOffline = state.offline;
  const baseline = readWarningBaseline();
  const hadBaseline = baseline.initialized;
  try {
    if (navigator.onLine === false) {
      throw new Error('当前网络不可用，请检查网络连接');
    }
    const next = await fetchMetData();
    const fresh = hadBaseline
      ? next.warnings.filter((warning) => !baseline.ids.has(warning.id))
      : [];
    state.data = next;
    state.loading = false;
    state.offline = false;
    state.error = null;
    state.cacheSavedAt = Date.now();
    state.lastCheckedAt = Date.now();
    writeJson(CACHE_KEY, { savedAt: Date.now(), data: next });
    saveWarningBaseline(next.warnings);
    const signatureChanged = dataSignature(next) !== state.lastSignature;
    state.lastSignature = dataSignature(next);
    if (fresh.length) notifyFreshWarnings(fresh);
    if (signatureChanged || beforeOffline || !state.lastSignature) {
      renderAll({ preserveScroll: true });
    } else {
      updateHeader();
    }
    if (manual) showToast('已更新到最新官方数据', 'success');
    // Reflect a permission change made in browser settings.
    if (state.notifyEnabled && notificationPermission() !== 'granted') {
      state.notifyEnabled = false;
      savePrefs();
    }
  } catch (error) {
    state.loading = false;
    state.offline = true;
    state.error = error?.message || '连接官方数据失败';
    if (state.data) {
      if (!beforeOffline) renderAll({ preserveScroll: true });
      else updateHeader();
      if (manual) showToast(`更新失败：${state.error}`, 'error');
    } else {
      renderAll();
      if (manual) showToast(`更新失败：${state.error}`, 'error');
    }
  } finally {
    state.refreshing = false;
    updateHeader();
  }
}

async function toggleNotifications() {
  if (!notifySupported()) {
    showToast('当前浏览器不支持系统通知', 'error');
    return;
  }
  if (state.notifyEnabled) {
    state.notifyEnabled = false;
    savePrefs();
    renderAll({ preserveScroll: true });
    showToast('已关闭预警提醒');
    return;
  }
  let permission = Notification.permission;
  if (permission === 'default') permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    state.notifyEnabled = false;
    savePrefs();
    renderAll({ preserveScroll: true });
    showToast(permission === 'denied' ? '通知权限被拒绝，请在浏览器设置中重新允许' : '未获得通知权限', 'error');
    return;
  }
  state.notifyEnabled = true;
  savePrefs();
  renderAll({ preserveScroll: true });
  showToast('已开启预警提醒：应用打开时会检查新预警', 'success');
}

async function testNotification() {
  if (!state.notifyEnabled) {
    showToast('请先开启预警提醒', 'info');
    return;
  }
  if (Notification.permission !== 'granted') {
    showToast('当前没有系统通知权限', 'error');
    return;
  }
  const ok = await showSystemNotification(
    '测试提醒',
    '这是一条测试通知：以后出现新预警时，会在应用打开的情况下提醒你。',
    'zh-test',
  );
  showToast(ok ? '测试提醒已发送' : '通知发送失败，请检查浏览器设置', ok ? 'success' : 'error');
}

async function installApp() {
  if (!state.installPrompt) {
    showToast('请使用浏览器菜单中的“安装应用”或“添加到主屏幕”');
    return;
  }
  state.installPrompt.prompt();
  try {
    const result = await state.installPrompt.userChoice;
    if (result?.outcome === 'accepted') showToast('已开始安装到桌面', 'success');
  } catch {
    // User dismissed the browser prompt.
  }
  state.installPrompt = null;
  renderAll({ preserveScroll: true });
}

function triggerDownload(url, filename) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function downloadApp() {
  if (navigator.onLine === false) {
    showToast('当前网络不可用，无法下载源码 ZIP', 'error');
    return;
  }
  triggerDownload(APP_ZIP_URL, 'zhuhai-weather-app.zip');
  showToast('已开始下载源码 ZIP', 'info');
}

function downloadApk() {
  if (navigator.onLine === false) {
    showToast('当前网络不可用，无法下载安卓 APK', 'error');
    return;
  }
  triggerDownload(APP_APK_URL, 'zhuhai-weather-campus.apk');
  showToast('已开始下载安卓 APK', 'info');
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

async function shareBrief() {
  if (!state.data) {
    showToast('天气数据还没加载完成');
    return;
  }
  const data = state.data;
  const brief = buildCampusBrief(data, getSelectedDistrict(data));
  const warnings = data.warnings.length
    ? `当前预警：${data.warnings.map(warningTitle).join('、')}。`
    : '当前无生效预警。';
  const text = `【珠海天气·校园版】${formatMonthDay(data.today?.date || Date.now())} ${data.today?.wxDesc || ''}，${fmtInt(data.today?.minTemp)}~${fmtInt(data.today?.maxTemp)}°C。${warnings}${brief.schoolLine} ${brief.homeLine}（数据来自珠海市气象局，以官方发布为准）`;
  try {
    if (navigator.share) {
      await navigator.share({ title: '珠海天气 · 校园版', text });
      return;
    }
  } catch (error) {
    if (error?.name === 'AbortError') return;
  }
  const ok = await copyText(text);
  showToast(ok ? '今日天气提醒已复制，可以粘贴到班级群了' : '无法复制，请长按页面手动复制', ok ? 'success' : 'error');
}

function setupListeners() {
  window.addEventListener('hashchange', () => {
    setTab(getTabFromHash());
  });

  window.addEventListener('online', () => {
    showToast('网络已恢复，正在更新官方数据', 'info');
    refresh();
  });

  window.addEventListener('offline', () => {
    state.offline = true;
    if (state.data) renderAll({ preserveScroll: true });
    updateHeader();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refresh();
  });

  document.addEventListener('input', (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || input.id !== 'radarFrameRange') return;
    const index = Number(input.value);
    if (!Number.isFinite(index)) return;
    state.radarFrameIndex = index;
    if (state.radarPlaying) setRadarPlaying(false);
    applyRadarFrame();
    const button = document.querySelector('[data-action="radar-toggle"]');
    if (button) button.textContent = '播放雷达动画';
  });

  document.addEventListener('toggle', (event) => {
    const details = event.target;
    if (!(details instanceof HTMLDetailsElement) || !details.classList.contains('guide-details')) return;
    const id = details.dataset.warningId;
    if (!id) return;
    if (details.open) state.openGuideIds.add(id);
    else state.openGuideIds.delete(id);
  }, true);

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    state.installPrompt = event;
    if (state.activeTab === 'me') renderAll({ preserveScroll: true });
  });

  window.addEventListener('appinstalled', () => {
    state.installPrompt = null;
    showToast('已安装到桌面', 'success');
    renderAll({ preserveScroll: true });
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (event) => {
      const data = event.data;
      if (data?.type === 'navigate' && typeof data.hash === 'string' && data.hash.startsWith('#')) {
        if (window.location.hash !== data.hash) window.location.hash = data.hash;
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    });
  }

  document.addEventListener('click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;
    switch (action) {
      case 'go': {
        const tab = target.dataset.tab;
        if (!TAB_IDS.includes(tab)) break;
        if (window.location.hash === `#${tab}`) {
          setTab(tab);
        } else {
          window.location.hash = tab;
        }
        break;
      }
      case 'home-panel': {
        const panel = target.dataset.panel === 'district' ? 'district' : 'local';
        if (panel !== state.homePanel) {
          state.homePanel = panel;
          savePrefs();
          renderAll({ preserveScroll: true });
        }
        break;
      }
      case 'refresh':
        refresh({ manual: true });
        break;
      case 'radar-toggle':
        if (radarFrames().length < 2) {
          showToast('雷达帧数不足，暂时不能播放动画', 'info');
          break;
        }
        setRadarPlaying(!state.radarPlaying);
        renderAll({ preserveScroll: true });
        break;
      case 'radar-latest': {
        const frames = radarFrames();
        if (!frames.length) break;
        setRadarPlaying(false);
        state.radarFrameIndex = frames.length - 1;
        applyRadarFrame();
        renderAll({ preserveScroll: true });
        break;
      }
      case 'refresh-nowcast':
        loadNowcast(true);
        break;
      case 'toggle-notify':
        toggleNotifications();
        break;
      case 'test-notify':
        testNotification();
        break;
      case 'install-app':
        installApp();
        break;
      case 'download-app':
        downloadApp();
        break;
      case 'download-apk':
        downloadApk();
        break;
      case 'select-district': {
        const district = target.dataset.district;
        if (district && district !== state.selectedDistrict) {
          state.selectedDistrict = district;
          savePrefs();
          renderAll({ preserveScroll: true });
        }
        break;
      }
      case 'share-brief':
        shareBrief();
        break;
      default:
        break;
    }
  });
}

async function registerServiceWorker() {
  if (IS_ANDROID_APP || !('serviceWorker' in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.register('./sw.js');
    state.swRegistration = registration;
  } catch {
    // Offline shell and install prompt are progressive enhancements.
  }
}

function init() {
  loadPrefs();
  loadCache();
  state.isStandalone = window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true
    || IS_ANDROID_APP;
  state.activeTab = getTabFromHash();

  if (state.data && !readWarningBaseline().initialized) {
    saveWarningBaseline(state.data.warnings);
  }

  setupListeners();
  renderAll();
  registerServiceWorker();
  refresh();
  loadNowcast();

  window.setInterval(() => {
    refresh();
  }, REFRESH_MS);

  window.setInterval(() => {
    loadNowcast();
  }, NOWCAST_REFRESH_MS);
}

init();
