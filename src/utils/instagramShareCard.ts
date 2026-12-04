import { EvaluationResult, GameStatus } from '../types';
import { gregorianToJalaliParts } from './streakCalendar';

export type ShareTileStatus = 'correct' | 'present' | 'absent' | 'empty';

export interface InstagramShareInput {
  evaluations: EvaluationResult[][];
  wordLength: 4 | 5 | 6;
  maxGuesses?: number;
  gameStatus: GameStatus;
  hardMode: boolean;
  highContrast?: boolean;
  currentStreak: number;
  points: number;
  dateKey?: string; // YYYY-MM-DD
}

export interface InstagramShareTileRect {
  row: number;
  col: number; // logical RTL index: 0 = rightmost letter
  status: ShareTileStatus;
  x: number;
  y: number;
  size: number;
}

export interface InstagramShareSpec {
  width: number;
  height: number;
  wordLength: 4 | 5 | 6;
  maxGuesses: number;
  attemptsUsed: number;
  gameStatus: GameStatus;
  hardMode: boolean;
  highContrast: boolean;
  headlineScore: string;
  subtitleFa: string;
  lengthBadgeFa: string;
  dateLabelFa: string;
  streakTextFa: string;
  seedsTextFa: string;
  accentHex: string;
  accentSoftHex: string;
  rows: ShareTileStatus[][];
  tiles: InstagramShareTileRect[];
  gridBox: { x: number; y: number; width: number; height: number };
}

const PERSIAN_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

const LENGTH_ACCENTS: Record<4 | 5 | 6, { accent: string; soft: string; glowRgba: string }> = {
  4: { accent: '#16a34a', soft: '#4ade80', glowRgba: 'rgba(22, 163, 74, 0.22)' },
  5: { accent: '#7e22ce', soft: '#c084fc', glowRgba: 'rgba(126, 34, 206, 0.22)' },
  6: { accent: '#d97706', soft: '#fbbf24', glowRgba: 'rgba(217, 119, 6, 0.22)' },
};

/**
 * Pure helper: detect iPhone / iPad / iPod Safari & WKWebView environments
 * where `<a download>` on data URLs fails and iOS Share Sheet (`files` only) or
 * long-press Save-to-Photos should be prioritized.
 */
export function isIosSafariLike(
  userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '',
  maxTouchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0
): boolean {
  if (/iP(hone|ad|od)/i.test(userAgent)) return true;
  // iPadOS 13+ reports Macintosh userAgent with multi-touch support
  if (/Macintosh/i.test(userAgent) && maxTouchPoints > 1) return true;
  return false;
}

/**
 * Pure helper: convert a `data:image/png;base64,...` URL into a real binary Blob.
 * Used as a reliable fallback on iOS/Safari versions where `canvas.toBlob` returns null.
 */
export function dataUrlToPngBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: 'image/png' });
}

/**
 * Pure helper: build an iOS Safari-compatible Web Share API payload containing ONLY `files`.
 * On iOS Safari (iOS 15-18), passing `title` or `text` alongside `files` causes `navigator.share`
 * to reject or drop "Save Image" / Instagram from the share sheet.
 */
export function buildWebShareFilePayload(blob: Blob, filename: string): { files: File[] } {
  const safeName = filename.endsWith('.png') ? filename : `${filename}.png`;
  const file = new File([blob], safeName, { type: 'image/png' });
  return { files: [file] };
}

function formatJalaliDateFa(dateKey?: string): string {
  const key =
    dateKey && /^\d{4}-\d{2}-\d{2}$/.test(dateKey)
      ? dateKey
      : new Date().toISOString().slice(0, 10);
  const parts = gregorianToJalaliParts(key);
  if (!parts) return '';
  const monthName = PERSIAN_MONTHS[parts.month - 1] || '';
  return `${parts.day.toLocaleString('fa-IR')} ${monthName} ${parts.year.toLocaleString('fa-IR').replace(/٬/g, '')}`;
}

/**
 * Pure, deterministic spec builder for the 1080x1920 spoiler-free Instagram Story card.
 * Strips all letters completely — only tile evaluation statuses and stats are included.
 * Lays out each row right-to-left (col 0 = rightmost tile) to match Persian GameBoard order.
 */
