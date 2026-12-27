/** A word, or a number that may have been spoken as several words. */
export interface Token {
  text: string;
  value?: number;
}

const EN_ONES: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19,
};
const EN_TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const EN_SCALES: Record<string, number> = { thousand: 1000, million: 1_000_000 };

const SW_ONES: Record<string, number> = {
  sifuri: 0, moja: 1, mmoja: 1, kimoja: 1, mbili: 2, wawili: 2, mawili: 2, viwili: 2, miwili: 2,
  tatu: 3, watatu: 3, matatu: 3, vitatu: 3, mitatu: 3, nne: 4, wanne: 4, manne: 4, vinne: 4, minne: 4,
  tano: 5, watano: 5, matano: 5, vitano: 5, mitano: 5, sita: 6, saba: 7, nane: 8, wanane: 8, manane: 8,
  vinane: 8, minane: 8, tisa: 9,
};
const SW_TENS: Record<string, number> = {
  kumi: 10, ishirini: 20, thelathini: 30, arobaini: 40, arubaini: 40, hamsini: 50, sitini: 60,
  sabini: 70, themanini: 80, tisini: 90,
};
const SW_SCALES: Record<string, number> = { milioni: 1_000_000, laki: 100_000, elfu: 1000 };

type Parsed = { value: number; next: number } | null;
const literal = (word: string | undefined) => (word && /^\d+(\.\d+)?$/.test(word) ? Number(word) : null);

function englishSmall(w: string[], i: number): Parsed {
  const digits = literal(w[i]);
  if (digits !== null) return { value: digits, next: i + 1 };
  const word = w[i] ?? "";
  if (word in EN_TENS) {
    const one = EN_ONES[w[i + 1] ?? ""];
    const hasOne = one !== undefined && one > 0 && one < 10;
    return { value: EN_TENS[word]! + (hasOne ? one : 0), next: i + (hasOne ? 2 : 1) };
  }
  if (!(word in EN_ONES)) return null;
  const value = EN_ONES[word]!;
  // "one fifty" is how many people say 150.
  if (value > 0 && value < 10 && (w[i + 1] ?? "") in EN_TENS) {
    const rest = englishSmall(w, i + 1)!;
    return { value: value * 100 + rest.value, next: rest.next };
  }
  return { value, next: i + 1 };
}

function englishGroup(w: string[], i: number): Parsed {
  let start = i;
  if (w[i] === "a" && ["hundred", "thousand", "million"].includes(w[i + 1] ?? "")) start = i + 1;
  const small = englishSmall(w, start);
  let value = small?.value ?? 1;
  let next = small?.next ?? start;
  if (w[next] === "hundred") {
    value *= 100;
    next += 1;
    const rest = englishSmall(w, w[next] === "and" ? next + 1 : next);
    if (rest && rest.value < 100) return { value: value + rest.value, next: rest.next };
    return { value, next };
  }
  if (!small && !((w[next] ?? "") in EN_SCALES)) return null;
  return { value, next };
}

function english(w: string[], i: number): Parsed {
  if (w[i] === "half") return { value: 0.5, next: w[i + 1] === "a" ? i + 2 : i + 1 };
  if (w[i] === "a" && w[i + 1] === "half") return { value: 0.5, next: i + 2 };
  if (w[i] === "a" && w[i + 1] === "quarter") return { value: 0.25, next: i + 2 };
  if (w[i] === "a" && w[i + 1] === "dozen") return { value: 12, next: i + 2 };
  let total = 0;
  let at = i;
  for (;;) {
    const from = at > i && w[at] === "and" ? at + 1 : at;
    const group = englishGroup(w, from);
    if (!group || (at > i && group.value >= 1000)) break;
    const scale = EN_SCALES[w[group.next] ?? ""];
    if (scale) {
      total += group.value * scale;
      at = group.next + 1;
      continue;
    }
    total += group.value;
    at = group.next;
    break;
  }
  if (at === i) return null;
  if (w[at] === "dozen") return { value: total * 12, next: at + 1 };
  if (w[at] === "and" && w[at + 1] === "half") return { value: total + 0.5, next: at + 2 };
  if (w[at] === "and" && w[at + 1] === "a" && w[at + 2] === "half") return { value: total + 0.5, next: at + 3 };
  return { value: total, next: at };
}

