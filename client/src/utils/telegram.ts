export interface TelegramUserContext {
  isTelegram: boolean;
  telegramId?: number;
  displayName?: string;
  startRoomCode?: string;
}

interface TelegramWebAppGlobal {
  ready?: () => void;
  expand?: () => void;
  requestFullscreen?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  initDataUnsafe?: {
    user?: {
      id: number;
      first_name?: string;
      last_name?: string;
      username?: string;
    };
    start_param?: string;
  };
  HapticFeedback?: {
    impactOccurred?: (style: 'light' | 'medium' | 'heavy') => void;
    notificationOccurred?: (type: 'success' | 'warning' | 'error') => void;
  };
}

function getWebApp(): TelegramWebAppGlobal | undefined {
  return (window as unknown as { Telegram?: { WebApp?: TelegramWebAppGlobal } }).Telegram?.WebApp;
}

export function initTelegramWebApp(): TelegramUserContext {
  const params = new URLSearchParams(window.location.search);
  const queryRoom = params.get('room')?.toUpperCase() || undefined;

  const tg = getWebApp();
  if (!tg || !tg.initDataUnsafe?.user) {
    return {
      isTelegram: false,
      startRoomCode: queryRoom,
    };
  }

  try {
    tg.ready?.();
    tg.expand?.();
    tg.requestFullscreen?.();
    tg.setHeaderColor?.('#111214');
    tg.setBackgroundColor?.('#111214');
  } catch {
    // Ignore outside Telegram host
  }

  const user = tg.initDataUnsafe.user;
  const displayName = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username;
  const startParamRoom = tg.initDataUnsafe.start_param?.toUpperCase();

  return {
    isTelegram: true,
    telegramId: user.id,
    displayName,
    startRoomCode: queryRoom || startParamRoom,
  };
}

export function triggerHaptic(type: 'impact' | 'success' | 'warning' = 'impact'): void {
  const tg = getWebApp();
  if (!tg?.HapticFeedback) return;
  try {
    if (type === 'impact') {
      tg.HapticFeedback.impactOccurred?.('medium');
    } else {
      tg.HapticFeedback.notificationOccurred?.(type);
    }
  } catch {
    // Ignore
  }
}
