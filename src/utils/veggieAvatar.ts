import type {
  VeggieAccessory,
  VeggieAvatarConfig,
  VeggieBackdrop,
  VeggieExpression,
  VeggieKind,
} from '../types.ts';

export interface VeggieOptionMeta<T extends string> {
  id: T;
  labelFa: string;
}

export interface VeggieBackdropMeta extends VeggieOptionMeta<VeggieBackdrop> {
  bgInner: string;
  bgOuter: string;
  swatch: string;
  ring: string;
}

export const VEGGIE_KINDS: readonly VeggieOptionMeta<VeggieKind>[] = [
  { id: 'broccoli', labelFa: 'بروکلی' },
  { id: 'carrot', labelFa: 'هویج' },
  { id: 'eggplant', labelFa: 'بادمجان' },
  { id: 'tomato', labelFa: 'گوجه' },
  { id: 'corn', labelFa: 'ذرت' },
  { id: 'chili', labelFa: 'فلفل' },
  { id: 'avocado', labelFa: 'آووکادو' },
  { id: 'radish', labelFa: 'تربچه' },
];

export const VEGGIE_EXPRESSIONS: readonly VeggieOptionMeta<VeggieExpression>[] = [
  { id: 'happy', labelFa: 'شاد' },
  { id: 'cool', labelFa: 'باحال' },
  { id: 'wink', labelFa: 'چشمک' },
  { id: 'cheeky', labelFa: 'شیطون' },
  { id: 'surprised', labelFa: 'متعجب' },
  { id: 'sleepy', labelFa: 'خوابالو' },
];

export const VEGGIE_ACCESSORIES: readonly VeggieOptionMeta<VeggieAccessory>[] = [
  { id: 'none', labelFa: 'ساده' },
  { id: 'crown', labelFa: 'تاج' },
  { id: 'beanie', labelFa: 'کلاه' },
  { id: 'glasses', labelFa: 'عینک' },
  { id: 'bow', labelFa: 'پاپیون' },
  { id: 'chef', labelFa: 'سرآشپز' },
  { id: 'sprout', labelFa: 'جوانه' },
];

export const VEGGIE_BACKDROPS: readonly VeggieBackdropMeta[] = [
  { id: 'mint', labelFa: 'نعنایی', bgInner: '#ecfdf5', bgOuter: '#86efac', swatch: '#86efac', ring: '#16a34a' },
  { id: 'lavender', labelFa: 'یاسی', bgInner: '#f5f3ff', bgOuter: '#c4b5fd', swatch: '#c4b5fd', ring: '#7e22ce' },
  { id: 'peach', labelFa: 'هلویی', bgInner: '#fff7ed', bgOuter: '#fdba74', swatch: '#fdba74', ring: '#ea580c' },
  { id: 'sky', labelFa: 'آسمانی', bgInner: '#f0f9ff', bgOuter: '#7dd3fc', swatch: '#7dd3fc', ring: '#0284c7' },
  { id: 'butter', labelFa: 'کره‌ای', bgInner: '#fefce8', bgOuter: '#fde047', swatch: '#fde047', ring: '#ca8a04' },
  { id: 'rose', labelFa: 'صورتی', bgInner: '#fff1f2', bgOuter: '#fda4af', swatch: '#fda4af', ring: '#e11d48' },
  { id: 'plum', labelFa: 'آلویی', bgInner: '#6d28d9', bgOuter: '#2e1065', swatch: '#5b21b6', ring: '#a855f7' },
  { id: 'forest', labelFa: 'جنگلی', bgInner: '#15803d', bgOuter: '#052e16', swatch: '#15803d', ring: '#4ade80' },
];

const VALID_VEGGIE_SET = new Set<string>(VEGGIE_KINDS.map((v) => v.id));
const VALID_EXPRESSION_SET = new Set<string>(VEGGIE_EXPRESSIONS.map((v) => v.id));
const VALID_ACCESSORY_SET = new Set<string>(VEGGIE_ACCESSORIES.map((v) => v.id));
const VALID_BACKDROP_SET = new Set<string>(VEGGIE_BACKDROPS.map((v) => v.id));

export const BACKDROP_MAP: Record<VeggieBackdrop, VeggieBackdropMeta> = VEGGIE_BACKDROPS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<VeggieBackdrop, VeggieBackdropMeta>
);

