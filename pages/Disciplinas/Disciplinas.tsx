import React, { useEffect, useState } from 'react';
import MySubjectsBox from './components/MySubjectsBox';
import UnifiedScheduler from './components/UnifiedScheduler';
import DisciplineAutoRemindersBox from './components/DisciplineAutoRemindersBox';
import DisciplineAnnouncementsBox from './components/DisciplineAnnouncementsBox';
import { useAuth } from '../../contexts/AuthContext';
import { DisciplineService } from '../../modules/discipline/discipline.service';
import { Discipline } from '../../types';
import PlatformAdSlot from '../../components/shared/PlatformAdSlot';
import BoxOverlayAd from '../../components/shared/BoxOverlayAd';

const Disciplinas: React.FC = () => {
  const { user } = useAuth();
  const [disciplines, setDisciplines] = useState<Discipline[]>([]);

  useEffect(() => {
    if (!user) {
      setDisciplines([]);
      return;
    }

    const unsubscribe = DisciplineService.subscribeToUserDisciplines(user.uid, (data) => {
      setDisciplines(data);
    });

    return () => unsubscribe();
  }, [user]);

  return (
    <div className="flex flex-col gap-[20px] mt-0 animate-in fade-in duration-500">
      {/* Header Editorial Padronizado com a Home */}
      <div className="thoth-page-header hidden lg:flex items-center justify-between gap-4">
        <div className="inline-flex flex-col">
          <h1 className="text-[28px] md:text-[31px] font-semibold text-slate-900 dark:text-white tracking-[-0.025em] leading-tight drop-shadow-[0_1px_1px_rgba(255,255,255,0.75)] dark:drop-shadow-none">
            Disciplinas
          </h1>
          <p className="text-slate-600 dark:text-slate-300 text-sm font-normal drop-shadow-[0_1px_1px_rgba(255,255,255,0.65)] dark:drop-shadow-none">
            Prévias, lembretes automáticos, avisos e cronograma de toda a sua grade.
          </p>
        </div>
      </div>

      {/* Linha 1: Minhas Disciplinas (Largura Total 1005px) */}
      <PlatformAdSlot placement="discipline_inline" />
      <section className="w-full relative rounded-[24px] overflow-hidden">
        <MySubjectsBox disciplines={disciplines} />
        <BoxOverlayAd placement="box_overlay_disciplines" />
      </section>

      {/* Linha 2: Cronograma (660px) + Lembretes Automáticos e Avisos Agregados (315px) */}
      <div className="flex flex-col lg:flex-row gap-[30px] w-full items-stretch">
        <div className="w-full lg:w-[660px] flex flex-col">
          <UnifiedScheduler />
        </div>

        <div className="w-full lg:w-[315px] flex flex-col gap-[20px]">
          <DisciplineAutoRemindersBox disciplines={disciplines} className="h-[320px]" />
          <DisciplineAnnouncementsBox disciplines={disciplines} className="h-[320px]" />
        </div>
      </div>
    </div>
  );
};

export default Disciplinas;
