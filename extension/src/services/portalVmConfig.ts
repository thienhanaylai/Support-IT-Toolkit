import { normalizePortalAutofillOptions, type PortalAutofillOptions } from './portalAutofill'
import { getSettings } from './storage'

export type PortalVmConfig = {
  cpu: number
  ramGB: number
  internetMbps: number
  diskGB: number
  diskType: string
  os: string
  osId: string
  siteProvider: string
  siteProviderId: string
  serviceType: string
  serviceTypeId: string
  ownerName: string
  serviceCode: string
}

export const portalVmConfigKey = 'portalVmConfig'

export function normalizeOwnerName(value: string): string {
  return value.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLocaleLowerCase('vi-VN')
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 80)
}

export function buildVmName(ownerName: string, serviceCode: string): string {
  const owner = normalizeOwnerName(ownerName)
  const code = serviceCode.replace(/\s+/g, '').slice(0, 200)
  return owner && code ? `${owner}-${code}` : ''
}

const portalOrigin = 'https://portal.longvan.vn'
const servicePath = '/cloud-service-manager/manager/cloud-service-detail.xhtml'
const createPath = '/computing-manager/manager/computing/computing_create.xhtml'
const createPlusPath = '/computing-manager/manager/computing/computing_create_plus.xhtml'

function isPortalPath(value: string, pathname: string): boolean {
  try {
    const url = new URL(value)
    return !url.username && !url.password && url.origin === portalOrigin && url.pathname === pathname
  } catch {
    return false
  }
}

export function isPortalServiceUrl(value: string): boolean { return isPortalPath(value, servicePath) }
export function isPortalCreateUrl(value: string): boolean {
  return isPortalPath(value, createPath) || isPortalPath(value, createPlusPath)
}

function portalAccessError(cause: unknown): Error {
  const message = cause instanceof Error ? cause.message : String(cause)
  if (/cannot access contents|must request permission|cannot access page|missing host permission/i.test(message)) {
    return new Error('Extension chưa có quyền truy cập Portal. Hãy tải lại extension tại edge://extensions, refresh trang Portal rồi thử lại.')
  }
  return cause instanceof Error ? cause : new Error(message)
}

export function isPortalVmConfig(value: unknown): value is PortalVmConfig {
  if (!value || typeof value !== 'object') return false
  const data = value as Partial<PortalVmConfig>
  return Number.isInteger(data.cpu) && data.cpu! > 0 && data.cpu! <= 256 &&
    Number.isInteger(data.ramGB) && data.ramGB! > 0 && data.ramGB! <= 4096 &&
    Number.isInteger(data.internetMbps) && data.internetMbps! > 0 && data.internetMbps! <= 100000 &&
    Number.isInteger(data.diskGB) && data.diskGB! > 0 && data.diskGB! <= 1000000 &&
    typeof data.diskType === 'string' && data.diskType.length <= 80 &&
    /^(?:[A-Z0-9]+_)*STORAGE$/.test(data.diskType) &&
    typeof data.os === 'string' && data.os.length <= 300 &&
    typeof data.osId === 'string' && data.osId.length <= 300 &&
    typeof data.siteProvider === 'string' && data.siteProvider.length <= 300 &&
    typeof data.siteProviderId === 'string' && data.siteProviderId.length <= 300 &&
    typeof data.serviceType === 'string' && data.serviceType.length <= 300 &&
    typeof data.serviceTypeId === 'string' && data.serviceTypeId.length <= 300 &&
    typeof data.ownerName === 'string' && data.ownerName.length <= 300 &&
    typeof data.serviceCode === 'string' && data.serviceCode.length <= 300
}

