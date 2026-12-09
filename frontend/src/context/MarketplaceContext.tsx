import React, { createContext, useContext, useEffect, useState } from 'react';

interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone?: 'success' | 'info' | 'error';
}

interface MarketplaceContextValue {
  favorites: string[];
  toggleFavorite: (propertyId: string, propertyTitle?: string) => void;
  isFavorite: (propertyId: string) => boolean;
  compareIds: string[];
  toggleCompare: (propertyId: string) => void;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const MarketplaceContext = createContext<MarketplaceContextValue | undefined>(undefined);
const FAVORITES_KEY = 'staynest_favorites';
const COMPARE_KEY = 'staynest_compare';

export const MarketplaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(FAVORITES_KEY);
      return saved ? (JSON.parse(saved) as string[]) : ['SN-MUM-101', 'SN-BLR-102'];
    } catch {
      return ['SN-MUM-101', 'SN-BLR-102'];
    }
  });

  const [compareIds, setCompareIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(COMPARE_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore storage errors
    }
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem(COMPARE_KEY, JSON.stringify(compareIds));
    } catch {
      // Ignore storage errors
    }
  }, [compareIds]);

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const pushToast = (toast: Omit<ToastMessage, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      dismissToast(id);
    }, 3600);
  };

  const toggleFavorite = (propertyId: string, propertyTitle?: string) => {
    setFavorites((prev) => {
      const exists = prev.includes(propertyId);
      const next = exists ? prev.filter((id) => id !== propertyId) : [...prev, propertyId];
      pushToast({
        title: exists ? 'Removed from Shortlist' : 'Saved to Shortlist',
        description: propertyTitle || propertyId,
        tone: exists ? 'info' : 'success',
      });
      return next;
    });
  };

  const isFavorite = (propertyId: string) => favorites.includes(propertyId);

  const toggleCompare = (propertyId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(propertyId)) return prev.filter((id) => id !== propertyId);
      if (prev.length >= 3) {
        pushToast({
          title: 'Comparison Limit Reached',
          description: 'You can compare up to 3 residences at once.',
          tone: 'info',
        });
        return prev;
      }
      return [...prev, propertyId];
    });
  };

  return (
    <MarketplaceContext.Provider
      value={{
        favorites,
        toggleFavorite,
        isFavorite,
        compareIds,
        toggleCompare,
        toasts,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </MarketplaceContext.Provider>
  );
};

export function useMarketplace() {
  const ctx = useContext(MarketplaceContext);
  if (!ctx) throw new Error('useMarketplace must be used inside MarketplaceProvider');
  return ctx;
}
