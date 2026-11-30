import { whoisApiEndpoint } from './network/whois'
import { portalOriginPattern } from './portalAccess'

/** Broad HTTP/HTTPS access so HTTP Ping and WHOIS never prompt per site. */
export const webOriginPatterns = ['http://*/*', 'https://*/*'] as const

export function whoisOriginPattern(): string {
  try {
    return new URL(whoisApiEndpoint()).origin + '/*'
  } catch {
    return ''
  }
}

export function allPermissionOrigins(): string[] {
  const origins: string[] = [portalOriginPattern, ...webOriginPatterns]
  const whois = whoisOriginPattern()
  // The HTTPS wildcard already covers the WHOIS endpoint.
  if (whois && !origins.includes('https://*/*')) origins.push(whois)
  return [...new Set(origins)]
}

export async function hasAllPermissions(): Promise<boolean> {
  return chrome.permissions.contains({ origins: allPermissionOrigins() })
}

export async function requestAllPermissions(): Promise<boolean> {
  return chrome.permissions.request({ origins: allPermissionOrigins() })
}

export async function hasWebAccess(): Promise<boolean> {
  return chrome.permissions.contains({ origins: [...webOriginPatterns] })
}

export async function hasHostAccess(url: string): Promise<boolean> {
  try {
    const origin = new URL(url).origin + '/*'
    return chrome.permissions.contains({ origins: [origin] })
  } catch {
    return false
  }
}

export const missingHostPermissionMessage =
  'Chưa cấp quyền truy cập host. Mở Cài đặt → Quyền truy cập và bấm “Cấp tất cả quyền”.'