// Runs in the service tab. Read only the displayed attribute cells, never hidden editors.
// This function must remain self-contained for chrome.scripting.executeScript.
export function extractServiceConfigFromDOM(): PortalVmConfig | null {
  const table = document.getElementById('frm-info-service:componentInfoService:resourceBare_data')
  if (!table) return null
  const values = new Map<string, { name: string; value: string }>()
  for (const row of table.querySelectorAll(':scope > tr')) {
    const cells = row.querySelectorAll(':scope > td')
    const name = cells[0]?.querySelector('.ui-cell-editor-output')
    const value = cells[1]?.querySelector('.ui-cell-editor-output')
    const code = name?.querySelector('span')?.textContent?.trim().toUpperCase()
    const recognized = code && (/^#(?:CORE|CPU|RAM|INTERNET|OS|PROVINCE|SITE_PROVIDER|SITEPROVIDER)$/.test(code) ||
      /^#(?:[A-Z0-9]+_)*STORAGE$/.test(code))
    if (!name || !code || !recognized) continue
    if (!value || values.has(code)) return null
    const displayName = [...name.childNodes]
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent ?? '').join(' ').replace(/\s+/g, ' ').trim().slice(0, 300)
    values.set(code, {
      name: displayName,
      value: (value.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 300),
    })
  }
  function amount(code: string, unit: RegExp): number | null {
    const match = values.get(code)?.value.match(unit)
    const number = match ? Number(match[1]) : NaN
    return Number.isSafeInteger(number) && number > 0 ? number : null
  }
  const diskCodes = [...values.keys()].filter((code) => /^#(?:[A-Z0-9]+_)*STORAGE$/.test(code))
  if (diskCodes.length !== 1) return null
  const cpuCodes = ['#CORE', '#CPU'].filter((code) => values.has(code))
  if (cpuCodes.length !== 1) return null
  const cpu = amount(cpuCodes[0], /^(\d+)\s*(?:Core|CPU|vCPU)$/i)
  const ramGB = amount('#RAM', /^(\d+)\s*GB$/i)
  const internetMbps = amount('#INTERNET', /^(\d+)\s*Mb\/s$/)
  const diskGB = amount(diskCodes[0], /^(\d+)\s*GB$/i)
  if (cpu === null || ramGB === null || internetMbps === null || diskGB === null) return null
  const os = values.get('#OS')
  const provider = values.get('#SITE_PROVIDER') ?? values.get('#SITEPROVIDER') ?? values.get('#PROVINCE')

  function labelledValue(scope: Element | null | undefined, label: string): string {
    if (!scope) return ''
    const target = `${label.toLocaleLowerCase('vi-VN')}:`
    for (const node of scope.querySelectorAll('div, span')) {
      if (node.children.length) continue
      const text = (node.textContent ?? '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('vi-VN')
      if (text !== target) continue
      const value = (node.nextElementSibling?.textContent ?? '')
        .replace(/\s+/g, ' ').trim().slice(0, 300)
      if (value) return value
    }
    return ''
  }
  const serviceInfo = document.getElementById('frm-info-service:componentInfoService:resourceService')
  const serviceTypePanel = document.getElementById('frm-info-service:componentInfoService:serviceTypePanel')
  const serviceType = (serviceTypePanel?.querySelector('.ui-inplace-display')?.textContent ?? '')
    .replace(/\s+/g, ' ').trim().slice(0, 300)
  const normalizedServiceType = serviceType.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd').replace(/[^a-z0-9]+/gi, '').toLowerCase()
  const serviceTypeOption = [...(serviceTypePanel?.querySelectorAll<HTMLOptionElement>('option') ?? [])]
    .find((option) => (option.textContent ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd').replace(/[^a-z0-9]+/gi, '').toLowerCase() === normalizedServiceType)
  const ownerPanel = document.getElementById('frm-info-service:componentInfoService:panelContact')
  const ownerTitle = [...(ownerPanel?.querySelectorAll('.ui-panel-title') ?? [])].find((node) =>
    (node.textContent ?? '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('vi-VN') === 'sở hữu')
  const ownerLink = ownerPanel?.querySelector('a[href*="ownerId="]')
  const ownerScope = ownerTitle?.closest('.ui-g') ?? ownerLink?.closest('.ui-g') ?? ownerPanel
  const serviceCode = labelledValue(serviceInfo, 'mã') ||
    (document.querySelector('#frm-page-header .copy-block')?.textContent ?? '')
      .replace(/\s+/g, ' ').trim().slice(0, 300)
  const ownerName = labelledValue(ownerScope, 'tên')

  return {
    cpu, ramGB, internetMbps, diskGB, diskType: diskCodes[0].slice(1),
    os: os?.name ?? '', osId: os?.value ?? '',
    siteProvider: provider?.name ?? '', siteProviderId: provider?.value ?? '',
    serviceType, serviceTypeId: serviceTypeOption?.value.slice(0, 300) ?? '',
    ownerName, serviceCode,
  }
}

export async function copyServiceConfig(tabId: number, url: string): Promise<PortalVmConfig> {
  if (!isPortalServiceUrl(url)) throw new Error('Hãy mở trang chi tiết Dịch vụ trên Portal.')
  let injection: chrome.scripting.InjectionResult<PortalVmConfig | null> | undefined
  try {
    [injection] = await chrome.scripting.executeScript({ target: { tabId }, func: extractServiceConfigFromDOM })
  } catch (cause) {
    throw portalAccessError(cause)
  }
  const config = injection?.result
  if (!isPortalVmConfig(config)) {
    throw new Error('Không đọc đủ Loại dịch vụ, CORE, RAM, Internet và một STORAGE. Hãy kiểm tra trang Dịch vụ đã tải xong.')
  }
  await chrome.storage.session.set({ [portalVmConfigKey]: config })
  return config
}

export type PasteResult = { applied: string[]; error?: string; mismatches?: string[] }

// Runs in the create tab's MAIN world to use the page's PrimeFaces widgets.
// Wait for each PrimeFaces AJAX update before finding the next field in the rerendered form.
// Never clicks Save/Create, and stops on the first missing field or failed update.
export async function pasteServiceConfigIntoDOM(
  config: PortalVmConfig,
  // Keep the injected function self-contained: Chrome serializes its source and
  // cannot see module imports, so this literal is the safe fallback.
  options: PortalAutofillOptions = {
    template: true, vmName: true, resources: true, disk: true, deployment: true, cloneFull: true,
    order: ['template', 'vmName', 'deployment', 'resources', 'disk', 'cloneFull'],
  },
): Promise<PasteResult> {
  const applied: string[] = []
  const mismatches: string[] = []
  const result = (extra: Omit<PasteResult, 'applied' | 'mismatches'> = {}): PasteResult => ({
    applied, ...(mismatches.length ? { mismatches } : {}), ...extra,
  })
  const error = (message: string): PasteResult => result({ error: message })
  const advancedCreate = location.pathname.endsWith('/computing_create_plus.xhtml')
  let preserveAdvancedName = false
  const order = Array.isArray(options.order) ? options.order : ['template', 'vmName', 'deployment', 'resources', 'disk', 'cloneFull']
  let nameFilled = false
  function fillNameBefore(step: string): void {
    if (nameFilled || !options.vmName ||
        order.indexOf('vmName') > (step === 'end' ? order.length : order.indexOf(step))) return
    nameFilled = true
    // Some standard Portal forms have no Name field; never block other configured fields.
    if (!advancedCreate) {
      const form = document.getElementById('frmMain')
      const exists = [...(form?.querySelectorAll('label') ?? [])]
        .some(node => (node.textContent ?? '').replace(/\*/g, '').trim().toLocaleLowerCase('vi-VN') === 'tên')
      if (!exists) return
    }
    fillAdvancedName()
    applied.push('Tên')
  }
  const numbers = [config.cpu, config.ramGB, config.internetMbps, config.diskGB]
  if (numbers.some((value) => !Number.isSafeInteger(value) || value <= 0) ||
      !/^(?:[A-Z0-9]+_)*STORAGE$/.test(config.diskType) || config.diskType.length > 80) {
    return error('Cấu hình đã sao chép không hợp lệ.')
  }
  function resourceSection(): Element | undefined {
    const form = document.getElementById('frmMain')
    const regular = [...(form?.querySelectorAll('fieldset') ?? [])]
      .find((field) => field.querySelector('legend')?.textContent?.trim() === 'Tài nguyên')
    if (regular) return regular
    return [...(form?.querySelectorAll('.card') ?? [])].find((card) =>
      (card.querySelector('h5')?.textContent ?? '').replace(/\s+/g, ' ').trim()
        .toLocaleLowerCase('vi-VN').includes('tài nguyên cpu, ram, network'))
  }
  if ((options.resources || options.disk) && !resourceSection()) {
    return error('Không thấy phần Tài nguyên của trang Tạo computing.')
  }
  const pf = (window as typeof window & { PrimeFaces?: {
    widgets: Record<string, {
      input?: { 0?: Element }
      autonumeric?: { set: (value: string) => void }
      setValue?: (value: string | number) => void
      copyValueToHiddenInput?: () => string
      getValue?: () => string
      selectValue?: (value: string) => void
      triggerChange?: () => void
    }>
  } }).PrimeFaces
  const jq = (window as typeof window & { jQuery?: (node: Document | Element) => {
    on: (name: string, handler: (...args: unknown[]) => void) => void
    off: (name: string, handler: (...args: unknown[]) => void) => void
    trigger: (name: string) => void
  } }).jQuery
  if (!pf?.widgets || !jq) return error('PrimeFaces chưa sẵn sàng. Hãy đợi trang tải xong rồi thử lại.')

  function normalizedLabel(value: string | null | undefined): string {
    return (value ?? '').replace(/\*/g, '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('vi-VN')
  }
  function choiceField(label: string): { field: Element; select: HTMLSelectElement } | null {
    const form = document.getElementById('frmMain')
    const fieldLabel = [...(form?.querySelectorAll('label') ?? [])]
      .find((node) => normalizedLabel(node.textContent) === normalizedLabel(label))
    const field = fieldLabel?.closest('.ui-g-12, [class*="p-col"]') ?? fieldLabel?.parentElement
    const select = field?.querySelector<HTMLSelectElement>('select:not([disabled])')
    return field && select ? { field, select } : null
  }
  function currentChoice(label: string): { name: string; id: string } | null {
    const found = choiceField(label)
    if (!found) return null
    const selected = found.select.selectedOptions[0]
    const display = found.field.querySelector<HTMLElement>(
      '.ui-selectonemenu-label, .p-dropdown-label, [role="combobox"] input, input:not([type="hidden"])',
    )
    const name = (selected?.textContent || ('value' in (display ?? {}) ? (display as HTMLInputElement).value : display?.textContent) || '')
      .replace(/\s+/g, ' ').trim().slice(0, 300)
    const id = (selected?.value || found.select.value || '').trim().slice(0, 300)
    return name ? { name, id } : null
  }
  function normalizedChoice(value: string): string {
    return value.normalize('NFKC').replace(/[‐‑–—]/g, '-').replace(/\s+/g, ' ').trim().toLocaleLowerCase('vi-VN')
  }
  function osFingerprint(value: string): {
    family: string
    versions: string[]
    architecture: string
    descriptors: string[]
  } {
    let folded = normalizedChoice(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
    folded = folded
      .replace(/\b(?:x86[\s_-]*64|amd64|x64|64\s*-?\s*bits?)\b/g, ' 64bit ')
      .replace(/\b(?:i[3-6]86|x86|32\s*-?\s*bits?)\b/g, ' 32bit ')
      .replace(/\baa[\s_-]*panel\b/g, ' aapanel ')
      .replace(/\balma[\s_-]*linux\b/g, ' almalinux ')
      .replace(/\bcent[\s_-]*os\b/g, ' centos ')
      .replace(/\boracle[\s_-]*linux\b/g, ' oraclelinux ')
      .replace(/\bopen[\s_-]*suse\b/g, ' opensuse ')
      .replace(/\bred[\s_-]*hat\b/g, ' redhat ')
      .replace(/\bpf[\s_-]*sense\b/g, ' pfsense ')
      .replace(/\bdirect[\s_-]*admin\b/g, ' directadmin ')
      .replace(/\bopen[\s_-]*claw\b/g, ' openclaw ')
      .replace(/\bwire[\s_-]*guard\b/g, ' wireguard ')
      .replace(/\bvm[\s_-]*ware\b/g, ' vmware ')
      .replace(/\brhel\b/g, ' redhat enterprise ')
      .replace(/\b(?:win)\b/g, ' windows ')
      .replace(/\b(?:srv)\b/g, ' server ')
      .replace(/\b(?:std)\b/g, ' standard ')
      .replace(/\b(?:pro|prof)\b/g, ' professional ')
      .replace(/\b(?:ent)\b/g, ' enterprise ')
      .replace(/\br[\s_-]+(\d+)\b/g, ' r$1 ')
      .replace(/\(\s*(64|32)\s*\)/g, ' $1bit ')
    const rawTokens: string[] = folded.match(/\d+bit|[a-z]+\d+|\d+(?:\.\d+)*|[a-z]+/g) ?? []
    const architecture = rawTokens.includes('64bit') ? '64bit' :
      rawTokens.includes('32bit') ? '32bit' : ''
    const versions = rawTokens.filter((token) => /^\d+(?:\.\d+)*$/.test(token))
      .map((token) => {
        const parts = token.split('.').map((part) => String(Number(part)))
        while (parts.length > 1 && parts.at(-1) === '0') parts.pop()
        return parts.join('.')
      })
    const familyAliases: Record<string, string> = {
      windows: 'windows', ubuntu: 'ubuntu', debian: 'debian', centos: 'centos',
      rocky: 'rocky', almalinux: 'almalinux', fedora: 'fedora', redhat: 'redhat',
      oraclelinux: 'oraclelinux', freebsd: 'freebsd', pfsense: 'pfsense',
      opensuse: 'opensuse', suse: 'suse', archlinux: 'archlinux', arch: 'archlinux',
      kali: 'kali', mikrotik: 'mikrotik', vyos: 'vyos',
    }
    const familyToken = rawTokens.find((token) => familyAliases[token])
    const family = familyToken ? familyAliases[familyToken] : rawTokens.find((token) =>
      /^[a-z]+$/.test(token) && !['os', 'linux', 'server'].includes(token)) ?? ''
    const ignored = new Set([
      ...Object.keys(familyAliases), '64bit', '32bit', 'os', 'linux', 'server',
      'operating', 'system', 'edition', 'release', 'version', 'lts', 'template', 'image',
      'microsoft', 'gnu', 'based', 'evaluation', 'eval', 'gen1', 'gen2',
    ])
    const descriptors = rawTokens.filter((token) =>
      !ignored.has(token) && !/^\d+(?:\.\d+)*$/.test(token))
      .map((token) => ({
        srv: 'server', desktop: 'desktop', workstation: 'desktop',
      })[token] ?? token)
      .sort()
    return { family, versions, architecture, descriptors }
  }
  function osSimilarity(left: string, right: string): number {
    const a = osFingerprint(left)
    const b = osFingerprint(right)
    if (!a.family || !b.family || a.family !== b.family) return 0
    if (a.architecture && b.architecture && a.architecture !== b.architecture) return 0

    let versionScore = 0.15
    if (a.versions.length && b.versions.length) {
      const version = a.versions[0]
      const other = b.versions[0]
      const exact = version === other
      const compatible = exact || version.startsWith(`${other}.`) || other.startsWith(`${version}.`)
      if (!compatible) return 0
      versionScore = exact ? 0.3 : 0.22
    }

    const aDescriptors = new Set(a.descriptors)
    const bDescriptors = new Set(b.descriptors)
    const critical = new Set([
      'aapanel', 'docker', 'proxy', 'nginx', 'openclaw', 'directadmin', 'plesk',
      'vpn', 'wireguard', 'firewall', 'memos', 'redis', 'mongo', 'seo',
    ])
    const aCritical = [...aDescriptors].filter((token) => critical.has(token)).sort().join('|')
    const bCritical = [...bDescriptors].filter((token) => critical.has(token)).sort().join('|')
    if (aCritical !== bCritical) return 0
    const editions = new Set(['standard', 'professional', 'datacenter', 'enterprise', 'desktop'])
    const aEditions = [...aDescriptors].filter((token) => editions.has(token))
    const bEditions = [...bDescriptors].filter((token) => editions.has(token))
    if (aEditions.length && bEditions.length &&
        !aEditions.some((edition) => bEditions.includes(edition))) return 0
    const descriptorUnion = new Set([...aDescriptors, ...bDescriptors])
    const descriptorCommon = [...aDescriptors].filter((token) => bDescriptors.has(token)).length
    const onlyOptionalEditionDiff = descriptorUnion.size > 0 && [...descriptorUnion]
      .every((token) => editions.has(token)) && (!aDescriptors.size || !bDescriptors.size)
    const descriptorScore = descriptorUnion.size
      ? onlyOptionalEditionDiff ? 0.14 : 0.25 * descriptorCommon / descriptorUnion.size
      : 0.25
    const architectureScore = a.architecture && b.architecture ? 0.1 : 0.06
    return 0.35 + versionScore + architectureScore + descriptorScore
  }
  function osNamesMatch(left: string, right: string): boolean {
    return osSimilarity(left, right) >= 0.82
  }
  function normalizedServiceType(value: string): string {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd')
      .toLocaleLowerCase('vi-VN').replace(/[^a-z0-9]+/g, '')
  }
  function osMatchesCurrent(): boolean {
    const current = currentChoice('Template')
    if (!current) return false
    return (!!config.os && osNamesMatch(current.name, config.os)) ||
      (!config.os && !!config.osId && !!current.id && current.id === config.osId)
  }
  function osOption(select: HTMLSelectElement): HTMLOptionElement | null {
    if (config.os) {
      const ranked = [...select.options].map((option, index) => ({
        option,
        index,
        score: osSimilarity(option.textContent ?? '', config.os),
      })).filter((item) => item.score >= 0.82)
        .sort((left, right) => right.score - left.score || left.index - right.index)
      return ranked[0]?.option ?? null
    }
    if (config.osId) return [...select.options].find((option) => option.value === config.osId) ?? null
    return null
  }
  function compareChoice(
    label: string, expectedName: string, expectedId: string,
    normalizeName: (value: string) => string = normalizedChoice,
  ): void {
    // A service page without this attribute has nothing to compare; do not flag the form.
    if (!expectedName && !expectedId) return
    const current = currentChoice(label)
    if (!current) {
      mismatches.push(`Không xác định được ${label} hiện tại để đối chiếu.`)
      return
    }
    const namesMatch = !!expectedName && normalizeName(current.name) === normalizeName(expectedName)
    const idsMatch = !expectedName && !!expectedId && !!current.id && current.id === expectedId
    if (!namesMatch && !idsMatch) {
      const expected = expectedName || expectedId || 'Không có'
      const actual = current.name || current.id || 'Không có'
      mismatches.push(`${label} không khớp: cần "${expected}", hiện tại "${actual}".`)
    }
  }
  if (!advancedCreate) compareChoice('Khu vực', config.siteProvider, config.siteProviderId)
  function container(label: string): Element | null {
    if (advancedCreate && label === 'Internet') {
      const table = [...(resourceSection()?.querySelectorAll('table') ?? [])].find((item) =>
        [...item.querySelectorAll('th')].some((header) =>
          normalizedLabel(header.getAttribute('aria-label') || header.textContent) === 'bandwidth'))
      if (!table) return null
      const headers = [...table.querySelectorAll('thead th')]
      const index = headers.findIndex((header) =>
        normalizedLabel(header.getAttribute('aria-label') || header.textContent) === 'bandwidth')
      return index >= 0 ? table.querySelector(`tbody tr td:nth-child(${index + 1})`) : null
    }
    if (advancedCreate && label === 'Disk') {
      const form = document.getElementById('frmMain')
      return [...(form?.querySelectorAll('.card') ?? [])].find((card) =>
        (card.querySelector('h5')?.textContent ?? '').replace(/\s+/g, ' ').trim()
          .toLocaleLowerCase('vi-VN').includes('tài nguyên disk')) ?? null
    }
    const field = [...(resourceSection()?.querySelectorAll('label') ?? [])]
      .find((node) => normalizedLabel(node.textContent) === normalizedLabel(label))
    return field?.closest('.ui-g-12') ?? field?.parentElement ?? null
  }
  function numberInput(label: string): HTMLInputElement | null {
    const inputs = [...(container(label)?.querySelectorAll<HTMLInputElement>('input:not([type="hidden"])') ?? [])]
    return inputs.find((input) => input.id.endsWith('_input') &&
      (input.closest('.ui-inputnumber') || input.inputMode === 'numeric')) ?? null
  }
  function widgetFor(input: Element) {
    return Object.values(pf!.widgets).find((widget) => widget.input?.[0] === input)
  }
  function diskSelect(): HTMLSelectElement | null {
    const selects = [...(container('Disk')?.querySelectorAll<HTMLSelectElement>('select[id$="_input"]') ?? [])]
    if (!advancedCreate) return selects[0] ?? null
    return selects.find((select) => [...select.querySelectorAll('optgroup')].some((group) =>
      /STORAGE$/i.test(group.label.trim()))) ?? null
  }
  function diskPoolSelect(): HTMLSelectElement | null {
    if (!advancedCreate) return null
    const selects = [...(container('Disk')?.querySelectorAll<HTMLSelectElement>('select[id$="_input"]') ?? [])]
    return selects.find((select) => ![...select.querySelectorAll('optgroup')].some((group) =>
      /STORAGE$/i.test(group.label.trim()))) ?? null
  }
  function reservationSelect(): HTMLSelectElement | null {
    return advancedCreate ? choiceField('Cấu hình reservation')?.select ?? null : null
  }
  function cloneLabel(): HTMLLabelElement | null {
    // Both computing_create.xhtml and computing_create_plus.xhtml render the clone
    // choice as a PrimeFaces Inplace labelled "Hình thức Clone: ".
    const form = document.getElementById('frmMain')
    return [...(form?.querySelectorAll<HTMLLabelElement>('label') ?? [])]
      .find((node) => normalizedLabel(node.textContent).startsWith('hình thức clone')) ?? null
  }
  function cloneSelect(): HTMLSelectElement | null {
    const label = cloneLabel()
    if (!label) return null
    // The clone choice lives in a PrimeFaces Inplace that sits next to its label.
    // Scope to that row so Resource Pool or Instance selects in the same panel are ignored.
    const inplace = label.parentElement?.querySelector<HTMLElement>('.ui-inplace[id]') ??
      label.closest('.ui-g-12, [class*="p-col"]')?.querySelector<HTMLElement>('.ui-inplace[id]') ?? null
    const scope = inplace ?? label.closest('.ui-g-12, [class*="p-col"]') ?? label.parentElement
    return scope?.querySelector<HTMLSelectElement>('select:not([disabled])') ?? null
  }
  function fullCloneSelection(): {
    selected: boolean
    source: string
    apply: () => void
  } | null {
    const label = cloneLabel()
    if (!label) return null
    const full = (value: string | null | undefined) => normalizedChoice(value ?? '') === 'full'
    const select = cloneSelect()
    if (select) {
      const option = [...select.options].find((item) => full(item.textContent) || full(item.value))
      if (!option) return null
      const widget = widgetFor(select)
      const inplace = select.closest<HTMLElement>('.ui-inplace[id]')
      const display = inplace?.querySelector<HTMLElement>('.ui-inplace-display') ?? null
      const save = inplace?.querySelector<HTMLElement>('.ui-inplace-save, button[title="Save"]') ?? null
      const selectSource = select.id.endsWith('_input') ? select.id.slice(0, -'_input'.length) : select.id
      return {
        selected: select.value === option.value,
        source: inplace?.id || selectSource,
        apply: () => {
          // Inplace starts in display mode; open the editor before writing the select.
          if (display && display.style.display !== 'none') display.click()
          if (widget?.selectValue) widget.selectValue(option.value)
          else select.value = option.value
          if (select.value !== option.value) select.value = option.value
          // The hidden select alone does not persist the change: Inplace only commits on Save.
          if (save) save.click()
          else if (widget?.triggerChange) widget.triggerChange()
        },
      }
    }

    const field = label.closest('.ui-g-12, [class*="p-col"]') ?? label.parentElement
    const radios = [...(field?.querySelectorAll<HTMLInputElement>('input[type="radio"]:not([disabled])') ?? [])]
    const radio = radios.find((item) => {
      const radioLabel = item.id
        ? [...(field?.querySelectorAll<HTMLLabelElement>('label') ?? [])].find((node) => node.htmlFor === item.id)
        : null
      return full(item.value) || full(radioLabel?.textContent)
    })
    if (radio) {
      const radioLabel = radio.id
        ? [...(field?.querySelectorAll<HTMLLabelElement>('label') ?? [])].find((node) => node.htmlFor === radio.id)
        : null
      const group = radio.closest<HTMLElement>('.ui-selectonebutton[id], .ui-selectoneradio[id], [role="radiogroup"][id]')
      const source = group?.id || radio.name || radio.id.replace(/[:_]\d+$/, '')
      return {
        selected: radio.checked,
        source,
        apply: () => (radioLabel ?? radio).click(),
      }
    }

    const button = [...(field?.querySelectorAll<HTMLElement>('button, [role="radio"], .ui-button') ?? [])]
      .find((item) => full(item.textContent) || full(item.getAttribute('aria-label')))
    if (!button) return null
    const group = button.closest<HTMLElement>('[id]')
    const selected = button.getAttribute('aria-checked') === 'true' ||
      button.getAttribute('aria-pressed') === 'true' ||
      button.classList.contains('ui-state-active') ||
      button.classList.contains('p-highlight')
    return {
      selected,
      source: group?.id || button.id,
      apply: () => button.click(),
    }
  }
  async function chooseFullClone(): Promise<void> {
    const control = fullCloneSelection()
    if (!control) throw new Error('Không tìm thấy lựa chọn Full trong ô Hình thức clone.')
    if (!control.selected) {
      if (!control.source) throw new Error('Không xác định được ô Hình thức clone.')
      try {
        await waitForUpdate(control.source, control.apply)
      } catch (cause) {
        // Some Portal builds report a PrimeFaces AJAX error for the deployment panel while
        // still keeping the chosen clone mode. Accept the error only when Full is really set.
        if (!fullCloneSelection()?.selected) throw cause
      }
    }
    if (!fullCloneSelection()?.selected) throw new Error('Portal chưa giữ Hình thức clone Full vừa chọn.')
  }
  function fillAdvancedName(): void {
    const form = document.getElementById('frmMain')
    const label = [...(form?.querySelectorAll('label') ?? [])]
      .find((node) => normalizedLabel(node.textContent) === normalizedLabel('Tên'))
    const field = label?.closest('.ui-g-12, [class*="p-col"]') ?? label?.parentElement ?? null
    const input = field?.querySelector<HTMLInputElement>('input[type="text"]:not([disabled]):not([readonly])')
    const owner = config.ownerName.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd').toLocaleLowerCase('vi-VN').replace(/[^a-z0-9]+/g, '').slice(0, 80)
    const code = config.serviceCode.replace(/\s+/g, '').slice(0, 200)
    const vmName = owner && code ? `${owner}-${code}` : ''
    if (!vmName) throw new Error('Chưa có tên VM. Hãy sao chép lại thông số ở trang Dịch vụ.')
    if (!input) throw new Error('Không tìm thấy ô Tên của computing.')
    const prototype = input.ownerDocument.defaultView?.HTMLInputElement?.prototype
    const setter = prototype && Object.getOwnPropertyDescriptor(prototype, 'value')?.set
    if (setter) setter.call(input, vmName)
    else input.value = vmName
    input.setAttribute('value', vmName)
    const EventClass = input.ownerDocument.defaultView?.Event ?? Event
    input.dispatchEvent(new EventClass('input', { bubbles: true }))
    if (input.value !== vmName) throw new Error('Ô Tên không nhận tên VM.')
    preserveAdvancedName = true
  }
  function groupedServiceOption(select: HTMLSelectElement): HTMLOptionElement | null {
    const expected = normalizedServiceType(config.serviceTypeId || config.serviceType)
    if (!expected) return null
    return [...select.options].find((option) =>
      option.parentElement instanceof HTMLOptGroupElement &&
      normalizedServiceType(option.parentElement.label) === expected) ?? null
  }
  function storageSignature(value: string): string {
    return value.toUpperCase().replace(/_STORAGE$/, '').replace(/(?:^|_)PRO(?:_|$)/g, '_')
      .replace(/[^A-Z0-9]/g, '')
  }
  function diskOption(select: HTMLSelectElement): HTMLOptionElement | null {
    const exact = [...select.options].find((option) => option.value === config.diskType)
    if (exact) return exact
    const signature = storageSignature(config.diskType)
    if (advancedCreate) {
      const grouped = [...select.options].filter((option) =>
        option.parentElement instanceof HTMLOptGroupElement &&
        storageSignature(option.parentElement.label) === signature)
      return grouped.length === 1 ? grouped[0] : null
    }
    const compatible = [...select.options].filter((option) => storageSignature(option.value) === signature)
    return compatible.length === 1 ? compatible[0] : null
  }
  function waitForUpdate(source: string, change: () => void, requireUpdate = true): Promise<void> {
    return new Promise((resolve, reject) => {
      const events = jq!(document)
      let updated = false
      const matches = (settings: unknown) => !!settings && typeof settings === 'object' &&
        (settings as { source?: string }).source === source
      const cleanup = () => {
        clearTimeout(timer)
        events.off('pfAjaxUpdated', onUpdated)
        events.off('pfAjaxError', onError)
        events.off('pfAjaxComplete', onComplete)
      }
      const onUpdated = (_event: unknown, _xhr: unknown, settings: unknown) => {
        if (matches(settings)) updated = true
      }
      const onError = (_event: unknown, _xhr: unknown, settings: unknown) => {
        if (matches(settings)) { cleanup(); reject(new Error(`Portal không cập nhật được ${source}.`)) }
      }
      const onComplete = (_event: unknown, _xhr: unknown, settings: unknown) => {
        if (!matches(settings)) return
        cleanup()
        if (!updated && requireUpdate) {
          reject(new Error(`Portal không xác nhận cập nhật ${source}.`))
          return
        }
        try {
          // PrimeFaces may replace frmMain after any later AJAX call. Keep Name
          // once its configured step has run, without moving that step earlier.
          if (preserveAdvancedName) fillAdvancedName()
          resolve()
        } catch (cause) {
          reject(cause)
        }
      }
      const timer = setTimeout(() => {
        cleanup()
        reject(new Error(`Hết thời gian chờ Portal cập nhật ${source}.`))
      }, 15000)
      events.on('pfAjaxUpdated', onUpdated)
      events.on('pfAjaxError', onError)
      events.on('pfAjaxComplete', onComplete)
      try { change() } catch (cause) { cleanup(); reject(cause) }
    })
  }

  function deploymentControl(): {
    input: HTMLInputElement
    button: HTMLButtonElement
    panel: HTMLElement
  } | null {
    const form = document.getElementById('frmMain')
    const label = [...(form?.querySelectorAll('label') ?? [])]
      .find((node) => normalizedLabel(node.textContent) === normalizedLabel('Cấu hình triển khai'))
    const field = label?.closest('.ui-g-12, [class*="p-col"]') ?? label?.parentElement
    const input = field?.querySelector<HTMLInputElement>('input[role="combobox"], .ui-autocomplete-input')
    const button = field?.querySelector<HTMLButtonElement>('.ui-autocomplete-dropdown, button[id$="_button"]')
    const panelId = input?.getAttribute('aria-controls')
    const panel = panelId ? document.getElementById(panelId) : null
    return input && button && panel ? { input, button, panel } : null
  }
  function deploymentItems(panel: HTMLElement): HTMLElement[] {
    const rows = [...panel.querySelectorAll<HTMLElement>('tbody tr')].filter((row) => row.querySelector('td'))
    if (rows.length) return rows
    return [...panel.querySelectorAll<HTMLElement>('.ui-autocomplete-item, [data-item-value]')]
      .filter((item, index, all) => !all.some((parent, parentIndex) =>
        parentIndex !== index && parent.contains(item)))
  }
  function deploymentServiceText(item: HTMLElement): string {
    const cell = item.querySelector('td')
    if (cell) return cell.textContent ?? ''
    const label = item.dataset.serviceType || item.dataset.itemLabel || item.textContent || ''
    return label.split(/\s+(?:_|[|])\s+/)[0]
  }
  function firstMatchingDeployment(panel: HTMLElement): HTMLElement | null {
    const expected = normalizedServiceType(config.serviceTypeId || config.serviceType)
    if (!expected) return null
    return deploymentItems(panel).find((item) =>
      normalizedServiceType(deploymentServiceText(item)) === expected) ?? null
  }
  async function chooseDeployment(): Promise<void> {
    if (!config.serviceType && !config.serviceTypeId) {
      throw new Error('Cấu hình đã sao chép chưa có Loại dịch vụ. Hãy sao chép lại tại trang Dịch vụ.')
    }
    const control = deploymentControl()
    if (!control) throw new Error('Không tìm thấy ô Cấu hình triển khai.')
    control.button.click()
    let desired = firstMatchingDeployment(control.panel)
    if (!desired) {
      desired = await new Promise<HTMLElement>((resolve, reject) => {
        let settleTimer = 0
        const cleanup = () => {
          clearTimeout(timeout)
          clearTimeout(settleTimer)
          observer.disconnect()
        }
        const inspect = () => {
          const current = deploymentControl()?.panel
          const match = current && firstMatchingDeployment(current)
          if (match) {
            cleanup()
            resolve(match)
            return
          }
          const items = current ? deploymentItems(current) : []
          if (items.length) {
            cleanup()
            const available = items.map((item) => deploymentServiceText(item).trim())
              .filter(Boolean).slice(0, 8).join(', ')
            reject(new Error(`Không tìm thấy Cấu hình triển khai cho loại dịch vụ "${config.serviceType || config.serviceTypeId}"${available ? ` (đang có: ${available})` : ''}.`))
          }
        }
        const observer = new MutationObserver(() => {
          clearTimeout(settleTimer)
          settleTimer = window.setTimeout(inspect, 100)
        })
        const timeout = window.setTimeout(() => {
          cleanup()
          reject(new Error(`Hết thời gian chờ Cấu hình triển khai cho loại dịch vụ "${config.serviceType || config.serviceTypeId}".`))
        }, 15000)
        observer.observe(document.body, { childList: true, subtree: true })
      })
    }
    await waitForUpdate('templateMappingAC', () => desired!.click())
  }

  async function selectOption(
    select: HTMLSelectElement,
    option: HTMLOptionElement,
    label: string,
    requireUpdate = true,
  ): Promise<void> {
    if (select.value === option.value) return
    const widget = widgetFor(select)
    if (!widget?.selectValue || !widget.triggerChange) throw new Error(`Ô ${label} chưa sẵn sàng.`)
    const source = select.id.endsWith('_input') ? select.id.slice(0, -'_input'.length) : select.id
    await waitForUpdate(source, () => {
      widget.selectValue!(option.value)
      widget.triggerChange!()
    }, requireUpdate)
  }

  async function setNumber(label: string, value: number): Promise<void> {
    // PrimeFaces may replace the InputNumber once more immediately after a Template update,
    // or return the old server value on the first resource AJAX request. Always reacquire the
    // current control and retry once instead of continuing with a detached widget.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const input = numberInput(label)
      if (!input) throw new Error(`Không tìm thấy ô ${label} sau khi Portal cập nhật.`)
      const widget = widgetFor(input)
      if ((!widget?.setValue && !widget?.autonumeric?.set) || !widget?.copyValueToHiddenInput || !widget?.getValue) {
        throw new Error(`Ô ${label} chưa sẵn sàng.`)
      }
      if (Number(widget.getValue()) === value) return
      await waitForUpdate(input.id.slice(0, -'_input'.length), () => {
        if (widget.setValue) widget.setValue(value)
        else widget.autonumeric!.set(String(value))
        // InputNumber keeps a formatted visible input and a submitted hidden input. Trigger its
        // normal typing hooks, then explicitly synchronize the hidden value before p:ajax change.
        jq!(input).trigger('input')
        jq!(input).trigger('keyup')
        widget.copyValueToHiddenInput!()
        const hidden = document.getElementById(input.id.replace(/_input$/, '_hinput')) as HTMLInputElement | null
        if (hidden && Number(hidden.value) !== value) hidden.value = String(value)
        if (Number(widget.getValue!()) !== value) {
          throw new Error(`Ô ${label} không nhận giá trị ${value}.`)
        }
        jq!(input).trigger('change')
      }, !(advancedCreate && label === 'Disk'))
      await Promise.resolve()
      const current = numberInput(label)
      const currentWidget = current && widgetFor(current)
      if (currentWidget?.getValue && Number(currentWidget.getValue()) === value) return
    }
    throw new Error(`Portal chưa giữ giá trị ${label} vừa nhập sau 2 lần thử.`)
  }

  try {
    // Clone mode is applied last. Portal rebuilds the deployment panel, which owns
    // "Hình thức clone", whenever Template, deployment or resources change, so selecting
    // Full earlier is silently reset back to Linked. The Name is preserved through every
    // rerender and is re-applied after each AJAX update.
    fillNameBefore('template')
    // Apply Template first: changing OS rerenders the form, so resources must be filled afterwards.
    // It is opt-in because many users keep the current OS and only need the resources.
    if (config.os || config.osId) {
      const template = choiceField('Template')
      if (!template) {
        mismatches.push('Không xác định được Template hiện tại để đối chiếu.')
      } else if (!options.template) {
        if (!osMatchesCurrent()) {
          const current = currentChoice('Template')
          const actual = current?.name || current?.id || 'Không có'
          mismatches.push(`Template chỉ kiểm tra: cần "${config.os || config.osId}", hiện tại "${actual}".`)
        }
      } else if (!osMatchesCurrent()) {
        const desired = osOption(template.select)
        if (!desired) {
          const current = currentChoice('Template')
          const actual = current?.name || current?.id || 'Không có'
          mismatches.push(`Template không khớp: cần "${config.os || config.osId}", hiện tại "${actual}".`)
        } else {
          const widget = widgetFor(template.select)
          if (!widget?.selectValue || !widget.triggerChange) throw new Error('Ô chọn Template chưa sẵn sàng.')
          const source = template.select.id.endsWith('_input')
            ? template.select.id.slice(0, -'_input'.length) : template.select.id
          await waitForUpdate(source, () => {
            widget.selectValue!(desired.value)
            widget.triggerChange!()
          })
          if (!osMatchesCurrent()) throw new Error('Portal chưa giữ Template vừa chọn.')
          applied.push('Template')
        }
      }
    }
    // On the advanced page, deployment configuration must be selected before resources.
    // Pick the first row whose service type matches the copied service.
    fillNameBefore('deployment')
    if (advancedCreate && options.deployment) {
      await chooseDeployment()
      applied.push('Cấu hình triển khai')
    }
    // Template and deployment changes can replace the entire resource form.
    // Validate only after Portal has finished applying both choices.
    fillNameBefore('resources')
    if (options.resources) {
      const missing = ['CPU', 'RAM', 'Internet'].filter((label) => !numberInput(label))
      if (missing.length) throw new Error(`Không tìm thấy ô ${missing.join(', ')} trong phần Tài nguyên.`)
    }
    if (options.disk) {
      const disk = container('Disk')
      if (!disk) throw new Error('Không tìm thấy phần cấu hình Disk.')
      const diskInputs = [...disk.querySelectorAll<HTMLInputElement>('input:not([type="hidden"])')]
        .filter((input) => input.id.endsWith('_input') && (input.closest('.ui-inputnumber') || input.inputMode === 'numeric'))
      if (diskInputs.length !== 1) throw new Error('Không xác định duy nhất ô dung lượng Disk.')
      if (!advancedCreate) {
        const initialDiskSelect = diskSelect()
        if (!initialDiskSelect) throw new Error('Không tìm thấy ô chọn loại Disk.')
        const initialDiskOption = diskOption(initialDiskSelect)
        if (!initialDiskOption) {
          const available = [...initialDiskSelect.options]
            .map((option) => option.textContent?.trim() || option.value).filter(Boolean).join(', ')
          throw new Error(`Loại Disk ${config.diskType} không tương thích với trang Tạo computing${available ? ` (đang có: ${available})` : ''}.`)
        }
      }
    }

    if (options.resources) {
      await setNumber('CPU', config.cpu)
      applied.push('CPU')
      await setNumber('RAM', config.ramGB)
      applied.push('RAM')
      await setNumber('Internet', config.internetMbps)
      applied.push('Internet')
    }

    fillNameBefore('disk')
    if (advancedCreate) {
      if (options.deployment) {
        const reservation = reservationSelect()
        if (!reservation) throw new Error('Không tìm thấy ô Cấu hình reservation.')
        const desiredReservation = groupedServiceOption(reservation)
        if (!desiredReservation) {
          throw new Error(`Không tìm thấy Cấu hình reservation cho loại dịch vụ "${config.serviceType || config.serviceTypeId}".`)
        }
        try {
          await selectOption(reservation, desiredReservation, 'Cấu hình reservation')
        } catch (cause) {
          // Row-scoped reservation selects can report a PrimeFaces AJAX error even though the
          // browser already holds the new option. Continue only when the value really changed.
          if (reservationSelect()?.value !== desiredReservation.value) throw cause
        }
        if (reservationSelect()?.value !== desiredReservation.value) {
          throw new Error('Portal chưa giữ Cấu hình reservation vừa chọn.')
        }
        applied.push('Cấu hình reservation')

        const pool = diskPoolSelect()
        const desiredPool = pool && [...pool.options].find((option) =>
          !!option.value.trim() && !/\bchọn\b/i.test(option.textContent ?? ''))
        if (!pool || !desiredPool) throw new Error('Không tìm thấy lựa chọn Disk pool.')
        await selectOption(pool, desiredPool, 'Disk pool')
        if (diskPoolSelect()?.value !== desiredPool.value) throw new Error('Portal chưa giữ Disk pool vừa chọn.')
        applied.push('Disk Pool')
      }

      if (options.disk) {
        await setNumber('Disk', config.diskGB)
        applied.push('Disk')

        const storageReservation = diskSelect()
        if (!storageReservation) throw new Error('Không tìm thấy ô Cấu hình storage reservation.')
        const desiredStorage = diskOption(storageReservation)
        if (!desiredStorage) {
          const available = [...storageReservation.querySelectorAll('optgroup')]
            .map((group) => group.label.trim()).filter(Boolean).join(', ')
          throw new Error(`Loại Disk ${config.diskType} không tương thích với trang Tạo computing nâng cao${available ? ` (đang có: ${available})` : ''}.`)
        }
        await selectOption(storageReservation, desiredStorage, 'Cấu hình storage reservation', false)
        if (diskSelect()?.value !== desiredStorage.value) {
          throw new Error('Portal chưa giữ Cấu hình storage reservation vừa chọn.')
        }
        applied.push('Disk Reservation')
      }

      // Full clone is the final change. Anything selected before Template, deployment,
      // reservation or disk is reverted to Linked when Portal rerenders the deployment panel.
      fillNameBefore('cloneFull')
      if (options.cloneFull && cloneLabel()) {
        await chooseFullClone()
        applied.push('Hình thức clone: Full')
      }
      fillNameBefore('end')
      return result()
    }

    if (options.disk) {
      const currentSelect = diskSelect()
      if (!currentSelect) throw new Error('Không còn ô chọn loại Disk.')
      const desiredOption = diskOption(currentSelect)
      if (!desiredOption) throw new Error(`Loại Disk ${config.diskType} không còn trong danh sách.`)
      const desiredDiskType = desiredOption.value
      if (currentSelect.value !== desiredDiskType) {
        const widget = widgetFor(currentSelect)
        if (!widget?.selectValue || !widget.triggerChange) throw new Error('Ô chọn loại Disk chưa sẵn sàng.')
        await waitForUpdate(currentSelect.id.slice(0, -'_input'.length), () => {
          widget.selectValue!(desiredDiskType)
          widget.triggerChange!()
        })
      }
      if (diskSelect()?.value !== desiredDiskType) {
        throw new Error('Portal chưa giữ loại Disk vừa chọn.')
      }
      try {
        await setNumber('Disk', config.diskGB)
      } catch (cause) {
        // Row-scoped disk inputs (for example j_idt131:0:j_idt144) can report an AJAX
        // error while the field already holds the requested size. Continue only when the
        // value really matches so the clone step can still run last.
        const current = numberInput('Disk')
        const currentWidget = current ? widgetFor(current) : undefined
        const currentValue = currentWidget?.getValue
          ? Number(currentWidget.getValue())
          : current ? Number(current.value) : NaN
        if (currentValue !== config.diskGB) throw cause
      }
      applied.push('Disk')
    }

    // Full clone is always the final change, also on the standard create page.
    // Portal rerenders the deployment panel after every resource update and resets
    // the clone mode back to LINKED if it was chosen earlier.
    fillNameBefore('cloneFull')
    if (options.cloneFull && cloneLabel()) {
      await chooseFullClone()
      applied.push('Hình thức clone: Full')
    }
    fillNameBefore('end')
    return result()
  } catch (cause) {
    return error(cause instanceof Error ? cause.message : 'Không thể điền cấu hình vào Portal.')
  }
}

export async function pasteServiceConfig(tabId: number, url: string): Promise<PasteResult> {
  if (!isPortalCreateUrl(url)) throw new Error('Hãy mở trang Tạo computing trên Portal.')
  const saved = (await chrome.storage.session.get(portalVmConfigKey))[portalVmConfigKey]
  if (!isPortalVmConfig(saved)) throw new Error('Chưa có cấu hình hợp lệ. Hãy sao chép thông số ở trang Dịch vụ trước.')
  const settings = await getSettings()
  const options = normalizePortalAutofillOptions(settings.portalAutofill)
  let injection: chrome.scripting.InjectionResult<PasteResult> | undefined
  try {
    [injection] = await chrome.scripting.executeScript({
      target: { tabId }, world: 'MAIN', func: pasteServiceConfigIntoDOM, args: [saved, options],
    })
  } catch (cause) {
    throw portalAccessError(cause)
  }
  if (!injection?.result) throw new Error('Trang Tạo computing đã thay đổi hoặc không phản hồi.')
  return injection.result
}
