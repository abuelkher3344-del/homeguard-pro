export type AppMode = 'demo' | 'production';

export interface HomeGuardTenantConfig {
  appMode?: AppMode;
  tenantId?: string;
  companyNameAr?: string;
  companyNameEn?: string;
  blankStart?: boolean;
}

declare global {
  interface Window {
    __HOMEGUARD_APP_MODE__?: AppMode;
    __HOMEGUARD_TENANT_CONFIG__?: HomeGuardTenantConfig;
    __HOMEGUARD_SINGLEFILE__?: boolean;
  }
}

export function getAppMode(): AppMode {
  if (typeof window === 'undefined') return 'production';
  try {
    const params = new URLSearchParams(window.location.search);
    const modeParam = params.get('mode');
    if (modeParam === 'demo' || modeParam === 'production') {
      return modeParam;
    }
  } catch {
    // Ignore malformed query string
  }

  const configured =
    window.__HOMEGUARD_TENANT_CONFIG__?.appMode || window.__HOMEGUARD_APP_MODE__;
  if (configured === 'demo' || configured === 'production') {
    return configured;
  }

  if (window.location?.pathname?.includes('/demo')) {
    return 'demo';
  }

  return 'production';
}

export function getTenantId(): string {
  if (typeof window !== 'undefined' && window.__HOMEGUARD_TENANT_CONFIG__?.tenantId) {
    return window.__HOMEGUARD_TENANT_CONFIG__.tenantId;
  }
  return getAppMode() === 'demo' ? 'TEN-HOMEGUARD-DEMO' : 'TEN-HOMEGUARD-MAIN';
}

export function scopedKey(baseKey: string): string {
  return `${getTenantId()}_${baseKey}`;
}

export function isOfflineFileProtocol(): boolean {
  return typeof window !== 'undefined' && window.location?.protocol === 'file:';
}
