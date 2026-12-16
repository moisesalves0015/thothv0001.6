import React, { useMemo, useState } from 'react';
import { OrbitPersonCard, readOrbitPeopleCache } from '../modules/connection/orbit-cache.utils';

interface MiniOrbitPhotoCardProps {
  person: OrbitPersonCard;
  size: 'sm' | 'md';
}

/**
 * Mini card orbital limpo: apenas a moldura do card com a foto do usuário
 * preenchendo todo o espaço, sem texto, nome ou botões internos.
 */
const MiniOrbitPhotoCard: React.FC<MiniOrbitPhotoCardProps> = ({ person, size }) => {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  const dimensions =
    size === 'md'
      ? 'w-[68px] h-[94px] sm:w-[88px] sm:h-[120px] rounded-[14px] sm:rounded-[17px]'
      : 'w-[58px] h-[80px] sm:w-[74px] sm:h-[100px] rounded-[12px] sm:rounded-[15px]';

  if (failed) {
    return (
      <div
        className={`relative overflow-hidden border border-white/45 dark:border-white/15 bg-gradient-to-br from-[#006c55]/20 via-white/55 to-teal-300/25 dark:from-emerald-500/20 dark:via-slate-900/60 dark:to-teal-400/20 backdrop-blur-md shadow-[0_14px_34px_rgba(15,23,42,0.12)] ${dimensions}`}
      />
    );
  }

  return (
    <div
      className={`relative overflow-hidden border border-white/45 dark:border-white/15 shadow-[0_14px_34px_rgba(15,23,42,0.18)] dark:shadow-[0_14px_34px_rgba(0,0,0,0.45)] ring-1 ring-inset ring-white/25 bg-gradient-to-br from-emerald-900/15 via-slate-200/60 to-teal-200/30 dark:from-emerald-950/50 dark:via-slate-800/70 dark:to-slate-900/80 backdrop-blur-md ${dimensions}`}
    >
      <img
        src={person.avatar}
        alt=""
        aria-hidden="true"
        loading="eager"
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
};

const AbstractGlassCard: React.FC<{ size: 'sm' | 'md'; variant: number }> = ({ size, variant }) => {
  const dimensions =
    size === 'md'
      ? 'w-[60px] h-[82px] sm:w-[78px] sm:h-[106px] rounded-[14px] sm:rounded-[17px]'
      : 'w-[50px] h-[68px] sm:w-[66px] sm:h-[90px] rounded-[12px] sm:rounded-[15px]';

  const gradients = [
    'from-[#006c55]/20 via-white/60 to-teal-300/25 dark:from-emerald-400/20 dark:via-slate-900/55 dark:to-teal-500/20',
    'from-teal-400/20 via-white/55 to-lime-300/25 dark:from-teal-400/20 dark:via-slate-900/55 dark:to-emerald-500/20',
    'from-emerald-500/15 via-white/65 to-cyan-300/20 dark:from-emerald-500/15 dark:via-slate-900/55 dark:to-cyan-400/20',
  ];

  return (
    <div
      className={`relative overflow-hidden border border-white/45 dark:border-white/12 bg-gradient-to-br ${gradients[variant % gradients.length]} backdrop-blur-md shadow-[0_12px_28px_rgba(15,23,42,0.08)] flex items-center justify-center ${dimensions}`}
    >
      <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-full border border-[#006c55]/25 dark:border-emerald-300/25 bg-white/40 dark:bg-white/5" />
    </div>
  );
};

/**
 * Tela de carregamento orbital do THOTH:
 * - Logo "thoth" limpa (sem fundo) pulsando suavemente no centro
 * - Múltiplas órbitas concêntricas (uma dentro da outra) ocupando melhor a tela
 * - Mini cards apenas com fotos reais de conexões/sugestões (sem iniciais e sem texto/botões)
 * - Elementos abstratos translúcidos orbitando junto
 */
const AppLoadingPage: React.FC = () => {
  const { middleSlots, outerSlots } = useMemo(() => {
    const realPhotos = readOrbitPeopleCache();
    // Distribui as fotos reais disponíveis entre órbita intermediária (3 slots) e externa (4 slots)
    const mid: Array<OrbitPersonCard | null> = [null, null, null];
    const out: Array<OrbitPersonCard | null> = [null, null, null, null];

    // Preenche alternadamente externa e intermediária para balancear visualmente
    const slotOrder: Array<{ target: 'out' | 'mid'; idx: number }> = [
      { target: 'out', idx: 0 },
      { target: 'mid', idx: 0 },
      { target: 'out', idx: 2 },
      { target: 'mid', idx: 1 },
      { target: 'out', idx: 1 },
      { target: 'mid', idx: 2 },
      { target: 'out', idx: 3 },
    ];

    realPhotos.slice(0, 7).forEach((person, i) => {
      const slot = slotOrder[i];
      if (slot.target === 'out') out[slot.idx] = person;
      else mid[slot.idx] = person;
    });

    return { middleSlots: mid, outerSlots: out };
  }, []);

  return (
    <div className="fixed inset-0 z-[9999] bg-slate-50/92 dark:bg-slate-950/95 backdrop-blur-xl flex items-center justify-center overflow-hidden select-none">
      {/* Atmosfera ambiental suave */}
      <div className="pointer-events-none absolute w-[420px] h-[420px] sm:w-[640px] sm:h-[640px] rounded-full bg-[#006c55]/10 dark:bg-emerald-500/10 blur-[90px]" />
      <div className="pointer-events-none absolute -top-24 -right-24 w-[280px] h-[280px] sm:w-[420px] sm:h-[420px] rounded-full bg-teal-400/10 dark:bg-teal-400/10 blur-[80px]" />
      <div className="pointer-events-none absolute -bottom-24 -left-24 w-[280px] h-[280px] sm:w-[420px] sm:h-[420px] rounded-full bg-lime-300/15 dark:bg-emerald-400/10 blur-[80px]" />

      {/* Palco multi-orbital responsivo ampliado */}
      <div className="relative w-[min(96vw,520px)] h-[min(96vw,520px)] sm:w-[660px] sm:h-[660px] lg:w-[760px] lg:h-[760px] flex items-center justify-center">
        {/* Trilhos concêntricos (um dentro do outro, dentro do outro) */}
        <div
          className="pointer-events-none absolute rounded-full border border-[#006c55]/12 dark:border-emerald-400/14"
          style={{ width: 'calc(var(--orbit-r3) * 2)', height: 'calc(var(--orbit-r3) * 2)' }}
        />
        <div
          className="pointer-events-none absolute rounded-full border border-dashed border-[#006c55]/15 dark:border-emerald-400/15"
          style={{ width: 'calc(var(--orbit-r2) * 2)', height: 'calc(var(--orbit-r2) * 2)' }}
        />
        <div
          className="pointer-events-none absolute rounded-full border border-[#006c55]/18 dark:border-emerald-400/18"
          style={{ width: 'calc(var(--orbit-r1) * 2)', height: 'calc(var(--orbit-r1) * 2)' }}
        />
        <div
          className="pointer-events-none absolute rounded-full border border-dotted border-[#006c55]/20 dark:border-emerald-300/20"
          style={{ width: 'calc(var(--orbit-r0) * 2)', height: 'calc(var(--orbit-r0) * 2)' }}
        />

        {/* ÓRBITA 1 (Interna — elementos abstratos luminosos) */}
        <div className="pointer-events-none absolute inset-0 thoth-orbit-spin-inner">
          <div
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-transparent border-t-[#006c55]/45 dark:border-t-emerald-400/50 border-r-[#006c55]/15"
            style={{ width: 'calc(var(--orbit-r1) * 2)', height: 'calc(var(--orbit-r1) * 2)' }}
          />
          <div
            className="absolute left-1/2 top-1/2"
            style={{ transform: 'rotate(20deg) translateY(calc(-1 * var(--orbit-r1)))' }}
          >
            <div className="-translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#006c55] dark:bg-emerald-400 shadow-[0_0_14px_rgba(0,108,85,0.65)]" />
          </div>
          <div
            className="absolute left-1/2 top-1/2"
            style={{ transform: 'rotate(140deg) translateY(calc(-1 * var(--orbit-r1)))' }}
          >
            <div className="-translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rotate-45 rounded-[4px] bg-white/80 dark:bg-emerald-300/20 border border-[#006c55]/35 dark:border-emerald-300/40 backdrop-blur-md shadow-sm" />
          </div>
          <div
            className="absolute left-1/2 top-1/2"
            style={{ transform: 'rotate(255deg) translateY(calc(-1 * var(--orbit-r1)))' }}
          >
            <div className="-translate-x-1/2 -translate-y-1/2 w-6 h-2.5 rounded-full bg-gradient-to-r from-[#006c55]/50 to-lime-300/70 dark:from-emerald-400/50 dark:to-teal-300/60 backdrop-blur-sm border border-white/40" />
          </div>
        </div>

        {/* ÓRBITA 2 (Intermediária — sentido anti-horário: 3 cards de foto + 3 elementos abstratos) */}
        <div className="pointer-events-none absolute inset-0 thoth-orbit-spin-mid">
          {middleSlots.map((person, index) => {
            const angleDeg = index * 120 + 25;
            return (
              <div
                key={person ? `mid-${person.id}` : `mid-glass-${index}`}
                className="absolute left-1/2 top-1/2"
                style={{
                  transform: `rotate(${angleDeg}deg) translateY(calc(-1 * var(--orbit-r2))) rotate(${-angleDeg}deg)`,
                }}
              >
                <div className="thoth-orbit-counter-mid">
                  {person ? (
                    <MiniOrbitPhotoCard person={person} size="sm" />
                  ) : (
                    <AbstractGlassCard size="sm" variant={index} />
                  )}
                </div>
              </div>
            );
          })}

          {[85, 205, 325].map((angleDeg, idx) => (
            <div
              key={`mid-abs-${idx}`}
              className="absolute left-1/2 top-1/2"
              style={{
                transform: `rotate(${angleDeg}deg) translateY(calc(-1 * var(--orbit-r2))) rotate(-${angleDeg}deg)`,
              }}
            >
              <div className="-translate-x-1/2 -translate-y-1/2">
                {idx === 0 && (
                  <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full border-2 border-[#006c55]/35 dark:border-emerald-400/40 bg-white/45 dark:bg-white/5 backdrop-blur-md flex items-center justify-center">
                    <div className="w-1.5 h-1.5 rounded-full bg-[#006c55] dark:bg-emerald-400" />
                  </div>
                )}
                {idx === 1 && (
                  <div className="px-2 py-1 rounded-full bg-white/70 dark:bg-slate-900/65 border border-[#006c55]/20 dark:border-emerald-400/25 backdrop-blur-md shadow-sm flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span className="w-3.5 h-1 rounded-full bg-slate-300/90 dark:bg-slate-600" />
                  </div>
                )}
                {idx === 2 && (
                  <div className="w-4 h-4 sm:w-5 sm:h-5 rounded-lg rotate-12 bg-gradient-to-br from-[#006c55]/35 to-teal-300/45 dark:from-emerald-400/35 dark:to-cyan-300/30 border border-white/50 backdrop-blur-md shadow-sm" />
                )}
              </div>
            </div>
          ))}
        </div>

        {/* ÓRBITA 3 (Externa — sentido horário: 4 cards de foto maiores + 4 elementos abstratos) */}
        <div className="pointer-events-none absolute inset-0 thoth-orbit-spin">
          <div
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-transparent border-b-[#006c55]/35 dark:border-b-emerald-400/35 border-l-teal-400/25"
            style={{ width: 'calc(var(--orbit-r3) * 2)', height: 'calc(var(--orbit-r3) * 2)' }}
          />

          {outerSlots.map((person, index) => {
            const angleDeg = (90 * index + 345) % 360;
            return (
              <div
                key={person ? `out-${person.id}` : `out-glass-${index}`}
                className="absolute left-1/2 top-1/2"
                style={{
                  transform: `rotate(${angleDeg}deg) translateY(calc(-1 * var(--orbit-r3))) rotate(${-angleDeg}deg)`,
                }}
              >
                <div className="thoth-orbit-counter-spin">
                  {person ? (
                    <MiniOrbitPhotoCard person={person} size="md" />
                  ) : (
                    <AbstractGlassCard size="md" variant={index + 1} />
                  )}
                </div>
              </div>
            );
          })}

          {[30, 120, 210, 300].map((angleDeg, idx) => (
            <div
              key={`out-abs-${idx}`}
              className="absolute left-1/2 top-1/2"
              style={{
                transform: `rotate(${angleDeg}deg) translateY(calc(-1 * var(--orbit-r3))) rotate(${-angleDeg}deg)`,
              }}
            >
              <div className="-translate-x-1/2 -translate-y-1/2">
                {idx === 0 && (
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border border-[#006c55]/25 dark:border-emerald-400/30 bg-white/40 dark:bg-white/5 backdrop-blur-md flex items-center justify-center shadow-sm">
                    <div className="w-3 h-3 rounded-full border border-[#006c55]/50 dark:border-emerald-400/50" />
                  </div>
                )}
                {idx === 1 && (
                  <div className="w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-full bg-gradient-to-tr from-[#006c55] to-lime-300 shadow-[0_0_16px_rgba(0,108,85,0.55)]" />
                )}
                {idx === 2 && (
                  <div className="w-8 h-3 sm:w-10 sm:h-3.5 rounded-full bg-white/65 dark:bg-slate-900/60 border border-[#006c55]/20 dark:border-emerald-400/25 backdrop-blur-md flex items-center justify-around px-1.5 shadow-sm">
                    <span className="w-1 h-1 rounded-full bg-[#006c55]/60 dark:bg-emerald-400/70" />
                    <span className="w-1.5 h-1.5 rounded-full bg-teal-400/80" />
                    <span className="w-1 h-1 rounded-full bg-lime-400/80" />
                  </div>
                )}
                {idx === 3 && (
                  <div className="w-4 h-4 sm:w-5 sm:h-5 rotate-45 rounded-[5px] border border-teal-500/40 dark:border-emerald-300/40 bg-emerald-400/15 backdrop-blur-sm" />
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Logo Thoth limpa (SEM background) pulsando suavemente no centro */}
        <div className="relative z-10 flex items-center justify-center thoth-logo-breathe">
          <span className="text-[42px] sm:text-[54px] font-black text-[#006c55] dark:text-emerald-400 tracking-[-0.06em] leading-none drop-shadow-[0_6px_22px_rgba(0,108,85,0.18)]">
            thoth
          </span>
        </div>
      </div>

      <style>{`
        :root {
          --orbit-r0: 54px;
          --orbit-r1: 88px;
          --orbit-r2: 146px;
          --orbit-r3: 214px;
        }
        @media (min-width: 640px) {
          :root {
            --orbit-r0: 74px;
            --orbit-r1: 118px;
            --orbit-r2: 198px;
            --orbit-r3: 290px;
          }
        }
        @media (min-width: 1024px) {
          :root {
            --orbit-r0: 82px;
            --orbit-r1: 132px;
            --orbit-r2: 224px;
            --orbit-r3: 330px;
          }
        }
        @keyframes thothOrbitSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes thothOrbitSpinReverse {
          from { transform: rotate(360deg); }
          to { transform: rotate(0deg); }
        }
        @keyframes thothOrbitCounterSpin {
          from { transform: translate(-50%, -50%) rotate(0deg); }
          to { transform: translate(-50%, -50%) rotate(-360deg); }
        }
        @keyframes thothOrbitCounterSpinReverse {
          from { transform: translate(-50%, -50%) rotate(-360deg); }
          to { transform: translate(-50%, -50%) rotate(0deg); }
        }
        @keyframes thothLogoBreathe {
          0%, 100% { transform: scale(0.93); opacity: 0.9; }
          50% { transform: scale(1.09); opacity: 1; }
        }
        .thoth-orbit-spin-inner {
          animation: thothOrbitSpin 16s linear infinite;
          will-change: transform;
        }
        .thoth-orbit-spin-mid {
          animation: thothOrbitSpinReverse 26s linear infinite;
          will-change: transform;
        }
        .thoth-orbit-counter-mid {
          animation: thothOrbitCounterSpinReverse 26s linear infinite;
          will-change: transform;
        }
        .thoth-orbit-spin {
          animation: thothOrbitSpin 38s linear infinite;
          will-change: transform;
        }
        .thoth-orbit-counter-spin {
          animation: thothOrbitCounterSpin 38s linear infinite;
          will-change: transform;
        }
        .thoth-logo-breathe {
          animation: thothLogoBreathe 2.2s ease-in-out infinite;
          will-change: transform, opacity;
        }
      `}</style>
    </div>
  );
};

export default AppLoadingPage;
