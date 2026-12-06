import React, { useState } from 'react';
import { X, CheckCircle2, ZoomIn, Calendar, Layers } from 'lucide-react';
import {
  UpdateAnnouncementRecord,
  isSafeUpdateImageUrl,
} from '../../utils/updateAnnouncement';
import { VeggieAvatar } from '../VeggieAvatar';
import type { VeggieAvatarConfig } from '../../types';

const PATCH_HERO_AVATARS: readonly VeggieAvatarConfig[] = [
  { veggie: 'broccoli', expression: 'cool', accessory: 'crown', backdrop: 'mint' },
  { veggie: 'avocado', expression: 'wink', accessory: 'chef', backdrop: 'lavender' },
  { veggie: 'carrot', expression: 'cheeky', accessory: 'glasses', backdrop: 'peach' },
];

interface UpdateNotesModalProps {
  isOpen: boolean;
  announcement: UpdateAnnouncementRecord | null;
  onClose: () => void;
  darkMode?: boolean;
  isPreview?: boolean;
}

export const UpdateNotesModal: React.FC<UpdateNotesModalProps> = ({
  isOpen,
  announcement,
  onClose,
  darkMode = true,
  isPreview = false,
}) => {
  const [zoomedImage, setZoomedImage] = useState<{
    src: string;
    caption: string;
  } | null>(null);

  if (!isOpen || !announcement) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="اطلاعیه آپدیت جدید کلمباز"
      data-testid="update-notes-modal"
    >
      <div
        dir="rtl"
        className={`relative w-full max-w-lg max-h-[90dvh] flex flex-col rounded-3xl shadow-2xl overflow-hidden ${
          darkMode
            ? 'bg-[#1e1633] text-[#f5f3ff] shadow-black/60'
            : 'bg-white text-[#14532d] shadow-emerald-950/20'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          className={`shrink-0 px-5 pt-5 pb-4 border-b ${
            darkMode
              ? 'bg-gradient-to-b from-[#2b1f4a] to-[#1e1633] border-white/10'
              : 'bg-gradient-to-b from-[#eefaf2] to-white border-emerald-950/10'
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن اطلاعیه آپدیت"
            className={`absolute top-4 left-4 p-1.5 rounded-xl transition-colors ${
              darkMode
                ? 'bg-[#2e224b] text-[#d8b4fe] hover:text-white hover:bg-[#3c2d62]'
                : 'bg-[#dcfce7] text-[#166534] hover:text-[#14532d] hover:bg-[#bbf7d0]'
            }`}
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3 mb-2.5 pl-9">
            <div className="flex items-center -space-x-2 space-x-reverse shrink-0" aria-hidden="true">
              {PATCH_HERO_AVATARS.map((cfg, i) => (
                <div
                  key={cfg.veggie}
                  className={`rounded-xl ring-2 ${
                    darkMode ? 'ring-[#2b1f4a]' : 'ring-[#eefaf2]'
                  } ${i === 1 ? 'z-20 scale-105' : 'z-10'}`}
                >
                  <VeggieAvatar config={cfg} size={34} />
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-extrabold">
              <span
                className={`inline-flex items-center gap-1 ${
                  darkMode ? 'text-[#86efac]' : 'text-[#15803d]'
                }`}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>{announcement.version}</span>
              </span>
              {announcement.releaseDate && (
                <span
                  className={`inline-flex items-center gap-1 ${
                    darkMode ? 'text-[#c4b5fd]' : 'text-[#6b21a8]'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  <span>{announcement.releaseDate}</span>
                </span>
              )}
              {isPreview && (
                <span className="text-amber-400">· پیش‌نمایش مدیریت</span>
              )}
            </div>
          </div>

          <h2 className="text-xl sm:text-2xl font-black font-['Lalezar',sans-serif] leading-snug">
            {announcement.title}
          </h2>
          {announcement.subtitle && (
            <p
              className={`mt-1.5 text-xs sm:text-[13px] font-semibold leading-relaxed ${
                darkMode ? 'text-[#d8c7f0]' : 'text-[#166534]'
              }`}
            >
              {announcement.subtitle}
            </p>
          )}
        </div>

        {/* Scrollable Patch Notes & Live Test Photos */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {announcement.sections.map((section, idx) => {
            const safeImg =
              section.imageUrl && isSafeUpdateImageUrl(section.imageUrl)
                ? section.imageUrl
                : null;

            return (
              <article
                key={section.id || `sec-${idx}`}
                data-testid={`update-note-section-${section.id || idx}`}
                className={`rounded-2xl p-4 space-y-3 ${
                  darkMode ? 'bg-[#171126]' : 'bg-[#f4fbf6]'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-black shrink-0 mt-0.5 tabular-nums ${
                      darkMode
                        ? 'bg-[#2e224b] text-[#c084fc]'
                        : 'bg-[#e9d5ff] text-[#6b21a8]'
                    }`}
                  >
                    {(idx + 1).toLocaleString('fa-IR')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm sm:text-[15px] font-extrabold leading-snug">
                      {section.title}
                    </h3>
                    {section.description && (
                      <p
                        className={`mt-1 text-xs font-medium leading-relaxed ${
                          darkMode ? 'text-[#d8c7f0]' : 'text-[#166534]'
                        }`}
                      >
                        {section.description}
                      </p>
                    )}
                  </div>
                </div>

                {section.highlights && section.highlights.length > 0 && (
                  <ul className="space-y-1.5 pr-1">
                    {section.highlights.map((hl, hlIdx) => (
                      <li
                        key={hlIdx}
                        className={`flex items-start gap-2 text-[11.5px] font-semibold leading-relaxed ${
                          darkMode ? 'text-[#e9d5ff]' : 'text-[#14532d]'
                        }`}
                      >
                        <CheckCircle2
                          className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                            darkMode ? 'text-[#4ade80]' : 'text-[#15803d]'
                          }`}
                        />
                        <span>{hl}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {safeImg && (
                  <figure className="pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setZoomedImage({
                          src: safeImg,
                          caption: section.imageCaption || section.title,
                        })
                      }
                      aria-label={`بزرگ‌نمایی تصویر ${section.title}`}
                      className={`group relative block w-full overflow-hidden rounded-xl border transition-all text-right ${
                        darkMode
                          ? 'border-white/10 bg-[#0e0a1a] hover:border-[#a855f7]/60'
                          : 'border-emerald-950/10 bg-white hover:border-[#7e22ce]/50'
                      }`}
                    >
                      <img
                        src={safeImg}
                        alt={section.imageCaption || section.title}
                        className="w-full max-h-[260px] object-contain mx-auto bg-black/25 transition-transform duration-200 group-hover:scale-[1.01]"
                      />
                      <span
                        className="absolute bottom-2 left-2 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/70 text-white text-[10px] font-bold backdrop-blur-xs"
                      >
                        <ZoomIn className="w-3 h-3" />
                        <span>بزرگ‌نمایی</span>
                      </span>
                    </button>
                    {section.imageCaption && (
                      <figcaption
                        className={`mt-1.5 text-[11px] font-semibold text-center ${
                          darkMode ? 'text-[#a78bfa]' : 'text-[#15803d]'
                        }`}
                      >
                        {section.imageCaption}
                      </figcaption>
                    )}
                  </figure>
                )}
              </article>
            );
          })}
        </div>

        {/* Sticky Footer CTA */}
        <div
          className={`shrink-0 px-5 py-3.5 border-t flex items-center justify-between gap-3 ${
            darkMode
              ? 'bg-[#1a132c] border-white/10'
              : 'bg-[#f4fbf6] border-emerald-950/10'
          }`}
        >
          <span
            className={`text-[11px] font-bold ${
              darkMode ? 'text-[#c4b5fd]' : 'text-[#166534]'
            }`}
          >
            همراه همیشگی کلمباز 🥦
          </span>
          <button
            type="button"
            onClick={onClose}
            data-testid="update-notes-dismiss-btn"
            className={`px-5 py-2.5 rounded-xl text-xs font-black text-white transition-colors active:scale-95 ${
              darkMode
                ? 'bg-[#16a34a] hover:bg-[#15803d]'
                : 'bg-[#7e22ce] hover:bg-[#6b21a8]'
            }`}
          >
            {isPreview ? 'بستن پیش‌نمایش' : 'عالیه، بزن بریم!'}
          </button>
        </div>
      </div>

      {/* Lightbox Zoom Overlay for Live Test Photos */}
      {zoomedImage && (
        <div
          className="fixed inset-0 z-[80] bg-black/90 flex flex-col items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setZoomedImage(null);
          }}
        >
          <button
            type="button"
            onClick={() => setZoomedImage(null)}
            aria-label="بستن بزرگ‌نمایی"
            className="absolute top-4 left-4 p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={zoomedImage.src}
            alt={zoomedImage.caption}
            className="max-w-full max-h-[82dvh] rounded-2xl shadow-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
          {zoomedImage.caption && (
            <p className="mt-3 text-xs font-bold text-white/90 text-center max-w-md">
              {zoomedImage.caption}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
