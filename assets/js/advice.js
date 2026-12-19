import { OFFICIAL_GUIDES } from './guides.js';

const COLOR_ORDER = { 白色: 0, 蓝色: 1, 黄色: 2, 橙色: 3, 红色: 4 };

/** Return the official meaning + defense guide for a warning, if available. */
export function getGuide(warning) {
  const group = OFFICIAL_GUIDES[warning?.signal];
  if (!group) return null;
  return group[warning.level] || null;
}

/** Find the official guide lines specifically mentioning students / schools. */
export function studentGuideLines(warning) {
  const guide = getGuide(warning);
  if (!guide) return [];
  const re = /学生|学校|上学|放学|停课|到校|在校|上课|托育|幼儿园|户外集体活动|户外活动/;
  return guide.guide.filter((line) => re.test(line));
}

/**
 * Short, high-school-oriented actions. These are editorial summaries, not a
 * replacement for the official guidance shown on the warning detail.
 */
export function campusTips(warning) {
  const { signal, level } = warning;
  switch (signal) {
    case '台风':
      if (level === '黄色') {
        return [
          '台风黄色预警属于停课信号：未启程上学的同学不必到校，上学、放学途中的同学就近到安全场所暂避。',
          '留意学校、班主任和公交的最新通知；不要在广告牌、树下、海边和临时搭建物旁停留。',
        ];
      }
      if (level === '橙色' || level === '红色') {
        return [
          '橙色、红色台风预警下不要外出，留在安全场所，按学校和家长的通知行动。',
          '远离海边、桥上、广告牌、玻璃门窗和临时搭建物；台风经过时风力可能短暂减弱，不要放松警惕。',
        ];
      }
      return ['关注官方台风消息；留意学校是否发布停课、延迟上学或调整上下学时间的通知。'];

    case '暴雨':
      if (level === '红色') {
        return [
          '暴雨红色预警属于停课信号：未启程上学的同学不必到校，已在校的同学按学校安排留在安全场所。',
          '不要涉水经过低洼路段、地下通道和积水路面；不要靠近山塘、边坡和河道。',
        ];
      }
      if (level === '橙色') {
        return [
          '暴雨橙色预警期间学生可以延迟上学；上学、放学途中就近到安全场所暂避。',
          '不要强行通过积水路段，避免靠近井盖、边坡和临时构筑物；留意学校通知。',
        ];
      }
      return ['视雨情实况可以延迟上学；带伞、穿防滑鞋，避开低洼积水路段，并留意学校通知。'];

    case '寒冷':
      return [
        '校服里加一件保暖层，早读、晚自习和骑车上下学时尤其注意防风保暖。',
        '使用燃气热水器或取暖设备时一定保持通风，谨防一氧化碳中毒。',
      ];

    case '强季风':
      return [
        '骑车上学的同学要注意横风，特别是桥上、海边和空旷路段；必要时改乘公交或请家长接送。',
        '远离广告牌、临时搭建物和易被吹落的物品；体育课和户外活动听从老师安排。',
      ];

    case '雷雨大风':
      return [
        '及时停止户外活动，不在操场、树下、旗杆、广告牌和水边停留。',
        '尽快进入有防雷设施的安全室内，关好门窗，远离窗户和金属物品。',
      ];

    case '雷电':
      return [
        '不在操场、大树下、水边或空旷高地上停留，尽快进入有防雷设施的室内。',
        '收起球拍、金属杆等物品，远离金属栏杆；不要使用有线电话或靠近窗边。',
      ];

    case '高温':
      return [
        '带好水，戴帽子或打伞；体育课、大课间尽量避开午后暴晒时段。',
        '出现头晕、恶心、心慌时立即到阴凉处休息并告诉老师或同学，必要时就医。',
      ];

    case '大雾':
      return [
        '能见度较低，步行和骑车要减速慢行，提前出门，不要闯红灯。',
        '骑车可开启车灯并穿亮色衣物；上下学路上特别注意路口和横穿马路。',
      ];

    case '道路结冰':
      return [
        '步行小步慢走，上下台阶和坡道扶好扶手；骑车和跑步注意防滑。',
        '提前出门，不要追逐打闹；如道路结冰严重，听从学校和家长安排。',
      ];

    case '冰雹':
      return [
        '尽快进入室内，远离窗户、玻璃顶棚和简易棚架。',
        '如正在室外，先保护头部，避开广告牌和树木，不要停留在大树或屋檐下。',
      ];

    case '森林火险':
      return [
        '不带火种进山、进林区，不在草坪和林地用火或烧烤。',
        '发现火情立即离开危险区域并告诉大人，必要时拨打 119。',
      ];

    case '灰霾天气':
      return [
        '减少户外剧烈运动，体育课和大课间可向老师建议调整。',
        '上下学可佩戴口罩，敏感体质的同学更要注意防护。',
      ];

    default:
      return ['关注珠海市气象局后续更新，按学校、班主任和家长的正式通知行动。'];
  }
}

