// Official Zhuhai Meteorological Bureau public data adapter.
// The bureau's public page is a Vue app that loads this public JSON endpoint:
//   https://weather.zhuhai.gov.cn/met
// It returns forecast, station observations, active warnings, life indices and more.
//
// The site is NOT an official app. It only consumes the bureau's public data.

export const MET_API_URL = 'https://weather.zhuhai.gov.cn/met';
export const OFFICIAL_WEATHER_APP_TEXT = '珠海天气';

export const BASIC_STATIONS = [
  { name: '珠海站', code: '59488' },
  { name: '斗门站', code: '59487' },
];

const LEVEL_META = {
  白色: { key: 'white', weight: 0 },
  蓝色: { key: 'blue', weight: 1 },
  黄色: { key: 'yellow', weight: 2 },
  橙色: { key: 'orange', weight: 3 },
  红色: { key: 'red', weight: 4 },
};

function num(value, fallback = null) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function normalizeLevel(level) {
  const text = String(level ?? '').trim();
  for (const key of Object.keys(LEVEL_META)) {
    if (text.includes(key)) return key;
  }
  return text || '未知';
}

export function levelMeta(level) {
  return LEVEL_META[normalizeLevel(level)] || { key: 'unknown', weight: -1 };
}

export function beaufort(ms) {
  if (ms == null || ms === '') return null;
  const n = Number(ms);
  if (!Number.isFinite(n) || n < 0) return null;
  const limits = [0.3, 1.6, 3.4, 5.5, 8.0, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7];
  let level = 0;
  for (const limit of limits) {
    if (n >= limit) level += 1;
  }
  return level;
}

export function compass(deg) {
  if (deg == null || deg === '') return '';
  const n = Number(deg);
  if (!Number.isFinite(n)) return '';
  const dirs = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
  return dirs[Math.round(n / 45) % 8];
}

function normalizeStation(item) {
  const known = BASIC_STATIONS.find((s) => s.code === String(item.code));
  const reading = (value) => {
    const n = num(value);
    return n == null || n >= 9999 ? null : n;
  };
  return {
    name: known?.name || `站点${item.code ?? ''}`,
    code: String(item.code ?? ''),
    dt: num(item.dt),
    temp: reading(item.temp),
    rh: reading(item.rh),
    vis: reading(item.vis),
    rf1h: reading(item.rf1h),
    ws10min: reading(item.ws10min),
    wd10min: reading(item.wd10min),
  };
}

function normalizeWarning(item, kind = 'issued') {
  const signal = String(item.signal ?? '').trim();
  const level = normalizeLevel(item.level);
  const issuingDt = num(item.issuingDt);
  const districts = String(item.districts ?? '全市').trim() || '全市';
  return {
    id: `${kind}:${signal}|${level}|${districts}|${issuingDt ?? 'unknown'}`,
    kind,
    signal,
    level,
    issuingDt,
    districts,
    meta: levelMeta(level),
  };
}

/**
 * Turn the official /met payload into a small, stable view model.
 * Only the fields needed by the app are kept, so it can be cached safely.
 */
