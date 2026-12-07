import type { Express, Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type Database from 'better-sqlite3';
import {
  getTehranDateTime,
  publishTelegramPhoto,
  publishTelegramPost,
  publishXPost,
  type TelegramPhotoInput,
} from './socialPosts.ts';
import {
  type VapidKeyPair,
  sendWebPushWakeup,
} from './webPush.ts';
import { getDailyPlaylistIndex } from '../game/dailyWordPlaylist.ts';
import {
  DEFAULT_UPDATE_ANNOUNCEMENT,
  type UpdateAnnouncementRecord,
  validateUpdateAnnouncementInput,
} from '../utils/updateAnnouncement.ts';
import {
  cloneDefaultAdSlots,
  type EditableAdSlot,
  validateAdSlotsInput,
} from '../utils/adSlots.ts';

interface DailyWordEntry {
  id?: string;
  word: string;
}

function normalizePersianServer(text: string): string {
  if (!text) return '';
  return text
    .trim()
    .replace(/[يیى]/g, 'ی')
    .replace(/[كک]/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, '');
}

let cachedDailyWords: { 4: DailyWordEntry[]; 5: DailyWordEntry[]; 6: DailyWordEntry[] } | null =
  null;

function getServerDailyWords(): { 4: DailyWordEntry[]; 5: DailyWordEntry[]; 6: DailyWordEntry[] } {
  if (cachedDailyWords) return cachedDailyWords;
  const load = (filename: string, length: 4 | 5 | 6): DailyWordEntry[] => {
    const prefix = length === 4 ? 'four' : length === 5 ? 'five' : 'six';
    try {
      const raw = fs.readFileSync(new URL(`../data/${filename}`, import.meta.url), 'utf8');
      const parsed = JSON.parse(raw) as Array<{ id?: string; word: string } | string>;
      const seen = new Set<string>();
      const cleaned: string[] = [];
      for (const item of parsed || []) {
        const w = normalizePersianServer(typeof item === 'string' ? item : item?.word || '');
        if (w.length === length && !seen.has(w)) {
          seen.add(w);
          cleaned.push(w);
        }
      }
      return cleaned.map((word, idx) => ({ id: `${prefix}${idx + 1}`, word }));
    } catch {
      return [];
    }
  };
  cachedDailyWords = {
    4: load('dailyWords4.json', 4),
    5: load('dailyWords5.json', 5),
    6: load('dailyWords6.json', 6),
  };
  return cachedDailyWords;
}

function getDailyWordServer(dateStr: string, length: 4 | 5 | 6): { id: string; word: string } {
  const prefix = length === 4 ? 'four' : length === 5 ? 'five' : 'six';
  const cleanList = getServerDailyWords()[length];
  if (cleanList.length === 0) {
    return {
      id: `${prefix}1`,
      word: length === 4 ? 'واژه' : length === 5 ? 'باران' : 'خورشید',
    };
  }
  const { index } = getDailyPlaylistIndex(dateStr, length, cleanList.length);
  const picked = cleanList[index] || cleanList[0];
  return { id: picked.id || `${prefix}${index + 1}`, word: picked.word };
}

export interface SiteAnnouncementRecord {
  enabled: boolean;
  message: string;
  linkUrl: string;
  tone: 'emerald' | 'purple' | 'amber' | 'sky';
  updatedAt?: string;
}

export interface SocialPostTargets {
  telegram1: boolean;
  telegram2: boolean;
  x: boolean;
  instagram: boolean;
  tiktok: boolean;
}

export interface SocialPostDeliveryItem {
  channel: 'telegram-1' | 'telegram-2' | 'x' | 'n8n';
  status: 'sent' | 'failed';
  error?: string;
  at: string;
}

export interface AdminSocialPostRecord {
  id: number;
  title: string;
  bodyText: string;
  mediaUrl: string;
  includeLink: boolean;
  mode: 'draft' | 'template' | 'scheduled' | 'published';
  targets: SocialPostTargets;
  scheduledFor: string | null;
  status: 'draft' | 'scheduled' | 'sent' | 'partial' | 'failed';
  deliveries: SocialPostDeliveryItem[];
  createdAt: string;
  updatedAt: string;
}

export interface SocialChannelEnvConfig {
  telegramBotToken: string;
  telegramChatId1: string;
  telegramChatId2: string;
  xApiKey: string;
  xApiSecret: string;
  xAccessToken: string;
  xAccessTokenSecret: string;
  n8nWebhookUrl: string;
  n8nWebhookSecret: string;
  postUrl: string;
}

export interface N8nWebhookPayload {
  event: 'social_post.publish' | 'social_post.test';
  postId: number | null;
  title: string;
  text: string;
  bodyText: string;
  postUrl: string;
  mediaUrl: string | null;
  platforms: Array<'instagram' | 'tiktok'>;
  publishedAt: string;
}

export interface SocialPublishTransport {
  publishTelegram: (botToken: string, chatId: string, text: string) => Promise<void>;
  publishTelegramPhoto?: (
    botToken: string,
    chatId: string,
    caption: string,
    photo: TelegramPhotoInput
  ) => Promise<void>;
  publishX: (
    xConfig: {
      xApiKey: string;
      xApiSecret: string;
      xAccessToken: string;
      xAccessTokenSecret: string;
    },
    text: string
  ) => Promise<void>;
  publishN8n?: (
    webhookUrl: string,
    webhookSecret: string,
    payload: N8nWebhookPayload
  ) => Promise<void>;
}

export interface AdminRouteDeps {
  hashPassword: (password: string) => string;
  verifyPassword: (password: string, storedHash: string) => boolean;
  getOrCreateVapidKeys: () => VapidKeyPair;
  env?: NodeJS.ProcessEnv;
  transport?: SocialPublishTransport;
  mediaDir?: string;
}

const DEFAULT_ANNOUNCEMENT: SiteAnnouncementRecord = {
  enabled: false,
  message: '',
  linkUrl: '',
  tone: 'emerald',
};

const VALID_TONES = new Set(['emerald', 'purple', 'amber', 'sky']);
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getTehranNowStrings(now: Date = new Date()): {
  date: string;
  dateTime: string;
} {
  const parts = getTehranDateTime(now);
  const hh = String(parts.hour).padStart(2, '0');
  const mm = String(parts.minute).padStart(2, '0');
  return {
    date: parts.date,
    dateTime: `${parts.date}T${hh}:${mm}`,
  };
}

export function addDaysToIsoDate(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function ensureAdminSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_sessions (
      token_hash TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires ON admin_sessions(expires_at);

    CREATE TABLE IF NOT EXISTS social_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL DEFAULT '',
      body_text TEXT NOT NULL,
      media_url TEXT NOT NULL DEFAULT '',
      include_link INTEGER NOT NULL DEFAULT 1,
      mode TEXT NOT NULL DEFAULT 'draft',
      targets_json TEXT NOT NULL,
      scheduled_for TEXT DEFAULT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      deliveries_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_social_posts_status_sched ON social_posts(status, scheduled_for);

    CREATE TABLE IF NOT EXISTS daily_word_overrides (
      date_key TEXT NOT NULL,
      word_length INTEGER NOT NULL,
      word TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      PRIMARY KEY (date_key, word_length)
    );
  `);

  // Safe idempotent migration for existing databases created before media_url was added
  const cols = db.prepare('PRAGMA table_info(social_posts)').all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === 'media_url')) {
    db.exec("ALTER TABLE social_posts ADD COLUMN media_url TEXT NOT NULL DEFAULT ''");
  }
}

export const MAX_SOCIAL_MEDIA_BYTES = 5 * 1024 * 1024;
export const SAFE_MEDIA_FILENAME_RE = /^[a-f0-9]{32}\.(jpg|png|webp)$/;
const LOCAL_MEDIA_URL_RE = /^\/api\/social\/media\/([a-f0-9]{32}\.(jpg|png|webp))$/;

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

export function validateAndDecodeBase64Image(raw: unknown): {
  valid: boolean;
  buffer?: Buffer;
  ext?: 'jpg' | 'png' | 'webp';
  mimeType?: string;
  error?: string;
} {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { valid: false, error: 'Image data is required.' };
  }
  let base64Str = raw.trim();
  const dataUriMatch = /^data:image\/[a-zA-Z0-9.+-]+;base64,(.+)$/s.exec(base64Str);
  if (dataUriMatch) {
    base64Str = dataUriMatch[1];
  }
  base64Str = base64Str.replace(/\s+/g, '');

  // Pre-check approximate decoded size before allocating large buffers
  const estimatedBytes = Math.floor((base64Str.length * 3) / 4);
  if (estimatedBytes === 0) {
    return { valid: false, error: 'Image data is empty.' };
  }
  if (estimatedBytes > MAX_SOCIAL_MEDIA_BYTES + 64) {
    return { valid: false, error: 'Image exceeds maximum allowed size of 5 MB.' };
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64Str)) {
    return { valid: false, error: 'Invalid base64 image encoding.' };
  }

  const buffer = Buffer.from(base64Str, 'base64');
  if (buffer.length < 12) {
    return { valid: false, error: 'Image file is too small or corrupted.' };
  }
  if (buffer.length > MAX_SOCIAL_MEDIA_BYTES) {
    return { valid: false, error: 'Image exceeds maximum allowed size of 5 MB.' };
  }

  // Validate magic bytes (never trust file extension or MIME header)
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, buffer, ext: 'jpg', mimeType: 'image/jpeg' };
  }
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { valid: true, buffer, ext: 'png', mimeType: 'image/png' };
  }
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { valid: true, buffer, ext: 'webp', mimeType: 'image/webp' };
  }

  return { valid: false, error: 'Unsupported image format. Only JPEG, PNG, and WebP are allowed.' };
}

function isPrivateOrReservedIpv4(host: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const parts = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if (parts.some((p) => p > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

export function validateHttpsExternalUrl(rawUrl: unknown, label = 'URL'): {
  valid: boolean;
  url?: string;
  error?: string;
} {
  if (typeof rawUrl !== 'string') {
    return { valid: false, error: `${label} must be a string.` };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: `${label} is required.` };
  }
  if (trimmed.length > 600) {
    return { valid: false, error: `${label} is too long.` };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: `${label} must be a valid https:// URL.` };
  }
  if (parsed.protocol !== 'https:' || !parsed.hostname) {
    return { valid: false, error: `${label} must use https://.` };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, error: `${label} must not contain embedded credentials.` };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '0.0.0.0' ||
    host.includes(':') ||
    host.startsWith('[') ||
    isPrivateOrReservedIpv4(host) ||
    !host.includes('.')
  ) {
    return { valid: false, error: `${label} must point to a public external domain.` };
  }
  return { valid: true, url: parsed.toString() };
}