function swahiliSmall(w: string[], i: number): Parsed {
  const digits = literal(w[i]);
  if (digits !== null) return { value: digits, next: i + 1 };
  const word = w[i] ?? "";
  if (word in SW_TENS) {
    const one = w[i + 1] === "na" ? SW_ONES[w[i + 2] ?? ""] : undefined;
    return one ? { value: SW_TENS[word]! + one, next: i + 3 } : { value: SW_TENS[word]!, next: i + 1 };
  }
  return word in SW_ONES ? { value: SW_ONES[word]!, next: i + 1 } : null;
}

function swahiliHundreds(w: string[], i: number): Parsed {
  if (w[i] !== "mia") return swahiliSmall(w, i);
  const times = SW_ONES[w[i + 1] ?? ""] ?? literal(w[i + 1]);
  const many = times !== null && times !== undefined && times > 0 && times < 10;
  const value = 100 * (many ? times : 1);
  const next = i + (many ? 2 : 1);
  const rest = swahiliSmall(w, w[next] === "na" ? next + 1 : next);
  return rest && rest.value < 100 ? { value: value + rest.value, next: rest.next } : { value, next };
}

function swahili(w: string[], i: number): Parsed {
  if (w[i] === "nusu") return { value: 0.5, next: i + 1 };
  if (w[i] === "robo") return { value: 0.25, next: i + 1 };
  let total = 0;
  let at = i;
  let ceiling = Infinity;
  for (;;) {
    const from = at > i && w[at] === "na" ? at + 1 : at;
    const scale = SW_SCALES[w[from] ?? ""];
    if (scale && scale < ceiling) {
      const times = swahiliHundreds(w, from + 1);
      total += scale * (times?.value ?? 1);
      at = times?.next ?? from + 1;
      ceiling = scale;
      continue;
    }
    const rest = swahiliHundreds(w, from);
    if (rest && rest.value < ceiling) {
      total += rest.value;
      at = rest.next;
    }
    break;
  }
  if (at === i) return null;
  if (w[at] === "na" && w[at + 1] === "nusu") return { value: total + 0.5, next: at + 2 };
  return { value: total, next: at };
}

/** Kiswahili that speech recognition writes as one word, or splits, in the way real phones do it. */
const DIGIT = "moja|mbili|tatu|nne|tano|sita|saba|nane|tisa";
const MISHEARD: [RegExp, string][] = [
  [new RegExp(`\\bmi ?y?a ?(${DIGIT})\\b`, "g"), "mia $1"],
  [new RegExp(`\\belfu(${DIGIT})\\b`, "g"), "elfu $1"],
  [/\b(nime uza|nimezuza|nimeza)\b/g, "nimeuza"],
  [/\b(nime tumia|nimetomia)\b/g, "nimetumia"],
  [/\banadeni\b/g, "ana deni"],
];

/** Lower-cases, removes accents and punctuation, and separates digits from letters. Commas stay. */
export function words(text: string): string[] {
  const plain = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['\u2019`]/g, "")
    .replace(/(\d),(?=\d{3}\b)/g, "$1")
    .replace(/\/=|\/-/g, " ")
    .replace(/\b1\/2\b/g, " half ")
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/([a-z])(\d)/g, "$1 $2")
    .replace(/\.(?!\d)/g, " ")
    .replace(/,/g, " , ")
    .replace(/[^a-z0-9., ]+/g, " ")
    .replace(/\s+/g, " ");
  return MISHEARD.reduce((said, [heard, meant]) => said.replace(heard, meant), plain).split(" ").filter(Boolean);
}

/** Splits text into words and turns each spoken number, in either language, into one token. */
export function tokenize(text: string): Token[] {
  const w = words(text);
  const tokens: Token[] = [];
  for (let i = 0; i < w.length; ) {
    const en = english(w, i);
    const sw = swahili(w, i);
    const best = (sw?.next ?? 0) > (en?.next ?? 0) ? sw : en;
    if (best) {
      tokens.push({ text: w.slice(i, best.next).join(" "), value: best.value });
      i = best.next;
    } else {
      tokens.push({ text: w[i]! });
      i += 1;
    }
  }
  return tokens;
}
