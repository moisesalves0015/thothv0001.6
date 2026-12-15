import React from 'react';
import SidebarFeed from '../../components/shared/SidebarFeed';
import ConnectionSuggestions from './components/ConnectionSuggestions';
import RemindersBox from './components/RemindersBox';
import EventSuggestionsBox from './components/EventSuggestionsBox';
import ResearchSuggestionsBox from './components/ResearchSuggestionsBox';
import PrintHistoryBox from './components/PrintHistoryBox';
import HomeBadgeWallBox from './components/HomeBadgeWallBox';
import PlatformAdSlot from '../../components/shared/PlatformAdSlot';
import BoxOverlayAd from '../../components/shared/BoxOverlayAd';
import { auth } from '../../firebase';
import { useEffect, useState } from 'react';
import { Smartphone, Plus } from 'lucide-react';

const Home: React.FC = () => {
  const firstName = auth.currentUser?.displayName?.split(' ')[0] || "Estudante";
  const [subtitle, setSubtitle] = useState("Confira o que há de novo na Thoth.");
  const [canInstall, setCanInstall] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  useEffect(() => {
    const phrases = [
      "Confira o que há de novo na Thoth.",
      "Pronto para mais um dia de aprendizado?",
      "Sua jornada acadêmica começa aqui.",
      "Conecte-se com colegas e compartilhe conhecimento.",
      "Thoth: seu hub educacional inteligente."
    ];

    // Frase aleatória ao carregar
    setSubtitle(phrases[Math.floor(Math.random() * phrases.length)]);

    const handler = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setCanInstall(true);
    };

    window.addEventListener('beforeinstallprompt', handler);

    // Detectar se já é PWA
    if (window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone) {
      setCanInstall(false);
    }

    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') setCanInstall(false);
  };

  return (
    <div className="flex flex-col gap-[20px] mt-0 animate-in fade-in duration-500">
      <div className="thoth-page-header hidden lg:flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="inline-flex flex-col">
          <h1 className="text-[28px] md:text-[31px] font-semibold text-slate-900 dark:text-white tracking-[-0.025em] leading-tight drop-shadow-[0_1px_1px_rgba(255,255,255,0.75)] dark:drop-shadow-none">
            Bem-vindo, {firstName}
          </h1>
          <p className="text-slate-600 dark:text-slate-300 text-sm font-normal drop-shadow-[0_1px_1px_rgba(255,255,255,0.65)] dark:drop-shadow-none">{subtitle}</p>
        </div>

        {canInstall && (
          <button
            onClick={handleInstall}
            className="flex items-center gap-2 px-5 py-2.5 bg-[#006c55] hover:bg-[#005a46] text-white text-sm font-bold rounded-2xl transition-all shadow-lg shadow-[#006c55]/20 active:scale-95 group"
          >
            <Smartphone size={18} className="group-hover:bounce" />
            Ter Thoth no Menu de Apps
            <div className="w-5 h-5 bg-white/20 rounded-full flex items-center justify-center">
              <Plus size={12} />
            </div>
          </button>
        )}
      </div>

      <PlatformAdSlot placement="home_banner" />

      <section className="w-full min-h-[480px]">
        <SidebarFeed title="Feed" />
      </section>

      <PlatformAdSlot placement="home_between_feed_suggestions" />

      <div className="flex flex-col lg:flex-row gap-[30px] w-full items-stretch">
        <div className="w-full lg:w-[660px] flex flex-col relative rounded-[24px] overflow-hidden">
          <ConnectionSuggestions className="h-[340px] lg:h-[340px]" />
          <BoxOverlayAd placement="box_overlay_connections" />
        </div>
        <div className="w-full lg:w-[315px] flex flex-col relative rounded-[24px] overflow-hidden">
          <PrintHistoryBox className="h-[345px] lg:h-[340px]" />
          <BoxOverlayAd placement="box_overlay_print" />
        </div>
      </div>

      <PlatformAdSlot placement="home_between_suggestions_events" />

      <section className="w-full">
        <HomeBadgeWallBox />
      </section>

      <div className="flex flex-col lg:flex-row gap-[30px] w-full items-stretch">
        <div className="w-full lg:w-[660px] flex flex-col gap-6">
          <EventSuggestionsBox />
          <ResearchSuggestionsBox />
        </div>
        <div className="w-full lg:w-[315px] flex flex-col relative rounded-[24px] overflow-hidden">
          <RemindersBox className="h-[345px] lg:h-full" />
          <BoxOverlayAd placement="box_overlay_reminders" />
        </div>
      </div>
    </div>
  );
};

export default Home;