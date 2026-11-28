import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  Clock,
  Bookmark,
  FileText,
  RefreshCw,
  Trash2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Calendar,
  Hash,
  Link2,
  Sparkles,
  ImagePlus,
  X,
  ExternalLink,
  Copy,
  Rss,
  Webhook,
  ChevronDown,
  ChevronUp,
  TestTube2,
  Save,
} from 'lucide-react';
import {
  AdminSocialPost,
  SocialChannelReadiness,
  SocialPostTargets,
  adminApi,
} from '../../utils/adminApi';
import { AdminLang, AdminStrings, formatNum } from './adminI18n';

interface SocialStudioModuleProps {
  token: string;
  posts: AdminSocialPost[];
  channels: SocialChannelReadiness | null;
  todayTehran: string;
  loading: boolean;
  darkMode: boolean;
  lang: AdminLang;
  t: AdminStrings;
  onPostsChange: (posts: AdminSocialPost[]) => void;
  onChannelsChange?: (channels: SocialChannelReadiness) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

type PostFilterTab = 'all' | 'history' | 'scheduled' | 'drafts' | 'templates';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function buildXIntentUrl(text: string): string {
  return `https://x.com/intent/post?text=${encodeURIComponent(text)}`;
}

async function copyImageToClipboardOrDownload(
  mediaUrl: string,
  lang: AdminLang,
  onNotify: (msg: string, isError?: boolean) => void
): Promise<void> {
  if (!mediaUrl) return;
  try {
    const res = await fetch(mediaUrl);
    if (!res.ok) throw new Error('Image fetch failed');
    const origBlob = await res.blob();

    // Clipboard API requires image/png in Chromium/Safari; convert JPEG/WebP via offscreen canvas
    let pngBlob: Blob = origBlob;
    if (origBlob.type !== 'image/png') {
      const bitmap = await createImageBitmap(origBlob);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0);
        const converted = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/png')
        );
        if (converted) pngBlob = converted;
      }
      bitmap.close();
    }

    if (navigator.clipboard && 'write' in navigator.clipboard && typeof ClipboardItem !== 'undefined') {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      onNotify(
        lang === 'fa'
          ? 'عکس در کلیپ‌بورد کپی شد! در صفحه X کلید Ctrl+V را بزنید.'
          : 'Photo copied to clipboard! Paste (Ctrl+V) directly in X.'
      );
      return;
    }
    throw new Error('Clipboard image write unsupported');
  } catch {
    // Graceful fallback: trigger file download so user can drag/attach it in X
    const link = document.createElement('a');
    link.href = mediaUrl;
    link.download = 'kalambaz-post-photo.png';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
    onNotify(
      lang === 'fa'
        ? 'مرورگر اجازه کپی مستقیم عکس نداد؛ عکس برای پیوست در X دانلود شد.'
        : 'Browser blocked image copy; downloaded the photo for attaching in X.'
    );
  }
}

