import React from 'react';
import { SocialLinks } from '../types';

interface SocialIconsRowProps {
  social?: SocialLinks;
  darkSurface?: boolean;
}

function safeHref(raw?: string): string {
  const val = (raw || '').trim();
  if (!val) return '';
  if (/^https?:\/\//i.test(val)) return val;
  return `https://${val}`;
}

export function SocialIconsRow({ social, darkSurface = false }: SocialIconsRowProps) {
  if (!social) return null;

  const baseChipClass = darkSurface
    ? 'inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-extrabold text-[#FAF6EE] transition hover:border-[#D4A43A]'
    : 'inline-flex items-center gap-2 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-3 py-2 text-xs font-extrabold text-[#12100E] transition hover:border-[#D4A43A]';

  const items = [
    {
      key: 'facebook',
      label: 'Facebook',
      enabled: Boolean(social.facebookEnabled),
      url: safeHref(social.facebook),
      badgeClass: 'bg-[#1877F2] text-white',
      icon: (
        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor">
          <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
        </svg>
      ),
    },
    {
      key: 'instagram',
      label: 'Instagram',
      enabled: Boolean(social.instagramEnabled),
      url: safeHref(social.instagram),
      badgeClass: 'bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white',
      icon: (
        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor">
          <path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2zm0 1.8A3.95 3.95 0 0 0 3.8 7.75v8.5a3.95 3.95 0 0 0 3.95 3.95h8.5a3.95 3.95 0 0 0 3.95-3.95v-8.5a3.95 3.95 0 0 0-3.95-3.95h-8.5zM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 1.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zm5.25-2.05a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2z" />
        </svg>
      ),
    },
    {
      key: 'tiktok',
      label: 'TikTok',
      enabled: Boolean(social.tiktokEnabled),
      url: safeHref(social.tiktok),
      badgeClass: 'bg-black text-white border border-white/25',
      icon: (
        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.81a8.23 8.23 0 0 0 4.76 1.5v-3.4a4.85 4.85 0 0 1-1-.22z" />
        </svg>
      ),
    },
    {
      key: 'youtube',
      label: 'YouTube',
      enabled: Boolean(social.youtubeEnabled),
      url: safeHref(social.youtube),
      badgeClass: 'bg-[#FF0000] text-white',
      icon: (
        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor">
          <path d="M23.5 6.2a3.01 3.01 0 0 0-2.12-2.13C19.52 3.56 12 3.56 12 3.56s-7.52 0-9.38.51A3.01 3.01 0 0 0 .5 6.2C0 8.07 0 12 0 12s0 3.93.5 5.8a3.01 3.01 0 0 0 2.12 2.13c1.86.51 9.38.51 9.38.51s7.52 0 9.38-.51a3.01 3.01 0 0 0 2.12-2.13c.5-1.87.5-5.8.5-5.8s0-3.93-.5-5.8zM9.6 15.56V8.44L15.82 12 9.6 15.56z" />
        </svg>
      ),
    },
    {
      key: 'telegram',
      label: 'Telegram',
      enabled: Boolean(social.telegramEnabled),
      url: safeHref(social.telegram),
      badgeClass: 'bg-[#26A5E4] text-white',
      icon: (
        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor">
          <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
        </svg>
      ),
    },
  ].filter((item) => item.enabled && item.url.trim() !== '');

  if (items.length === 0) return null;

  return (
    <>
      {items.map((item) => (
        <a
          key={item.key}
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={item.label}
          className={baseChipClass}
        >
          <span className={`inline-flex h-6 w-6 items-center justify-center rounded-lg ${item.badgeClass}`}>
            {item.icon}
          </span>
          <span>{item.label}</span>
        </a>
      ))}
    </>
  );
}
