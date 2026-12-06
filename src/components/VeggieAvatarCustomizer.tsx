import React, { useState } from 'react';
import { Check, Dices, Sparkles, X } from 'lucide-react';
import type { VeggieAvatarConfig } from '../types';
import {
  VEGGIE_ACCESSORIES,
  VEGGIE_BACKDROPS,
  VEGGIE_EXPRESSIONS,
  VEGGIE_KINDS,
  randomizeVeggieAvatar,
} from '../utils/veggieAvatar';
import { VeggieAvatar } from './VeggieAvatar';

type CustomizerTab = 'veggie' | 'expression' | 'accessory' | 'backdrop';

interface VeggieAvatarCustomizerProps {
  initialAvatar: VeggieAvatarConfig;
  username: string;
  darkMode: boolean;
  onSave: (avatar: VeggieAvatarConfig) => void;
  onCancel: () => void;
}

const TABS: { id: CustomizerTab; label: string }[] = [
  { id: 'veggie', label: 'سبزیجات' },
  { id: 'expression', label: 'چهره' },
  { id: 'accessory', label: 'اکسسوری' },
  { id: 'backdrop', label: 'پس‌زمینه' },
];

export const VeggieAvatarCustomizer: React.FC<VeggieAvatarCustomizerProps> = ({
  initialAvatar,
  username,
  darkMode,
  onSave,
  onCancel,
}) => {
  const [draft, setDraft] = useState<VeggieAvatarConfig>(initialAvatar);
  const [activeTab, setActiveTab] = useState<CustomizerTab>('veggie');

  const selectedVeggieLabel =
    VEGGIE_KINDS.find((v) => v.id === draft.veggie)?.labelFa || 'بروکلی';
  const selectedExprLabel =
    VEGGIE_EXPRESSIONS.find((v) => v.id === draft.expression)?.labelFa || 'شاد';

  const cardBg = darkMode ? 'bg-[#171126]' : 'bg-[#eefaf2]';
  const optionIdle = darkMode
    ? 'bg-[#211836] hover:bg-[#2c2047] text-[#e9d5ff] border-white/8'
    : 'bg-white hover:bg-[#dcfce7] text-[#14532d] border-emerald-950/10';
  const optionActive = darkMode
    ? 'bg-[#16422b] text-[#bbf7d0] border-[#4ade80] ring-2 ring-[#4ade80]/40'
    : 'bg-[#f3e8ff] text-[#581c87] border-[#7e22ce] ring-2 ring-[#7e22ce]/30';

  return (
    <div data-testid="veggie-avatar-customizer" className="space-y-3.5 animate-fade-in">
      {/* Stage Header + Live Preview */}
      <div
        className={`p-3.5 rounded-2xl flex items-center justify-between gap-3 ${cardBg}`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <VeggieAvatar
            config={draft}
            username={username}
            size={84}
            roundedClass="rounded-2xl shadow-lg"
            className={darkMode ? 'ring-2 ring-white/15' : 'ring-2 ring-emerald-950/10'}
          />
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5">
              <Sparkles
                className={`w-3.5 h-3.5 shrink-0 ${
                  darkMode ? 'text-[#4ade80]' : 'text-[#7e22ce]'
                }`}
              />
              <h3 className="text-sm font-black truncate">آواتار سبزیجات شما</h3>
            </div>
            <p
              className={`text-[11px] font-bold ${
                darkMode ? 'text-[#c4b5fd]' : 'text-[#166534]'
              }`}
            >
              {selectedVeggieLabel} · {selectedExprLabel}
            </p>
            <button
              type="button"
              data-testid="avatar-randomize-btn"
              onClick={() => setDraft(randomizeVeggieAvatar())}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-colors active:scale-95 whitespace-nowrap ${
                darkMode
                  ? 'bg-[#2e224b] hover:bg-[#3c2d62] text-[#e9d5ff]'
                  : 'bg-white hover:bg-[#dcfce7] text-[#14532d] border border-emerald-950/10'
              }`}
            >
              <Dices className="w-3.5 h-3.5 shrink-0" />
              <span>شانسی بساز!</span>
            </button>
          </div>
        </div>
      </div>

      {/* Category Tabs */}
      <div
        role="tablist"
        aria-label="بخش‌های ساخت آواتار"
        className={`grid grid-cols-4 rounded-xl p-1 gap-1 ${
          darkMode ? 'bg-[#150f24]' : 'bg-[#e3f6ea]'
        }`}
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`avatar-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`py-1.5 px-1.5 rounded-lg text-[11px] font-extrabold transition-colors whitespace-nowrap ${
                isActive
                  ? darkMode
                    ? 'bg-[#15803d] text-white shadow-xs'
                    : 'bg-[#7e22ce] text-white shadow-xs'
                  : darkMode
                  ? 'text-[#c4b5fd] hover:text-white hover:bg-[#2a1f44]'
                  : 'text-[#166534] hover:bg-[#ccefd9]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Option Grids */}
      {activeTab === 'veggie' && (
        <div className="grid grid-cols-4 gap-2">
          {VEGGIE_KINDS.map((item) => {
            const active = draft.veggie === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`avatar-veggie-${item.id}`}
                aria-pressed={active}
                onClick={() => setDraft((prev) => ({ ...prev, veggie: item.id }))}
                className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 transition-all active:scale-95 ${
                  active ? optionActive : optionIdle
                }`}
              >
                <VeggieAvatar
                  config={{ ...draft, veggie: item.id }}
                  size={44}
                  roundedClass="rounded-xl"
                />
                <span className="text-[11px] font-extrabold whitespace-nowrap">{item.labelFa}</span>
              </button>
            );
          })}
        </div>
      )}

      {activeTab === 'expression' && (
        <div className="grid grid-cols-3 gap-2">
          {VEGGIE_EXPRESSIONS.map((item) => {
            const active = draft.expression === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`avatar-expression-${item.id}`}
                aria-pressed={active}
                onClick={() => setDraft((prev) => ({ ...prev, expression: item.id }))}
                className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 transition-all active:scale-95 ${
                  active ? optionActive : optionIdle
                }`}
              >
                <VeggieAvatar
                  config={{ ...draft, expression: item.id }}
                  size={46}
                  roundedClass="rounded-xl"
                />
                <span className="text-[11px] font-extrabold whitespace-nowrap">{item.labelFa}</span>
              </button>
            );
          })}
        </div>
      )}

      {activeTab === 'accessory' && (
        <div className="grid grid-cols-4 gap-2">
          {VEGGIE_ACCESSORIES.map((item) => {
            const active = draft.accessory === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`avatar-accessory-${item.id}`}
                aria-pressed={active}
                onClick={() => setDraft((prev) => ({ ...prev, accessory: item.id }))}
                className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 transition-all active:scale-95 ${
                  active ? optionActive : optionIdle
                }`}
              >
                <VeggieAvatar
                  config={{ ...draft, accessory: item.id }}
                  size={44}
                  roundedClass="rounded-xl"
                />
                <span className="text-[11px] font-extrabold whitespace-nowrap">{item.labelFa}</span>
              </button>
            );
          })}
        </div>
      )}

      {activeTab === 'backdrop' && (
        <div className="grid grid-cols-4 gap-2">
          {VEGGIE_BACKDROPS.map((item) => {
            const active = draft.backdrop === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`avatar-backdrop-${item.id}`}
                aria-pressed={active}
                onClick={() => setDraft((prev) => ({ ...prev, backdrop: item.id }))}
                className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 transition-all active:scale-95 ${
                  active ? optionActive : optionIdle
                }`}
              >
                <span
                  className="w-9 h-9 rounded-xl border border-black/15 shadow-xs block"
                  style={{
                    background: `radial-gradient(circle at 35% 30%, ${item.bgInner}, ${item.bgOuter})`,
                  }}
                />
                <span className="text-[11px] font-extrabold whitespace-nowrap">{item.labelFa}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Save / Cancel Footer */}
      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          data-testid="avatar-save-btn"
          onClick={() => onSave(draft)}
          className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-extrabold text-white transition-colors active:scale-98 flex items-center justify-center gap-1.5 whitespace-nowrap ${
            darkMode
              ? 'bg-[#16a34a] hover:bg-[#15803d]'
              : 'bg-[#7e22ce] hover:bg-[#6b21a8]'
          }`}
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>ذخیره آواتار</span>
        </button>
        <button
          type="button"
          data-testid="avatar-cancel-btn"
          onClick={onCancel}
          className={`py-2.5 px-4 rounded-xl text-xs font-extrabold transition-colors active:scale-98 flex items-center justify-center gap-1 whitespace-nowrap ${
            darkMode
              ? 'bg-[#2e224b] hover:bg-[#3c2d62] text-[#e9d5ff]'
              : 'bg-[#eefaf2] hover:bg-[#dcfce7] text-[#14532d]'
          }`}
        >
          <X className="w-4 h-4 shrink-0" />
          <span>انصراف</span>
        </button>
      </div>
    </div>
  );
};
