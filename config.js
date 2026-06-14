// KAM Daily MVP configuration.
// Edit this file to change default categories, weights, and source scores.

const KAM_CONFIG = {
  defaultSettings: {
    deliveryTime: "11:00",
    timezone: "Asia/Seoul",
    notifications: false,
    interests: [
      "ai_robotics",
      "mechanical_engineering",
      "semiconductors",
      "economics_finance",
      "usd_krw",
      "korea_business",
      "global_business"
    ]
  },

  categories: {
    ai_robotics: {
      label: "AI & Robotics",
      weight: 10,
      keywords: ["ai", "artificial intelligence", "robot", "robotics", "humanoid", "soft robot", "machine learning", "automation", "actuator", "openai", "nvidia"]
    },
    mechanical_engineering: {
      label: "Mechanical Engineering",
      weight: 9,
      keywords: ["mechanical engineering", "manufacturing", "materials", "3d printing", "fluid dynamics", "aerospace", "solid mechanics", "cfd", "actuator", "drivetrain"]
    },
    semiconductors: {
      label: "Semiconductors",
      weight: 8,
      keywords: ["semiconductor", "chip", "tsmc", "samsung electronics", "sk hynix", "hbm", "gpu", "memory", "foundry"]
    },
    economics_finance: {
      label: "Economics & Finance",
      weight: 9,
      keywords: ["stock market", "interest rate", "inflation", "federal reserve", "bank of korea", "bond yields", "earnings", "nasdaq", "s&p 500", "kospi", "exchange rate"]
    },
    usd_krw: {
      label: "USD/KRW",
      weight: 8,
      keywords: ["usd/krw", "won dollar", "korean won", "dollar index", "exchange rate", "foreign exchange", "fx"]
    },
    korea_business: {
      label: "Korea Business",
      weight: 7,
      keywords: ["korea economy", "samsung", "hyundai", "lg", "sk", "exports", "battery", "shipbuilding", "automotive", "kospi"]
    },
    global_business: {
      label: "Global Business",
      weight: 6,
      keywords: ["global markets", "supply chain", "oil prices", "trade", "earnings", "tariffs", "geopolitics"]
    }
  },

  sourceTrust: {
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
    "Ars Technica": 8,
    "The Verge": 7,
    "TechCrunch": 7,
    "Unknown": 5
  }
};