export const SocialStudioModule: React.FC<SocialStudioModuleProps> = ({
  token,
  posts,
  channels,
  todayTehran,
  loading,
  darkMode,
  lang,
  t,
  onPostsChange,
  onChannelsChange,
  onNotify,
}) => {
  const [title, setTitle] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [includeLink, setIncludeLink] = useState(true);
  const [targets, setTargets] = useState<SocialPostTargets>({
    telegram1: true,
    telegram2: false,
    x: false,
    instagram: false,
    tiktok: false,
  });
  const [scheduledFor, setScheduledFor] = useState(`${todayTehran}T09:00`);
  const [submitting, setSubmitting] = useState(false);
  const [busyPostId, setBusyPostId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<PostFilterTab>('all');

  // RSS & n8n setup card state
  const [automationOpen, setAutomationOpen] = useState(false);
  const [webhookUrlInput, setWebhookUrlInput] = useState(channels?.n8nWebhookUrl || '');
  const [webhookSecretInput, setWebhookSecretInput] = useState('');
  const [savingWebhook, setSavingWebhook] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (channels?.n8nWebhookUrl !== undefined) {
      setWebhookUrlInput(channels.n8nWebhookUrl || '');
    }
  }, [channels?.n8nWebhookUrl]);

  const cardBg = darkMode ? 'bg-[#141923]' : 'bg-white';
  const subBg = darkMode ? 'bg-[#1b2230]' : 'bg-[#f1f5f9]';
  const inputBg = darkMode
    ? 'bg-[#1b2230] text-white placeholder-slate-500'
    : 'bg-[#f1f5f9] text-slate-900 placeholder-slate-400';
  const mutedText = darkMode ? 'text-slate-400' : 'text-slate-500';
  const headingText = darkMode ? 'text-white' : 'text-slate-900';

  const postUrl = channels?.postUrl || 'https://kalambaz.ir';
  const rssUrl = channels?.rssUrl || `${postUrl}/api/social/rss`;

  const formatWithLink = (text: string, withLink: boolean) => {
    const clean = text.trim();
    if (!clean) return '';
    if (!withLink) return clean;
    if (clean.includes(postUrl)) return clean;
    return `${clean}\n${postUrl}`;
  };

  const previewFinalText = useMemo(
    () => formatWithLink(bodyText, includeLink),
    [bodyText, includeLink, postUrl]
  );

  const charCount = Array.from(previewFinalText).length;
  const xOverLimit = targets.x && charCount > 280;

  const hasAnyTarget =
    targets.telegram1 || targets.telegram2 || targets.x || targets.instagram || targets.tiktok;

  const handlePhotoFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      onNotify(
        lang === 'fa'
          ? 'فقط فرمت‌های JPEG، PNG و WebP پشتیبانی می‌شوند.'
          : 'Only JPEG, PNG, and WebP images are supported.',
        true
      );
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      onNotify(
        lang === 'fa' ? 'حجم عکس نباید بیشتر از ۵ مگابایت باشد.' : 'Photo must be under 5 MB.',
        true
      );
      return;
    }

    setUploadingPhoto(true);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });
      const res = await adminApi.uploadSocialMedia(token, {
        dataBase64,
        mimeType: file.type,
      });
      setMediaUrl(res.mediaUrl);
      onNotify(lang === 'fa' ? 'عکس با موفقیت آپلود و پیوست شد.' : 'Photo uploaded and attached.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Photo upload failed.', true);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleCopyText = async (text: string, customSuccess?: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      onNotify(
        customSuccess || (lang === 'fa' ? 'متن در کلیپ‌بورد کپی شد.' : 'Copied to clipboard.')
      );
    } catch {
      onNotify(lang === 'fa' ? 'کپی در کلیپ‌بورد ناموفق بود.' : 'Clipboard copy failed.', true);
    }
  };

  const handleSaveWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWebhook(true);
    try {
      const res = await adminApi.updateWebhookSettings(token, {
        webhookUrl: webhookUrlInput.trim(),
        ...(webhookSecretInput.trim() ? { webhookSecret: webhookSecretInput.trim() } : {}),
      });
      if (onChannelsChange) onChannelsChange(res.channels);
      setWebhookSecretInput('');
      onNotify(
        lang === 'fa'
          ? 'تنظیمات وب‌هوک n8n با موفقیت ذخیره شد.'
          : 'n8n webhook settings saved.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save webhook.', true);
    } finally {
      setSavingWebhook(false);
    }
  };

  const handleTestWebhook = async () => {
    setTestingWebhook(true);
    try {
      await adminApi.testWebhook(token);
      onNotify(
        lang === 'fa'
          ? 'پیام تست با موفقیت به وب‌هوک n8n ارسال شد!'
          : 'Test payload delivered to n8n webhook!'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Webhook test failed.', true);
    } finally {
      setTestingWebhook(false);
    }
  };

  const handleAction = async (action: 'publish' | 'schedule' | 'draft' | 'template') => {
    if (!bodyText.trim()) {
      onNotify(lang === 'fa' ? 'متن پست نمی‌تواند خالی باشد.' : 'Post text cannot be empty.', true);
      return;
    }
    if ((action === 'publish' || action === 'schedule') && !hasAnyTarget) {
      onNotify(
        lang === 'fa'
          ? 'حداقل یک کانال مقصد (تلگرام، اینستاگرام، تیک‌تاک یا X) انتخاب کنید.'
          : 'Select at least one channel.',
        true
      );
      return;
    }
    if (action === 'publish' && xOverLimit) {
      onNotify(t.xOverLimit, true);
      return;
    }

    setSubmitting(true);
    try {
      const res = await adminApi.createSocialPost(token, {
        title: title.trim(),
        bodyText: bodyText.trim(),
        mediaUrl: mediaUrl.trim(),
        includeLink,
        mode:
          action === 'publish'
            ? 'published'
            : action === 'schedule'
              ? 'scheduled'
              : action === 'template'
                ? 'template'
                : 'draft',
        targets,
        scheduledFor: action === 'schedule' ? scheduledFor : null,
        publishNow: action === 'publish',
      });

      onPostsChange([res.post, ...posts]);
      if (action !== 'template') {
        setTitle('');
        setBodyText('');
        setMediaUrl('');
      }

      if (action === 'publish') {
        if (res.post.status === 'sent') {
          onNotify(lang === 'fa' ? 'پست با موفقیت در کانال‌های انتخابی منتشر شد!' : 'Post published successfully!');
        } else if (res.post.status === 'partial') {
          onNotify(lang === 'fa' ? 'پست در برخی کانال‌ها ارسال شد و برخی خطا داشتند.' : 'Post partially delivered; check delivery log.', true);
        } else {
          onNotify(lang === 'fa' ? 'انتشار ناموفق بود. جزئیات خطا را در تاریخچه ببینید.' : 'Publish failed. Check error details below.', true);
        }
      } else if (action === 'schedule') {
        onNotify(lang === 'fa' ? `پست برای ${scheduledFor} زمان‌بندی شد.` : `Scheduled for ${scheduledFor}.`);
      } else if (action === 'template') {
        onNotify(lang === 'fa' ? 'قالب پست ذخیره شد.' : 'Template saved.');
      } else {
        onNotify(lang === 'fa' ? 'پیش‌نویس ذخیره شد.' : 'Draft saved.');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Action failed.', true);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePublishExisting = async (post: AdminSocialPost, retryFailedOnly: boolean) => {
    setBusyPostId(post.id);
    try {
      const res = await adminApi.publishSocialPost(token, post.id, retryFailedOnly);
      onPostsChange(posts.map((p) => (p.id === post.id ? res.post : p)));
      onNotify(
        res.post.status === 'sent'
          ? lang === 'fa'
            ? 'ارسال با موفقیت انجام شد!'
            : 'Delivered successfully!'
          : lang === 'fa'
            ? 'وضعیت ارسال به‌روزرسانی شد؛ جزئیات را بررسی کنید.'
            : 'Delivery updated; inspect status below.',
        res.post.status !== 'sent'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Publish failed.', true);
    } finally {
      setBusyPostId(null);
    }
  };

  const handleDeletePost = async (id: number) => {
    setBusyPostId(id);
    try {
      await adminApi.deleteSocialPost(token, id);
      onPostsChange(posts.filter((p) => p.id !== id));
      onNotify(lang === 'fa' ? 'پست حذف شد.' : 'Post deleted.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.', true);
    } finally {
      setBusyPostId(null);
    }
  };

  const loadIntoComposer = (post: AdminSocialPost) => {
    setTitle(post.title);
    setBodyText(post.bodyText);
    setMediaUrl(post.mediaUrl || '');
    setIncludeLink(post.includeLink);
    setTargets({
      telegram1: Boolean(post.targets.telegram1),
      telegram2: Boolean(post.targets.telegram2),
      x: Boolean(post.targets.x),
      instagram: Boolean(post.targets.instagram),
      tiktok: Boolean(post.targets.tiktok),
    });
    if (post.scheduledFor) setScheduledFor(post.scheduledFor);
    onNotify(lang === 'fa' ? 'پست در ویرایشگر بارگذاری شد.' : 'Loaded into composer.');
  };

  const filteredPosts = useMemo(() => {
    return posts.filter((p) => {
      if (activeTab === 'templates') return p.mode === 'template';
      if (activeTab === 'scheduled') return p.status === 'scheduled';
      if (activeTab === 'drafts') return p.mode === 'draft' && p.status === 'draft';
      if (activeTab === 'history') return p.status === 'sent' || p.status === 'partial' || p.status === 'failed';
      return true;
    });
  }, [posts, activeTab]);

  const statusBadge = (status: AdminSocialPost['status']) => {
    if (status === 'sent')
      return { text: t.statusSent, cls: 'bg-emerald-500/15 text-emerald-500' };
    if (status === 'partial')
      return { text: t.statusPartial, cls: 'bg-amber-500/15 text-amber-500' };
    if (status === 'failed')
      return { text: t.statusFailed, cls: 'bg-rose-500/15 text-rose-500' };
    if (status === 'scheduled')
      return { text: t.statusScheduled, cls: 'bg-sky-500/15 text-sky-400' };
    return { text: t.statusDraft, cls: darkMode ? 'bg-slate-700/70 text-slate-300' : 'bg-slate-200 text-slate-700' };
  };

  const isPreviewablePhoto =
    mediaUrl.startsWith('/api/social/media/') || mediaUrl.startsWith('https://');

  return (
    <div className="space-y-6">
      <div>
        <h2 className={`text-xl font-black tracking-tight ${headingText}`}>{t.socialTitle}</h2>
        <p className={`text-xs mt-1 ${mutedText}`}>{t.socialSubtitle}</p>
      </div>

      {/* Composer Card */}
      <div className={`rounded-2xl p-5 space-y-4 ${cardBg}`}>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Left/Main Text & Photo Editor */}
          <div className="lg:col-span-2 space-y-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t.postTitlePlaceholder}
              className={`w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold outline-none ${inputBg}`}
            />

            <textarea
              rows={5}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              placeholder={t.postBodyPlaceholder}
              className={`w-full px-3.5 py-3 rounded-xl text-sm leading-relaxed outline-none resize-y ${inputBg}`}
            />

            {/* Photo Attachment Section */}
            <div className={`rounded-xl p-3 space-y-2.5 ${subBg}`}>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoFileSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 transition-colors disabled:opacity-60"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>{uploadingPhoto ? t.uploadingPhoto : t.attachPhoto}</span>
                </button>

                <input
                  type="url"
                  dir={mediaUrl ? 'ltr' : lang === 'fa' ? 'rtl' : 'ltr'}
                  value={mediaUrl}
                  onChange={(e) => setMediaUrl(e.target.value)}
                  placeholder={t.photoUrlPlaceholder}
                  className={`flex-1 min-w-[200px] px-3 py-2 rounded-xl text-xs outline-none ${
                    mediaUrl ? 'font-mono' : ''
                  } ${
                    darkMode ? 'bg-[#121720] text-slate-200 placeholder-slate-500' : 'bg-white text-slate-800 placeholder-slate-400'
                  }`}
                />

                {mediaUrl && (
                  <button
                    type="button"
                    onClick={() => setMediaUrl('')}
                    aria-label={t.removePhoto}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{t.removePhoto}</span>
                  </button>
                )}
              </div>

              {isPreviewablePhoto && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <img
                    src={mediaUrl}
                    alt="Post attachment preview"
                    className="w-20 h-20 rounded-xl object-cover bg-black/20 shrink-0"
                  />
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <p className={`text-[11px] leading-relaxed ${mutedText}`}>{t.photoAttachedHint}</p>
                    <button
                      type="button"
                      onClick={() => void copyImageToClipboardOrDownload(mediaUrl, lang, onNotify)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                        darkMode ? 'bg-[#121720] text-slate-200 hover:bg-[#0c1017]' : 'bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <Copy className="w-3 h-3 text-emerald-500" />
                      <span>{t.copyPhoto}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Quick Insert + Counter Row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBodyText((prev) => `${prev}${prev ? ' ' : ''}${todayTehran}`)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${subBg} ${headingText}`}
                >
                  <Calendar className="w-3 h-3 text-emerald-500" />
                  <span>{t.insertTodayDate}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setBodyText((prev) => `${prev}${prev ? '\n' : ''}#کلمباز #بازی_کلمات`)
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${subBg} ${headingText}`}
                >
                  <Hash className="w-3 h-3 text-purple-400" />
                  <span>{t.insertHashtags}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIncludeLink((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                    includeLink
                      ? 'bg-emerald-500/15 text-emerald-500'
                      : `${subBg} ${mutedText}`
                  }`}
                >
                  <Link2 className="w-3 h-3" />
                  <span>{t.includeLinkLabel}</span>
                </button>
              </div>

              <div
                className={`text-xs font-bold tabular-nums ${
                  xOverLimit ? 'text-rose-500' : mutedText
                }`}
              >
                {t.xCharCount}: {formatNum(charCount, lang)} / {formatNum(280, lang)}
              </div>
            </div>

            {xOverLimit && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold bg-rose-500/15 text-rose-500">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{t.xOverLimit}</span>
              </div>
            )}
          </div>

          {/* Right/Channel Toggles & Schedule */}
          <div className="space-y-4">
            <div>
              <div className={`text-xs font-bold mb-2 ${mutedText}`}>{t.targetChannels}</div>
              <div className="space-y-2">
                {/* Telegram 1 */}
                <button
                  type="button"
                  onClick={() => setTargets((p) => ({ ...p, telegram1: !p.telegram1 }))}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                    targets.telegram1
                      ? 'bg-sky-500/20 text-sky-400'
                      : `${subBg} ${mutedText}`
                  }`}
                >
                  <span>
                    Telegram 1
                    {channels?.telegramChat1Label ? ` (${channels.telegramChat1Label})` : ''}
                  </span>
                  <span className="text-[10px]">
                    {channels?.telegram1 ? '●' : t.channelNotConfigured}
                  </span>
                </button>

                {/* Telegram 2 */}
                <button
                  type="button"
                  onClick={() => setTargets((p) => ({ ...p, telegram2: !p.telegram2 }))}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                    targets.telegram2
                      ? 'bg-sky-500/20 text-sky-400'
                      : `${subBg} ${mutedText}`
                  }`}
                >
                  <span>
                    Telegram 2
                    {channels?.telegramChat2Label ? ` (${channels.telegramChat2Label})` : ''}
                  </span>
                  <span className="text-[10px]">
                    {channels?.telegram2 ? '●' : t.channelNotConfigured}
                  </span>
                </button>

                {/* Instagram & TikTok via n8n */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTargets((p) => ({ ...p, instagram: !p.instagram }))}
                    className={`px-3 py-2.5 rounded-xl text-[11px] font-bold flex items-center justify-between transition-colors ${
                      targets.instagram
                        ? 'bg-pink-500/20 text-pink-400'
                        : `${subBg} ${mutedText}`
                    }`}
                  >
                    <span>Instagram</span>
                    <span className="text-[9px]">{channels?.n8n ? '● n8n' : 'n8n'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTargets((p) => ({ ...p, tiktok: !p.tiktok }))}
                    className={`px-3 py-2.5 rounded-xl text-[11px] font-bold flex items-center justify-between transition-colors ${
                      targets.tiktok
                        ? 'bg-teal-500/20 text-teal-400'
                        : `${subBg} ${mutedText}`
                    }`}
                  >
                    <span>TikTok</span>
                    <span className="text-[9px]">{channels?.n8n ? '● n8n' : 'n8n'}</span>
                  </button>
                </div>

                {/* Optional X Paid API Toggle */}
                <button
                  type="button"
                  onClick={() => setTargets((p) => ({ ...p, x: !p.x }))}
                  className={`w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-[11px] font-bold transition-colors ${
                    targets.x
                      ? darkMode
                        ? 'bg-white text-slate-900'
                        : 'bg-slate-900 text-white'
                      : `${subBg} ${mutedText} opacity-80`
                  }`}
                >
                  <span>{t.xPaidApiLabel}</span>
                  <span className="text-[10px]">
                    {channels?.x ? '●' : t.channelNotConfigured}
                  </span>
                </button>
              </div>
            </div>

            {/* Schedule DateTime Picker */}
            <div className={`p-3 rounded-xl space-y-2 ${subBg}`}>
              <label className={`block text-[11px] font-bold ${mutedText}`}>
                {t.scheduleDateTimeLabel}
              </label>
              <input
                type="datetime-local"
                value={scheduledFor}
                onChange={(e) => setScheduledFor(e.target.value)}
                dir="ltr"
                className={`w-full px-3 py-2 rounded-lg text-xs font-mono outline-none ${
                  darkMode ? 'bg-[#121720] text-white' : 'bg-white text-slate-900'
                }`}
              />
              <p className={`text-[10px] leading-relaxed ${mutedText}`}>{t.tehranTimeHint}</p>
            </div>
          </div>
        </div>

        {/* Action Buttons Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleAction('publish')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{t.publishNow}</span>
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => handleAction('schedule')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white transition-colors"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{t.schedulePost}</span>
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => handleAction('draft')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                darkMode
                  ? 'bg-[#222b3c] hover:bg-[#2c374c] text-slate-100'
                  : 'bg-slate-200 hover:bg-slate-300 text-slate-800'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{t.saveDraft}</span>
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => handleAction('template')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                darkMode
                  ? 'bg-purple-500/20 hover:bg-purple-500/30 text-purple-300'
                  : 'bg-purple-100 hover:bg-purple-200 text-purple-800'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>{t.saveTemplate}</span>
            </button>
          </div>

          {/* 1-Click Free X Composer Intent + Copy Helpers */}
          <div className="flex flex-wrap items-center gap-2">
            {previewFinalText ? (
              <a
                href={buildXIntentUrl(previewFinalText)}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-black transition-colors ${
                  darkMode
                    ? 'bg-white text-slate-950 hover:bg-slate-200'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{t.openInX}</span>
              </a>
            ) : (
              <span
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold opacity-45 cursor-not-allowed ${subBg} ${mutedText}`}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{t.openInX}</span>
              </span>
            )}

            <button
              type="button"
              disabled={!previewFinalText}
              onClick={() => void handleCopyText(previewFinalText)}
              className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold disabled:opacity-45 transition-colors ${subBg} ${headingText}`}
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{t.copyText}</span>
            </button>
          </div>
        </div>

        <p className={`text-[11px] leading-relaxed ${mutedText}`}>{t.xFreeHint}</p>
      </div>

      {/* RSS Feed & n8n Automation Setup Card */}
      <div className={`rounded-2xl overflow-hidden ${cardBg}`}>
        <button
          type="button"
          onClick={() => setAutomationOpen((v) => !v)}
          aria-expanded={automationOpen}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-start"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
              <Rss className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className={`text-sm font-black truncate ${headingText}`}>{t.rssN8nTitle}</div>
              <div className={`text-[11px] truncate ${mutedText}`}>{t.rssN8nSubtitle}</div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold ${
                channels?.n8n
                  ? 'bg-emerald-500/15 text-emerald-500'
                  : `${subBg} ${mutedText}`
              }`}
            >
              {channels?.n8n ? `n8n: ${t.channelReady}` : `n8n: ${t.channelNotConfigured}`}
            </span>
            {automationOpen ? (
              <ChevronUp className={`w-4 h-4 ${mutedText}`} />
            ) : (
              <ChevronDown className={`w-4 h-4 ${mutedText}`} />
            )}
          </div>
        </button>

        {automationOpen && (
          <div className="px-5 pb-5 pt-1 space-y-4">
            {/* Public RSS URL */}
            <div className={`p-3.5 rounded-xl space-y-2 ${subBg}`}>
              <div className={`text-xs font-bold flex items-center gap-1.5 ${headingText}`}>
                <Rss className="w-3.5 h-3.5 text-amber-400" />
                <span>{t.rssFeedUrlLabel}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <code
                  dir="ltr"
                  className={`flex-1 min-w-[200px] px-3 py-2 rounded-lg text-xs font-mono truncate ${
                    darkMode ? 'bg-[#121720] text-emerald-400' : 'bg-white text-emerald-700'
                  }`}
                >
                  {rssUrl}
                </code>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyText(
                      rssUrl,
                      lang === 'fa' ? 'لینک RSS کپی شد.' : 'RSS URL copied.'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 transition-colors"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{t.copyUrl}</span>
                </button>
                <a
                  href="/api/social/rss"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-colors ${
                    darkMode ? 'bg-[#121720] text-slate-200 hover:bg-[#0c1017]' : 'bg-white text-slate-800'
                  }`}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{t.openFeed}</span>
                </a>
              </div>
            </div>

            {/* n8n Webhook Configuration Form */}
            <form onSubmit={handleSaveWebhook} className={`p-3.5 rounded-xl space-y-3 ${subBg}`}>
              <div className={`text-xs font-bold flex items-center gap-1.5 ${headingText}`}>
                <Webhook className="w-3.5 h-3.5 text-pink-400" />
                <span>n8n Webhook (Instagram & TikTok)</span>
              </div>

              {channels?.hasEnvN8n && (
                <div className="px-3 py-2 rounded-lg text-[11px] font-bold bg-amber-500/15 text-amber-400">
                  {t.n8nEnvOverrideNote}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className={`block text-[11px] font-bold mb-1 ${mutedText}`}>
                    {t.n8nWebhookUrlLabel}
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={webhookUrlInput}
                    onChange={(e) => setWebhookUrlInput(e.target.value)}
                    placeholder={t.n8nWebhookPlaceholder}
                    className={`w-full px-3 py-2 rounded-lg text-xs font-mono outline-none ${
                      darkMode ? 'bg-[#121720] text-white placeholder-slate-500' : 'bg-white text-slate-900 placeholder-slate-400'
                    }`}
                  />
                </div>
                <div>
                  <label className={`block text-[11px] font-bold mb-1 ${mutedText}`}>
                    {t.n8nSecretLabel}
                    {channels?.hasN8nSecret ? ' (●)' : ''}
                  </label>
                  <input
                    type="password"
                    dir={webhookSecretInput ? 'ltr' : lang === 'fa' ? 'rtl' : 'ltr'}
                    value={webhookSecretInput}
                    onChange={(e) => setWebhookSecretInput(e.target.value)}
                    placeholder={t.n8nSecretPlaceholder}
                    className={`w-full px-3 py-2 rounded-lg text-xs outline-none ${
                      webhookSecretInput ? 'font-mono' : ''
                    } ${
                      darkMode ? 'bg-[#121720] text-white placeholder-slate-500' : 'bg-white text-slate-900 placeholder-slate-400'
                    }`}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className={`text-[11px] flex flex-wrap items-center gap-1.5 ${mutedText}`}>
                  <span>{lang === 'fa' ? 'فیلدهای JSON ارسالی به n8n:' : 'JSON payload fields:'}</span>
                  <code dir="ltr" className="font-mono text-[10px] opacity-90">
                    text, mediaUrl, platforms, postUrl, title
                  </code>
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingWebhook}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingWebhook ? t.saving : t.saveWebhook}</span>
                  </button>
                  <button
                    type="button"
                    disabled={testingWebhook || !channels?.n8n}
                    onClick={handleTestWebhook}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold disabled:opacity-45 transition-colors ${
                      darkMode
                        ? 'bg-[#121720] hover:bg-[#0c1017] text-slate-100'
                        : 'bg-white hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <TestTube2 className="w-3.5 h-3.5 text-pink-400" />
                    <span>{testingWebhook ? t.loading : t.testWebhook}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* Filter Tabs & Posts History / Queue / Templates */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', t.allTab],
              ['history', t.historyTab],
              ['scheduled', t.scheduledTab],
              ['drafts', t.draftsTab],
              ['templates', t.templatesTab],
            ] as Array<[PostFilterTab, string]>
          ).map(([tabKey, label]) => (
            <button
              key={tabKey}
              type="button"
              onClick={() => setActiveTab(tabKey)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                activeTab === tabKey
                  ? 'bg-emerald-600 text-white'
                  : darkMode
                    ? 'bg-[#141923] text-slate-400 hover:text-white'
                    : 'bg-white text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {loading && posts.length === 0 ? (
          <div className={`rounded-2xl p-8 text-center text-sm ${cardBg} ${mutedText}`}>
            {t.loading}
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className={`rounded-2xl p-8 text-center text-sm ${cardBg} ${mutedText}`}>
            {t.noData}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredPosts.map((post) => {
              const badge = statusBadge(post.status);
              const hasFailedDelivery = post.deliveries.some((d) => d.status === 'failed');
              const isBusy = busyPostId === post.id;
              const postFinalText = formatWithLink(post.bodyText, post.includeLink);

              return (
                <div key={post.id} className={`rounded-2xl p-4 space-y-3 ${cardBg}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold ${badge.cls}`}>
                          {badge.text}
                        </span>
                        {post.mode === 'template' && (
                          <span className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-purple-500/15 text-purple-400 inline-flex items-center gap-1">
                            <Sparkles className="w-3 h-3" />
                            {t.templatesTab}
                          </span>
                        )}
                        {post.title && (
                          <span className={`text-sm font-black ${headingText}`}>{post.title}</span>
                        )}
                      </div>
                      {post.scheduledFor && post.status === 'scheduled' && (
                        <div className="text-[11px] font-mono text-sky-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{post.scheduledFor.replace('T', ' ')} (Tehran)</span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <a
                        href={buildXIntentUrl(postFinalText)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                          darkMode
                            ? 'bg-white/95 text-slate-950 hover:bg-white'
                            : 'bg-slate-900 text-white hover:bg-slate-800'
                        }`}
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>{t.openInX}</span>
                      </a>

                      {post.mediaUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            void copyImageToClipboardOrDownload(post.mediaUrl, lang, onNotify)
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold ${subBg} ${headingText}`}
                        >
                          <Copy className="w-3 h-3 text-emerald-500" />
                          <span>{t.copyPhoto}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => loadIntoComposer(post)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold ${subBg} ${headingText}`}
                      >
                        {t.useTemplate}
                      </button>

                      {(post.status === 'draft' || post.status === 'scheduled') &&
                        post.mode !== 'template' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handlePublishExisting(post, false)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white"
                          >
                            <Send className="w-3 h-3" />
                            <span>{t.publishDraftNow}</span>
                          </button>
                        )}

                      {hasFailedDelivery && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handlePublishExisting(post, true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-amber-600 hover:bg-amber-500 text-white"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>{t.retryFailed}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDeletePost(post.id)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15 transition-colors"
                        aria-label={`${t.delete} #${post.id}`}
                        title={t.delete}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    {post.mediaUrl && (
                      <img
                        src={post.mediaUrl}
                        alt={post.title || 'Post photo'}
                        className="w-16 h-16 rounded-xl object-cover bg-black/20 shrink-0"
                      />
                    )}
                    <p className={`text-sm whitespace-pre-wrap leading-relaxed flex-1 ${headingText}`}>
                      {post.bodyText}
                    </p>
                  </div>

                  {/* Per-Channel Delivery Results */}
                  {post.deliveries.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {post.deliveries.map((d) => (
                        <div
                          key={`${post.id}-${d.channel}`}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 ${
                            d.status === 'sent'
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : 'bg-rose-500/15 text-rose-400'
                          }`}
                        >
                          {d.status === 'sent' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{d.channel === 'n8n' ? 'n8n (IG/TikTok)' : d.channel}</span>
                          {d.error && (
                            <span className="font-normal opacity-90">— {d.error}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
