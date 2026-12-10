import type { PortalVmConfig } from './portalVmConfig'

export type VmDiskInfo = {
  name: string
  sizeGB: number
  pool?: string
}

export type VmActualResources = {
  cpuCores?: number
  ramMB?: number
  internetMbps?: number
  nicCount?: number
  disks: VmDiskInfo[]
  os?: string
  template?: string
  vmName?: string
  serviceCode?: string
  serviceCodes: string[]
  backup?: boolean
}

export type ResourceComparisonState = 'match' | 'mismatch' | 'unknown'

export type ResourceComparisonRow = {
  key: 'cpu' | 'ram' | 'internet' | 'disk' | 'os'
  label: string
  expected: string
  actual: string
  state: ResourceComparisonState
  note?: string
}

export type VmResourceComparison = {
  serviceCode: string
  actualServiceCode?: string
  serviceCodeFound: boolean | null
  rows: ResourceComparisonRow[]
  matchCount: number
  mismatchCount: number
  unknownCount: number
}

// Executed in the computing detail tab. Must stay self-contained because Chrome
// serializes this function and cannot see module imports inside it.
export function extractVmResourcesFromDOM(): VmActualResources | null {
  if (!location.pathname.endsWith('/computing_detail.xhtml')) return null
  const normalize = (value: string | null | undefined) =>
    (value ?? '').replace(/\s+/g, ' ').trim()
  const divs = [...document.querySelectorAll<HTMLElement>('div')]

  function valueAfterLabel(label: string): string {
    const target = `${label.toLowerCase()}:`
    for (const div of divs) {
      const text = normalize(div.textContent)
      if (!text.toLowerCase().startsWith(target)) continue
      const bold = [...div.querySelectorAll<HTMLElement>('.FontBold')]
        .map((node) => normalize(node.textContent))
        .find(Boolean)
      if (bold) return bold
      const own = [...div.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => normalize(node.textContent))
        .join(' ')
      if (own.toLowerCase().startsWith(target)) {
        const rest = normalize(text.slice(text.indexOf(':') + 1))
        if (rest) return rest.split(/\s{2,}/)[0] ?? rest
      }
    }
    return ''
  }

  let cpuCores: number | undefined
  let ramMB: number | undefined
  let internetMbps: number | undefined
  let nicCount = 0
  let os = ''
  let template = ''
  let vmName = ''
  let backup: boolean | undefined

  for (const div of divs) {
    const text = normalize(div.textContent)
    if (cpuCores === undefined && /^CPU:/i.test(text)) {
      const match = text.match(/(\d+(?:[.,]\d+)?)\s*core/i)
      if (match) cpuCores = Number(match[1].replace(',', '.'))
    }
    if (ramMB === undefined && /^RAM:/i.test(text)) {
      const match = text.match(/(\d+(?:[.,]\d+)?)\s*(GB|MB)/i)
      if (match) {
        const amount = Number(match[1].replace(',', '.'))
        ramMB = Math.round(match[2].toUpperCase() === 'GB' ? amount * 1024 : amount)
      }
    }
    if (/^OS:/i.test(text)) {
      os = valueAfterLabel('OS')
    }
    if (/^Template:/i.test(text)) {
      template = div.querySelector<HTMLAnchorElement>('a')?.textContent?.trim() || valueAfterLabel('Template')
    }
    if (/^Tên VM:/i.test(text) && !vmName) {
      vmName = valueAfterLabel('Tên VM')
    }
    if (backup === undefined && /\b(Có backup|Không backup|Co backup|Khong backup)\b/i.test(text)) {
      backup = /^Có backup$/i.test(normalize(text)) || /Có backup/i.test(text)
    }
  }

  // NIC bandwidth: use the largest NIC value, which is the service-level limit.
  for (const table of document.querySelectorAll<HTMLTableElement>('table')) {
    const headers = [...table.querySelectorAll('th')]
    const bandwidthIndex = headers.findIndex((header) =>
      normalize(header.textContent).toLowerCase() === 'bandwidth')
    if (bandwidthIndex < 0) continue
    for (const row of table.querySelectorAll<HTMLTableRowElement>('tbody tr')) {
      const cells = row.querySelectorAll<HTMLTableCellElement>('td')
      if (!cells[bandwidthIndex]) continue
      nicCount += 1
      const match = normalize(cells[bandwidthIndex].textContent).match(/Size\s*:\s*(\d+(?:[.,]\d+)?)\s*Mb\/s/i)
      if (match) {
        const value = Number(match[1].replace(',', '.'))
        internetMbps = Math.max(internetMbps ?? 0, value)
      }
    }
  }

  const disks: VmDiskInfo[] = []
  for (const label of document.querySelectorAll<HTMLElement>('span.FontBold')) {
    const name = normalize(label.textContent)
    if (!/^DISK\d+\s*:/i.test(name)) continue
    const container = label.parentElement
    const text = normalize(container?.textContent)
    const size = text.match(/DISK\d+\s*:\s*(\d+(?:[.,]\d+)?)\s*(GB|TB)/i)
    if (!size) continue
    const amount = Number(size[1].replace(',', '.'))
    const sizeGB = size[2].toUpperCase() === 'TB' ? Math.round(amount * 1024) : amount
    const pool = normalize(container?.querySelector<HTMLAnchorElement>('a.TextUnderline')?.textContent)
    disks.push({ name: name.replace(/\s*:$/, ''), sizeGB, ...(pool ? { pool } : {}) })
  }

  // The linked service is shown in the "Dịch vụ" panel below the VM details.
  // Prefer its id over any code that happens to appear in the VM name.
  let serviceCode = ''
  const serviceHeading = [...document.querySelectorAll<HTMLElement>('#frmMain .mb-1')]
    .find((node) => normalize(node.textContent).startsWith('Dịch vụ'))
  const serviceScope = serviceHeading?.parentElement ?? document.getElementById('frmMain')
  for (const link of serviceScope?.querySelectorAll<HTMLAnchorElement>('a[href*="cloud-service-detail.xhtml"]') ?? []) {
    try {
      const id = new URL(link.href, location.href).searchParams.get('id')?.trim()
      if (id) { serviceCode = id; break }
    } catch {}
  }
  if (!serviceCode) {
    const text = normalize(serviceScope?.querySelector<HTMLAnchorElement>('a.Blue, a.TextUnderline')?.textContent)
      .replace(/^#/, '')
    if (/\d{2}\.\d{3,}\.\d{3,}/.test(text)) serviceCode = text
  }
  const pageText = normalize(document.getElementById('frmMain')?.textContent)
  const serviceCodes = [...new Set(
    [...pageText.matchAll(/\b\d{2}\.\d{3,}\.\d{3,}(?:[-_][0-9a-z._-]+)?/gi)].map((match) => match[0]),
  )]

  return {
    ...(cpuCores !== undefined ? { cpuCores } : {}),
    ...(ramMB !== undefined ? { ramMB } : {}),
    ...(internetMbps !== undefined ? { internetMbps } : {}),
    ...(nicCount ? { nicCount } : {}),
    disks,
    ...(os ? { os } : {}),
    ...(template ? { template } : {}),
    ...(vmName ? { vmName } : {}),
    ...(serviceCode ? { serviceCode } : {}),
    serviceCodes,
    ...(backup !== undefined ? { backup } : {}),
  }
}

function normalizeOs(value: string): { family: string; version: string; bits: string } {
  const folded = value
    .toLocaleLowerCase('vi-VN')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
  const families = [
    'windows', 'ubuntu', 'centos', 'debian', 'rocky', 'almalinux', 'fedora', 'redhat',
    'oracle', 'freebsd', 'pfsense', 'opensuse', 'suse', 'archlinux', 'kali', 'mikrotik', 'vyos',
  ]
  const family = families.find((name) => folded.includes(name)) ?? ''
  const versionMatch = folded.match(/\b(20\d{2}|\d{1,2}(?:\.\d{1,2}){0,2})\b/)
  const bits = /\b(64|32)\s*-?\s*bits?\b|\bx64\b/.test(folded) ? '64' : /\b32\b/.test(folded) ? '32' : ''
  return { family, version: versionMatch?.[1] ?? '', bits }
}

function compareOs(expected: string, actual: string): ResourceComparisonState {
  if (!expected || !actual) return 'unknown'
  const left = normalizeOs(expected)
  const right = normalizeOs(actual)
  if (!left.family || !right.family) {
    return expected.trim().toLocaleLowerCase('vi-VN') === actual.trim().toLocaleLowerCase('vi-VN')
      ? 'match'
      : 'unknown'
  }
  if (left.family !== right.family) return 'mismatch'
  if (left.version && right.version && left.version !== right.version) return 'mismatch'
  if (left.bits && right.bits && left.bits !== right.bits) return 'mismatch'
  return 'match'
}

function formatGB(mb: number | undefined): string {
  if (mb === undefined) return 'Không đọc được'
  const gb = mb / 1024
  return Number.isInteger(gb) ? `${gb} GB` : `${(gb).toFixed(1)} GB`
}

export function compareServiceAndVm(
  service: PortalVmConfig,
  actual: VmActualResources,
): VmResourceComparison {
  const rows: ResourceComparisonRow[] = []
  const push = (
    key: ResourceComparisonRow['key'],
    label: string,
    expected: string,
    actualText: string,
    state: ResourceComparisonState,
    note?: string,
  ) => rows.push({ key, label, expected, actual: actualText, state, ...(note ? { note } : {}) })

  const cpuMatch = actual.cpuCores !== undefined && actual.cpuCores === service.cpu
  push('cpu', 'CPU', `${service.cpu} Core`, actual.cpuCores !== undefined ? `${actual.cpuCores} Core` : 'Không đọc được',
    actual.cpuCores === undefined ? 'unknown' : cpuMatch ? 'match' : 'mismatch')

  const actualRamGB = actual.ramMB === undefined ? undefined : actual.ramMB / 1024
  push('ram', 'RAM', `${service.ramGB} GB`, formatGB(actual.ramMB),
    actualRamGB === undefined ? 'unknown' : Math.abs(actualRamGB - service.ramGB) < 0.01 ? 'match' : 'mismatch')

  push('internet', 'Internet', `${service.internetMbps} Mb/s`,
    actual.internetMbps !== undefined
      ? `${actual.internetMbps} Mb/s${actual.nicCount && actual.nicCount > 1 ? ` · ${actual.nicCount} NIC` : ''}`
      : 'Không đọc được',
    actual.internetMbps === undefined ? 'unknown' : actual.internetMbps === service.internetMbps ? 'match' : 'mismatch')

  const totalDisk = actual.disks.reduce((total, disk) => total + disk.sizeGB, 0)
  const diskPools = [...new Set(actual.disks.map((disk) => disk.pool).filter(Boolean))]
  push('disk', 'Storage', `${service.diskGB} GB`,
    actual.disks.length
      ? `${totalDisk} GB · ${actual.disks.map((disk) => `${disk.name} ${disk.sizeGB} GB`).join(', ')}`
      : 'Không đọc được',
    !actual.disks.length ? 'unknown' : Math.abs(totalDisk - service.diskGB) < 0.01 ? 'match' : 'mismatch',
    diskPools.length ? `Pool: ${diskPools.join(', ')} · Gói: ${service.diskType}` : undefined)

  const expectedOs = service.os || service.osId
  const actualOs = actual.os || actual.template || ''
  // The OS line can be generic ("Windows Server 2016 or later") while the
  // Template line names the exact image. Accept a match on either one.
  const osStates = [actual.os, actual.template]
    .filter((value): value is string => Boolean(value))
    .map((value) => compareOs(expectedOs, value))
  const osState: ResourceComparisonState = osStates.includes('match')
    ? 'match'
    : osStates.includes('mismatch') ? 'mismatch' : 'unknown'
  push('os', 'Hệ điều hành', expectedOs || 'Không có', actualOs || 'Không đọc được', osState,
    actual.os && actual.template && actual.os !== actual.template ? `Template: ${actual.template}` : undefined)

  const cleanCode = (value: string) => value.trim().replace(/^#/, '').toLocaleLowerCase('en-US')
  const sameServiceCode = (expected: string, actualValue: string) => {
    const left = cleanCode(expected)
    const right = cleanCode(actualValue)
    if (!left || !right) return false
    if (left === right) return true
    const base = (value: string) => value.split(/[-_]/)[0]
    if (base(left) === base(right) && base(left).length >= 8) return true
    return (left.startsWith(right) || right.startsWith(left)) && Math.min(left.length, right.length) >= 8
  }
  const actualServiceCode = actual.serviceCode
  const serviceCodeFound = actualServiceCode
    ? sameServiceCode(service.serviceCode, actualServiceCode)
    : actual.serviceCodes.length
      ? actual.serviceCodes.some((code) => sameServiceCode(service.serviceCode, code))
      : null
  return {
    serviceCode: service.serviceCode,
    ...(actualServiceCode ? { actualServiceCode } : {}),
    serviceCodeFound,
    rows,
    matchCount: rows.filter((row) => row.state === 'match').length,
    mismatchCount: rows.filter((row) => row.state === 'mismatch').length,
    unknownCount: rows.filter((row) => row.state === 'unknown').length,
  }
}