export function normalizeMet(raw) {
  const forecastList = Array.isArray(raw?.sevenDayWxf?.wxfList) ? raw.sevenDayWxf.wxfList : [];
  const forecast = forecastList.map((item) => ({
    date: num(item.date),
    wxTypeId: item.wxTypeId,
    wxDesc: String(item.wxDesc ?? ''),
    minTemp: num(item.minTemp),
    maxTemp: num(item.maxTemp),
    minRh: num(item.minRh),
    maxRh: num(item.maxRh),
    wdDesc: String(item.wdDesc ?? ''),
    landWsDesc: String(item.landWsDesc ?? ''),
    landGustDesc: String(item.landGustDesc ?? ''),
    seaSurfWsDesc: String(item.seaSurfWsDesc ?? ''),
    seaSurfGustDesc: String(item.seaSurfGustDesc ?? ''),
  }));

  const issuedRaw = Array.isArray(raw?.currentWxWarnings?.issueds) ? raw.currentWxWarnings.issueds : [];
  const cancelledRaw = Array.isArray(raw?.currentWxWarnings?.canceleds) ? raw.currentWxWarnings.canceleds : [];
  const warnings = issuedRaw
    .map((item) => normalizeWarning(item, 'issued'))
    .sort((a, b) => (b.meta.weight - a.meta.weight) || ((b.issuingDt ?? 0) - (a.issuingDt ?? 0)));
  const cancelledWarnings = cancelledRaw
    .map((item) => normalizeWarning(item, 'cancelled'))
    .sort((a, b) => (b.issuingDt ?? 0) - (a.issuingDt ?? 0));

  const stations = (Array.isArray(raw?.nationalAwsArr) ? raw.nationalAwsArr : [])
    .map(normalizeStation)
    .map((station) => ({
      ...station,
      windLevel: beaufort(station.ws10min),
      windDir: compass(station.wd10min),
    }));

  const districtForecast = (
    Array.isArray(raw?.periodWxf2?.districts) ? raw.periodWxf2.districts : []
  ).map((item) => ({
    station: String(item.station ?? ''),
    weather: String(item.weather ?? ''),
    tmin: num(item.tmin),
    tmax: num(item.tmax),
    wdDesc: String(item.wdDesc ?? ''),
    wfDesc: String(item.wfDesc ?? ''),
  }));

  const lifeIndices = (
    Array.isArray(raw?.lifeIndexForecast?.lifeIndexArr) ? raw.lifeIndexForecast.lifeIndexArr : []
  ).map((item) => ({
    type: String(item.type ?? ''),
    index: num(item.index),
    levelDesc: String(item.levelDesc ?? ''),
    desc: String(item.desc ?? ''),
  }));

  const station = stations.find((s) => s.code === '59488') || stations[0] || null;
  const trend = raw?.wxTrend
    ? { desc: String(raw.wxTrend.desc ?? ''), issuingDt: num(raw.wxTrend.issuingDt) }
    : null;
  const radarFrames = (Array.isArray(raw?.rdrImgArr) ? raw.rdrImgArr : [])
    .map((item) => ({ dt: num(item.dt), uri: String(item.uri ?? '') }))
    .filter((item) => Number.isFinite(item.dt) && item.uri)
    .sort((a, b) => a.dt - b.dt);

  const times = [
    station?.dt,
    raw?.sevenDayWxf?.issuingDt,
    raw?.periodWxf2?.publishDt,
    raw?.wxTrend?.issuingDt,
    raw?.lifeIndexForecast?.issuingDt,
    ...warnings.map((w) => w.issuingDt),
  ].map((v) => num(v)).filter((v) => Number.isFinite(v));

  return {
    fetchedAt: Date.now(),
    sourceUpdatedAt: times.length ? Math.max(...times) : null,
    station,
    stations,
    today: forecast[0] || null,
    forecast,
    warnings,
    cancelledWarnings,
    districtForecast,
    districtPublishDt: num(raw?.periodWxf2?.publishDt),
    districtForecastDate: num(raw?.periodWxf2?.forecastDate),
    trend,
    radarFrames,
    lifeIndices,
    sun: raw?.sunMovement
      ? {
          sunriseDt: num(raw.sunMovement.sunriseDt),
          sunsetDt: num(raw.sunMovement.sunsetDt),
        }
      : null,
    typhoon: Boolean(raw?.hasCurrentTyphoon),
    officialVersion: raw?.ver || null,
  };
}

/**
 * Fetch and normalize the official payload. Throws a readable Error on failure.
 */
export async function fetchMetData({ timeoutMs = 12000, signal } = {}) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    const response = await fetch(MET_API_URL, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`官方数据暂时不可用（HTTP ${response.status}）`);
    }
    let raw;
    try {
      raw = await response.json();
    } catch {
      throw new Error('官方数据格式异常，请稍后再试');
    }
    if (!raw || typeof raw !== 'object') {
      throw new Error('官方数据为空，请稍后再试');
    }
    return normalizeMet(raw);
  } catch (error) {
    if (timedOut) throw new Error('连接珠海市气象局超时，请检查网络后重试');
    if (error?.name === 'AbortError') throw error;
    if (error instanceof TypeError) {
      throw new Error('无法连接珠海市气象局，请检查网络后重试');
    }
    throw error instanceof Error ? error : new Error('连接珠海市气象局失败，请稍后重试');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/** Extract a compact warning signature, used for change detection / notifications. */
export function warningKey(warning) {
  return `${warning.signal}|${warning.level}|${warning.districts}`;
}

export function warningKeys(warnings) {
  return new Set((warnings || []).map(warningKey));
}
