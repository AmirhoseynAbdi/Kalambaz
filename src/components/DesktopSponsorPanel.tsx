import React from 'react';
import { AdBanner } from './AdBanner';
import { DEFAULT_AD_SLOTS, EditableAdSlot } from '../utils/adSlots';

interface DesktopSponsorPanelProps {
  side?: 'right' | 'left';
  adIndices?: [number, number];
  ads?: EditableAdSlot[];
  darkMode: boolean;
  showAds: boolean;
  onOpenContact: () => void;
  onNotify: (msg: string) => void;
}

export const DesktopSponsorPanel: React.FC<DesktopSponsorPanelProps> = ({
  side = 'left',
  adIndices = [0, 1],
  ads,
  darkMode,
  showAds,
  onOpenContact,
  onNotify,
}) => {
  const activeAds = ads && ads.length > 0 ? ads : DEFAULT_AD_SLOTS;

  if (!showAds || activeAds.length === 0) {
    return <div className="hidden lg:block" aria-hidden="true" />;
  }

  return (
    <aside
      aria-label={side === 'right' ? 'بخش تبلیغات سمت راست' : 'بخش تبلیغات سمت چپ'}
      className={`relative z-10 hidden lg:flex flex-col gap-3.5 w-full max-w-[290px] xl:max-w-[320px] self-center ${
        side === 'right' ? 'justify-self-start' : 'justify-self-end'
      }`}
    >
      {adIndices.map((idx, slotPosition) => (
        <AdBanner
          key={`${side}-ad-${idx}-${slotPosition}`}
          position="sidebar"
          adIndex={idx % activeAds.length}
          ads={activeAds}
          darkMode={darkMode}
          onNotify={onNotify}
          onOpenContact={onOpenContact}
        />
      ))}
    </aside>
  );
};
