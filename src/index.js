// Cloudflare Worker: static PWA + /api/briefing route
// It fetches free RSS feeds, filters promo/clickbait articles, scores articles, and returns JSON.
// No paid API key required.

const CATEGORIES = {
  ai_robotics: {
    label: "AI & Robotics",
    weight: 10,
    keywords: ["ai", "artificial intelligence", "robot", "robotics", "humanoid", "soft robot", "machine learning", "automation", "actuator", "openai", "nvidia"],
    feeds: [
      "https://spectrum.ieee.org/feeds/topic/robotics.rss",
      "https://techcrunch.com/category/artificial-intelligence/feed/",
      "https://feeds.arstechnica.com/arstechnica/technology-lab"
    ]
  },
  mechanical_engineering: {
    label: "Mechanical Engineering",
    weight: 9,
    keywords: ["mechanical engineering", "manufacturing", "materials", "3d printing", "fluid dynamics", "aerospace", "solid mechanics", "cfd", "actuator", "drivetrain"],
    feeds: [
      "https://www.nature.com/subjects/mechanical-engineering.rss",
      "https://www.sciencedaily.com/rss/matter_energy/engineering.xml",
      "https://www.sciencedaily.com/rss/computers_math/robotics.xml"
    ]
  },
  semiconductors: {
    label: "Semiconductors",
    weight: 8,
    keywords: ["semiconductor", "chip", "tsmc", "samsung electronics", "sk hynix", "hbm", "gpu", "memory", "foundry"],
    feeds: [
      "https://www.tomshardware.com/feeds/all",
      "https://www.anandtech.com/rss/"
    ]
  },
  economics_finance: {
    label: "Economics & Finance",
    weight: 9,
    keywords: ["stock market", "interest rate", "inflation", "federal reserve", "bank of korea", "bond yields", "earnings", "nasdaq", "s&p 500", "kospi", "exchange rate"],
    feeds: [
      "https://feeds.bbci.co.uk/news/business/rss.xml",
      "https://rss.nytimes.com/services/xml/rss/nyt/Business.xml",
      "https://feeds.marketwatch.com/marketwatch/topstories/"
    ]
  },
  usd_krw: {
    label: "USD/KRW",
    weight: 8,
    keywords: ["usd/krw", "won dollar", "korean won", "dollar index", "exchange rate", "foreign exchange", "fx"],
    feeds: [
      "https://feeds.bbci.co.uk/news/business/rss.xml",
      "https://rss.nytimes.com/services/xml/rss/nyt/Business.xml"
    ]
  },
  korea_business: {
    label: "Korea Business",
    weight: 7,
    keywords: ["korea economy", "samsung", "hyundai", "lg", "sk", "exports", "battery", "shipbuilding", "automotive", "kospi"],
    feeds: [
      "https://www.koreatimes.co.kr/www/rss/biz.xml",
      "https://feeds.bbci.co.uk/news/business/rss.xml"
    ]
  },
  global_business: {
    label: "Global Business",
    weight: 6,
    keywords: ["global markets", "supply chain", "oil prices", "trade", "earnings", "tariffs", "geopolitics"],
    feeds: [
      "https://feeds.bbci.co.uk/news/business/rss.xml",
      "https://rss.nytimes.com/services/xml/rss/nyt/World.xml"
    ]
  }
};

const SOURCE_TRUST = {
  "Nature": 11,
  "Science": 11,
  "IEEE": 11,
  "IEEE Spectrum": 11,
  "ACM": 10,
  "ASME": 10,
  "SAE": 10,
  "Reuters": 9,
  "Bloomberg": 9,
  "Financial Times": 9,
  "Wall Street Journal": 9,
  "BBC": 8,
  "The New York Times": 8,
  "MarketWatch": 7,
  "TechCrunch": 7,
  "Ars Technica": 8,
  "ScienceDaily": 7,
  "Tom's Hardware": 6,
  "AnandTech": 7,
  "The Korea Times": 7,
  "Unknown": 5
};