function hashUsername(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Deterministic, charming cartoon vegetable avatar derived from a username
 * so every player and friend has a distinct veggie character even before customizing.
 */
export function getDefaultVeggieAvatar(username?: string | null): VeggieAvatarConfig {
  const clean = typeof username === 'string' ? username.trim().toLowerCase() : '';
  if (!clean) {
    return {
      veggie: 'broccoli',
      expression: 'happy',
      accessory: 'none',
      backdrop: 'mint',
    };
  }
  const h = hashUsername(clean);
  const veggie = VEGGIE_KINDS[h % VEGGIE_KINDS.length].id;
  const expression = VEGGIE_EXPRESSIONS[(h >>> 4) % 4].id; // happy / cool / wink / cheeky
  const accessory: VeggieAccessory = (h >>> 8) % 3 === 0 ? VEGGIE_ACCESSORIES[1 + ((h >>> 10) % (VEGGIE_ACCESSORIES.length - 1))].id : 'none';
  const backdrop = VEGGIE_BACKDROPS[(h >>> 14) % VEGGIE_BACKDROPS.length].id;
  return { veggie, expression, accessory, backdrop };
}

/**
 * Validate and sanitize any untrusted avatar object (from localStorage or backend JSON),
 * falling back cleanly to the deterministic default for the given username.
 */
export function sanitizeVeggieAvatar(
  raw: unknown,
  fallbackUsername?: string | null
): VeggieAvatarConfig {
  const fallback = getDefaultVeggieAvatar(fallbackUsername);
  if (!raw || typeof raw !== 'object') {
    return fallback;
  }
  const obj = raw as Record<string, unknown>;
  return {
    veggie:
      typeof obj.veggie === 'string' && VALID_VEGGIE_SET.has(obj.veggie)
        ? (obj.veggie as VeggieKind)
        : fallback.veggie,
    expression:
      typeof obj.expression === 'string' && VALID_EXPRESSION_SET.has(obj.expression)
        ? (obj.expression as VeggieExpression)
        : fallback.expression,
    accessory:
      typeof obj.accessory === 'string' && VALID_ACCESSORY_SET.has(obj.accessory)
        ? (obj.accessory as VeggieAccessory)
        : fallback.accessory,
    backdrop:
      typeof obj.backdrop === 'string' && VALID_BACKDROP_SET.has(obj.backdrop)
        ? (obj.backdrop as VeggieBackdrop)
        : fallback.backdrop,
  };
}

/**
 * Extract an explicit sanitized avatar from raw stats JSON ONLY if present & valid
 * (returns undefined when a user has not customized an avatar yet).
 */
export function extractStoredVeggieAvatar(raw: unknown): VeggieAvatarConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.veggie === 'string' &&
    VALID_VEGGIE_SET.has(obj.veggie) &&
    typeof obj.expression === 'string' &&
    VALID_EXPRESSION_SET.has(obj.expression) &&
    typeof obj.accessory === 'string' &&
    VALID_ACCESSORY_SET.has(obj.accessory) &&
    typeof obj.backdrop === 'string' &&
    VALID_BACKDROP_SET.has(obj.backdrop)
  ) {
    return {
      veggie: obj.veggie as VeggieKind,
      expression: obj.expression as VeggieExpression,
      accessory: obj.accessory as VeggieAccessory,
      backdrop: obj.backdrop as VeggieBackdrop,
    };
  }
  return undefined;
}

export function randomizeVeggieAvatar(rng: () => number = Math.random): VeggieAvatarConfig {
  const pick = <T,>(arr: readonly T[]): T =>
    arr[Math.floor(Math.max(0, Math.min(0.999999, rng())) * arr.length)];

  return {
    veggie: pick(VEGGIE_KINDS).id,
    expression: pick(VEGGIE_EXPRESSIONS).id,
    accessory: pick(VEGGIE_ACCESSORIES).id,
    backdrop: pick(VEGGIE_BACKDROPS).id,
  };
}

export function areAvatarsEqual(a?: VeggieAvatarConfig | null, b?: VeggieAvatarConfig | null): boolean {
  if (!a || !b) return false;
  return (
    a.veggie === b.veggie &&
    a.expression === b.expression &&
    a.accessory === b.accessory &&
    a.backdrop === b.backdrop
  );
}
