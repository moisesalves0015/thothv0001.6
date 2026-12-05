import React from 'react';

const ConnectionCardSkeleton: React.FC = () => {
    return (
        <div className="flex-shrink-0 w-[190px] h-[260px] relative rounded-[20px] overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-white/10 animate-pulse">
            {/* Fundo */}
            <div className="absolute inset-0 bg-slate-200 dark:bg-slate-800" />

            {/* Painel Inferior Split */}
            <div className="absolute bottom-2 left-2 right-2 px-2.5 py-2 rounded-2xl bg-white/60 dark:bg-slate-900/60 backdrop-blur-sm border border-white/40 dark:border-white/10 flex items-center justify-between gap-2">
                <div className="flex-1 space-y-1.5">
                    <div className="h-3 w-3/4 bg-slate-300 dark:bg-slate-700 rounded-full" />
                    <div className="h-2 w-1/2 bg-slate-300 dark:bg-slate-700 rounded-full" />
                </div>
                <div className="h-8 w-8 rounded-full bg-slate-300 dark:bg-slate-700 flex-shrink-0" />
            </div>
        </div>
    );
};

export default ConnectionCardSkeleton;
