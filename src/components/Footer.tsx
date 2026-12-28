import React from 'react';
import { IslamicSeal } from './IslamicSeal';
import { Profile } from '../types';
import { useLanguage } from '../context/LanguageContext';
import {
  MapPin,
  Clock,
  MessageCircle,
  Send,
  Youtube,
  Mail,
  BookOpen,
  Headphones,
  Feather,
  FileText,
  Calendar
} from 'lucide-react';

interface FooterProps {
  profile: Profile;
  onNavigate: (tab: string) => void;
  hasAudioPlaying?: boolean;
}

export const Footer: React.FC<FooterProps> = ({ profile, onNavigate, hasAudioPlaying = false }) => {
  const { lang, t } = useLanguage();

  const displayedName =
    lang === 'ar' ? profile.name : (profile.englishName || "Abu Sa'eed Mas'uud bn Mahmood Ibn Baydoah");
  const displayedTitle =
    lang === 'ar' ? profile.title : (profile.englishTitle || "Researcher in Shari'ah and Arabic Sciences");
  const displayedLocation =
    lang === 'ar' ? profile.location : (profile.locationEnglish || "Markaz Al-Imām Sībawayh, Ilorin, Nigeria");
  const displayedSchedule =
    lang === 'ar' ? profile.teaching_schedule : (profile.teachingScheduleEnglish || "Fri–Sun (After 'Asr – Maghrib)");

  return (
    <footer className="bg-[#0F382C] dark:bg-[#06130F] text-[#FDFBF7] border-t border-[#C5A880]/30 dark:border-[#22473B] relative overflow-hidden">
      <div className="absolute inset-0 bg-arabesque-dark opacity-30 pointer-events-none" />
      <div className="h-0.5 bg-gradient-to-r from-[#C5A880]/20 via-[#DFC7A5] to-[#C5A880]/20" />

      <div
        className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 relative z-10 ${
          hasAudioPlaying ? 'pb-footer-safe-audio' : 'pb-footer-safe'
        }`}
      >
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
          {/* Column 1: Compact Scholar Branding */}
          <div className="md:col-span-2 space-y-2.5">
            <div className="flex items-center gap-3">
              <IslamicSeal size="md" variant="emerald" />
              <div>
                <h3 className="font-amiri font-bold text-xl text-[#DFC7A5]">
                  {displayedName}
                </h3>
                <p className="text-xs text-[#DFC7A5]/80 font-readex">
                  {displayedTitle}
                </p>
              </div>
            </div>

            <p className="font-naskh text-xs text-white/75 leading-relaxed max-w-md">
              {t('footer_desc')}
            </p>
          </div>

          {/* Column 2: Quick Links */}
          <div className="space-y-2 font-readex text-xs">
            <h4 className="font-amiri font-bold text-base text-[#DFC7A5]">
              {t('footer_sections')}
            </h4>
            <ul className="grid grid-cols-2 md:grid-cols-1 gap-1.5 text-white/85">
              <li>
                <button
                  onClick={() => onNavigate('library')}
                  className="hover:text-[#DFC7A5] transition flex items-center gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#A58455]" />
                  <span>{t('library')}</span>
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigate('audios')}
                  className="hover:text-[#DFC7A5] transition flex items-center gap-1.5"
                >
                  <Headphones className="w-3.5 h-3.5 text-[#A58455]" />
                  <span>{t('audios')}</span>
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigate('poetry')}
                  className="hover:text-[#DFC7A5] transition flex items-center gap-1.5"
                >
                  <Feather className="w-3.5 h-3.5 text-[#A58455]" />
                  <span>{t('poetry')}</span>
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigate('articles')}
                  className="hover:text-[#DFC7A5] transition flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5 text-[#A58455]" />
                  <span>{t('articles')}</span>
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigate('schedule')}
                  className="hover:text-[#DFC7A5] transition flex items-center gap-1.5"
                >
                  <Calendar className="w-3.5 h-3.5 text-[#A58455]" />
                  <span>{t('schedule')}</span>
                </button>
              </li>
            </ul>
          </div>

          {/* Column 3: Location & Channels */}
          <div className="space-y-2 font-readex text-xs">
            <h4 className="font-amiri font-bold text-base text-[#DFC7A5]">
              {t('footer_contact')}
            </h4>

            <div className="space-y-1.5 text-white/80">
              <div className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-[#DFC7A5] shrink-0 mt-0.5" />
                <span>{displayedLocation}</span>
              </div>
              <div className="flex items-start gap-2">
                <Clock className="w-3.5 h-3.5 text-[#DFC7A5] shrink-0 mt-0.5" />
                <span>{displayedSchedule}</span>
              </div>
            </div>

            <div className="pt-1 flex flex-wrap gap-2">
              <a
                href={`https://wa.me/${profile.whatsapp.replace(/[^0-9]/g, '')}`}
                target="_blank"
                rel="noreferrer"
                className="p-2 rounded-lg bg-white/10 hover:bg-[#25D366]/30 text-white border border-[#C5A880]/25 transition"
                title="WhatsApp"
              >
                <MessageCircle className="w-4 h-4 text-emerald-400" />
              </a>

              {profile.telegram && (
                <a
                  href={profile.telegram}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2 rounded-lg bg-white/10 hover:bg-[#0088cc]/30 text-white border border-[#C5A880]/25 transition"
                  title="Telegram"
                >
                  <Send className="w-4 h-4 text-sky-400" />
                </a>
              )}

              {profile.youtube && (
                <a
                  href={profile.youtube}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2 rounded-lg bg-white/10 hover:bg-red-900/30 text-white border border-[#C5A880]/25 transition"
                  title="YouTube"
                >
                  <Youtube className="w-4 h-4 text-red-400" />
                </a>
              )}

              {profile.email && (
                <a
                  href={`mailto:${profile.email}`}
                  className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-[#C5A880]/25 transition"
                  title="Email"
                >
                  <Mail className="w-4 h-4 text-[#DFC7A5]" />
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Copyright Ribbon */}
        <div className="pt-4 border-t border-[#C5A880]/25 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] font-readex text-white/60">
          <div>
            {t('footer_rights')} {new Date().getFullYear()}
          </div>
          <div className="text-[#DFC7A5]/90">Ilorin, Nigeria</div>
        </div>
      </div>
    </footer>
  );
};