export function validatePostMediaUrl(raw: unknown): {
  valid: boolean;
  mediaUrl: string;
  error?: string;
} {
  if (raw === undefined || raw === null || raw === '') {
    return { valid: true, mediaUrl: '' };
  }
  if (typeof raw !== 'string') {
    return { valid: false, mediaUrl: '', error: 'Invalid media URL.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, mediaUrl: '' };
  }
  if (LOCAL_MEDIA_URL_RE.test(trimmed)) {
    return { valid: true, mediaUrl: trimmed };
  }
  const extCheck = validateHttpsExternalUrl(trimmed, 'Photo URL');
  if (!extCheck.valid || !extCheck.url) {
    return { valid: false, mediaUrl: '', error: extCheck.error || 'Invalid photo URL.' };
  }
  return { valid: true, mediaUrl: extCheck.url };
}

export function resolveAbsoluteMediaUrl(mediaUrl: string, postUrl: string): string | null {
  const clean = (mediaUrl || '').trim();
  if (!clean) return null;
  if (LOCAL_MEDIA_URL_RE.test(clean)) {
    return `${postUrl.replace(/\/$/, '')}${clean}`;
  }
  if (clean.startsWith('https://')) {
    return clean;
  }
  return null;
}

function getSetting(db: Database.Database, key: string): string | null {
  const row = db
    .prepare('SELECT setting_value FROM app_settings WHERE setting_key = ?')
    .get(key) as { setting_value: string } | undefined;
  return row ? row.setting_value : null;
}

function setSetting(db: Database.Database, key: string, value: string): void {
  db.prepare(
    'INSERT OR REPLACE INTO app_settings (setting_key, setting_value, updated_at) VALUES (?, ?, ?)'
  ).run(key, value, new Date().toISOString());
}

export function getSocialChannelEnvConfig(env: NodeJS.ProcessEnv = process.env): SocialChannelEnvConfig {
  const postUrlRaw = (env.SOCIAL_POSTS_URL || env.APP_URL || 'https://kalambaz.ir').trim();
  let postUrl = 'https://kalambaz.ir';
  try {
    const parsed = new URL(postUrlRaw);
    if (parsed.protocol === 'https:') {
      postUrl = parsed.toString().replace(/\/$/, '');
    }
  } catch {
    postUrl = 'https://kalambaz.ir';
  }

  return {
    telegramBotToken: (env.TELEGRAM_BOT_TOKEN || '').trim(),
    telegramChatId1: (env.TELEGRAM_CHAT_ID_1 || '').trim(),
    telegramChatId2: (env.TELEGRAM_CHAT_ID_2 || '').trim(),
    xApiKey: (env.X_API_KEY || '').trim(),
    xApiSecret: (env.X_API_SECRET || '').trim(),
    xAccessToken: (env.X_ACCESS_TOKEN || '').trim(),
    xAccessTokenSecret: (env.X_ACCESS_TOKEN_SECRET || '').trim(),
    n8nWebhookUrl: (env.N8N_WEBHOOK_URL || '').trim(),
    n8nWebhookSecret: (env.N8N_WEBHOOK_SECRET || '').trim(),
    postUrl,
  };
}

export function getN8nWebhookConfig(
  db: Database.Database | undefined,
  env: NodeJS.ProcessEnv = process.env
): { webhookUrl: string; webhookSecret: string; fromEnv: boolean } {
  const envCfg = getSocialChannelEnvConfig(env);
  if (envCfg.n8nWebhookUrl) {
    const check = validateHttpsExternalUrl(envCfg.n8nWebhookUrl, 'N8N_WEBHOOK_URL');
    if (check.valid && check.url) {
      return {
        webhookUrl: check.url,
        webhookSecret: envCfg.n8nWebhookSecret,
        fromEnv: true,
      };
    }
  }
  if (db) {
    const raw = getSetting(db, 'social_n8n_webhook');
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { webhookUrl?: string; webhookSecret?: string };
        const check = validateHttpsExternalUrl(parsed?.webhookUrl || '', 'n8n Webhook URL');
        if (check.valid && check.url) {
          return {
            webhookUrl: check.url,
            webhookSecret:
              typeof parsed?.webhookSecret === 'string' ? parsed.webhookSecret.trim() : '',
            fromEnv: false,
          };
        }
      } catch {}
    }
  }
  return { webhookUrl: '', webhookSecret: '', fromEnv: false };
}

function maskChatLabel(chatId: string): string | undefined {
  if (!chatId) return undefined;
  if (chatId.startsWith('@')) return chatId;
  if (chatId.length <= 6) return chatId;
  return `${chatId.slice(0, 4)}…${chatId.slice(-3)}`;
}