const PROMO_KEYWORDS = [
  "sponsored", "promoted", "partner content", "affiliate", "we may earn a commission",
  "best deals", "limited time offer", "coupon", "sale", "discount", "buy now",
  "top 10 gadgets", "you won't believe", "one trick", "experts are shocked",
  "everyone is buying", "before you buy"
];

const BLOCKED_TOPICS = ["celebrity", "gossip", "horoscope", "lottery"];

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/api/briefing") {
      const selected = (url.searchParams.get("interests") || "")
        .split(",")
        .map((x) => x.trim())
        .filter((x) => CATEGORIES[x]);

      const interests = selected.length ? selected : Object.keys(CATEGORIES);
      const articles = await collectArticles(interests);
      const currency = await getUsdKrw();

      return json({
        generatedAt: new Date().toISOString(),
        currency,
        articles: articles.slice(0, 12)
      });
    }

    // Serve the PWA static files from Cloudflare Workers Static Assets.
    return env.ASSETS.fetch(request);
  }
};

async function collectArticles(interests) {
  const feeds = new Map();
  interests.forEach((categoryId) => {
    CATEGORIES[categoryId].feeds.forEach((feed) => feeds.set(feed, categoryId));
  });

  const feedResults = await Promise.allSettled([...feeds.entries()].map(([feedUrl, categoryId]) => fetchFeed(feedUrl, categoryId)));
  const raw = feedResults.flatMap((result) => result.status === "fulfilled" ? result.value : []);
  const deduped = dedupeByTitle(raw).filter((article) => !isPromoOrTrash(article));

  const cByField = countBy(deduped, (a) => a.category);

  const scored = deduped.map((article) => {
    const relevance = relevanceScore(article);
    const sourceScore = sourceTrustScore(article.source, article.link);
    const a = similarTopicCount(article, deduped);
    const b = sameTopicCount(article, deduped);
    const c = cByField[article.category] || deduped.length || 1;
    const kamTrustScore = kamTrust(sourceScore, a, b, c);
    const popularity = Math.min(10, b * 2);
    const finalScore = 0.65 * relevance + 0.25 * kamTrustScore + 0.10 * popularity;

    return { ...article, relevance, sourceScore, a, b, c, kamTrustScore, popularity, finalScore };
  });

  return scored
    .filter((a) => a.relevance > 0 || sourceTrustScore(a.source, a.link) >= 8)
    .sort((x, y) => y.finalScore - x.finalScore);
}

async function fetchFeed(feedUrl, categoryId) {
  const res = await fetch(feedUrl, {
    headers: { "User-Agent": "KAMDailyPWA/1.0" },
    cf: { cacheTtl: 900, cacheEverything: true }
  });
  if (!res.ok) return [];
  const xml = await res.text();
  const source = extractSource(xml, feedUrl);
  const items = extractItems(xml).slice(0, 15);
  return items.map((item) => ({
    category: categoryId,
    title: cleanText(item.title),
    link: cleanText(item.link),
    summary: cleanText(item.description || ""),
    published: cleanText(item.pubDate || ""),
    source,
    matchedKeywords: matchedKeywords(`${item.title} ${item.description || ""}`, CATEGORIES[categoryId].keywords)
  })).filter((item) => item.title && item.link);
}

function extractItems(xml) {
  const itemBlocks = [...xml.matchAll(/<item[\s\S]*?<\/item>/gi)].map((m) => m[0]);
  const entryBlocks = itemBlocks.length ? itemBlocks : [...xml.matchAll(/<entry[\s\S]*?<\/entry>/gi)].map((m) => m[0]);
  return entryBlocks.map((block) => ({
    title: tag(block, "title"),
    link: tag(block, "link") || linkHref(block),
    description: tag(block, "description") || tag(block, "summary") || tag(block, "content:encoded"),
    pubDate: tag(block, "pubDate") || tag(block, "published") || tag(block, "updated")
  }));
}

