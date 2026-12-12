import React from 'react';
import {
  Award,
  Coffee,
  Crown,
  Flame,
  Gamepad2,
  Gift,
  Globe,
  Heart,
  Megaphone,
  Music,
  Percent,
  Rocket,
  ShoppingBag,
  Sparkles,
  Sprout,
  Star,
  Tag,
  Zap,
} from 'lucide-react';
import {
  AdSlotIconKey,
  isSafeAdImageUrl,
  normalizeAdSlotIconKey,
} from '../utils/adSlots';

export const AD_ICON_META: Record<
  AdSlotIconKey,
  {
    fa: string;
    en: string;
    Icon: React.ComponentType<{ className?: string }> | null;
  }
> = {
  megaphone: { fa: 'بلندگو', en: 'Megaphone', Icon: Megaphone },
  sprout: { fa: 'جوانه', en: 'Sprout', Icon: Sprout },
  sparkles: { fa: 'درخشش', en: 'Sparkles', Icon: Sparkles },
  'shopping-bag': { fa: 'فروشگاه', en: 'Shop', Icon: ShoppingBag },
  gift: { fa: 'هدیه', en: 'Gift', Icon: Gift },
  coffee: { fa: 'کافه', en: 'Coffee', Icon: Coffee },
  star: { fa: 'ستاره', en: 'Star', Icon: Star },
  flame: { fa: 'داغ', en: 'Hot', Icon: Flame },
  rocket: { fa: 'پرتاب', en: 'Launch', Icon: Rocket },
  heart: { fa: 'محبوب', en: 'Love', Icon: Heart },
  crown: { fa: 'ویژه', en: 'VIP', Icon: Crown },
  globe: { fa: 'وب‌سایت', en: 'Web', Icon: Globe },
  percent: { fa: 'تخفیف', en: 'Sale', Icon: Percent },
  tag: { fa: 'برچسب', en: 'Offer', Icon: Tag },
  award: { fa: 'جایزه', en: 'Award', Icon: Award },
  zap: { fa: 'سریع', en: 'Flash', Icon: Zap },
  music: { fa: 'موزیک', en: 'Music', Icon: Music },
  gamepad: { fa: 'بازی', en: 'Gaming', Icon: Gamepad2 },
  none: { fa: 'بدون آیکون', en: 'None', Icon: null },
};

interface AdSlotIconProps {
  icon: string;
  iconImageUrl?: string;
  alt?: string;
  className?: string;
  imgClassName?: string;
}

export const AdSlotIcon: React.FC<AdSlotIconProps> = ({
  icon,
  iconImageUrl,
  alt = '',
  className = 'w-5 h-5',
  imgClassName = 'w-full h-full object-cover rounded-xl',
}) => {
  const safeIconImg =
    iconImageUrl && isSafeAdImageUrl(iconImageUrl) ? iconImageUrl.trim() : '';

  if (safeIconImg) {
    return <img src={safeIconImg} alt={alt} loading="lazy" className={imgClassName} />;
  }

  const key = normalizeAdSlotIconKey(icon, 'megaphone');
  const IconComp = AD_ICON_META[key]?.Icon;
  if (!IconComp) return null;
  return <IconComp className={className} aria-hidden="true" />;
};
