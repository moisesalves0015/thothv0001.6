import React, { createContext, useContext, useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import {
  DEFAULT_PLATFORM_CONFIG,
  PlatformSystemConfig,
} from '../modules/admin/admin.service';

interface SystemConfigContextType {
  config: PlatformSystemConfig;
  loading: boolean;
}

const SystemConfigContext = createContext<SystemConfigContextType>({
  config: DEFAULT_PLATFORM_CONFIG,
  loading: true,
});

export const SystemConfigProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [config, setConfig] = useState<PlatformSystemConfig>(DEFAULT_PLATFORM_CONFIG);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'systemConfig', 'platform'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<PlatformSystemConfig>;
          setConfig({
            ...DEFAULT_PLATFORM_CONFIG,
            ...data,
            announcement: {
              ...DEFAULT_PLATFORM_CONFIG.announcement,
              ...(data.announcement || {}),
            },
            featureFlags: {
              ...DEFAULT_PLATFORM_CONFIG.featureFlags,
              ...(data.featureFlags || {}),
            },
            limits: {
              ...DEFAULT_PLATFORM_CONFIG.limits,
              ...(data.limits || {}),
            },
            moderation: {
              ...DEFAULT_PLATFORM_CONFIG.moderation,
              ...(data.moderation || {}),
            },
            branding: {
              ...DEFAULT_PLATFORM_CONFIG.branding,
              ...(data.branding || {}),
            },
          });
        } else {
          setConfig(DEFAULT_PLATFORM_CONFIG);
        }
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );

    return () => unsub();
  }, []);

  return (
    <SystemConfigContext.Provider value={{ config, loading }}>
      {children}
    </SystemConfigContext.Provider>
  );
};

export const useSystemConfig = () => useContext(SystemConfigContext);
