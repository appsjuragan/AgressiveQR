// ============================================================
// ULTRA QR COMPRESSION DICTIONARY
// ============================================================
// Primary entries:  0x80–0xFD  (126 single-byte codes)
// Extended entries: 0xFE+0x00–0x7F (128 two-byte codes)
// Total: 254 entries
// ============================================================

const c = (n: number) => String.fromCharCode(n);

// ── PRIMARY ENTRIES (1-byte codes, 0x80-0xFD) ─────────────

const primary: [string, number][] = [
  // ====== FULL URL PREFIXES (saves 13-46 bytes each) ======
  ["https://play.google.com/store/apps/details?id=", 0x80],
  ["https://www.youtube.com/watch?v=", 0x81],
  ["https://maps.google.com/?q=", 0x82],
  ["https://www.instagram.com/", 0x83],
  ["https://www.facebook.com/", 0x84],
  ["https://linkedin.com/in/", 0x85],
  ["https://github.com/", 0x86],
  ["https://twitter.com/", 0x87],
  ["https://youtube.com/", 0x88],
  ["https://instagram.com/", 0x89],
  ["https://facebook.com/", 0x8A],
  ["https://t.me/", 0x8B],
  ["https://x.com/", 0x8C],
  ["https://wa.me/", 0x8D],

  // ====== PROTOCOL + WWW ======
  ["https://www.", 0x8E],
  ["http://www.", 0x8F],

  // ====== PROTOCOLS ======
  ["https://", 0x90],
  ["http://", 0x91],
  ["mailto:", 0x92],
  ["tel:", 0x93],
  ["sms:", 0x94],
  ["geo:", 0x95],
  ["ftp://", 0x96],

  // ====== TLDs ======
  [".com", 0x97],
  [".org", 0x98],
  [".net", 0x99],
  [".io", 0x9A],
  [".co", 0x9B],
  [".uk", 0x9C],
  [".de", 0x9D],
  [".fr", 0x9E],
  [".jp", 0x9F],
  [".cn", 0xA0],
  [".ru", 0xA1],
  [".edu", 0xA2],
  [".gov", 0xA3],
  [".app", 0xA4],
  [".dev", 0xA5],
  [".me", 0xA6],

  // ====== vCard COMPOUND FIELDS (uppercase) ======
  ["TEL;TYPE=CELL:", 0xA7],
  ["TEL;TYPE=WORK:", 0xA8],
  ["TEL;TYPE=HOME:", 0xA9],
  ["TEL;TYPE=VOICE:", 0xAA],
  ["EMAIL;TYPE=WORK:", 0xAB],
  ["EMAIL;TYPE=HOME:", 0xAC],
  ["ADR;TYPE=WORK:", 0xAD],
  ["ADR;TYPE=HOME:", 0xAE],

  // ====== vCard SIMPLE FIELDS ======
  ["BEGIN:VCARD", 0xAF],
  ["END:VCARD", 0xB0],
  ["VERSION:4.0", 0xB1],
  ["VERSION:3.0", 0xB2],
  ["VERSION:2.1", 0xB3],
  ["FN:", 0xB4],
  ["TEL:", 0xB5],
  ["EMAIL:", 0xB6],
  ["URL:", 0xB7],
  ["ORG:", 0xB8],
  ["TITLE:", 0xB9],
  ["ADR:", 0xBA],
  ["NOTE:", 0xBB],
  ["BDAY:", 0xBC],
  ["PHOTO;", 0xBD],
  ["REV:", 0xBE],
  ["NICKNAME:", 0xBF],
  ["ROLE:", 0xC0],
  ["GEO:", 0xC1],
  ["N:", 0xC2],

  // ====== vEvent / vCal ======
  ["BEGIN:VCALENDAR", 0xC3],
  ["END:VCALENDAR", 0xC4],
  ["BEGIN:VEVENT", 0xC5],
  ["END:VEVENT", 0xC6],
  ["DTSTART:", 0xC7],
  ["DTEND:", 0xC8],
  ["SUMMARY:", 0xC9],
  ["LOCATION:", 0xCA],
  ["DESCRIPTION:", 0xCB],

  // ====== WiFi ======
  ["WIFI:T:WPA2;S:", 0xCC],
  ["WIFI:T:WPA;S:", 0xCD],
  ["WIFI:T:WEP;S:", 0xCE],
  ["WIFI:T:nopass;S:", 0xCF],
  ["WIFI:", 0xD0],
  [";H:true;;", 0xD1],
  [";H:false;;", 0xD2],
  [";P:", 0xD3],

  // ====== EMAIL DOMAINS ======
  ["@protonmail.com", 0xD4],
  ["@outlook.com", 0xD5],
  ["@hotmail.com", 0xD6],
  ["@icloud.com", 0xD7],
  ["@gmail.com", 0xD8],
  ["@yahoo.com", 0xD9],
  ["@live.com", 0xDA],
  ["@mail.com", 0xDB],

  // ====== URL PATHS ======
  ["?utm_campaign=", 0xDC],
  ["?utm_source=", 0xDD],
  ["?utm_medium=", 0xDE],
  ["/index.html", 0xDF],
  ["/search?q=", 0xE0],
  ["/contact", 0xE1],
  ["/signup", 0xE2],
  ["/about", 0xE3],
  ["/login", 0xE4],
  ["/api/", 0xE5],
  ["?id=", 0xE6],
  ["&page=", 0xE7],

  // ====== COMMON SEQUENCES ======
  ["\r\n", 0xE8],
  ["BEGIN:", 0xE9],
  ["END:", 0xEA],
  ["TYPE=", 0xEB],
  ["www.", 0xEC],
  [";type=INTERNET;type=WORK;type=pref:", 0xED],
  [";type=HOME;type=pref:", 0xEE],
  [";type=WORK;type=pref:", 0xEF],
  [";type=pref:", 0xF0],
  [";type=WORK:", 0xF1],
  [";type=CELL:", 0xF2],
  [";type=HOME:", 0xF3],
  [";type=", 0xF4],
  ["type=", 0xF5],
  ["X-ABLabel:", 0xF6],
  ["CATEGORIES:", 0xF7],
  ["X-ABADR:", 0xF8],
  ["\nitem", 0xF9],

  // ====== COUNTRY CODES ======
  ["+62", 0xFA],
  ["+44", 0xFB],
  ["+81", 0xFC],
  ["+1", 0xFD],
];