/** Official Zhuhai suspension-signal rule used by the app. */
export function isSuspensionSignal(warning) {
  if (warning.signal === '台风') return ['黄色', '橙色', '红色'].includes(warning.level);
  if (warning.signal === '暴雨') return warning.level === '红色';
  return false;
}

export function suspensionWarnings(warnings = []) {
  return warnings.filter(isSuspensionSignal);
}

/** A short warning title like “寒冷黄色预警”. */
export function warningTitle(warning) {
  return `${warning.signal}${warning.level}预警`;
}

/**
 * A simple editorial brief for the “校园简报” card. It is intentionally based
 * on today's official forecast + current warnings, never minute-level data.
 */
export function buildCampusBrief(data, district) {
  const today = data.today || {};
  const warnings = data.warnings || [];
  const min = today.minTemp;
  const max = today.maxTemp;
  const desc = today.wxDesc || '天气信息更新中';
  const tempRange =
    Number.isFinite(min) && Number.isFinite(max) ? `${min}～${max}°C` : '';
  const tags = [];
  const tips = [];

  if (/雨/.test(desc)) {
    tags.push({ icon: '☂️', label: '带伞' });
    tips.push('带上雨伞，尽量穿防滑鞋');
  }
  if (/雷/.test(desc) || warnings.some((w) => w.signal === '雷电' || w.signal === '雷雨大风')) {
    tags.push({ icon: '⛈️', label: '防雷' });
    tips.push('遇到雷电不要停留在操场或树下');
  }
  if ((Number.isFinite(min) && min <= 13) || /冷|寒/.test(desc) || warnings.some((w) => w.signal === '寒冷')) {
    tags.push({ icon: '🧥', label: '加外套' });
    tips.push('校服里加一件保暖外套');
  }
  if ((Number.isFinite(max) && max >= 30) || /热|高温/.test(desc) || warnings.some((w) => w.signal === '高温')) {
    tags.push({ icon: '💧', label: '防暑' });
    tips.push('带水、注意防晒');
  }
  if (
    warnings.some((w) => ['强季风', '台风', '雷雨大风'].includes(w.signal)) ||
    /6到|7到|8到|9到|10到/.test(today.landWsDesc || '')
  ) {
    tags.push({ icon: '💨', label: '防风' });
    tips.push('骑车注意横风，远离广告牌和临时搭建物');
  }
  if (/晴/.test(desc) && !/雨/.test(desc) && Number.isFinite(max) && max >= 20) {
    tags.push({ icon: '😎', label: '防晒' });
  }

  // Omit obviously repetitive tag combinations while keeping the first one.
  const uniqueTags = [];
  const seen = new Set();
  for (const tag of tags) {
    if (!seen.has(tag.label)) {
      seen.add(tag.label);
      uniqueTags.push(tag);
    }
  }

  const schoolLine = tips.length
    ? `${desc}${tempRange ? `，${tempRange}` : ''}。${tips.join('；')}。`
    : `${desc}${tempRange ? `，${tempRange}` : ''}。天气相对平稳，照常上学，注意交通安全。`;

  const suspension = suspensionWarnings(warnings);
  let homeLine;
  if (suspension.length) {
    homeLine = `检测到${suspension.map(warningTitle).join('、')}：请按学校通知执行，放学路上注意安全，必要时就近避险。`;
  } else if (warnings.some((w) => ['台风', '暴雨', '强季风', '雷雨大风', '雷电'].includes(w.signal))) {
    homeLine = '放学后尽快回家，避开积水、广告牌、树下和海边；留意官方最新预警。';
  } else if (/雨/.test(desc)) {
    homeLine = '预报有雨，放学路上带好雨具，不涉水、不靠近边坡和河道。';
  } else if (/冷|寒/.test(desc) || (Number.isFinite(min) && min <= 13)) {
    homeLine = '气温偏低，放学前把外套穿好，注意保暖，晚自习回家路上小心。';
  } else {
    homeLine = '放学注意交通安全，回家后留意天气变化。';
  }

  return {
    schoolLine,
    homeLine,
    tags: uniqueTags,
    hasSuspension: suspension.length > 0,
    suspension,
    districtName: district || '',
    generatedFrom: '今日官方预报 + 当前预警',
  };
}

