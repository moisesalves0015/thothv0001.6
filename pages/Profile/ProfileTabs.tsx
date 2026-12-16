import React from 'react';
import {
  User,
  Award,
  Briefcase,
  Layers,
  Activity,
} from 'lucide-react';

interface ProfileTabsProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  stats: {
    projects: number;
    activities: number;
    posts: number;
    badges: number;
  };
}

const ProfileTabs: React.FC<ProfileTabsProps> = ({ activeTab, setActiveTab, stats }) => {
  const tabs = [
    { id: 'timeline', label: 'Timeline', icon: Layers, count: stats.posts },
    { id: 'about', label: 'Sobre Mim', icon: User, count: null },
    { id: 'projects', label: 'Projetos', icon: Briefcase, count: stats.projects },
    { id: 'activity', label: 'Atividades', icon: Activity, count: stats.activities },
    { id: 'badges', label: 'Emblemas', icon: Award, count: stats.badges },
  ];

  return (
    <div className="w-full liquid-glass rounded-[24px] p-2.5 sm:p-3 shadow-xl">
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 min-w-[104px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap ${
                isActive
                  ? 'bg-[#006c55] text-white shadow-lg shadow-[#006c55]/25'
                  : 'text-slate-500 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon size={15} strokeWidth={1.9} />
              <span>{tab.label}</span>
              {tab.count !== null && tab.count > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default ProfileTabs;