function tag(block, name) {
  const match = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)<\\/${name}>`, "i"));
  return match ? decodeHtml(stripCdata(match[1])) : "";
}

function linkHref(block) {
  const match = block.match(/<link[^>]*href=["']([^"']+)["'][^>]*>/i);
  return match ? decodeHtml(match[1]) : "";
}

function extractSource(xml, feedUrl) {
  const title = cleanText(tag(xml, "title"));
  const host = new URL(feedUrl).hostname.replace(/^www\./, "");
  if (/ieee/i.test(title + host)) return "IEEE Spectrum";
  if (/nature/i.test(title + host)) return "Nature";
  if (/science/i.test(title + host)) return "ScienceDaily";
  if (/bbc/i.test(title + host)) return "BBC";
  if (/nytimes/i.test(title + host)) return "The New York Times";
  if (/marketwatch/i.test(title + host)) return "MarketWatch";
  if (/techcrunch/i.test(title + host)) return "TechCrunch";
  if (/ars/i.test(title + host)) return "Ars Technica";
  if (/koreatimes/i.test(title + host)) return "The Korea Times";
  if (/tomshardware/i.test(title + host)) return "Tom's Hardware";
  if (/anandtech/i.test(title + host)) return "AnandTech";
  return title || host || "Unknown";
}

function stripCdata(text) {
  return String(text || "").replace(/^<!\[CDATA\[/, "").replace(/\]\]>$/, "");
}

function decodeHtml(text) {
  return String(text || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function cleanText(text) {
  return decodeHtml(String(text || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim());
}

function isPromoOrTrash(article) {
  const text = `${article.title} ${article.summary}`.toLowerCase();
  return PROMO_KEYWORDS.some((k) => text.includes(k)) || BLOCKED_TOPICS.some((k) => text.includes(k));
}

function dedupeByTitle(articles) {
  const seen = new Set();
  const result = [];
  for (const article of articles) {
    const key = normalizedTopic(article.title).slice(0, 90);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(article);
    }
  }
  return result;
}

function matchedKeywords(text, keywords) {
  const lower = String(text || "").toLowerCase();
  return keywords.filter((kw) => lower.includes(kw.toLowerCase()));
}

function relevanceScore(article) {
  const cat = CATEGORIES[article.category];
  const matches = matchedKeywords(`${article.title} ${article.summary}`, cat.keywords);
  return Math.min(10, matches.length ? cat.weight * Math.min(1, 0.35 + matches.length * 0.18) : 0);
}

function sourceTrustScore(source, link) {
  const sourceText = `${source || ""} ${link || ""}`.toLowerCase();
  for (const [name, score] of Object.entries(SOURCE_TRUST)) {
    if (sourceText.includes(name.toLowerCase())) return score;
  }
  return SOURCE_TRUST.Unknown;
}

function normalizedTopic(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9가-힣\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2 && !["the", "and", "for", "with", "from", "this", "that", "about"].includes(word))
    .slice(0, 12)
    .join(" ");
}

function jaccard(a, b) {
  const A = new Set(normalizedTopic(a).split(" ").filter(Boolean));
  const B = new Set(normalizedTopic(b).split(" ").filter(Boolean));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  A.forEach((x) => { if (B.has(x)) inter++; });
  return inter / (A.size + B.size - inter);
}

function similarTopicCount(article, all) {
  return all.filter((x) => x.category === article.category && jaccard(x.title, article.title) >= 0.15).length || 1;
}

function sameTopicCount(article, all) {
  return all.filter((x) => x.category === article.category && jaccard(x.title, article.title) >= 0.45).length || 1;
}

function countBy(items, fn) {
  return items.reduce((acc, item) => {
    const key = fn(item);
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function kamTrust(S, a, b, c) {
  if (a <= 0 || c <= 0) return round2(S);
  return round2(0.5 * S + 0.3 * (b / a) * 10 + 0.2 * (a / c) * 10);
}

function round2(n) { return Math.round(n * 100) / 100; }

async function getUsdKrw() {
  try {
    const res = await fetch("https://api.frankfurter.app/latest?from=USD&to=KRW", { cf: { cacheTtl: 1800, cacheEverything: true } });
    if (!res.ok) return null;
    const data = await res.json();
    return { rate: data.rates?.KRW, date: data.date, source: "Frankfurter" };
  } catch {
    return null;
  }
}

function json(data) {
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "max-age=900",
      "access-control-allow-origin": "*"
    }
  });
}
