import React, { createContext, useCallback, useContext, useState } from 'react';
import { SharedChatItem } from '../types';
import ShareToChatModal from '../components/shared/ShareToChatModal';

interface ShareToChatContextValue {
  openShareToChat: (item: SharedChatItem) => void;
  closeShareToChat: () => void;
}

const ShareToChatContext = createContext<ShareToChatContextValue>({
  openShareToChat: () => {},
  closeShareToChat: () => {},
});

export const ShareToChatProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeItem, setActiveItem] = useState<SharedChatItem | null>(null);

  const openShareToChat = useCallback((item: SharedChatItem) => {
    setActiveItem(item);
  }, []);

  const closeShareToChat = useCallback(() => {
    setActiveItem(null);
  }, []);

  return (
    <ShareToChatContext.Provider value={{ openShareToChat, closeShareToChat }}>
      {children}
      <ShareToChatModal item={activeItem} onClose={closeShareToChat} />
    </ShareToChatContext.Provider>
  );
};

export function useShareToChat() {
  return useContext(ShareToChatContext);
}