export function getSocialChannelReadiness(
  env: NodeJS.ProcessEnv = process.env,
  db?: Database.Database
) {
  const cfg = getSocialChannelEnvConfig(env);
  const telegram1 = Boolean(cfg.telegramBotToken && cfg.telegramChatId1);
  const telegram2 = Boolean(
    cfg.telegramBotToken && cfg.telegramChatId2 && cfg.telegramChatId2 !== cfg.telegramChatId1
  );
  const x = Boolean(
    cfg.xApiKey && cfg.xApiSecret && cfg.xAccessToken && cfg.xAccessTokenSecret
  );
  const n8nCfg = getN8nWebhookConfig(db, env);
  return {
    telegram1,
    telegram2,
    x,
    n8n: Boolean(n8nCfg.webhookUrl),
    postUrl: cfg.postUrl,
    rssUrl: `${cfg.postUrl}/api/social/rss`,
    telegramChat1Label: telegram1 ? maskChatLabel(cfg.telegramChatId1) : undefined,
    telegramChat2Label: telegram2 ? maskChatLabel(cfg.telegramChatId2) : undefined,
    n8nWebhookUrl: n8nCfg.webhookUrl || undefined,
    hasN8nSecret: Boolean(n8nCfg.webhookSecret),
    hasEnvN8n: n8nCfg.fromEnv,
  };
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function guessMediaMimeFromUrl(url: string): string {
  const lower = url.toLowerCase().split('?')[0];
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export function buildSocialRssXml(posts: AdminSocialPostRecord[], postUrl: string): string {
  const cleanPostUrl = postUrl.replace(/\/$/, '');
  const rssLink = `${cleanPostUrl}/api/social/rss`;
  const lastBuild = new Date().toUTCString();

  const itemsXml = posts
    .map((post) => {
      const fullText = formatPostTextWithLink(post.bodyText, post.includeLink, cleanPostUrl);
      const itemTitle =
        post.title.trim() ||
        Array.from(post.bodyText.replace(/\s+/g, ' ').trim()).slice(0, 80).join('') ||
        `Kalambaz Post #${post.id}`;
      const pubDateObj = new Date(post.updatedAt || post.createdAt || Date.now());
      const pubDate = Number.isNaN(pubDateObj.getTime()) ? lastBuild : pubDateObj.toUTCString();
      const absMedia = resolveAbsoluteMediaUrl(post.mediaUrl, cleanPostUrl);
      const mimeType = absMedia ? guessMediaMimeFromUrl(absMedia) : '';
      const mediaXml = absMedia
        ? `\n      <enclosure url="${escapeXml(absMedia)}" length="0" type="${escapeXml(mimeType)}" />\n      <media:content url="${escapeXml(absMedia)}" medium="image" type="${escapeXml(mimeType)}" />`
        : '';

      return `    <item>
      <title>${escapeXml(itemTitle)}</title>
      <link>${escapeXml(cleanPostUrl)}</link>
      <guid isPermaLink="false">kalambaz-post-${post.id}</guid>
      <pubDate>${escapeXml(pubDate)}</pubDate>
      <description>${escapeXml(fullText)}</description>${mediaXml}
    </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>کلمباز | Kalambaz Social Feed</title>
    <link>${escapeXml(cleanPostUrl)}</link>
    <description>پست‌های رسمی و روزانه بازی کلمباز</description>
    <language>fa-IR</language>
    <lastBuildDate>${escapeXml(lastBuild)}</lastBuildDate>
    <atom:link href="${escapeXml(rssLink)}" rel="self" type="application/rss+xml" />
${itemsXml}
  </channel>
</rss>
`;
}

export async function sendN8nWebhook(
  webhookUrl: string,
  webhookSecret: string,
  payload: N8nWebhookPayload
): Promise<void> {
  const urlCheck = validateHttpsExternalUrl(webhookUrl, 'n8n Webhook URL');
  if (!urlCheck.valid || !urlCheck.url) {
    throw new Error(urlCheck.error || 'Invalid n8n webhook URL.');
  }

  const body = JSON.stringify(payload);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'User-Agent': 'Kalambaz-Social-Studio/1.0',
  };
  if (webhookSecret) {
    headers['X-Kalambaz-Webhook-Secret'] = webhookSecret;
    headers['X-Kalambaz-Signature'] = `sha256=${crypto
      .createHmac('sha256', webhookSecret)
      .update(body, 'utf8')
      .digest('hex')}`;
  }

  let res: globalThis.Response;
  try {
    res = await fetch(urlCheck.url, {
      method: 'POST',
      headers,
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new Error('n8n webhook request failed to connect or timed out.');
  }

  if (!res.ok) {
    throw new Error(`n8n webhook rejected the payload (HTTP ${res.status}).`);
  }
}

export function validateAnnouncementInput(input: unknown): {
  valid: boolean;
  value?: SiteAnnouncementRecord;
  error?: string;
} {
  if (!input || typeof input !== 'object') {
    return { valid: false, error: 'Invalid announcement payload.' };
  }
  const raw = input as Record<string, unknown>;
  const enabled = Boolean(raw.enabled);
  const message = typeof raw.message === 'string' ? raw.message.trim() : '';
  const linkUrl = typeof raw.linkUrl === 'string' ? raw.linkUrl.trim() : '';
  const toneRaw = typeof raw.tone === 'string' ? raw.tone.trim() : 'emerald';
  const tone = VALID_TONES.has(toneRaw)
    ? (toneRaw as SiteAnnouncementRecord['tone'])
    : 'emerald';

  if (message.length > 280) {
    return { valid: false, error: 'Announcement message must be 280 characters or less.' };
  }
  if (enabled && message.length === 0) {
    return { valid: false, error: 'Please enter a banner message before enabling it.' };
  }
  if (linkUrl) {
    if (linkUrl.length > 500) {
      return { valid: false, error: 'Link URL is too long.' };
    }
    try {
      const parsed = new URL(linkUrl);
      if (parsed.protocol !== 'https:' || !parsed.hostname) {
        return { valid: false, error: 'Banner link must be a valid https:// URL.' };
      }
    } catch {
      return { valid: false, error: 'Banner link must be a valid https:// URL.' };
    }
  }

  return {
    valid: true,
    value: {
      enabled,
      message,
      linkUrl,
      tone,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function getAnnouncement(db: Database.Database): SiteAnnouncementRecord {
  const raw = getSetting(db, 'site_announcement');
  if (!raw) return { ...DEFAULT_ANNOUNCEMENT };
  try {
    const parsed = JSON.parse(raw);
    const check = validateAnnouncementInput({
      enabled: Boolean(parsed?.enabled && parsed?.message),
      message: typeof parsed?.message === 'string' ? parsed.message : '',
      linkUrl: typeof parsed?.linkUrl === 'string' ? parsed.linkUrl : '',
      tone: typeof parsed?.tone === 'string' ? parsed.tone : 'emerald',
    });
    if (check.valid && check.value) {
      return {
        ...check.value,
        updatedAt: typeof parsed?.updatedAt === 'string' ? parsed.updatedAt : undefined,
      };
    }
  } catch {}
  return { ...DEFAULT_ANNOUNCEMENT };
}

export function getUpdateAnnouncement(db: Database.Database): UpdateAnnouncementRecord {
  const raw = getSetting(db, 'update_announcement');
  if (!raw) return { ...DEFAULT_UPDATE_ANNOUNCEMENT };
  try {
    const parsed = JSON.parse(raw);
    const check = validateUpdateAnnouncementInput(parsed);
    if (check.valid && check.value) {
      return {
        ...check.value,
        updatedAt: typeof parsed?.updatedAt === 'string' ? parsed.updatedAt : undefined,
      };
    }
  } catch {}
  return { ...DEFAULT_UPDATE_ANNOUNCEMENT };
}

export function getAdSlots(db: Database.Database): EditableAdSlot[] {
  const raw = getSetting(db, 'ad_slots');
  if (!raw) return cloneDefaultAdSlots();
  try {
    const parsed = JSON.parse(raw);
    const check = validateAdSlotsInput(parsed);
    if (check.valid && check.value) {
      return check.value;
    }
  } catch {}
  return cloneDefaultAdSlots();
}

export function validateWordOverrideInput(
  rawDateKey: unknown,
  rawWordLength: unknown,
  rawWord: unknown,
  rawNote?: unknown
): {
  valid: boolean;
  dateKey?: string;
  wordLength?: 4 | 5 | 6;
  word?: string;
  note?: string;
  error?: string;
} {
  const dateKey = typeof rawDateKey === 'string' ? rawDateKey.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return { valid: false, error: 'Invalid dateKey format (expected YYYY-MM-DD).' };
  }
  const wordLength = Number(rawWordLength);
  if (wordLength !== 4 && wordLength !== 5 && wordLength !== 6) {
    return { valid: false, error: 'wordLength must be 4, 5, or 6.' };
  }
  if (typeof rawWord !== 'string') {
    return { valid: false, error: 'Word is required.' };
  }
  const normalized = normalizePersianServer(rawWord);
  if (!/^[\u0621-\u06CC]+$/.test(normalized)) {
    return { valid: false, error: 'Word must contain only Persian letters.' };
  }
  if (Array.from(normalized).length !== wordLength) {
    return {
      valid: false,
      error: `Word must be exactly ${wordLength} Persian letters after normalization.`,
    };
  }
  const note = typeof rawNote === 'string' ? rawNote.trim().slice(0, 140) : '';
  return {
    valid: true,
    dateKey,
    wordLength,
    word: normalized,
    note,
  };
}

function normalizeTargets(raw: unknown): SocialPostTargets {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    telegram1: Boolean(obj.telegram1),
    telegram2: Boolean(obj.telegram2),
    x: Boolean(obj.x),
    instagram: Boolean(obj.instagram),
    tiktok: Boolean(obj.tiktok),
  };
}

function hasAnyTargetSelected(targets: SocialPostTargets): boolean {
  return Boolean(
    targets.telegram1 || targets.telegram2 || targets.x || targets.instagram || targets.tiktok
  );
}

function normalizeScheduledFor(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(' ', 'T');
  if (!trimmed) return null;
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(trimmed);
  if (!match) return null;
  return `${match[1]}T${match[2]}`;
}

export function formatPostTextWithLink(
  bodyText: string,
  includeLink: boolean,
  postUrl: string
): string {
  const clean = bodyText.trim();
  if (!includeLink || !postUrl) return clean;
  if (clean.includes(postUrl)) return clean;
  return `${clean}\n${postUrl}`;
}

function mapSocialPostRow(row: {
  id: number;
  title: string;
  body_text: string;
  media_url?: string;
  include_link: number;
  mode: string;
  targets_json: string;
  scheduled_for: string | null;
  status: string;
  deliveries_json: string;
  created_at: string;
  updated_at: string;
}): AdminSocialPostRecord {
  let targets: SocialPostTargets = {
    telegram1: true,
    telegram2: false,
    x: false,
    instagram: false,
    tiktok: false,
  };
  let deliveries: SocialPostDeliveryItem[] = [];
  try {
    targets = normalizeTargets(JSON.parse(row.targets_json));
  } catch {}
  try {
    const parsed = JSON.parse(row.deliveries_json);
    if (Array.isArray(parsed)) deliveries = parsed;
  } catch {}
  const mode = (['draft', 'template', 'scheduled', 'published'].includes(row.mode)
    ? row.mode
    : 'draft') as AdminSocialPostRecord['mode'];
  const status = (['draft', 'scheduled', 'sent', 'partial', 'failed'].includes(row.status)
    ? row.status
    : 'draft') as AdminSocialPostRecord['status'];

  return {
    id: Number(row.id),
    title: row.title || '',
    bodyText: row.body_text,
    mediaUrl: typeof row.media_url === 'string' ? row.media_url : '',
    includeLink: Boolean(row.include_link),
    mode,
    targets,
    scheduledFor: row.scheduled_for || null,
    status,
    deliveries,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const DEFAULT_TRANSPORT: SocialPublishTransport = {
  publishTelegram: publishTelegramPost,
  publishTelegramPhoto,
  publishX: publishXPost,
  publishN8n: sendN8nWebhook,
};

function resolveTelegramPhotoInput(
  mediaUrl: string,
  postUrl: string,
  mediaDir?: string
): TelegramPhotoInput | null {
  const clean = (mediaUrl || '').trim();
  if (!clean) return null;
  const localMatch = LOCAL_MEDIA_URL_RE.exec(clean);
  if (localMatch) {
    const filename = localMatch[1];
    const ext = localMatch[2];
    if (mediaDir) {
      const filePath = path.join(mediaDir, filename);
      if (fs.existsSync(filePath)) {
        const buffer = fs.readFileSync(filePath);
        return {
          buffer,
          mimeType: MIME_BY_EXT[ext] || 'image/jpeg',
          filename,
        };
      }
    }
    return { url: `${postUrl.replace(/\/$/, '')}${clean}` };
  }
  if (clean.startsWith('https://')) {
    return { url: clean };
  }
  return null;
}

export async function dispatchSocialPostById(
  db: Database.Database,
  postId: number,
  options: {
    retryFailedOnly?: boolean;
    env?: NodeJS.ProcessEnv;
    transport?: SocialPublishTransport;
    mediaDir?: string;
  } = {}
): Promise<AdminSocialPostRecord | null> {
  const row = db
    .prepare('SELECT * FROM social_posts WHERE id = ?')
    .get(postId) as Parameters<typeof mapSocialPostRow>[0] | undefined;
  if (!row) return null;

  const post = mapSocialPostRow(row);
  const env = options.env || process.env;
  const envCfg = getSocialChannelEnvConfig(env);
  const transport = options.transport || DEFAULT_TRANSPORT;
  const finalText = formatPostTextWithLink(post.bodyText, post.includeLink, envCfg.postUrl);

  const selectedChannels: Array<'telegram-1' | 'telegram-2' | 'x' | 'n8n'> = [];
  if (post.targets.telegram1) selectedChannels.push('telegram-1');
  if (post.targets.telegram2) selectedChannels.push('telegram-2');
  if (post.targets.x) selectedChannels.push('x');
  if (post.targets.instagram || post.targets.tiktok) selectedChannels.push('n8n');

  if (selectedChannels.length === 0) {
    throw new Error(
      'Select at least one target channel (Telegram, X, Instagram, or TikTok) before publishing.'
    );
  }

  const prevByChannel = new Map<string, SocialPostDeliveryItem>();
  for (const d of post.deliveries) {
    prevByChannel.set(d.channel, d);
  }

  const telegramPhoto = resolveTelegramPhotoInput(post.mediaUrl, envCfg.postUrl, options.mediaDir);
  const sendTelegram = async (chatId: string) => {
    if (telegramPhoto) {
      const fn = transport.publishTelegramPhoto || publishTelegramPhoto;
      await fn(envCfg.telegramBotToken, chatId, finalText, telegramPhoto);
    } else {
      await transport.publishTelegram(envCfg.telegramBotToken, chatId, finalText);
    }
  };

  const nextDeliveries: SocialPostDeliveryItem[] = [];
  for (const channel of selectedChannels) {
    const prev = prevByChannel.get(channel);
    if (options.retryFailedOnly && prev && prev.status === 'sent') {
      nextDeliveries.push(prev);
      continue;
    }

    const at = new Date().toISOString();
    try {
      if (channel === 'telegram-1') {
        if (!envCfg.telegramBotToken || !envCfg.telegramChatId1) {
          throw new Error('Telegram Chat 1 credentials are not configured on the server.');
        }
        await sendTelegram(envCfg.telegramChatId1);
      } else if (channel === 'telegram-2') {
        if (!envCfg.telegramBotToken || !envCfg.telegramChatId2) {
          throw new Error('Telegram Chat 2 credentials are not configured on the server.');
        }
        await sendTelegram(envCfg.telegramChatId2);
      } else if (channel === 'x') {
        if (
          !envCfg.xApiKey ||
          !envCfg.xApiSecret ||
          !envCfg.xAccessToken ||
          !envCfg.xAccessTokenSecret
        ) {
          throw new Error('X (Twitter) API credentials are not configured on the server.');
        }
        if (Array.from(finalText).length > 280) {
          throw new Error('Post text exceeds X 280-character limit.');
        }
        await transport.publishX(
          {
            xApiKey: envCfg.xApiKey,
            xApiSecret: envCfg.xApiSecret,
            xAccessToken: envCfg.xAccessToken,
            xAccessTokenSecret: envCfg.xAccessTokenSecret,
          },
          finalText
        );
      } else if (channel === 'n8n') {
        const n8nCfg = getN8nWebhookConfig(db, env);
        if (!n8nCfg.webhookUrl) {
          throw new Error(
            'n8n Webhook URL is not configured yet. Add it in RSS & n8n Automation Setup.'
          );
        }
        const platforms: Array<'instagram' | 'tiktok'> = [];
        if (post.targets.instagram) platforms.push('instagram');
        if (post.targets.tiktok) platforms.push('tiktok');
        const payload: N8nWebhookPayload = {
          event: 'social_post.publish',
          postId: post.id,
          title: post.title,
          text: finalText,
          bodyText: post.bodyText,
          postUrl: envCfg.postUrl,
          mediaUrl: resolveAbsoluteMediaUrl(post.mediaUrl, envCfg.postUrl),
          platforms,
          publishedAt: at,
        };
        const fn = transport.publishN8n || sendN8nWebhook;
        await fn(n8nCfg.webhookUrl, n8nCfg.webhookSecret, payload);
      }
      nextDeliveries.push({ channel, status: 'sent', at });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message.slice(0, 220) : 'Channel delivery failed.';
      nextDeliveries.push({ channel, status: 'failed', error: msg, at });
    }
  }

  const sentCount = nextDeliveries.filter((d) => d.status === 'sent').length;
  const failedCount = nextDeliveries.filter((d) => d.status === 'failed').length;
  const nextStatus: AdminSocialPostRecord['status'] =
    sentCount > 0 && failedCount === 0
      ? 'sent'
      : sentCount > 0 && failedCount > 0
        ? 'partial'
        : 'failed';

  const nowIso = new Date().toISOString();
  db.prepare(
    `UPDATE social_posts
     SET mode = 'published', status = ?, deliveries_json = ?, updated_at = ?
     WHERE id = ?`
  ).run(nextStatus, JSON.stringify(nextDeliveries), nowIso, postId);

  const updated = db
    .prepare('SELECT * FROM social_posts WHERE id = ?')
    .get(postId) as Parameters<typeof mapSocialPostRow>[0];
  return mapSocialPostRow(updated);
}

export async function dispatchDueScheduledSocialPosts(
  db: Database.Database,
  options: {
    now?: Date;
    env?: NodeJS.ProcessEnv;
    transport?: SocialPublishTransport;
    mediaDir?: string;
  } = {}
): Promise<AdminSocialPostRecord[]> {
  ensureAdminSchema(db);
  const { dateTime } = getTehranNowStrings(options.now || new Date());
  const dueRows = db
    .prepare(
      `SELECT id FROM social_posts
       WHERE status = 'scheduled' AND scheduled_for IS NOT NULL AND scheduled_for <= ?
       ORDER BY scheduled_for ASC`
    )
    .all(dateTime) as Array<{ id: number }>;

  const results: AdminSocialPostRecord[] = [];
  for (const row of dueRows) {
    // Atomically claim before dispatching so overlapping intervals don't double-send
    const claimed = db
      .prepare(
        `UPDATE social_posts SET status = 'draft', updated_at = ? WHERE id = ? AND status = 'scheduled'`
      )
      .run(new Date().toISOString(), row.id);
    if (claimed.changes === 0) continue;

    try {
      const dispatched = await dispatchSocialPostById(db, row.id, {
        env: options.env,
        transport: options.transport,
        mediaDir: options.mediaDir,
      });
      if (dispatched) results.push(dispatched);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Scheduled dispatch failed.';
      db.prepare(
        `UPDATE social_posts SET status = 'failed', deliveries_json = ?, updated_at = ? WHERE id = ?`
      ).run(
        JSON.stringify([{ channel: 'telegram-1', status: 'failed', error: msg, at: new Date().toISOString() }]),
        new Date().toISOString(),
        row.id
      );
    }
  }
  return results;
}

function getBearerToken(req: Request): string {
  const authHeader = req.headers.authorization || '';
  return authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
}

function sanitizeHostFromEndpoint(endpoint: string): string {
  try {
    return new URL(endpoint).hostname;
  } catch {
    return 'unknown';
  }
}

export function registerAdminRoutes(
  app: Express,
  db: Database.Database,
  deps: AdminRouteDeps
): void {
  ensureAdminSchema(db);
  const env = deps.env || process.env;
  const transport = deps.transport || DEFAULT_TRANSPORT;
  const mediaDir = deps.mediaDir || path.join(os.tmpdir(), 'kalambaz-social-media');

  const getEnvAdminPassword = () => (env.ADMIN_PASSWORD || '').trim();

  const createAdminSession = (): string => {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = sha256Hex(rawToken);
    const now = new Date();
    const expires = new Date(now.getTime() + SESSION_TTL_MS);
    db.prepare('DELETE FROM admin_sessions WHERE expires_at < ?').run(now.toISOString());
    db.prepare(
      'INSERT INTO admin_sessions (token_hash, created_at, expires_at) VALUES (?, ?, ?)'
    ).run(tokenHash, now.toISOString(), expires.toISOString());
    return rawToken;
  };

  const isSessionTokenValid = (rawToken: string): boolean => {
    if (!rawToken || rawToken.length < 32) return false;
    const tokenHash = sha256Hex(rawToken);
    const row = db
      .prepare('SELECT expires_at FROM admin_sessions WHERE token_hash = ?')
      .get(tokenHash) as { expires_at: string } | undefined;
    if (!row) return false;
    if (row.expires_at < new Date().toISOString()) {
      db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(tokenHash);
      return false;
    }
    return true;
  };

  const verifyAdminPassword = (candidate: string): boolean => {
    const envPass = getEnvAdminPassword();
    if (envPass) {
      return timingSafeTextEqual(candidate, envPass);
    }
    const storedHash = getSetting(db, 'admin_password_hash');
    if (!storedHash) return false;
    return deps.verifyPassword(candidate, storedHash);
  };

  const requireAdminAuth = (req: Request, res: Response, next: NextFunction) => {
    const token = getBearerToken(req);
    if (!isSessionTokenValid(token)) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }
    next();
  };

  // =========================================================
  // PUBLIC: GET /api/game/config (Today's overrides + banner)
  // =========================================================
  app.get('/api/game/config', (req, res) => {
    try {
      const requested = typeof req.query.date === 'string' ? req.query.date.trim() : '';
      const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(requested)
        ? requested
        : getTehranNowStrings().date;

      const overrideRows = db
        .prepare('SELECT word_length, word FROM daily_word_overrides WHERE date_key = ?')
        .all(dateKey) as Array<{ word_length: number; word: string }>;

      const wordOverrides: { [len: number]: string } = {};
      for (const row of overrideRows) {
        if (row.word_length === 4 || row.word_length === 5 || row.word_length === 6) {
          wordOverrides[row.word_length] = row.word;
        }
      }

      res.json({
        dateKey,
        wordOverrides,
        announcement: getAnnouncement(db),
        updateAnnouncement: getUpdateAnnouncement(db),
        adSlots: getAdSlots(db),
      });
    } catch (err) {
      console.error('Game config error:', err);
      res.status(500).json({ error: 'Failed to load game configuration.' });
    }
  });

  // =========================================================
  // PUBLIC: GET /api/social/media/:filename (Safe uploaded photo serving)
  // =========================================================
  app.get('/api/social/media/:filename', (req, res) => {
    const filename = String(req.params.filename || '').trim();
    const match = SAFE_MEDIA_FILENAME_RE.exec(filename);
    if (!match) {
      res.status(404).json({ error: 'Media not found.' });
      return;
    }
    const ext = match[1];
    const resolvedDir = path.resolve(mediaDir);
    const resolvedFile = path.resolve(resolvedDir, filename);
    if (!resolvedFile.startsWith(`${resolvedDir}${path.sep}`)) {
      res.status(404).json({ error: 'Media not found.' });
      return;
    }
    if (!fs.existsSync(resolvedFile)) {
      res.status(404).json({ error: 'Media not found.' });
      return;
    }
    res.setHeader('Content-Type', MIME_BY_EXT[ext] || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(resolvedFile);
  });

  // =========================================================
  // PUBLIC: GET /api/social/rss (RSS 2.0 + Media RSS feed)
  // =========================================================
  app.get('/api/social/rss', (_req, res) => {
    try {
      const envCfg = getSocialChannelEnvConfig(env);
      const rows = db
        .prepare(
          `SELECT * FROM social_posts
           WHERE status IN ('sent', 'partial')
           ORDER BY id DESC
           LIMIT 30`
        )
        .all() as Array<Parameters<typeof mapSocialPostRow>[0]>;
      const xml = buildSocialRssXml(rows.map(mapSocialPostRow), envCfg.postUrl);
      res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(xml);
    } catch (err) {
      console.error('Social RSS error:', err);
      res.status(500).type('text/plain').send('Failed to generate RSS feed.');
    }
  });

  // =========================================================
  // ADMIN AUTH ROUTES
  // =========================================================
  app.get('/api/admin/status', (req, res) => {
    const hasEnvPassword = Boolean(getEnvAdminPassword());
    const hasDbPassword = Boolean(getSetting(db, 'admin_password_hash'));
    const configured = hasEnvPassword || hasDbPassword;
    const authenticated = isSessionTokenValid(getBearerToken(req));
    res.json({
      configured,
      hasEnvPassword,
      canClaimSetup: !configured,
      authenticated,
    });
  });

  app.post('/api/admin/setup', (req, res) => {
    try {
      if (getEnvAdminPassword() || getSetting(db, 'admin_password_hash')) {
        res.status(409).json({ error: 'Admin password is already configured.' });
        return;
      }
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Admin password must be between 8 and 128 characters.' });
        return;
      }

      const hash = deps.hashPassword(password);
      const inserted = db
        .prepare(
          'INSERT OR IGNORE INTO app_settings (setting_key, setting_value, updated_at) VALUES (?, ?, ?)'
        )
        .run('admin_password_hash', hash, new Date().toISOString());

      if (inserted.changes === 0) {
        res.status(409).json({ error: 'Admin password is already configured.' });
        return;
      }

      const token = createAdminSession();
      res.status(201).json({ ok: true, token });
    } catch (err) {
      console.error('Admin setup error:', err);
      res.status(500).json({ error: 'Failed to initialize admin password.' });
    }
  });

  app.post('/api/admin/login', (req, res) => {
    try {
      const hasEnvPassword = Boolean(getEnvAdminPassword());
      const hasDbPassword = Boolean(getSetting(db, 'admin_password_hash'));
      if (!hasEnvPassword && !hasDbPassword) {
        res.status(400).json({ error: 'Admin password is not configured yet. Complete setup first.' });
        return;
      }
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!password || !verifyAdminPassword(password)) {
        res.status(401).json({ error: 'Invalid admin password.' });
        return;
      }
      const token = createAdminSession();
      res.json({ ok: true, token });
    } catch (err) {
      console.error('Admin login error:', err);
      res.status(500).json({ error: 'Admin login failed.' });
    }
  });

  app.post('/api/admin/logout', requireAdminAuth, (req, res) => {
    const token = getBearerToken(req);
    if (token) {
      db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(sha256Hex(token));
    }
    res.json({ ok: true });
  });

  app.put('/api/admin/password', requireAdminAuth, (req, res) => {
    try {
      const currentPassword =
        typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      if (!verifyAdminPassword(currentPassword)) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }
      if (newPassword.length < 8 || newPassword.length > 128) {
        res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
        return;
      }

      setSetting(db, 'admin_password_hash', deps.hashPassword(newPassword));
      const hasEnv = Boolean(getEnvAdminPassword());
      res.json({
        ok: true,
        ...(hasEnv
          ? {
              note: 'Saved to database. Note that ADMIN_PASSWORD environment variable takes precedence while set.',
            }
          : {}),
      });
    } catch (err) {
      console.error('Admin change password error:', err);
      res.status(500).json({ error: 'Failed to update admin password.' });
    }
  });

  // =========================================================
  // OVERVIEW ANALYTICS
  // =========================================================
  app.get('/api/admin/overview', requireAdminAuth, (_req, res) => {
    try {
      const todayTehran = getTehranNowStrings().date;
      const userRows = db
        .prepare('SELECT username, stats_json, created_at FROM users')
        .all() as Array<{ username: string; stats_json: string; created_at: string }>;

      let activeToday = 0;
      let totalGamesPlayed = 0;
      let totalGamesWon = 0;
      let totalSeeds = 0;

      // 14-day rolling series
      const dates14: string[] = [];
      const seriesMap = new Map<string, { date: string; signups: number; activePlayers: number }>();
      for (let i = 13; i >= 0; i--) {
        const d = addDaysToIsoDate(todayTehran, -i);
        dates14.push(d);
        seriesMap.set(d, { date: d, signups: 0, activePlayers: 0 });
      }

      for (const row of userRows) {
        const createdDay = (row.created_at || '').slice(0, 10);
        if (seriesMap.has(createdDay)) {
          seriesMap.get(createdDay)!.signups += 1;
        }
        try {
          const st = JSON.parse(row.stats_json) || {};
          totalGamesPlayed += Math.max(0, Number(st.gamesPlayed) || 0);
          totalGamesWon += Math.max(0, Number(st.gamesWon) || 0);
          totalSeeds += Math.max(0, Number(st.points) || 0);
          const lastPlayed = typeof st.lastPlayedDate === 'string' ? st.lastPlayedDate : '';
          if (lastPlayed === todayTehran) activeToday += 1;
          if (lastPlayed && seriesMap.has(lastPlayed)) {
            seriesMap.get(lastPlayed)!.activePlayers += 1;
          }
          if (st.completedDates && typeof st.completedDates === 'object') {
            for (const dk of Object.keys(st.completedDates)) {
              if (dk !== lastPlayed && seriesMap.has(dk)) {
                seriesMap.get(dk)!.activePlayers += 1;
              }
            }
          }
        } catch {}
      }

      const refRow = db.prepare('SELECT COUNT(*) AS cnt FROM referrals').get() as { cnt: number };
      const pushRow = db.prepare('SELECT COUNT(*) AS cnt FROM push_subscriptions').get() as {
        cnt: number;
      };
      const sentPostsRow = db
        .prepare("SELECT COUNT(*) AS cnt FROM social_posts WHERE status IN ('sent', 'partial')")
        .get() as { cnt: number };
      const schedPostsRow = db
        .prepare("SELECT COUNT(*) AS cnt FROM social_posts WHERE status = 'scheduled'")
        .get() as { cnt: number };

      const overrides = db
        .prepare('SELECT word_length, word, note FROM daily_word_overrides WHERE date_key = ?')
        .all(todayTehran) as Array<{ word_length: number; word: string; note: string }>;
      const overrideMap = new Map(overrides.map((o) => [o.word_length, o]));

      const todayWords = ([4, 5, 6] as const).map((len) => {
        const defaultEntry = getDailyWordServer(todayTehran, len);
        const ov = overrideMap.get(len);
        return {
          length: len,
          word: ov ? ov.word : defaultEntry.word,
          defaultWord: defaultEntry.word,
          isOverridden: Boolean(ov),
          note: ov?.note || '',
        };
      });

      const winRate =
        totalGamesPlayed > 0 ? Math.round((totalGamesWon / totalGamesPlayed) * 1000) / 10 : 0;

      res.json({
        todayTehran,
        kpis: {
          totalUsers: userRows.length,
          activeToday,
          totalGamesPlayed,
          totalGamesWon,
          winRate,
          totalSeeds,
          totalReferrals: Number(refRow?.cnt || 0),
          pushSubscribers: Number(pushRow?.cnt || 0),
          socialPostsSent: Number(sentPostsRow?.cnt || 0),
          scheduledPostsCount: Number(schedPostsRow?.cnt || 0),
        },
        activitySeries: dates14.map((d) => seriesMap.get(d)!),
        todayWords,
        channels: getSocialChannelReadiness(env, db),
        announcement: getAnnouncement(db),
        updateAnnouncement: getUpdateAnnouncement(db),
        adSlots: getAdSlots(db),
      });
    } catch (err) {
      console.error('Admin overview error:', err);
      res.status(500).json({ error: 'Failed to load overview analytics.' });
    }
  });

  // =========================================================
  // USERS DATABASE MANAGER
  // =========================================================
  app.get('/api/admin/users', requireAdminAuth, (_req, res) => {
    try {
      const pushCounts = db
        .prepare(
          'SELECT username, COUNT(*) AS cnt FROM push_subscriptions WHERE username IS NOT NULL GROUP BY username'
        )
        .all() as Array<{ username: string; cnt: number }>;
      const pushMap = new Map(pushCounts.map((r) => [r.username, Number(r.cnt)]));

      const rows = db
        .prepare(
          'SELECT username, stats_json, game_states_json, created_at, updated_at FROM users ORDER BY updated_at DESC'
        )
        .all() as Array<{
        username: string;
        stats_json: string;
        game_states_json: string;
        created_at: string;
        updated_at: string;
      }>;

      const users = rows.map((row) => {
        let stats = {};
        let gameStates = {};
        try {
          stats = JSON.parse(row.stats_json) || {};
        } catch {}
        try {
          gameStates = JSON.parse(row.game_states_json) || {};
        } catch {}
        return {
          username: row.username,
          stats,
          gameStates,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          pushSubscriptionsCount: pushMap.get(row.username) || 0,
        };
      });

      res.json({ users });
    } catch (err) {
      console.error('Admin list users error:', err);
      res.status(500).json({ error: 'Failed to load users.' });
    }
  });

  app.put('/api/admin/users/:username', requireAdminAuth, (req, res) => {
    try {
      const username = String(req.params.username || '').trim();
      const row = db
        .prepare(
          'SELECT username, password_hash, stats_json, game_states_json, created_at, updated_at FROM users WHERE username = ?'
        )
        .get(username) as
        | {
            username: string;
            password_hash: string;
            stats_json: string;
            game_states_json: string;
            created_at: string;
            updated_at: string;
          }
        | undefined;

      if (!row) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      let currentStats: Record<string, unknown> = {};
      let currentGameStates: Record<string, unknown> = {};
      try {
        currentStats = JSON.parse(row.stats_json) || {};
      } catch {}
      try {
        currentGameStates = JSON.parse(row.game_states_json) || {};
      } catch {}

      const clampInt = (val: unknown, fallback: number, max = 1_000_000) => {
        const n = Number(val);
        if (!Number.isFinite(n)) return fallback;
        return Math.max(0, Math.min(max, Math.round(n)));
      };

      if (req.body?.stats && typeof req.body.stats === 'object') {
        const s = req.body.stats as Record<string, unknown>;
        if ('points' in s) currentStats.points = clampInt(s.points, Number(currentStats.points) || 0);
        if ('currentStreak' in s)
          currentStats.currentStreak = clampInt(s.currentStreak, Number(currentStats.currentStreak) || 0, 10000);
        if ('maxStreak' in s)
          currentStats.maxStreak = clampInt(s.maxStreak, Number(currentStats.maxStreak) || 0, 10000);
        if ('gamesPlayed' in s)
          currentStats.gamesPlayed = clampInt(s.gamesPlayed, Number(currentStats.gamesPlayed) || 0, 100000);
        if ('gamesWon' in s)
          currentStats.gamesWon = clampInt(s.gamesWon, Number(currentStats.gamesWon) || 0, 100000);
        if ('lastPlayedDate' in s && typeof s.lastPlayedDate === 'string') {
          const trimmed = s.lastPlayedDate.trim();
          if (trimmed === '' || /^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
            currentStats.lastPlayedDate = trimmed;
          }
        }
        if (s.guessDistribution && typeof s.guessDistribution === 'object') {
          const gdRaw = s.guessDistribution as Record<string, unknown>;
          const nextGd: Record<string, number> = {};
          for (const k of ['1', '2', '3', '4', '5', '6']) {
            nextGd[k] = clampInt(gdRaw[k], 0, 100000);
          }
          currentStats.guessDistribution = nextGd;
        }
        if (s.completedDates && typeof s.completedDates === 'object') {
          currentStats.completedDates = s.completedDates;
        }
      }

      if (req.body?.resetToday === true) {
        const todayTehran = getTehranNowStrings().date;
        for (const key of Object.keys(currentGameStates)) {
          const st = currentGameStates[key] as { dateKey?: string } | undefined;
          if (!st?.dateKey || st.dateKey === todayTehran) {
            delete currentGameStates[key];
          }
        }
      } else if (req.body?.gameStates && typeof req.body.gameStates === 'object') {
        currentGameStates = req.body.gameStates;
      }

      let nextPasswordHash = row.password_hash;
      if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length > 0) {
        if (req.body.newPassword.length < 4 || req.body.newPassword.length > 128) {
          res.status(400).json({ error: 'New user password must be between 4 and 128 characters.' });
          return;
        }
        nextPasswordHash = deps.hashPassword(req.body.newPassword);
      }

      const nowIso = new Date().toISOString();
      db.prepare(
        `UPDATE users
         SET password_hash = ?, stats_json = ?, game_states_json = ?, updated_at = ?
         WHERE username = ?`
      ).run(
        nextPasswordHash,
        JSON.stringify(currentStats),
        JSON.stringify(currentGameStates),
        nowIso,
        username
      );

      const pushRow = db
        .prepare('SELECT COUNT(*) AS cnt FROM push_subscriptions WHERE username = ?')
        .get(username) as { cnt: number };

      res.json({
        ok: true,
        user: {
          username,
          stats: currentStats,
          gameStates: currentGameStates,
          createdAt: row.created_at,
          updatedAt: nowIso,
          pushSubscriptionsCount: Number(pushRow?.cnt || 0),
        },
      });
    } catch (err) {
      console.error('Admin update user error:', err);
      res.status(500).json({ error: 'Failed to update user.' });
    }
  });

  app.delete('/api/admin/users/:username', requireAdminAuth, (req, res) => {
    try {
      const username = String(req.params.username || '').trim();
      const del = db.prepare('DELETE FROM users WHERE username = ?').run(username);
      if (del.changes === 0) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      db.prepare('UPDATE push_subscriptions SET username = NULL WHERE username = ?').run(username);
      db.prepare('DELETE FROM referrals WHERE invitee_username = ? OR referrer_username = ?').run(
        username,
        username
      );
      res.json({ ok: true });
    } catch (err) {
      console.error('Admin delete user error:', err);
      res.status(500).json({ error: 'Failed to delete user.' });
    }
  });

  // =========================================================
  // SOCIAL POST STUDIO (MEDIA + WEBHOOK + MANUAL + SCHEDULED + LOG)
  // =========================================================
  app.post('/api/admin/social/upload', requireAdminAuth, (req, res) => {
    try {
      const check = validateAndDecodeBase64Image(req.body?.dataBase64);
      if (!check.valid || !check.buffer || !check.ext || !check.mimeType) {
        res.status(400).json({ error: check.error || 'Invalid image upload.' });
        return;
      }
      if (!fs.existsSync(mediaDir)) {
        fs.mkdirSync(mediaDir, { recursive: true });
      }
      const filename = `${crypto.randomBytes(16).toString('hex')}.${check.ext}`;
      const targetPath = path.join(mediaDir, filename);
      fs.writeFileSync(targetPath, check.buffer);

      const mediaUrl = `/api/social/media/${filename}`;
      const envCfg = getSocialChannelEnvConfig(env);
      res.status(201).json({
        ok: true,
        mediaUrl,
        publicUrl: `${envCfg.postUrl}${mediaUrl}`,
        mimeType: check.mimeType,
        sizeBytes: check.buffer.length,
      });
    } catch (err) {
      console.error('Admin social upload error:', err);
      res.status(500).json({ error: 'Failed to save uploaded photo.' });
    }
  });

  app.put('/api/admin/social/webhook', requireAdminAuth, (req, res) => {
    try {
      const rawUrl = typeof req.body?.webhookUrl === 'string' ? req.body.webhookUrl.trim() : '';
      const rawSecret =
        typeof req.body?.webhookSecret === 'string' ? req.body.webhookSecret.trim().slice(0, 200) : undefined;
      const clearSecret = Boolean(req.body?.clearSecret);

      if (!rawUrl) {
        setSetting(db, 'social_n8n_webhook', JSON.stringify({ webhookUrl: '', webhookSecret: '' }));
        res.json({ ok: true, channels: getSocialChannelReadiness(env, db) });
        return;
      }

      const check = validateHttpsExternalUrl(rawUrl, 'n8n Webhook URL');
      if (!check.valid || !check.url) {
        res.status(400).json({ error: check.error || 'Invalid n8n webhook URL.' });
        return;
      }

      let existingSecret = '';
      try {
        const prev = getSetting(db, 'social_n8n_webhook');
        if (prev) {
          const parsed = JSON.parse(prev) as { webhookSecret?: string };
          if (typeof parsed?.webhookSecret === 'string') existingSecret = parsed.webhookSecret;
        }
      } catch {}

      const nextSecret = clearSecret
        ? ''
        : rawSecret !== undefined && rawSecret !== ''
          ? rawSecret
          : existingSecret;

      setSetting(
        db,
        'social_n8n_webhook',
        JSON.stringify({ webhookUrl: check.url, webhookSecret: nextSecret })
      );
      res.json({ ok: true, channels: getSocialChannelReadiness(env, db) });
    } catch (err) {
      console.error('Admin update n8n webhook error:', err);
      res.status(500).json({ error: 'Failed to save n8n webhook settings.' });
    }
  });

  app.post('/api/admin/social/webhook/test', requireAdminAuth, async (_req, res) => {
    try {
      const n8nCfg = getN8nWebhookConfig(db, env);
      if (!n8nCfg.webhookUrl) {
        res.status(400).json({ error: 'Configure and save an n8n Webhook URL first.' });
        return;
      }
      const envCfg = getSocialChannelEnvConfig(env);
      const payload: N8nWebhookPayload = {
        event: 'social_post.test',
        postId: null,
        title: 'Kalambaz n8n Test',
        text: `تست اتصال کلمباز به n8n\n${envCfg.postUrl}`,
        bodyText: 'تست اتصال کلمباز به n8n',
        postUrl: envCfg.postUrl,
        mediaUrl: null,
        platforms: ['instagram', 'tiktok'],
        publishedAt: new Date().toISOString(),
      };
      const fn = transport.publishN8n || sendN8nWebhook;
      await fn(n8nCfg.webhookUrl, n8nCfg.webhookSecret, payload);
      res.json({ ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'n8n webhook test failed.';
      res.status(400).json({ error: msg });
    }
  });

  app.get('/api/admin/social/posts', requireAdminAuth, (_req, res) => {
    try {
      const rows = db
        .prepare('SELECT * FROM social_posts ORDER BY id DESC LIMIT 150')
        .all() as Array<Parameters<typeof mapSocialPostRow>[0]>;
      res.json({
        posts: rows.map(mapSocialPostRow),
        channels: getSocialChannelReadiness(env, db),
      });
    } catch (err) {
      console.error('Admin get social posts error:', err);
      res.status(500).json({ error: 'Failed to load social posts.' });
    }
  });

  app.post('/api/admin/social/posts', requireAdminAuth, async (req, res) => {
    try {
      const title =
        typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
      const bodyText =
        typeof req.body?.bodyText === 'string' ? req.body.bodyText.trim() : '';
      if (!bodyText || bodyText.length > 2000) {
        res.status(400).json({ error: 'Post text is required and must be under 2000 characters.' });
        return;
      }
      const mediaCheck = validatePostMediaUrl(req.body?.mediaUrl);
      if (!mediaCheck.valid) {
        res.status(400).json({ error: mediaCheck.error || 'Invalid photo URL.' });
        return;
      }
      const includeLink = req.body?.includeLink !== false;
      const targets = normalizeTargets(req.body?.targets);
      const requestedMode = String(req.body?.mode || 'draft');
      const publishNow = Boolean(req.body?.publishNow);
      const scheduledFor = normalizeScheduledFor(req.body?.scheduledFor);

      let mode: AdminSocialPostRecord['mode'] = 'draft';
      let status: AdminSocialPostRecord['status'] = 'draft';

      if (publishNow) {
        if (!hasAnyTargetSelected(targets)) {
          res.status(400).json({
            error: 'Select at least one channel (Telegram, X, Instagram, or TikTok) before publishing.',
          });
          return;
        }
        mode = 'published';
        status = 'draft';
      } else if (requestedMode === 'template') {
        mode = 'template';
        status = 'draft';
      } else if (requestedMode === 'scheduled') {
        if (!scheduledFor) {
          res.status(400).json({ error: 'Valid scheduled date/time (YYYY-MM-DDTHH:mm) is required.' });
          return;
        }
        if (!hasAnyTargetSelected(targets)) {
          res.status(400).json({ error: 'Select at least one channel to schedule this post.' });
          return;
        }
        mode = 'scheduled';
        status = 'scheduled';
      }

      const nowIso = new Date().toISOString();
      const info = db
        .prepare(
          `INSERT INTO social_posts
           (title, body_text, media_url, include_link, mode, targets_json, scheduled_for, status, deliveries_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?)`
        )
        .run(
          title,
          bodyText,
          mediaCheck.mediaUrl,
          includeLink ? 1 : 0,
          mode,
          JSON.stringify(targets),
          mode === 'scheduled' ? scheduledFor : null,
          status,
          nowIso,
          nowIso
        );

      const postId = Number(info.lastInsertRowid);
      if (publishNow) {
        const published = await dispatchSocialPostById(db, postId, {
          env,
          transport,
          mediaDir,
        });
        res.status(201).json({ ok: true, post: published });
        return;
      }

      const created = db
        .prepare('SELECT * FROM social_posts WHERE id = ?')
        .get(postId) as Parameters<typeof mapSocialPostRow>[0];
      res.status(201).json({ ok: true, post: mapSocialPostRow(created) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create social post.';
      res.status(400).json({ error: msg });
    }
  });

  app.put('/api/admin/social/posts/:id', requireAdminAuth, (req, res) => {
    try {
      const id = Number(req.params.id);
      const existingRow = db
        .prepare('SELECT * FROM social_posts WHERE id = ?')
        .get(id) as Parameters<typeof mapSocialPostRow>[0] | undefined;
      if (!existingRow) {
        res.status(404).json({ error: 'Post not found.' });
        return;
      }

      const existing = mapSocialPostRow(existingRow);
      const title =
        typeof req.body?.title === 'string'
          ? req.body.title.trim().slice(0, 120)
          : existing.title;
      const bodyText =
        typeof req.body?.bodyText === 'string' ? req.body.bodyText.trim() : existing.bodyText;
      if (!bodyText || bodyText.length > 2000) {
        res.status(400).json({ error: 'Post text must be between 1 and 2000 characters.' });
        return;
      }
      let mediaUrl = existing.mediaUrl;
      if (req.body?.mediaUrl !== undefined) {
        const mediaCheck = validatePostMediaUrl(req.body.mediaUrl);
        if (!mediaCheck.valid) {
          res.status(400).json({ error: mediaCheck.error || 'Invalid photo URL.' });
          return;
        }
        mediaUrl = mediaCheck.mediaUrl;
      }
      const includeLink =
        typeof req.body?.includeLink === 'boolean' ? req.body.includeLink : existing.includeLink;
      const targets = req.body?.targets ? normalizeTargets(req.body.targets) : existing.targets;
      const modeRaw = typeof req.body?.mode === 'string' ? req.body.mode : existing.mode;
      const mode = (['draft', 'template', 'scheduled', 'published'].includes(modeRaw)
        ? modeRaw
        : existing.mode) as AdminSocialPostRecord['mode'];
      const scheduledFor =
        req.body?.scheduledFor !== undefined
          ? normalizeScheduledFor(req.body.scheduledFor)
          : existing.scheduledFor;

      let status = existing.status;
      if (mode === 'scheduled') {
        if (!scheduledFor) {
          res.status(400).json({ error: 'Valid scheduled date/time is required.' });
          return;
        }
        status = 'scheduled';
      } else if (mode === 'draft' || mode === 'template') {
        status = 'draft';
      }

      const nowIso = new Date().toISOString();
      db.prepare(
        `UPDATE social_posts
         SET title = ?, body_text = ?, media_url = ?, include_link = ?, mode = ?, targets_json = ?, scheduled_for = ?, status = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        title,
        bodyText,
        mediaUrl,
        includeLink ? 1 : 0,
        mode,
        JSON.stringify(targets),
        mode === 'scheduled' ? scheduledFor : null,
        status,
        nowIso,
        id
      );

      const updated = db
        .prepare('SELECT * FROM social_posts WHERE id = ?')
        .get(id) as Parameters<typeof mapSocialPostRow>[0];
      res.json({ ok: true, post: mapSocialPostRow(updated) });
    } catch (err) {
      console.error('Admin update social post error:', err);
      res.status(500).json({ error: 'Failed to update social post.' });
    }
  });

  app.delete('/api/admin/social/posts/:id', requireAdminAuth, (req, res) => {
    const id = Number(req.params.id);
    const del = db.prepare('DELETE FROM social_posts WHERE id = ?').run(id);
    if (del.changes === 0) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/social/posts/:id/publish', requireAdminAuth, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const retryFailedOnly = Boolean(req.body?.retryFailedOnly);
      const updated = await dispatchSocialPostById(db, id, {
        retryFailedOnly,
        env,
        transport,
        mediaDir,
      });
      if (!updated) {
        res.status(404).json({ error: 'Post not found.' });
        return;
      }
      res.json({ ok: true, post: updated });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to publish post.';
      res.status(400).json({ error: msg });
    }
  });

  // =========================================================
  // DAILY WORDS SCHEDULE & OVERRIDES
  // =========================================================
  app.get('/api/admin/daily-words', requireAdminAuth, (req, res) => {
    try {
      const days = Math.max(7, Math.min(45, Number(req.query.days) || 21));
      const todayTehran = getTehranNowStrings().date;
      const startDate = addDaysToIsoDate(todayTehran, -3);
      const endDate = addDaysToIsoDate(startDate, days - 1);

      const overrideRows = db
        .prepare(
          'SELECT date_key, word_length, word, note FROM daily_word_overrides WHERE date_key >= ? AND date_key <= ?'
        )
        .all(startDate, endDate) as Array<{
        date_key: string;
        word_length: number;
        word: string;
        note: string;
      }>;

      const ovMap = new Map<string, { word: string; note: string }>();
      for (const r of overrideRows) {
        ovMap.set(`${r.date_key}:${r.word_length}`, { word: r.word, note: r.note || '' });
      }

      const rows = [];
      for (let i = 0; i < days; i++) {
        const dk = addDaysToIsoDate(startDate, i);
        const words: Record<
          number,
          { word: string; defaultWord: string; isOverridden: boolean; note: string }
        > = {};
        for (const len of [4, 5, 6] as const) {
          const defWord = getDailyWordServer(dk, len).word;
          const ov = ovMap.get(`${dk}:${len}`);
          words[len] = {
            word: ov ? ov.word : defWord,
            defaultWord: defWord,
            isOverridden: Boolean(ov),
            note: ov?.note || '',
          };
        }
        rows.push({
          dateKey: dk,
          isToday: dk === todayTehran,
          words,
        });
      }

      res.json({ todayTehran, rows });
    } catch (err) {
      console.error('Admin daily words error:', err);
      res.status(500).json({ error: 'Failed to load daily word schedule.' });
    }
  });

  app.put('/api/admin/daily-words', requireAdminAuth, (req, res) => {
    const check = validateWordOverrideInput(
      req.body?.dateKey,
      req.body?.wordLength,
      req.body?.word,
      req.body?.note
    );
    if (!check.valid || !check.dateKey || !check.wordLength || !check.word) {
      res.status(400).json({ error: check.error || 'Invalid word override.' });
      return;
    }

    db.prepare(
      `INSERT OR REPLACE INTO daily_word_overrides (date_key, word_length, word, note, updated_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(check.dateKey, check.wordLength, check.word, check.note || '', new Date().toISOString());

    res.json({ ok: true, word: check.word });
  });

  app.delete('/api/admin/daily-words/:dateKey/:wordLength', requireAdminAuth, (req, res) => {
    const dateKey = String(req.params.dateKey || '').trim();
    const wordLength = Number(req.params.wordLength);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || ![4, 5, 6].includes(wordLength)) {
      res.status(400).json({ error: 'Invalid dateKey or wordLength.' });
      return;
    }
    db.prepare('DELETE FROM daily_word_overrides WHERE date_key = ? AND word_length = ?').run(
      dateKey,
      wordLength
    );
    res.json({ ok: true });
  });

  // =========================================================
  // WEB PUSH STATS & BROADCAST
  // =========================================================
  app.get('/api/admin/push/stats', requireAdminAuth, (_req, res) => {
    try {
      const todayTehran = getTehranNowStrings().date;
      const rows = db
        .prepare(
          'SELECT endpoint_hash, endpoint, username, last_pushed_date, created_at FROM push_subscriptions ORDER BY created_at DESC'
        )
        .all() as Array<{
        endpoint_hash: string;
        endpoint: string;
        username: string | null;
        last_pushed_date: string | null;
        created_at: string;
      }>;

      let linkedUsersCount = 0;
      let guestDevicesCount = 0;
      let pushedTodayCount = 0;

      for (const r of rows) {
        if (r.username) linkedUsersCount++;
        else guestDevicesCount++;
        if (r.last_pushed_date === todayTehran) pushedTodayCount++;
      }

      res.json({
        totalSubscriptions: rows.length,
        linkedUsersCount,
        guestDevicesCount,
        pushedTodayCount,
        todayTehran,
        recentSubscriptions: rows.slice(0, 25).map((r) => ({
          id: r.endpoint_hash.slice(0, 12),
          host: sanitizeHostFromEndpoint(r.endpoint),
          username: r.username,
          lastPushedDate: r.last_pushed_date,
          createdAt: r.created_at,
        })),
      });
    } catch (err) {
      console.error('Admin push stats error:', err);
      res.status(500).json({ error: 'Failed to load push stats.' });
    }
  });

  app.post('/api/admin/push/broadcast', requireAdminAuth, async (req, res) => {
    try {
      const vapid = deps.getOrCreateVapidKeys();
      const todayTehran = getTehranNowStrings().date;
      const force = req.body?.force !== false;

      const subs = (
        force
          ? db
              .prepare('SELECT endpoint_hash, endpoint, p256dh, auth, username FROM push_subscriptions')
              .all()
          : db
              .prepare(
                'SELECT endpoint_hash, endpoint, p256dh, auth, username FROM push_subscriptions WHERE last_pushed_date IS NULL OR last_pushed_date != ?'
              )
              .all(todayTehran)
      ) as Array<{
        endpoint_hash: string;
        endpoint: string;
        p256dh: string;
        auth: string;
        username: string | null;
      }>;

      const markStmt = db.prepare(
        'UPDATE push_subscriptions SET last_pushed_date = ?, updated_at = ? WHERE endpoint_hash = ?'
      );
      const delStmt = db.prepare('DELETE FROM push_subscriptions WHERE endpoint_hash = ?');

      let sent = 0;
      let pruned = 0;
      let failed = 0;
      const nowIso = new Date().toISOString();

      for (const sub of subs) {
        try {
          const result = await sendWebPushWakeup(sub, vapid, 86400);
          if (result.ok) {
            markStmt.run(todayTehran, nowIso, sub.endpoint_hash);
            sent++;
          } else if (result.expired) {
            delStmt.run(sub.endpoint_hash);
            pruned++;
          } else {
            failed++;
          }
        } catch {
          failed++;
        }
      }

      res.json({
        ok: true,
        dateTehran: todayTehran,
        totalChecked: subs.length,
        sent,
        pruned,
        failed,
      });
    } catch (err) {
      console.error('Admin push broadcast error:', err);
      res.status(500).json({ error: 'Failed to send push broadcast.' });
    }
  });

  // =========================================================
  // REFERRALS TRACKING & LEADERBOARD
  // =========================================================
  app.get('/api/admin/referrals', requireAdminAuth, (_req, res) => {
    try {
      const totals = db
        .prepare('SELECT COUNT(*) AS cnt, COALESCE(SUM(reward_points), 0) AS total FROM referrals')
        .get() as { cnt: number; total: number };

      const leaderboard = db
        .prepare(
          `SELECT referrer_username AS username, COUNT(*) AS referralsCount, COALESCE(SUM(reward_points), 0) AS totalRewardSeeds
           FROM referrals
           GROUP BY referrer_username
           ORDER BY referralsCount DESC, totalRewardSeeds DESC
           LIMIT 50`
        )
        .all() as Array<{
        username: string;
        referralsCount: number;
        totalRewardSeeds: number;
      }>;

      const recent = db
        .prepare(
          `SELECT invitee_username AS inviteeUsername, referrer_username AS referrerUsername, reward_points AS rewardPoints, created_at AS createdAt
           FROM referrals
           ORDER BY created_at DESC
           LIMIT 100`
        )
        .all() as Array<{
        inviteeUsername: string;
        referrerUsername: string;
        rewardPoints: number;
        createdAt: string;
      }>;

      res.json({
        totalReferrals: Number(totals?.cnt || 0),
        totalRewardSeeds: Number(totals?.total || 0),
        leaderboard: leaderboard.map((r) => ({
          username: r.username,
          referralsCount: Number(r.referralsCount || 0),
          totalRewardSeeds: Number(r.totalRewardSeeds || 0),
        })),
        recent: recent.map((r) => ({
          inviteeUsername: r.inviteeUsername,
          referrerUsername: r.referrerUsername,
          rewardPoints: Number(r.rewardPoints || 0),
          createdAt: r.createdAt,
        })),
      });
    } catch (err) {
      console.error('Admin referrals error:', err);
      res.status(500).json({ error: 'Failed to load referral analytics.' });
    }
  });

  // =========================================================
  // IN-GAME ANNOUNCEMENT BANNER
  // =========================================================
  app.get('/api/admin/announcement', requireAdminAuth, (_req, res) => {
    res.json({ announcement: getAnnouncement(db) });
  });

  app.put('/api/admin/announcement', requireAdminAuth, (req, res) => {
    const check = validateAnnouncementInput(req.body);
    if (!check.valid || !check.value) {
      res.status(400).json({ error: check.error || 'Invalid announcement.' });
      return;
    }
    setSetting(db, 'site_announcement', JSON.stringify(check.value));
    res.json({ ok: true, announcement: check.value });
  });

  // =========================================================
  // RECENT UPDATE ANNOUNCEMENT (PATCH NOTES WITH LIVE PHOTOS)
  // =========================================================
  app.get('/api/admin/update-announcement', requireAdminAuth, (_req, res) => {
    res.json({ updateAnnouncement: getUpdateAnnouncement(db) });
  });

  app.put('/api/admin/update-announcement', requireAdminAuth, (req, res) => {
    const check = validateUpdateAnnouncementInput(req.body);
    if (!check.valid || !check.value) {
      res.status(400).json({ error: check.error || 'Invalid update announcement.' });
      return;
    }
    setSetting(db, 'update_announcement', JSON.stringify(check.value));
    res.json({ ok: true, updateAnnouncement: check.value });
  });

  app.post('/api/admin/update-announcement/trigger', requireAdminAuth, (req, res) => {
    const existing = getUpdateAnnouncement(db);
    const hasCustomBody = req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0;
    const candidate = hasCustomBody ? { ...existing, ...req.body } : existing;
    const triggerId = `upd-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    const check = validateUpdateAnnouncementInput({
      ...candidate,
      enabled: true,
      triggerId,
    });
    if (!check.valid || !check.value) {
      res.status(400).json({ error: check.error || 'Invalid update announcement.' });
      return;
    }
    setSetting(db, 'update_announcement', JSON.stringify(check.value));
    res.json({ ok: true, updateAnnouncement: check.value });
  });

  // =========================================================
  // 4-SLOT ADVERTISEMENT MODULES
  // =========================================================
  app.get('/api/admin/ads', requireAdminAuth, (_req, res) => {
    res.json({ adSlots: getAdSlots(db) });
  });

  app.put('/api/admin/ads', requireAdminAuth, (req, res) => {
    const check = validateAdSlotsInput(req.body);
    if (!check.valid || !check.value) {
      res.status(400).json({ error: check.error || 'Invalid advertisement slots payload.' });
      return;
    }
    setSetting(db, 'ad_slots', JSON.stringify(check.value));
    res.json({ ok: true, adSlots: check.value });
  });
}
