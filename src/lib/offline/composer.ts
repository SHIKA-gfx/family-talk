export interface MenuSlotItem {
  id: string;
  ko: string;
  vi: string;
  viUnit: string;
  viPron: string;
  en: string;
  enPlural: string;
}

export interface ModifierOption {
  id: string;
  ko: string;
  vi: string;
  viPron: string;
  en: string;
}

export const COMPOSER_ITEMS: MenuSlotItem[] = [
  {
    id: "pho",
    ko: "소고기 쌀국수",
    vi: "phở bò",
    viUnit: "tô",
    viPron: "또 퍼 보",
    en: "beef pho",
    enPlural: "bowls of beef pho",
  },
  {
    id: "banhmi",
    ko: "반미",
    vi: "bánh mì",
    viUnit: "ổ",
    viPron: "오 반 미",
    en: "banh mi",
    enPlural: "banh mi sandwiches",
  },
  {
    id: "buncha",
    ko: "분짜",
    vi: "bún chả",
    viUnit: "phần",
    viPron: "펀 분 짜",
    en: "bun cha",
    enPlural: "orders of bun cha",
  },
  {
    id: "banhxeo",
    ko: "반쎄오",
    vi: "bánh xèo",
    viUnit: "cái",
    viPron: "까이 반 쎄오",
    en: "banh xeo",
    enPlural: "banh xeo pancakes",
  },
  {
    id: "fried-rice",
    ko: "해산물 볶음밥",
    vi: "cơm chiên hải sản",
    viUnit: "đĩa",
    viPron: "디어 껌 찌엔 하이 싼",
    en: "seafood fried rice",
    enPlural: "plates of seafood fried rice",
  },
  {
    id: "sua-da",
    ko: "연유 아이스커피",
    vi: "cà phê sữa đá",
    viUnit: "ly",
    viPron: "리 까페 쓰어 다",
    en: "iced milk coffee",
    enPlural: "iced milk coffees",
  },
  {
    id: "coconut-coffee",
    ko: "코코넛 커피",
    vi: "cà phê cốt dừa",
    viUnit: "ly",
    viPron: "리 까페 꼿 즈어",
    en: "coconut coffee",
    enPlural: "coconut coffees",
  },
  {
    id: "mango-juice",
    ko: "망고 주스",
    vi: "sinh tố xoài",
    viUnit: "ly",
    viPron: "리 신 또 쏘아이",
    en: "mango smoothie",
    enPlural: "mango smoothies",
  },
  {
    id: "beer",
    ko: "맥주",
    vi: "bia",
    viUnit: "lon",
    viPron: "론 비어",
    en: "beer",
    enPlural: "beers",
  },
  {
    id: "water",
    ko: "생수",
    vi: "nước suối",
    viUnit: "chai",
    viPron: "짜이 느억 수오이",
    en: "bottled water",
    enPlural: "bottles of water",
  },
];

export const COMPOSER_MODIFIERS: ModifierOption[] = [
  {
    id: "no-cilantro",
    ko: "고수 빼고",
    vi: "không rau mùi",
    viPron: "콩 자우 무이",
    en: "no cilantro",
  },
  {
    id: "no-scallion",
    ko: "파 빼고",
    vi: "không hành",
    viPron: "콩 한",
    en: "no green onion",
  },
  {
    id: "less-spicy",
    ko: "덜 맵게",
    vi: "ít cay",
    viPron: "잇 까이",
    en: "less spicy",
  },
  {
    id: "no-ice",
    ko: "얼음 빼고",
    vi: "không đá",
    viPron: "콩 다",
    en: "no ice",
  },
  {
    id: "less-sweet",
    ko: "덜 달게",
    vi: "ít đường",
    viPron: "잇 드엉",
    en: "less sweet",
  },
  {
    id: "takeout",
    ko: "포장으로",
    vi: "mang về",
    viPron: "망 베",
    en: "to go",
  },
];

const VI_NUMS: Record<number, { word: string; pron: string }> = {
  1: { word: "một", pron: "못" },
  2: { word: "hai", pron: "하이" },
  3: { word: "ba", pron: "바" },
  4: { word: "bốn", pron: "본" },
  5: { word: "năm", pron: "남" },
  6: { word: "sáu", pron: "싸우" },
};

export interface ComposedSentence {
  ko: string;
  vi: string;
  viPronunciation: string;
  en: string;
}

export function composeOrderSentence(
  itemId: string,
  quantity: number,
  modifierIds: string[]
): ComposedSentence {
  const item = COMPOSER_ITEMS.find((i) => i.id === itemId) || COMPOSER_ITEMS[0];
  const qty = Math.max(1, Math.min(6, quantity));
  const num = VI_NUMS[qty] || VI_NUMS[1];
  const mods = COMPOSER_MODIFIERS.filter((m) => modifierIds.includes(m.id));

  const koMods = mods.length > 0 ? `${mods.map((m) => m.ko).join(", ")} ` : "";
  const viMods = mods.length > 0 ? `, ${mods.map((m) => m.vi).join(", ")}` : "";
  const pronMods = mods.length > 0 ? `, ${mods.map((m) => m.viPron).join(", ")}` : "";
  const enMods = mods.length > 0 ? ` (${mods.map((m) => m.en).join(", ")})` : "";

  return {
    ko: `${koMods}${item.ko} ${qty}개 주세요.`,
    vi: `Cho tôi ${num.word} ${item.viUnit} ${item.vi}${viMods} ạ.`,
    viPronunciation: `쪼 또이 ${num.pron} ${item.viPron}${pronMods} 아`,
    en: `I'd like ${qty === 1 ? `one ${item.en}` : `${qty} ${item.enPlural}`}${enMods}, please.`,
  };
}

export function formatVnd(amount: number): string {
  return `${Math.max(0, Math.round(amount)).toLocaleString("ko-KR")}₫`;
}

export function formatVndKoreanUnit(amount: number): string {
  if (amount <= 0) return "0동";
  const man = amount / 10000;
  if (man >= 1) {
    return `${Number.isInteger(man) ? man : man.toFixed(1)}만 동`;
  }
  return `${amount.toLocaleString("ko-KR")}동`;
}

export function vndToKrw(vnd: number, krwPer10kVnd = 550): number {
  return Math.round((vnd / 10000) * krwPer10kVnd);
}

export function composeBargainSentences(vndAmount: number): {
  askPrice: ComposedSentence;
  payNow: ComposedSentence;
} {
  const formatted = Math.max(0, Math.round(vndAmount)).toLocaleString("en-US");
  const kUnit = formatVndKoreanUnit(vndAmount);
  const kShort = `${Math.round(vndAmount / 1000)} nghìn`;
  const kShortPron = `${Math.round(vndAmount / 1000)} 응인`;

  return {
    askPrice: {
      ko: `이거 ${kUnit}(${formatted}동)에 해주실 수 있나요?`,
      vi: `Cái này ${formatted} đồng (${kShort}) được không ạ?`,
      viPronunciation: `까이 나이 ${kShortPron} 동 드억 콩 아?`,
      en: `Could you do ${formatted} VND for this?`,
    },
    payNow: {
      ko: `${kUnit}(${formatted}동) 여기 있습니다.`,
      vi: `Gửi bạn ${formatted} đồng ạ.`,
      viPronunciation: `그이 반 ${kShortPron} 동 아`,
      en: `Here is ${formatted} VND.`,
    },
  };
}