const WEATHER_SVG = {
  sun: `
    <circle cx="12" cy="12" r="4.1"></circle>
    <path d="M12 2.6v2.3M12 19.1v2.3M2.6 12h2.3M19.1 12h2.3M5.4 5.4l1.6 1.6M17 17l1.6 1.6M18.6 5.4 17 7M7 17l-1.6 1.6"></path>`,
  cloud: `
    <path d="M6.2 18h11.1a4.2 4.2 0 0 0 .7-8.3A6.2 6.2 0 0 0 6.2 9.7 4.6 4.6 0 0 0 6.2 18Z"></path>`,
  partly: `
    <circle cx="15.2" cy="8.4" r="3"></circle>
    <path d="M15.2 3.5v1.3M20.1 8.4h1.3M18.7 5l.9.9M11.7 5l-.9.9M18.7 11.8l.9-.9"></path>
    <path d="M5.8 19.2h10.1a3.8 3.8 0 0 0 .6-7.55 5.7 5.7 0 0 0-10.6 0 4 4 0 0 0-.1 7.55Z"></path>`,
  rain: `
    <path d="M6.2 17.3h11.1a4.2 4.2 0 0 0 .7-8.3A6.2 6.2 0 0 0 6.2 9 4.6 4.6 0 0 0 6.2 17.3Z"></path>
    <path d="M8.4 20v2M12 20v2.4M15.6 20v2"></path>`,
  thunder: `
    <path d="M6.2 17.1h11.1a4.2 4.2 0 0 0 .7-8.3A6.2 6.2 0 0 0 6.2 8.8 4.6 4.6 0 0 0 6.2 17.1Z"></path>
    <path d="M12.7 18.4 10.9 21.4h2.1l-1.1 2.2 3.1-3.8h-2.1l1.2-1.4Z" fill="currentColor" stroke="none"></path>`,
  snow: `
    <path d="M6.2 17.1h11.1a4.2 4.2 0 0 0 .7-8.3A6.2 6.2 0 0 0 6.2 8.8 4.6 4.6 0 0 0 6.2 17.1Z"></path>
    <circle cx="8.4" cy="20.7" r=".8" fill="currentColor" stroke="none"></circle>
    <circle cx="12" cy="21.5" r=".8" fill="currentColor" stroke="none"></circle>
    <circle cx="15.6" cy="20.7" r=".8" fill="currentColor" stroke="none"></circle>`,
  fog: `
    <path d="M4 9h11.2a2.1 2.1 0 1 0-1.9-3M4 13h15a2 2 0 1 1-1.8 2.7M4 17h9a2.1 2.1 0 1 1-1.9 3M4 5h5"></path>`,
  wind: `
    <path d="M3 8h11.4a2.4 2.4 0 1 0-2.2-3.4M3 12h16.2a2.3 2.3 0 1 1-2.1 3.2M3 16h8.2a2.1 2.1 0 1 1-1.9 3"></path>`,
};

/**
 * Monochrome line weather icon, inspired by the icon-first layouts used by
 * weather apps. The app supplies the colour via `currentColor`.
 */
export function weatherSvg(text = '') {
  const t = String(text);
  let kind = 'cloud';
  if (/雷/.test(t)) kind = 'thunder';
  else if (/雪/.test(t)) kind = 'snow';
  else if (/雨/.test(t)) kind = 'rain';
  else if (/雾|霾/.test(t)) kind = 'fog';
  else if (/晴/.test(t) && /云/.test(t)) kind = 'partly';
  else if (/晴/.test(t)) kind = 'sun';
  else if (/风/.test(t)) kind = 'wind';
  else if (/阴|云/.test(t)) kind = 'cloud';

  return `<svg class="w-icon w-icon--${kind}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${WEATHER_SVG[kind]}</svg>`;
}

export function lifeIcon(type = '') {
  if (type.includes('穿衣')) return '🧥';
  if (type.includes('紫外')) return '🕶️';
  if (type.includes('晨练')) return '🏃';
  if (type.includes('舒适')) return '🌡️';
  if (type.includes('火险')) return '🔥';
  if (type.includes('洗车')) return '🚗';
  return '🌤️';
}

export function levelWeight(level) {
  return COLOR_ORDER[level] ?? -1;
}
