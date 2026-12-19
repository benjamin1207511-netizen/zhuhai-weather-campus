import test from 'node:test';
import assert from 'node:assert/strict';

import { normalizeLevel, levelMeta, beaufort, compass, normalizeMet } from '../assets/js/api.js';
import {
  buildCampusBrief,
  getGuide,
  isSuspensionSignal,
  suspensionWarnings,
  warningTitle,
  weatherSvg,
} from '../assets/js/advice.js';

function sampleRaw() {
  const now = Date.now();
  return {
    nationalAwsArr: [
      {
        code: '59488',
        dt: now,
        temp: 12.3,
        rh: 86,
        vis: 16000,
        rf1h: 0.2,
        ws10min: 4.4,
        wd10min: 90,
      },
    ],
    sevenDayWxf: {
      issuingDt: now,
      wxfList: Array.from({ length: 7 }, (_, index) => ({
        date: now + index * 86400000,
        wxDesc: '阴天，有阵雨，气温下降',
        minTemp: 11,
        maxTemp: 14,
        wdDesc: '偏北风',
        landWsDesc: '4到5级',
      })),
    },
    currentWxWarnings: {
      issueds: [
        { issuingDt: now - 3600000, signal: '寒冷', level: '黄色', districts: '全市' },
        { issuingDt: now - 1800000, signal: '台风', level: '黄色', districts: '全市' },
      ],
      canceleds: [],
    },
    periodWxf2: {
      publishDt: now,
      districts: [{ station: '香洲区', weather: '阴天，有阵雨', tmin: 11, tmax: 14, wdDesc: '偏北风', wfDesc: '4到5级' }],
    },
    wxTrend: { issuingDt: now, desc: '受冷空气影响，气温明显下降。' },
    lifeIndexForecast: {
      issuingDt: now,
      lifeIndexArr: [{ type: '晨练', index: 4, levelDesc: '三种气象条件不太好', desc: '不太适宜晨练' }],
    },
    sunMovement: { sunriseDt: now, sunsetDt: now + 36000000 },
    hasCurrentTyphoon: false,
  };
}

test('normalizes warning colors and severity', () => {
  assert.equal(normalizeLevel('黄色'), '黄色');
  assert.equal(levelMeta('红色').weight, 4);
  assert.equal(levelMeta('蓝色').weight, 1);
});

test('wind helpers produce friendly values', () => {
  assert.equal(beaufort(3.3), 2);
  assert.equal(compass(90), '东');
  assert.equal(compass(338), '北');
});

test('normalizes the official payload and sorts the strongest warning first', () => {
  const data = normalizeMet(sampleRaw());
  assert.equal(data.station.name, '珠海站');
  assert.equal(data.station.windDir, '东');
  assert.equal(data.warnings.length, 2);
  assert.equal(data.warnings[0].signal, '台风');
  assert.equal(data.warnings[0].level, '黄色');
  assert.equal(data.districtForecast[0].station, '香洲区');
  assert.equal(data.forecast.length, 7);
  assert.equal(data.typhoon, false);
});

test('official suspension-signal rule covers typhoon yellow/orange/red and rainstorm red', () => {
  assert.equal(isSuspensionSignal({ signal: '台风', level: '黄色' }), true);
  assert.equal(isSuspensionSignal({ signal: '台风', level: '红色' }), true);
  assert.equal(isSuspensionSignal({ signal: '暴雨', level: '橙色' }), false);
  assert.equal(isSuspensionSignal({ signal: '暴雨', level: '红色' }), true);
  assert.equal(isSuspensionSignal({ signal: '寒冷', level: '红色' }), false);
  assert.equal(suspensionWarnings([{ signal: '台风', level: '黄色' }]).length, 1);
});

test('campus brief catches rain, wind, cold and suspension signals', () => {
  const data = normalizeMet(sampleRaw());
  const brief = buildCampusBrief(data, '香洲区');
  assert.match(brief.schoolLine, /带伞|雨伞/);
  assert.match(brief.schoolLine, /外套/);
  assert.equal(brief.hasSuspension, true);
  assert.equal(warningTitle(data.warnings[0]), '台风黄色预警');
  assert.match(brief.homeLine, /学校通知|停课|预警/);
});

test('official guides are available for known warning signals', () => {
  const cold = getGuide({ signal: '寒冷', level: '黄色' });
  assert.ok(cold);
  assert.ok(cold.guide.length > 0);
  assert.match(cold.meaning, /冷空气/);
});

test('weather icons are inline SVG line art', () => {
  assert.match(weatherSvg('阴天，有阵雨，气温下降'), /w-icon--rain/);
  assert.match(weatherSvg('大致天晴，天气寒冷'), /w-icon--sun/);
  assert.match(weatherSvg('多云转晴，初时有小雨'), /w-icon--rain/);
  assert.doesNotMatch(weatherSvg('晴天'), /⛈️|☀️/);
});

test('invalid 9999 station readings are converted to null', () => {
  const raw = sampleRaw();
  raw.nationalAwsArr[0].vis = 9999;
  raw.nationalAwsArr[0].temp = 9999;
  const data = normalizeMet(raw);
  assert.equal(data.station.vis, null);
  assert.equal(data.station.temp, null);
});

test('radar frames are normalized and sorted by time', () => {
  const raw = sampleRaw();
  raw.rdrImgArr = [
    { dt: 2000, uri: '/files/rdr-img/later.gif' },
    { dt: 1000, uri: '/files/rdr-img/earlier.gif' },
    { dt: 3000, uri: '' },
  ];
  const data = normalizeMet(raw);
  assert.deepEqual(
    data.radarFrames.map((frame) => frame.uri),
    ['/files/rdr-img/earlier.gif', '/files/rdr-img/later.gif'],
  );
});