export function buildInstagramShareSpec(input: InstagramShareInput): InstagramShareSpec {
  const width = 1080;
  const height = 1920;
  const maxGuesses = input.maxGuesses ?? 6;
  const wordLength = input.wordLength;
  const attemptsUsed = Math.min(maxGuesses, input.evaluations.length);

  // Strip letters completely — only keep status values
  const rows: ShareTileStatus[][] = [];
  for (let r = 0; r < maxGuesses; r++) {
    const evalRow = input.evaluations[r];
    const rowStatuses: ShareTileStatus[] = [];
    for (let c = 0; c < wordLength; c++) {
      const cell = evalRow?.[c];
      if (!cell) {
        rowStatuses.push('empty');
      } else if (cell.status === 'correct' || cell.status === 'present' || cell.status === 'absent') {
        rowStatuses.push(cell.status);
      } else {
        rowStatuses.push('empty');
      }
    }
    rows.push(rowStatuses);
  }

  // Compute grid geometry inside the 1080x1920 story frame
  const gap = wordLength === 6 ? 18 : 20;
  const tileSize = wordLength === 6 ? 114 : wordLength === 5 ? 126 : 132;
  const gridWidth = wordLength * tileSize + (wordLength - 1) * gap;
  const gridHeight = maxGuesses * tileSize + (maxGuesses - 1) * gap;
  const gridX = Math.round((width - gridWidth) / 2);
  const gridY = 540;

  const tiles: InstagramShareTileRect[] = [];
  for (let r = 0; r < maxGuesses; r++) {
    for (let c = 0; c < wordLength; c++) {
      // RTL mapping: logical col 0 is the rightmost tile
      const x = gridX + (wordLength - 1 - c) * (tileSize + gap);
      const y = gridY + r * (tileSize + gap);
      tiles.push({
        row: r,
        col: c,
        status: rows[r][c],
        x,
        y,
        size: tileSize,
      });
    }
  }

  const faLen = wordLength.toLocaleString('fa-IR');
  const faMax = maxGuesses.toLocaleString('fa-IR');
  const faAttempts = attemptsUsed.toLocaleString('fa-IR');

  const headlineScore =
    input.gameStatus === 'won'
      ? `${faAttempts} / ${faMax}`
      : input.gameStatus === 'lost'
      ? `✗ / ${faMax}`
      : `${faAttempts} / ${faMax}`;

  const subtitleFa =
    input.gameStatus === 'won'
      ? attemptsUsed <= 2
        ? 'حدس فوق‌العاده سریع!'
        : attemptsUsed <= 4
        ? 'کلمه امروز رو پیدا کردم!'
        : 'در لحظه آخر حدس زدم!'
      : 'معمای امروز سخت بود!';

  const lengthBadgeFa = input.hardMode
    ? `کلمه ${faLen} حرفی • حالت سخت ⚡`
    : `کلمه ${faLen} حرفی`;

  const accent = LENGTH_ACCENTS[wordLength] || LENGTH_ACCENTS[5];

  return {
    width,
    height,
    wordLength,
    maxGuesses,
    attemptsUsed,
    gameStatus: input.gameStatus,
    hardMode: input.hardMode,
    highContrast: Boolean(input.highContrast),
    headlineScore,
    subtitleFa,
    lengthBadgeFa,
    dateLabelFa: formatJalaliDateFa(input.dateKey),
    streakTextFa: `${Math.max(0, input.currentStreak).toLocaleString('fa-IR')} روز`,
    seedsTextFa: `${Math.max(0, input.points).toLocaleString('fa-IR')} بذر`,
    accentHex: accent.accent,
    accentSoftHex: accent.soft,
    rows,
    tiles,
    gridBox: { x: gridX, y: gridY, width: gridWidth, height: gridHeight },
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Renders a crisp 1080x1920 PNG Instagram Story image onto an offscreen canvas.
 * Never draws any guessed or target letters.
 */
export async function renderInstagramStoryBlob(
  input: InstagramShareInput
): Promise<{ blob: Blob; dataUrl: string; filename: string; spec: InstagramShareSpec }> {
  const spec = buildInstagramShareSpec(input);

  // Wait briefly for web fonts (Vazirmatn / Lalezar) to be ready if supported
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 600)),
      ]);
    } catch {
      // Proceed with fallback system fonts
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable');
  }

  // 1. Rich background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, spec.width, spec.height);
  bgGrad.addColorStop(0, '#140e21');
  bgGrad.addColorStop(0.5, '#1c1332');
  bgGrad.addColorStop(1, '#0f1a19');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, spec.width, spec.height);

  // Subtle ambient radial glows (explicit rgba for universal Safari/WebKit compatibility)
  const accentInfo = LENGTH_ACCENTS[spec.wordLength] || LENGTH_ACCENTS[5];
  const topGlow = ctx.createRadialGradient(spec.width * 0.5, 220, 40, spec.width * 0.5, 220, 560);
  topGlow.addColorStop(0, accentInfo.glowRgba);
  topGlow.addColorStop(1, 'rgba(20, 14, 33, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, spec.width, 900);

  const bottomGlow = ctx.createRadialGradient(spec.width * 0.5, 1660, 40, spec.width * 0.5, 1660, 520);
  bottomGlow.addColorStop(0, 'rgba(22, 163, 74, 0.22)');
  bottomGlow.addColorStop(1, 'rgba(15, 26, 25, 0)');
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 1100, spec.width, 820);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // 2. Top Brand Header: 🥦 کلمباز
  ctx.direction = 'rtl';
  ctx.font = '900 94px "Lalezar", "Vazirmatn", sans-serif';
  ctx.fillStyle = '#4ade80';
  ctx.fillText('🥦 کلمباز', spec.width / 2, 148);

  // Date + Word Length Pill
  const metaText = spec.dateLabelFa
    ? `${spec.lengthBadgeFa}   •   ${spec.dateLabelFa}`
    : spec.lengthBadgeFa;
  ctx.font = '700 32px "Vazirmatn", sans-serif';
  const metaWidth = Math.min(spec.width - 140, Math.max(460, ctx.measureText(metaText).width + 80));
  drawRoundedRect(ctx, (spec.width - metaWidth) / 2, 222, metaWidth, 64, 32);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fill();
  ctx.fillStyle = '#e9d5ff';
  ctx.fillText(metaText, spec.width / 2, 255);

  // 3. Main Tonal Card Frame
  const cardX = 76;
  const cardY = 324;
  const cardW = spec.width - cardX * 2;
  const cardH = spec.gridBox.y + spec.gridBox.height + 60 - cardY;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 48);
  ctx.fillStyle = '#211836';
  ctx.fill();

  // Accent top bar inside card
  drawRoundedRect(ctx, spec.width / 2 - 90, cardY + 24, 180, 10, 5);
  ctx.fillStyle = spec.accentHex;
  ctx.fill();

  // Attempt Score Headline (e.g., ۴ / ۶)
  ctx.direction = 'ltr';
  ctx.font = '900 84px "Vazirmatn", sans-serif';
  ctx.fillStyle = spec.gameStatus === 'won' ? '#ffffff' : '#fca5a5';
  ctx.fillText(spec.headlineScore, spec.width / 2, cardY + 102);

  // Persian Subtitle
  ctx.direction = 'rtl';
  ctx.font = '700 34px "Vazirmatn", sans-serif';
  ctx.fillStyle = spec.accentSoftHex;
  ctx.fillText(spec.subtitleFa, spec.width / 2, cardY + 168);

  // 4. Spoiler-Free Attempt Grid (NO letters drawn!)
  const tileRadius = spec.wordLength === 6 ? 22 : 24;
  for (const tile of spec.tiles) {
    let fill = '#181129'; // empty row
    let highlight = false;

    if (tile.status === 'correct') {
      fill = spec.highContrast ? '#16a34a' : '#15803d';
      highlight = true;
    } else if (tile.status === 'present') {
      fill = spec.highContrast ? '#f97316' : '#ca8a04';
      highlight = true;
    } else if (tile.status === 'absent') {
      fill = '#33264f';
    }

    drawRoundedRect(ctx, tile.x, tile.y, tile.size, tile.size, tileRadius);
    ctx.fillStyle = fill;
    ctx.fill();

    // Subtle top sheen on colored tiles for tactile depth
    if (highlight) {
      drawRoundedRect(ctx, tile.x + 8, tile.y + 8, tile.size - 16, Math.round(tile.size * 0.28), tileRadius - 6);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fill();
    } else if (tile.status === 'empty') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = 3;
      drawRoundedRect(ctx, tile.x + 1.5, tile.y + 1.5, tile.size - 3, tile.size - 3, tileRadius);
      ctx.stroke();
    }
  }

  // 5. Stats Strip (Streak + Seeds) below the main card
  const statsY = cardY + cardH + 38;
  const statGap = 24;
  const statW = (cardW - statGap) / 2;
  const statH = 118;

  // Right Pill: Streak
  drawRoundedRect(ctx, cardX + statW + statGap, statsY, statW, statH, 30);
  ctx.fillStyle = '#211836';
  ctx.fill();
  ctx.direction = 'rtl';
  ctx.font = '700 26px "Vazirmatn", sans-serif';
  ctx.fillStyle = '#c4b5fd';
  ctx.fillText('🔥 استریک روزانه', cardX + statW + statGap + statW / 2, statsY + 38);
  ctx.font = '900 38px "Vazirmatn", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(spec.streakTextFa, cardX + statW + statGap + statW / 2, statsY + 84);

  // Left Pill: Seeds
  drawRoundedRect(ctx, cardX, statsY, statW, statH, 30);
  ctx.fillStyle = '#163a2a';
  ctx.fill();
  ctx.font = '700 26px "Vazirmatn", sans-serif';
  ctx.fillStyle = '#a7f3d0';
  ctx.fillText('🌱 موجودی بذر', cardX + statW / 2, statsY + 38);
  ctx.font = '900 38px "Vazirmatn", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(spec.seedsTextFa, cardX + statW / 2, statsY + 84);

  // 6. Footer CTA & Instagram Tag (always clear of the stats strip)
  const ctaY = Math.min(spec.height - 156, statsY + statH + 84);
  const brandY = ctaY + 64;
  ctx.direction = 'rtl';
  ctx.font = '700 30px "Vazirmatn", sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('تو هم کلمه امروز رو حدس بزن 👇', spec.width / 2, ctaY);

  ctx.direction = 'ltr';
  ctx.font = '800 34px "Vazirmatn", monospace, sans-serif';
  ctx.fillStyle = '#86efac';
  ctx.fillText('kalambaz.ir   •   @kalambaz_ir', spec.width / 2, brandY);

  // Encode PNG once cleanly with iOS Safari fallback (avoids WebKit double-encode & null toBlob quirks)
  let blob: Blob | null = null;
  let dataUrl = '';

  if (typeof canvas.toBlob === 'function') {
    blob = await new Promise<Blob | null>((resolve) => {
      let settled = false;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      }, 2500);
      try {
        canvas.toBlob((b) => {
          if (!settled) {
            settled = true;
            window.clearTimeout(timer);
            resolve(b && b.size > 0 ? b : null);
          }
        }, 'image/png');
      } catch {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(null);
        }
      }
    });
  }

  if (!blob) {
    dataUrl = canvas.toDataURL('image/png');
    if (!dataUrl || dataUrl === 'data:,') {
      throw new Error('Failed to export Instagram share PNG');
    }
    blob = dataUrlToPngBlob(dataUrl);
  }

  // Release canvas backing memory immediately to stay well under iOS Safari's canvas memory limit
  canvas.width = 0;
  canvas.height = 0;

  if (!dataUrl) {
    dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string' && reader.result.startsWith('data:image/png')) {
          resolve(reader.result);
        } else {
          reject(new Error('Failed to read PNG data URL'));
        }
      };
      reader.onerror = () => reject(new Error('Failed to read PNG data URL'));
      reader.readAsDataURL(blob!);
    });
  }

  const safeDate = (input.dateKey || new Date().toISOString().slice(0, 10)).replace(/[^0-9-]/g, '');
  const filename = `kalambaz-${spec.wordLength}letter-${safeDate}.png`;

  return { blob, dataUrl, filename, spec };
}

/**
 * Triggers a PNG download using a Blob Object URL (far more reliable on Safari/iOS than huge data: URLs),
 * delaying revocation so Safari finishes reading the blob stream.
 */
export function triggerSafariSafePngDownload(blob: Blob, dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  let objectUrl: string | null = null;
  try {
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      objectUrl = URL.createObjectURL(blob);
      link.href = objectUrl;
    } else {
      link.href = dataUrl;
    }
  } catch {
    link.href = dataUrl;
  }

  link.download = filename;
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  if (objectUrl) {
    window.setTimeout(() => {
      try {
        URL.revokeObjectURL(objectUrl!);
      } catch {}
    }, 60_000);
  }
}