// ── EXTENDED ENTRIES (2-byte codes, 0xFE + 0x00-0x7F) ─────
// Second byte restricted to 0x00-0x7F to avoid collision with primary codes.

const extended: [string, number][] = [
  // ====== COMMON EMOJI (saves 2-3 bytes each) ======
  ["😀", 0x00], ["😃", 0x01], ["😄", 0x02], ["😁", 0x03],
  ["😆", 0x04], ["😅", 0x05], ["🤣", 0x06], ["😂", 0x07],
  ["🙂", 0x08], ["😊", 0x09], ["😇", 0x0A], ["🥰", 0x0B],
  ["😍", 0x0C], ["🤩", 0x0D], ["😘", 0x0E], ["😋", 0x0F],
  ["😎", 0x10], ["🤗", 0x11], ["🤔", 0x12], ["😏", 0x13],
  ["😢", 0x14], ["😭", 0x15], ["😤", 0x16], ["🥺", 0x17],
  ["👍", 0x18], ["👎", 0x19], ["👏", 0x1A], ["🙏", 0x1B],
  ["💪", 0x1C], ["❤️", 0x1D], ["🔥", 0x1E], ["💯", 0x1F],
  ["✨", 0x20], ["🎉", 0x21], ["🎊", 0x22], ["🎵", 0x23],
  ["⭐", 0x24], ["✅", 0x25], ["❌", 0x26], ["⚠️", 0x27],
  ["📧", 0x28], ["📱", 0x29], ["📞", 0x2A], ["🏠", 0x2B],
  ["🏢", 0x2C], ["💼", 0x2D], ["🌐", 0x2E], ["📍", 0x2F],
  ["🔗", 0x30], ["📝", 0x31], ["🛒", 0x32], ["💰", 0x33],
  ["📸", 0x34], ["🎶", 0x35], ["💡", 0x36], ["🚀", 0x37],
  ["➡️", 0x38], ["⬅️", 0x39], ["⬆️", 0x3A], ["⬇️", 0x3B],
  ["ℹ️", 0x3C], ["©️", 0x3D], ["®️", 0x3E], ["™️", 0x3F],

  // ====== JAPANESE PHRASES (saves 4-18 bytes each) ======
  ["株式会社", 0x40],   // Kabushiki-gaisha (Corp.)
  ["有限会社", 0x41],   // Yuugen-gaisha (LLC)
  ["東京都", 0x42],     // Tokyo-to
  ["大阪府", 0x43],     // Osaka-fu
  ["お問い合わせ", 0x44], // Contact inquiry
  ["ホームページ", 0x45], // Homepage
  ["メールアドレス", 0x46], // Email address
  ["電話番号", 0x47],   // Phone number
  ["営業時間", 0x48],   // Business hours
  ["定休日", 0x49],     // Regular holiday
  ["住所", 0x4A],       // Address
  ["氏名", 0x4B],       // Full name
  ["会社名", 0x4C],     // Company name
  ["部署", 0x4D],       // Department
  ["役職", 0x4E],       // Position/Title

  // ====== CHINESE PHRASES ======
  ["有限公司", 0x4F],   // Co., Ltd.
  ["科技有限公司", 0x50], // Tech Co., Ltd.
  ["联系我们", 0x51],   // Contact us
  ["电话", 0x52],       // Phone
  ["邮箱", 0x53],       // Email
  ["地址", 0x54],       // Address
  ["公司", 0x55],       // Company
  ["网站", 0x56],       // Website

  // ====== KOREAN PHRASES ======
  ["주식회사", 0x57],   // Corporation
  ["전화번호", 0x58],   // Phone number
  ["이메일", 0x59],     // Email
  ["홈페이지", 0x5A],   // Homepage
  ["문의", 0x5B],       // Inquiry

  // ====== COMMON ENGLISH PHRASES ======
  ["Thank you", 0x5C],
  ["Contact us", 0x5D],
  ["Learn more", 0x5E],
  ["Sign up", 0x5F],
  ["Subscribe", 0x60],
  ["Download", 0x61],
  ["Follow us", 0x62],
  ["Visit our website", 0x63],
  ["Scan to connect", 0x64],
  ["Free shipping", 0x65],
  ["Limited time", 0x66],
  ["Get started", 0x67],

  // ====== HOSTNAMES (moved from primary) ======
  ["google", 0x68],
  ["youtube", 0x69],
  ["facebook", 0x6A],
  ["instagram", 0x6B],
  ["twitter", 0x6C],
  ["github", 0x6D],
  ["microsoft", 0x6E],

  // ====== EXTRA HOSTNAMES ======
  ["linkedin", 0x6F],
  ["whatsapp", 0x70],
  ["telegram", 0x71],
  ["pinterest", 0x72],
  ["tiktok", 0x73],
  ["spotify", 0x74],
  ["amazon", 0x75],
  ["apple", 0x76],

  // ====== FILE EXTENSIONS / TLDs ======
  [".html", 0x77],
  [".php", 0x78],
  [".id", 0x79],
  [".kr", 0x7A],
  [".br", 0x7B],
  [".in", 0x7C],
  [".au", 0x7D],
  [".info", 0x7E],
  [".xyz", 0x7F],
];

// ── Build exports ──────────────────────────────────────────

export const DICT: Record<string, string> = {};
export const REVERSE_DICT: Record<string, string> = {};

for (const [text, code] of primary) {
  DICT[text] = c(code);
  REVERSE_DICT[c(code)] = text;
}

const ESC = c(0xFE);
for (const [text, code] of extended) {
  const key = ESC + c(code);
  DICT[text] = key;
  REVERSE_DICT[key] = text;
}

/** Forward keys sorted longest-first for greedy substitution */
export const SORTED_KEYS: string[] =
  Object.keys(DICT).sort((a, b) => b.length - a.length);

/** Reverse keys sorted longest-first (2-byte before 1-byte) */
export const SORTED_REVERSE_KEYS: string[] =
  Object.keys(REVERSE_DICT).sort((a, b) => b.length - a.length);
