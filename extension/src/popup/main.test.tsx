// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { act } from 'react'
import { draftKey, jobKey } from '../services/work'
import { whoisApiEndpoint } from '../services/network/whois'
import { portalVmConfigKey } from '../services/portalVmConfig'
import { tagElementsStorageKey } from '../services/tagElements'

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules(); document.body.innerHTML = '' })

async function showTools() {
  await vi.waitFor(() => expect([...document.querySelectorAll<HTMLButtonElement>('.popup-tabs button')]
    .find((button) => button.textContent?.includes('Công cụ'))).toBeDefined())
  const toolsTab = [...document.querySelectorAll<HTMLButtonElement>('.popup-tabs button')]
    .find((button) => button.textContent?.includes('Công cụ'))!
  toolsTab.click()
  await vi.waitFor(() => expect(document.querySelector('.main-content')).not.toBeNull())
}

it('toggles all injected Portal tools from the popup header', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  const sendMessage = vi.fn(async (message: { type: string; enabled?: boolean }) => {
    if (message.type === 'toolkit:get-job') return {}
    if (message.type === 'toolkit:set-portal-tools-enabled') return { enabled: message.enabled }
    return {}
  })
  vi.stubGlobal('chrome', {
    runtime: { sendMessage },
    tabs: { query: vi.fn(async () => []) },
    storage: {
      session: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}), remove: vi.fn(async () => {}) },
      local: { get: vi.fn(async () => ({
        history: [],
        settings: { timeoutMs: 3000, saveHistory: true, theme: 'dark', portalToolsEnabled: true },
      })) },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  const toggle = await vi.waitFor(() => {
    const button = document.querySelector<HTMLButtonElement>('.portal-tools-toggle')
    expect(button).not.toBeNull()
    return button!
  })
  expect(toggle.textContent).toContain('Portal')
  expect(toggle.textContent).toContain('Enable')
  expect(toggle.getAttribute('role')).toBe('switch')
  expect(toggle.getAttribute('aria-checked')).toBe('true')
  expect(toggle.querySelector('.portal-tools-toggle-track')).not.toBeNull()

  toggle.click()

  await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith({
    type: 'toolkit:set-portal-tools-enabled',
    enabled: false,
  }))
  await vi.waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('false'))
  expect(toggle.classList.contains('is-disabled')).toBe(true)
  expect(toggle.textContent).toContain('Disable')
})

it('toggles and persists the popup theme from the header switch', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  let settings = { timeoutMs: 3000, saveHistory: true, theme: 'dark', portalToolsEnabled: true }
  const set = vi.fn(async ({ settings: next }: { settings: typeof settings }) => { settings = next })
  vi.stubGlobal('chrome', {
    runtime: { sendMessage: vi.fn(async () => ({})) },
    tabs: { query: vi.fn(async () => []) },
    storage: {
      session: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}), remove: vi.fn(async () => {}) },
      local: { get: vi.fn(async () => ({ history: [], settings })), set },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  const toggle = await vi.waitFor(() => {
    const button = document.querySelector<HTMLButtonElement>('.popup-theme-toggle')
    expect(button).not.toBeNull()
    expect(button?.getAttribute('aria-checked')).toBe('true')
    return button!
  })
  toggle.click()
  await vi.waitFor(() => expect(set).toHaveBeenCalledWith({ settings: expect.objectContaining({ theme: 'light' }) }))
  await vi.waitFor(() => expect(document.documentElement.dataset.theme).toBe('light'))
  expect(toggle.getAttribute('aria-checked')).toBe('false')
  toggle.click()
  await vi.waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'))
  expect(settings.theme).toBe('dark')
})

it('calculates and copies IPv4 subnet details from the Tools tab', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  const writeText = vi.fn(async () => {})
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  vi.stubGlobal('chrome', {
    runtime: { sendMessage: vi.fn(async () => ({})) },
    tabs: { query: vi.fn(async () => []) },
    storage: {
      session: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}), remove: vi.fn(async () => {}) },
      local: { get: vi.fn(async () => ({ history: [], settings: { timeoutMs: 3000, saveHistory: true } })) },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  await showTools()
  const recordTab = [...document.querySelectorAll<HTMLButtonElement>('.check-host-mode-tabs button')]
    .find(button => button.textContent?.includes('Record'))!
  recordTab.click()
  await vi.waitFor(() => expect(recordTab.getAttribute('aria-selected')).toBe('true'))
  const tab = await vi.waitFor(() => {
    const button = [...document.querySelectorAll<HTMLButtonElement>('.check-host-mode-tabs button')]
      .find(item => item.textContent?.includes('IP Subnet'))
    expect(button).toBeDefined()
    return button!
  })
  tab.click()
  await vi.waitFor(() => {
    const selectedTabs = [...document.querySelectorAll<HTMLButtonElement>('.check-host-mode-tabs button[aria-selected="true"]')]
    expect(selectedTabs).toHaveLength(1)
    expect(selectedTabs[0].textContent).toContain('IP Subnet')
  })
  const input = await vi.waitFor(() => {
    const field = document.querySelector<HTMLInputElement>('#ip-subnet-input')
    expect(field).not.toBeNull()
    return field!
  })
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  await act(async () => {
    setter.call(input, '192.168.1.10')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  const prefixes = document.querySelector<HTMLInputElement>('#ip-subnet-prefixes')!
  await act(async () => {
    setter.call(prefixes, '24 25 26')
    prefixes.dispatchEvent(new Event('input', { bubbles: true }))
  })
  document.querySelector<HTMLButtonElement>('.ip-subnet-calculate-action button')!.click()
  await vi.waitFor(() => expect(document.querySelectorAll('.ip-subnet-result-card')).toHaveLength(3))
  expect(document.querySelectorAll('.ip-subnet-result-line')).toHaveLength(6)
  expect(document.querySelector('.ip-subnet-result')?.textContent).toContain('192.168.1.0')
  expect(document.querySelector('.ip-subnet-result')?.textContent).toContain('192.168.1.255')
  expect(document.querySelector('.ip-subnet-result')?.textContent).toContain('192.168.1.127')
  expect(document.querySelector('.ip-subnet-result')?.textContent).toContain('192.168.1.63')
  document.querySelector<HTMLButtonElement>('.ip-subnet-result-heading button')!.click()
  await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining('/26')))
})

it('turns the active Check-Host button into a cancel action while the job is running', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  Element.prototype.scrollIntoView = vi.fn()
  const sendMessage = vi.fn(async (message: { type: string }) => {
    if (message.type === 'toolkit:get-job') return {}
    if (message.type === 'toolkit:start-job') {
      return { job: { id: 'cancel-job-1', tool: 'check_host', protocol: 5, status: 'running', progress: [] } }
    }
    if (message.type === 'toolkit:cancel-job') return { cancelled: true }
    return {}
  })
  vi.stubGlobal('chrome', {
    runtime: { sendMessage },
    tabs: { query: vi.fn(async () => []) },
    storage: {
      session: {
        get: vi.fn(async () => ({ [draftKey]: { input: 'example.com', httpCount: 4, checkHostMode: 'ping', tool: 'check_host' } })),
        set: vi.fn(async () => {}),
        remove: vi.fn(async () => {}),
      },
      local: { get: vi.fn(async () => ({ history: [], settings: { timeoutMs: 3000, saveHistory: true } })) },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  await showTools()
  const checkButton = document.querySelector<HTMLButtonElement>('.check-host-workspace .inline-check')!
  checkButton.click()
  await vi.waitFor(() => expect(checkButton.textContent).toContain('Hủy'))
  expect(checkButton.getAttribute('aria-label')).toBe('Hủy kiểm tra đang chạy')
  checkButton.click()
  await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith({
    type: 'toolkit:cancel-job',
    jobId: 'cancel-job-1',
  }))
  expect(checkButton.textContent).toContain('Đang hủy')
})

it('keeps legacy HTTP jobs hidden when the popup is reopened', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  const scrollIntoView = vi.fn()
  Element.prototype.scrollIntoView = scrollIntoView
  Element.prototype.scrollTo = vi.fn()
  const running = { id: 'job-1', tool: 'http_ping', status: 'running', progress: [{ text: '[1] HTTP 200 · 20 ms' }] }
  const draft = {
    input: 'https://example.com/', httpCount: 2, httpMethod: 'HEAD', tool: 'http_ping',
  }
  let onChanged: ((changes: Record<string, unknown>, area: string) => void) | undefined
  vi.stubGlobal('chrome', {
    runtime: { sendMessage: vi.fn(async () => ({ job: running })) },
    tabs: { query: vi.fn(async () => []) },
    storage: {
      session: {
        get: vi.fn(async () => ({ [draftKey]: draft })),
        set: vi.fn(async () => {}),
        remove: vi.fn(async () => {}),
      },
      local: { get: vi.fn(async () => ({ history: [] })) },
      onChanged: {
        addListener: (listener: typeof onChanged) => { onChanged = listener },
        removeListener: vi.fn(),
      },
    },
  })
  await import('./main')
  await showTools()
  await vi.waitFor(() => expect((document.querySelector('#target') as HTMLInputElement)?.value).toBe('https://example.com/'))
  expect(document.querySelector('.check-host-workspace')).not.toBeNull()
  expect(document.querySelector('.domain-tool-section')).toBeNull()
  expect(document.querySelector('.vm-tool-section')).toBeNull()
  expect(document.querySelector('.network-info-section')).toBeNull()
  expect(document.body.textContent).not.toContain('[1] HTTP 200')
  expect(document.body.textContent).not.toContain('Đang kiểm tra HTTP Ping')
  expect(scrollIntoView).not.toHaveBeenCalled()

  const record = {
    id: 'record-1', at: new Date().toISOString(), tool: 'HTTP Ping', target: 'https://example.com/',
    source: 'Trình duyệt · Fetch HTTP', status: 'ok', result: { raw: '[1] HTTP 200 · 20 ms' },
  }
  onChanged?.({ [jobKey]: { newValue: { ...running, status: 'done', record } } }, 'session')
  expect(document.querySelector('.result')).toBeNull()
  expect(scrollIntoView).not.toHaveBeenCalled()
})

it('does not show an old Ping result while the IP Info tab is restored', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  Element.prototype.scrollIntoView = vi.fn()
  const draft = {
    input: '8.8.8.8', httpCount: 4, checkHostMode: 'ip_info',
    checkHostNodes: 50, checkHostRegion: 'all', tool: 'check_host',
  }
  const pingRecord = {
    id: 'old-ping', at: '2026-11-30T00:00:00Z', tool: 'Check-Host', target: 'Ping (ICMP) · 8.8.8.8',
    source: 'Check-Host.net · API kiểm tra đa điểm', status: 'ok',
    result: { mode: 'ping', modeLabel: 'Ping (ICMP)', nodes: [] },
  }
  vi.stubGlobal('chrome', {
    runtime: { sendMessage: vi.fn(async () => ({})) },
    tabs: { query: vi.fn(async () => []) },
    storage: {
      session: {
        get: vi.fn(async () => ({ [draftKey]: draft, displayedRecord: pingRecord })),
        set: vi.fn(async () => {}),
        remove: vi.fn(async () => {}),
      },
      local: { get: vi.fn(async () => ({ history: [] })) },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  await showTools()

  const ipInfo = [...document.querySelectorAll<HTMLButtonElement>('.check-host-mode-tabs button')]
    .find(button => button.querySelector('strong')?.textContent === 'IP Info')!
  expect(ipInfo.getAttribute('aria-selected')).toBe('true')
  expect(document.body.textContent).not.toContain('Ping (ICMP) · 8.8.8.8')
  expect(document.querySelector('.result')).toBeNull()
})

it('scrolls to the result when the user starts a check, not when the popup reopens', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  const scrollIntoView = vi.fn()
  Element.prototype.scrollIntoView = scrollIntoView
  const draft = {
    input: 'https://example.com/', httpCount: 2, httpMethod: 'HEAD', tool: 'http_ping',
  }
  const sendMessage = vi.fn(async (message: { type: string }) =>
    message.type === 'toolkit:get-job'
      ? {}
      : { job: { id: 'new', tool: 'http_ping', status: 'running', progress: [] } })
  vi.stubGlobal('chrome', {
    runtime: { sendMessage },
    tabs: { query: vi.fn(async () => []) },
    permissions: { contains: vi.fn(async () => true), request: vi.fn(async () => true) },
    storage: {
      session: {
        get: vi.fn(async () => ({ [draftKey]: draft })),
        set: vi.fn(async () => {}),
        remove: vi.fn(async () => {}),
      },
      local: { get: vi.fn(async () => ({ history: [] })) },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  await showTools()
  const check = await vi.waitFor(() => {
    const button = document.querySelector<HTMLButtonElement>('.inline-check')
    expect(button).not.toBeNull()
    return button!
  })
  expect(scrollIntoView).not.toHaveBeenCalled()

  check.click()

  await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'toolkit:start-job' })))
  await vi.waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1))
})

it('hides the legacy browser tools and makes Check-Host the primary tool', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  Element.prototype.scrollIntoView = vi.fn()
  const draft = {
    input: 'example.com', httpCount: 4,
    dohRecordType: 'AAAA', dohResolver: 'google', tool: 'doh_lookup',
  }
  const sendMessage = vi.fn(async (message: { type: string }) =>
    message.type === 'toolkit:get-job' ? {} :
      { job: { id: 'dns-job', tool: 'doh_lookup', status: 'running', progress: [] } })
  vi.stubGlobal('chrome', {
    runtime: { sendMessage },
    tabs: { query: vi.fn(async () => []) },
    storage: {
      session: { get: vi.fn(async () => ({ [draftKey]: draft })), set: vi.fn(async () => {}), remove: vi.fn(async () => {}) },
      local: { get: vi.fn(async () => ({ history: [] })) },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  await showTools()
  const section = document.querySelector('.check-host-workspace')!
  expect(section.getAttribute('aria-label')).toBe('Check-Host')
  expect(document.querySelector('#check-host-heading')).toBeNull()
  expect(section.querySelector('h1')).toBeNull()
  expect(section.textContent).not.toContain('DNS over HTTPS')
  expect(section.textContent).not.toContain('HTTP Ping')
  expect(section.textContent).not.toContain('Thông tin VM')
  expect(section.textContent).not.toContain('IP Public')
  expect(document.querySelector('#doh-record-type')).toBeNull()
  expect(document.querySelector('#doh-resolver')).toBeNull()
  expect([...section.querySelectorAll('[role="tab"] strong')].map(item => item.textContent))
    .toEqual(['Ping', 'HTTP', 'TCP', 'UDP', 'Record', 'IP Info', 'Whois', 'IP Subnet'])
  document.querySelector<HTMLButtonElement>('.inline-check')!.click()
  await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({
    type: 'toolkit:start-job',
    request: expect.objectContaining({
      tool: 'check_host', input: 'example.com', checkHostMode: 'ping',
    }),
  })))
})

it('offers copy only on the Service tab and includes OS and Site Provider for review', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  const config = {
    cpu: 2, ramGB: 4, internetMbps: 200, diskGB: 50, diskType: 'NVME_STORAGE',
    os: 'Windows Server 2022 Standard (64-bit)', osId: '118498',
    siteProvider: 'HCM', siteProviderId: '106066',
    serviceType: 'Smart Cloud Server', serviceTypeId: 'SMART_CLOUD_SERVER',
    ownerName: 'Chu Xuân Hà', serviceCode: '20.2985.9322',
  }
  const set = vi.fn(async () => {})
  const executeScript = vi.fn(async () => [{ result: config }])
  vi.stubGlobal('chrome', {
    runtime: { sendMessage: vi.fn(async () => ({})) },
    tabs: { query: vi.fn(async () => [{ id: 4, url: 'https://portal.longvan.vn/cloud-service-manager/manager/cloud-service-detail.xhtml?id=1' }]) },
    scripting: { executeScript },
    storage: {
      session: { get: vi.fn(async () => ({})), set, remove: vi.fn(async () => {}) },
      local: { get: vi.fn(async () => ({ history: [] })) },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  await showTools()
  await vi.waitFor(() => expect(document.querySelector('.vm-transfer button')).not.toBeNull())
  document.querySelector<HTMLButtonElement>('.vm-transfer button')!.click()
  await vi.waitFor(() => expect(set).toHaveBeenCalledWith({ [portalVmConfigKey]: config }))
  expect(document.querySelector('.vm-transfer')?.textContent).toContain('Đã sao chép cấu hình')
  expect(document.querySelector('.vm-transfer')?.textContent).toContain('Windows Server 2022 Standard')
  expect(document.querySelector('.vm-transfer')?.textContent).toContain('HCM')
  expect(document.querySelector('.vm-transfer')?.textContent).toContain('chuxuanha-20.2985.9322')
  expect(executeScript).toHaveBeenCalledWith(expect.objectContaining({ target: { tabId: 4 } }))
})

it('does not show the popup transfer section on the Create computing tab', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  const config = {
    cpu: 2, ramGB: 4, internetMbps: 200, diskGB: 50, diskType: 'NVME_STORAGE',
    os: 'Windows Server 2022 Standard (64-bit)', osId: '118498',
    siteProvider: 'HCM', siteProviderId: '106066',
    serviceType: 'Smart Cloud Server', serviceTypeId: 'SMART_CLOUD_SERVER',
    ownerName: 'Chu Xuân Hà', serviceCode: '20.2985.9322',
  }
  const executeScript = vi.fn(async () => [{ result: { applied: ['CPU', 'RAM', 'Internet', 'Disk'] } }])
  vi.stubGlobal('chrome', {
    runtime: { sendMessage: vi.fn(async () => ({})) },
    tabs: { query: vi.fn(async () => [{ id: 5, url: 'https://portal.longvan.vn/computing-manager/manager/computing/computing_create.xhtml?id=2' }]) },
    scripting: { executeScript },
    storage: {
      session: { get: vi.fn(async (key: string | string[]) => typeof key === 'string' && key === portalVmConfigKey ? { [portalVmConfigKey]: config } : {}), set: vi.fn(async () => {}), remove: vi.fn(async () => {}) },
      local: { get: vi.fn(async () => ({ history: [] })) },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  await showTools()
  await vi.waitFor(() => expect(document.querySelector('.popup-header')).not.toBeNull())
  expect(document.querySelector('.vm-transfer')).toBeNull()
  expect(executeScript).not.toHaveBeenCalled()
})

it('does not expose a failed legacy VM lookup in the Check-Host interface', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  Element.prototype.scrollIntoView = vi.fn()
  const draft = {
    input: '', httpCount: 4, tool: 'vm_info',
  }
  const failed = { id: 'old', tool: 'vm_info', status: 'error', progress: [{ text: 'Đang đọc thông tin từ tab Portal...' }], error: 'Hãy mở tab chi tiết computing trên portal.longvan.vn' }
  const sendMessage = vi.fn(async (message: { type: string }) =>
    message.type === 'toolkit:get-job' ? { job: failed } :
      { job: { id: 'retry', tool: 'vm_info', status: 'running', progress: [] } })
  const query = vi.fn()
    .mockResolvedValueOnce([{ id: 3, url: 'https://example.com' }])
    .mockResolvedValue([{ id: 77, url: 'https://portal.longvan.vn/computing-manager/manager/computing/computing_detail.xhtml?id=1' }])
  vi.stubGlobal('chrome', {
    runtime: { sendMessage },
    tabs: { query },
    storage: {
      session: {
        get: vi.fn(async (key: string | string[]) => Array.isArray(key) ? { [draftKey]: draft } : {}),
        set: vi.fn(async () => {}),
        remove: vi.fn(async () => {}),
      },
      local: { get: vi.fn(async () => ({ history: [] })) },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  await showTools()
  expect(document.querySelector('.vm-tool-section')).toBeNull()
  expect(document.querySelector('.retry-vm')).toBeNull()
  expect(document.querySelector('.error')).toBeNull()
  expect(document.querySelector('.check-host-workspace')).not.toBeNull()
})

it('offers a retry button when a Whois lookup fails or times out', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  Element.prototype.scrollIntoView = vi.fn()
  const draft = { input: '', httpCount: 4, tool: 'whois', whoisInput: 'truetien2.com' }
  const failed = {
    id: 'failed-whois', tool: 'whois', status: 'error', progress: [],
    error: 'Tra cứu WHOIS hết thời gian chờ',
  }
  const sendMessage = vi.fn(async (message: { type: string }) => {
    if (message.type === 'toolkit:get-job') return { job: failed }
    if (message.type === 'toolkit:start-job') {
      return { job: { id: 'retry-whois', tool: 'whois', status: 'running', progress: [] } }
    }
    return {}
  })
  vi.stubGlobal('chrome', {
    runtime: { sendMessage },
    tabs: { query: vi.fn(async () => []) },
    permissions: { contains: vi.fn(async () => true), request: vi.fn(async () => true) },
    storage: {
      session: {
        get: vi.fn(async (key: string | string[]) => Array.isArray(key) ? { [draftKey]: draft } : {}),
        set: vi.fn(async () => {}),
        remove: vi.fn(async () => {}),
      },
      local: { get: vi.fn(async () => ({ history: [] })) },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  await showTools()

  const retry = await vi.waitFor(() => {
    const button = document.querySelector<HTMLButtonElement>('.error .retry-vm')
    expect(button).not.toBeNull()
    return button!
  })
  expect(document.querySelector('.error')?.textContent).toContain('hết thời gian chờ')
  expect(retry.textContent).toContain('Thử lại')
  retry.click()
  await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({
    type: 'toolkit:start-job',
    request: expect.objectContaining({ tool: 'whois', input: 'truetien2.com' }),
  })))
})

it('does not show VM retry for an unrelated failed check', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  Element.prototype.scrollIntoView = vi.fn()
  vi.stubGlobal('chrome', {
    runtime: { sendMessage: vi.fn(async () => ({
      job: { id: 'failed-http', tool: 'http_ping', status: 'error', progress: [], error: 'HTTP Ping thất bại' },
    })) },
    tabs: { query: vi.fn(async () => []) },
    storage: {
      session: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}), remove: vi.fn(async () => {}) },
      local: { get: vi.fn(async () => ({ history: [] })) },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  await showTools()
  expect(document.querySelector('.error')).toBeNull()
  expect(document.querySelector('.retry-vm')).toBeNull()
})

it('keeps legacy IP Public history hidden from the Check-Host tab', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  Element.prototype.scrollIntoView = vi.fn()
  const record = {
    id: 'network-record', at: new Date().toISOString(), tool: 'IP Public', target: 'Đường truyền hiện tại',
    source: 'Trình duyệt · Fetch ifconfig.me', status: 'ok' as const, result: { ip: '203.0.113.10' },
  }
  vi.stubGlobal('chrome', {
    runtime: { sendMessage: vi.fn(async () => ({})) },
    tabs: { query: vi.fn(async () => []) },
    storage: {
      session: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}), remove: vi.fn(async () => {}) },
      local: { get: vi.fn(async (key: string) => key === 'history' ? { history: [record] } : {}) },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  await showTools()
  expect(document.querySelector('.recent')).toBeNull()
  expect(document.querySelector('.network-info-section')).toBeNull()
  expect(document.body.textContent).toContain('Chưa có lượt kiểm tra nào')
})

it('switches between the Tools and Authenticator feature tabs', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  const sendMessage = vi.fn(async (message: {
    type: string
    settings?: Record<string, unknown>
    source?: string
    enabled?: boolean
    tabId?: number
    intervalSeconds?: number
  }) => {
    if (message.type === 'toolkit:get-monitor') {
      return {
        monitorVersion: 16,
        settings: { enabled: true, ticketEnabled: true, computingErrorEnabled: true, intervalSeconds: 300 },
        state: {},
      }
    }
    if (message.type === 'toolkit:save-monitor') {
      return { settings: message.settings, state: {}, reloaded: 1 }
    }
    if (message.type === 'toolkit:save-monitor-interval') {
      return {
        settings: {
          enabled: false,
          ticketEnabled: false,
          computingErrorEnabled: false,
          intervalSeconds: message.intervalSeconds,
        },
      }
    }
    if (message.type === 'toolkit:monitor-set-source-notification') {
      return { notified: false }
    }
    if (message.type === 'toolkit:monitor-select-tab') {
      return {
        settings: {
          enabled: true,
          ticketEnabled: true,
          computingErrorEnabled: true,
          ticketTabId: message.tabId,
          intervalSeconds: 300,
        },
      }
    }
    if (message.type === 'toolkit:monitor-clear-tab') {
      return {
        settings: {
          enabled: false,
          ticketEnabled: false,
          computingErrorEnabled: false,
          intervalSeconds: 300,
        },
      }
    }
    if (message.type === 'toolkit:monitor-mark-read') return { state: {} }
    return {}
  })
  vi.stubGlobal('chrome', {
    runtime: { sendMessage },
    tabs: { query: vi.fn(async () => [{
      id: 7,
      url: 'https://portal.longvan.vn/crm/pages/ticket/index.xhtml?orgId=LONGVAN&wsId=20.1087',
    }]) },
    storage: {
      session: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}), remove: vi.fn(async () => {}) },
      local: { get: vi.fn(async (key: string) => key === 'history' ? { history: [] } : {}) },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  await vi.waitFor(() => expect([...document.querySelectorAll<HTMLButtonElement>('.popup-tabs button')]
    .find((button) => button.textContent?.includes('Auth'))).toBeDefined())
  const authTab = [...document.querySelectorAll<HTMLButtonElement>('.popup-tabs button')]
    .find((button) => button.textContent?.includes('Auth'))!
  expect(document.querySelector<HTMLButtonElement>('.popup-tabs button')?.textContent).toContain('Auth')
  await vi.waitFor(() => expect(document.querySelector('.auth-content')).not.toBeNull())
  expect(authTab.getAttribute('aria-selected')).toBe('true')
  expect(document.querySelector('.main-content')).toBeNull()

  const toolsTab = [...document.querySelectorAll<HTMLButtonElement>('.popup-tabs button')]
    .find((button) => button.textContent?.includes('Công cụ'))!
  toolsTab.click()
  await vi.waitFor(() => expect(document.querySelector('.main-content')).not.toBeNull())
  expect(document.querySelector('.auth-content')).toBeNull()

  const passwordTab = [...document.querySelectorAll<HTMLButtonElement>('.popup-tabs button')]
    .find((button) => button.textContent?.includes('Mật khẩu'))!
  passwordTab.click()
  await vi.waitFor(() => expect(document.querySelector('.password-tab-content .password-generator')).not.toBeNull())
  expect(document.querySelector('.main-content')).toBeNull()
  expect(document.querySelector('.auth-content')).toBeNull()
  expect(document.querySelector('main.popup.has-password-tab')).not.toBeNull()
  expect(document.querySelector('.password-generator .password-heading .tool-icon')).toBeNull()
  expect(passwordTab.getAttribute('aria-selected')).toBe('true')

  const monitorTab = [...document.querySelectorAll<HTMLButtonElement>('.popup-tabs button')]
    .find((button) => button.textContent?.includes('Theo dõi'))!
  monitorTab.click()
  await vi.waitFor(() => expect(document.querySelector('.monitor-tab h1')?.textContent).toBe('Theo dõi Portal'))
  expect(monitorTab.getAttribute('aria-selected')).toBe('true')
  expect(document.querySelector('.monitor-master-switch.is-enabled .monitor-switch-track')).not.toBeNull()
  expect(document.querySelector('.monitor-switch-label')?.textContent).toBe('Bật')
  expect(document.querySelector('.monitor-source-count.is-ticket')?.textContent).toContain('NEW')
  expect(document.querySelector('.monitor-source-count.is-computing')?.textContent).toContain('LỖI')
  expect(document.querySelector('[aria-label="Tắt thông báo Windows cho Ticket mới"]')).not.toBeNull()
  expect(document.querySelector('[aria-label="Tắt thông báo Windows cho VM lỗi"]')).not.toBeNull()

  document.querySelector<HTMLButtonElement>('[aria-label="Dùng tab hiện tại để theo dõi Ticket"]')!.click()
  await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith({
    type: 'toolkit:monitor-select-tab',
    source: 'ticket',
    tabId: 7,
  }))
  await vi.waitFor(() =>
    expect(document.querySelector('.monitor-source-tab.is-selected[aria-label="Gỡ tab theo dõi Ticket"]'))
      .not.toBeNull())
  document.querySelector<HTMLButtonElement>('[aria-label="Gỡ tab theo dõi Ticket"]')!.click()
  await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith({
    type: 'toolkit:monitor-clear-tab',
    source: 'ticket',
  }))
  await vi.waitFor(() =>
    expect(document.querySelector('.monitor-source-tab.is-selected[aria-label="Gỡ tab theo dõi Ticket"]'))
      .toBeNull())
  document.querySelector<HTMLInputElement>('.monitor-master-switch input')!.click()
  await vi.waitFor(() =>
    expect(document.querySelector('[role="alert"]')?.textContent)
      .toContain('Hãy chọn tab theo dõi trước khi bật.'))
  document.querySelector<HTMLElement>('.monitor-source strong')!.click()
  await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith({
    type: 'toolkit:save-monitor',
    settings: expect.objectContaining({
      enabled: true,
      ticketEnabled: true,
      computingErrorEnabled: false,
    }),
    openMissingTabs: true,
  }))
  await vi.waitFor(() =>
    expect(document.querySelector('.monitor-master-switch.is-enabled')).not.toBeNull())
  await vi.waitFor(() =>
    expect(document.querySelector<HTMLInputElement>('.monitor-master-switch input')?.disabled).toBe(false))
  document.querySelector<HTMLInputElement>('.monitor-master-switch input')!.click()
  await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith({
    type: 'toolkit:save-monitor',
    settings: expect.objectContaining({
      enabled: false,
      ticketEnabled: false,
      computingErrorEnabled: false,
    }),
  }))
  await vi.waitFor(() =>
    expect([...document.querySelectorAll<HTMLInputElement>('.monitor-source input')]
      .every(input => !input.checked)).toBe(true))

  await vi.waitFor(() =>
    expect(document.querySelector<HTMLButtonElement>('[aria-label="Tắt thông báo Windows cho Ticket mới"]')?.disabled)
      .toBe(false))
  document.querySelector<HTMLButtonElement>('[aria-label="Tắt thông báo Windows cho Ticket mới"]')!.click()
  await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith({
    type: 'toolkit:monitor-set-source-notification',
    source: 'ticket',
    enabled: false,
  }))
  await vi.waitFor(() =>
    expect(document.querySelector('.monitor-source-notify.is-disabled[aria-label="Bật thông báo Windows cho Ticket mới"]'))
      .not.toBeNull())

  const interval = document.querySelector<HTMLInputElement>('#monitor-interval')!
  const setInput = (value: string) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(interval, value)
    interval.dispatchEvent(new Event('input', { bubbles: true }))
  }
  setInput('')
  expect(interval.value).toBe('')
  setInput('5')
  document.querySelector<HTMLButtonElement>('.monitor-save')!.click()
  await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({
    type: 'toolkit:save-monitor-interval',
    intervalSeconds: 10,
  })))
  expect(interval.value).toBe('10')
  expect(document.querySelector('.monitor-master-switch.is-enabled')).toBeNull()
  await vi.waitFor(() => expect(document.querySelector('.monitor-message')?.textContent)
    .toContain('Đã lưu thời gian tự tải lại: 10 giây.'))
  const settingsCardChildren = [...document.querySelector('.monitor-settings-card')!.children]
  expect(settingsCardChildren.indexOf(document.querySelector('.monitor-message')!))
    .toBeLessThan(settingsCardChildren.indexOf(document.querySelector('.monitor-actions')!))

  const increase = document.querySelector<HTMLButtonElement>('[aria-label="Tăng 5 giây"]')!
  const decrease = document.querySelector<HTMLButtonElement>('[aria-label="Giảm 5 giây"]')!
  await vi.waitFor(() => expect(increase.disabled).toBe(false))
  increase.click()
  await vi.waitFor(() => expect(interval.value).toBe('15'))
  decrease.click()
  await vi.waitFor(() => expect(interval.value).toBe('10'))
  decrease.click()
  await vi.waitFor(() => expect(interval.value).toBe('10'))
})

it('opens Ping and runs it automatically for text passed from the context menu', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  const remove = vi.fn(async () => {})
  const sendMessage = vi.fn(async () => ({}))
  vi.stubGlobal('chrome', {
    runtime: { sendMessage },
    tabs: { query: vi.fn(async () => []) },
    storage: {
      session: {
        get: vi.fn(async () => ({ selectedTarget: '45.119.83.114' })),
        set: vi.fn(async () => {}),
        remove,
      },
      local: { get: vi.fn(async (key: string) => key === 'history' ? { history: [] } : {}) },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })

  await import('./main')

  const toolsTab = await vi.waitFor(() => {
    const tab = [...document.querySelectorAll<HTMLButtonElement>('.popup-tabs button')]
      .find((button) => button.textContent?.includes('Công cụ'))
    expect(tab?.getAttribute('aria-selected')).toBe('true')
    return tab!
  })
  expect(toolsTab.getAttribute('aria-selected')).toBe('true')
  expect(document.querySelector('.main-content')).not.toBeNull()
  expect(document.querySelector<HTMLInputElement>('.check-host-workspace #target')?.value).toBe('45.119.83.114')
  expect(document.querySelector('[role="tab"][aria-selected="true"] strong')?.textContent).toBe('Ping')
  await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({
    type: 'toolkit:start-job',
    request: expect.objectContaining({
      tool: 'check_host',
      input: '45.119.83.114',
      checkHostMode: 'ping',
    }),
  })))
  expect(remove).toHaveBeenCalledWith(['selectedTarget', 'selectedTool'])
})

it('exposes Check-Host network modes, IP Info and Whois as mode buttons', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  Element.prototype.scrollIntoView = vi.fn()
  const draft = {
    input: 'https://example.com/path', httpCount: 3, httpMethod: 'GET',
    dohRecordType: 'CAA', dohResolver: 'quad9', tool: 'http_ping',
  }
  const sendMessage = vi.fn(async (message: { type: string }) =>
    message.type === 'toolkit:get-job' ? {} :
      { job: { id: 'browser-job', tool: 'http_ping', status: 'running', progress: [] } })
  const contains = vi.fn(async () => false)
  const request = vi.fn(async () => true)
  vi.stubGlobal('chrome', {
    runtime: { sendMessage },
    tabs: { query: vi.fn(async () => []) },
    permissions: { contains, request },
    storage: {
      session: {
        get: vi.fn(async (key: string | string[]) => Array.isArray(key) ? { [draftKey]: draft } : {}),
        set: vi.fn(async () => {}),
        remove: vi.fn(async () => {}),
      },
      local: { get: vi.fn(async (key: string) => key === 'history' ? { history: [] } : {}) },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  await showTools()

  expect(document.querySelector('#http-method')).toBeNull()
  expect(document.querySelector('#http-count')).toBeNull()
  expect(document.querySelector('#doh-record-type')).toBeNull()
  const modeButtons = [...document.querySelectorAll<HTMLButtonElement>('.check-host-mode-tabs button')]
  expect(modeButtons.map(button => button.querySelector('strong')?.textContent))
    .toEqual(['Ping', 'HTTP', 'TCP', 'UDP', 'Record', 'IP Info', 'Whois', 'IP Subnet'])
  expect(document.querySelector<HTMLInputElement>('#check-host-nodes')?.value).toBe('50')
  expect(document.querySelector<HTMLButtonElement>('button[aria-label="Tăng số node"]')?.disabled).toBe(true)
  const udp = modeButtons.find(button => button.querySelector('strong')?.textContent === 'UDP')!
  udp.click()
  await vi.waitFor(() => expect(document.querySelector<HTMLInputElement>('#check-host-port')).not.toBeNull())
  const recordMode = modeButtons.find(button => button.querySelector('strong')?.textContent === 'Record')!
  recordMode.click()
  const recordType = await vi.waitFor(() => {
    const select = document.querySelector<HTMLSelectElement>('#check-host-record-type')
    expect(select).not.toBeNull()
    return select!
  })
  expect(recordType.value).toBe('A/AAAA')
  expect([...recordType.options].map(option => option.value)).toEqual([
    'ALL', 'A/AAAA', 'A', 'AAAA', 'NS', 'CNAME', 'SOA', 'MX', 'TXT', 'SRV', 'CAA', 'DNSKEY', 'SPF', 'ANY',
  ])
  expect(recordType.options[0].textContent).toBe('Tất cả bản ghi')
  expect(document.querySelector<HTMLInputElement>('#target')?.placeholder).toContain('Tên miền')
  expect(document.querySelector('#check-host-nodes')).toBeNull()
  expect(document.querySelector('#check-host-region')).toBeNull()
  const ipInfo = modeButtons.find(button => button.querySelector('strong')?.textContent === 'IP Info')!
  ipInfo.click()
  await vi.waitFor(() => expect(ipInfo.getAttribute('aria-selected')).toBe('true'))
  expect(document.querySelector('#check-host-nodes')).toBeNull()
  expect(document.querySelector<HTMLInputElement>('#target')?.placeholder).toContain('IPv4 hoặc IPv6')
  const whois = modeButtons.find(button => button.querySelector('strong')?.textContent === 'Whois')!
  whois.click()
  await vi.waitFor(() => expect(whois.getAttribute('aria-selected')).toBe('true'))
  expect(document.querySelector('#check-host-nodes')).toBeNull()
  expect(document.querySelector<HTMLInputElement>('#target')?.placeholder).toContain('Tên miền')
  const http = modeButtons.find(button => button.querySelector('strong')?.textContent === 'HTTP')!
  http.click()
  await vi.waitFor(() => expect(http.getAttribute('aria-selected')).toBe('true'))
  expect(document.querySelector('#check-host-port')).toBeNull()
  expect(document.querySelector<HTMLInputElement>('#target')?.placeholder).toContain('https://example.com/')
  document.querySelector<HTMLButtonElement>('.inline-check')!.click()
  await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({
    type: 'toolkit:start-job',
    request: expect.objectContaining({
      tool: 'check_host', input: 'https://example.com/path', checkHostMode: 'http',
    }),
  })))
  expect(request).not.toHaveBeenCalled()
})

it('renders the tool buttons in the order saved in Settings', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  const toolOrder = ['whois', 'ip_info', 'dns', 'udp', 'tcp', 'http', 'ping']
  vi.stubGlobal('chrome', {
    runtime: { sendMessage: vi.fn(async (message: { type: string }) =>
      message.type === 'toolkit:get-job' ? {} : {}) },
    tabs: { query: vi.fn(async () => []) },
    storage: {
      session: {
        get: vi.fn(async () => ({})),
        set: vi.fn(async () => {}),
        remove: vi.fn(async () => {}),
      },
      local: {
        get: vi.fn(async (key: string) => key === 'settings'
          ? { settings: {
              timeoutMs: 3000, saveHistory: true, theme: 'light', portalToolsEnabled: true,
              ipGeolocationApiKey: '', toolOrder,
            } }
          : { history: [] }),
      },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  await showTools()
  expect([...document.querySelectorAll('.check-host-mode-tabs button strong')]
    .map(item => item.textContent))
    .toEqual(['Whois', 'IP Info', 'Record', 'UDP', 'TCP', 'HTTP', 'Ping', 'IP Subnet'])
})

it('sends the selected domain record type to the background job', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  Element.prototype.scrollIntoView = vi.fn()
  const draft = {
    input: 'example.com',
    httpCount: 4,
    checkHostMode: 'dns',
    checkHostRecordType: 'MX',
    checkHostNodes: 5,
    checkHostRegion: 'asia',
    tool: 'check_host',
  }
  const sendMessage = vi.fn(async (message: { type: string }) =>
    message.type === 'toolkit:get-job'
      ? {}
      : { job: { id: 'record-job', tool: 'check_host', protocol: 5, status: 'running', progress: [] } })
  vi.stubGlobal('chrome', {
    runtime: { sendMessage },
    tabs: { query: vi.fn(async () => []) },
    storage: {
      session: {
        get: vi.fn(async () => ({ [draftKey]: draft })),
        set: vi.fn(async () => {}),
        remove: vi.fn(async () => {}),
      },
      local: { get: vi.fn(async () => ({ history: [] })) },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  await showTools()

  expect(document.querySelector<HTMLSelectElement>('#check-host-record-type')?.value).toBe('MX')
  document.querySelector<HTMLButtonElement>('.inline-check')!.click()
  await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({
    type: 'toolkit:start-job',
    request: expect.objectContaining({
      tool: 'check_host',
      input: 'example.com',
      checkHostMode: 'dns',
      checkHostRecordType: 'MX',
    }),
  })))
  const startRequest = sendMessage.mock.calls
    .map(([message]) => message as { type: string; request?: Record<string, unknown> })
    .find(message => message.type === 'toolkit:start-job')?.request
  expect(startRequest).not.toHaveProperty('checkHostNodes')
  expect(startRequest).not.toHaveProperty('checkHostRegion')
})

it('runs Check-Host with the selected API mode, node count and region', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  Element.prototype.scrollIntoView = vi.fn()
  const draft = {
    input: 'example.com:443',
    httpCount: 4,
    checkHostMode: 'tcp',
    checkHostNodes: 7,
    checkHostRegion: 'asia',
    tool: 'check_host',
  }
  const sendMessage = vi.fn(async (message: { type: string }) =>
    message.type === 'toolkit:get-job' ? {} :
      {
        job: {
          id: 'check-host-job',
          tool: 'check_host',
          protocol: 5,
          status: 'running',
          progress: [{
            text: 'Đang chờ kết quả: còn 1/1 node...',
            completed: 0,
            total: 1,
            checkHostResult: {
              mode: 'tcp',
              nodes: [{
                id: 'sg1.node.check-host.net',
                countryCode: 'sg',
                country: 'Singapore',
                city: 'Singapore',
                ip: '203.0.113.2',
                asn: 'AS64501',
                state: 'pending',
                message: 'Đang chờ kết quả',
              }],
            },
          }],
        },
      })
  vi.stubGlobal('chrome', {
    runtime: { sendMessage },
    tabs: { query: vi.fn(async () => []) },
    storage: {
      session: {
        get: vi.fn(async () => ({ [draftKey]: draft })),
        set: vi.fn(async () => {}),
        remove: vi.fn(async () => {}),
      },
      local: { get: vi.fn(async () => ({ history: [] })) },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  await showTools()

  const tcpMode = [...document.querySelectorAll<HTMLButtonElement>('.check-host-mode-tabs button')]
    .find(button => button.querySelector('strong')?.textContent === 'TCP')
  expect(tcpMode?.getAttribute('aria-selected')).toBe('true')
  expect(document.querySelector<HTMLInputElement>('#check-host-nodes')?.value).toBe('7')
  expect(document.querySelector<HTMLSelectElement>('#check-host-region')?.value).toBe('asia')
  expect(document.querySelector<HTMLInputElement>('#target')?.value).toBe('example.com')
  const port = document.querySelector<HTMLInputElement>('#check-host-port')!
  expect(port.value).toBe('443')
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(port, '8443')
  port.dispatchEvent(new Event('input', { bubbles: true }))
  expect(document.querySelector<HTMLInputElement>('#target')?.placeholder).toContain('Domain hoặc IP')
  document.querySelector<HTMLButtonElement>('.inline-check')!.click()
  await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({
    type: 'toolkit:start-job',
    request: expect.objectContaining({
      tool: 'check_host',
      input: 'example.com:8443',
      checkHostMode: 'tcp',
      checkHostNodes: 7,
      checkHostRegion: 'asia',
    }),
  })))
  await vi.waitFor(() => expect(document.body.textContent).toContain('Singapore'))
  expect(document.body.textContent).toContain('Đang kiểm tra từ các node Check‑Host')
  expect(document.body.textContent).toContain('Đang chờ kết quả')
  expect(document.querySelector('.live-output')).toBeNull()
})

it('runs IP Info and links to API key settings when the key is missing', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  Element.prototype.scrollIntoView = vi.fn()
  const draft = {
    input: '8.8.8.8',
    httpCount: 4,
    checkHostMode: 'ip_info',
    checkHostNodes: 50,
    checkHostRegion: 'all',
    tool: 'check_host',
  }
  const sendMessage = vi.fn(async (message: { type: string }) =>
    message.type === 'toolkit:get-job'
      ? {}
      : { error: 'Chưa cấu hình IPGeolocation.io API key trong Cài đặt' })
  vi.stubGlobal('chrome', {
    runtime: { sendMessage },
    tabs: { query: vi.fn(async () => []) },
    storage: {
      session: {
        get: vi.fn(async () => ({ [draftKey]: draft })),
        set: vi.fn(async () => {}),
        remove: vi.fn(async () => {}),
      },
      local: { get: vi.fn(async () => ({ history: [] })) },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  await showTools()

  expect(document.querySelector<HTMLInputElement>('#target')?.value).toBe('8.8.8.8')
  expect(document.querySelector('#check-host-nodes')).toBeNull()
  document.querySelector<HTMLButtonElement>('.inline-check')!.click()
  await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({
    type: 'toolkit:start-job',
    request: expect.objectContaining({
      tool: 'check_host',
      input: '8.8.8.8',
      checkHostMode: 'ip_info',
    }),
  })))
  await vi.waitFor(() => expect(document.body.textContent).toContain('Chưa cấu hình IPGeolocation.io API key'))
  expect(document.querySelector<HTMLAnchorElement>('a[href="options.html#preferences"]')).not.toBeNull()
})

it('offers to reload when the Check-Host popup is newer than its background worker', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  Element.prototype.scrollIntoView = vi.fn()
  const reload = vi.fn()
  const draft = {
    input: 'example.com',
    httpCount: 4,
    checkHostMode: 'ping',
    checkHostNodes: 5,
    checkHostRegion: 'all',
    tool: 'check_host',
  }
  const sendMessage = vi.fn(async (message: { type: string }) =>
    message.type === 'toolkit:get-job'
      ? {}
      : { error: 'Công cụ không được hỗ trợ trong chế độ Browser-only.' })
  vi.stubGlobal('chrome', {
    runtime: { sendMessage, reload },
    tabs: { query: vi.fn(async () => []) },
    storage: {
      session: {
        get: vi.fn(async () => ({ [draftKey]: draft })),
        set: vi.fn(async () => {}),
        remove: vi.fn(async () => {}),
      },
      local: { get: vi.fn(async () => ({ history: [] })) },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  await showTools()
  document.querySelector<HTMLButtonElement>('.inline-check')!.click()

  const reloadButton = await vi.waitFor(() => {
    expect(document.querySelector('.error')?.textContent).toContain('Background của extension vẫn đang chạy phiên bản cũ')
    const button = [...document.querySelectorAll<HTMLButtonElement>('.error button')]
      .find(item => item.textContent?.includes('Tải lại extension'))
    expect(button).toBeDefined()
    return button!
  })
  reloadButton.click()
  expect(reload).toHaveBeenCalledTimes(1)
})

it('runs WHOIS for a domain from the shared tool bar and requests the API host permission', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  Element.prototype.scrollIntoView = vi.fn()
  const draft = {
    input: '', httpCount: 4, tool: 'whois', whoisInput: ' Example.COM. ',
  }
  const sendMessage = vi.fn(async (message: { type: string }) =>
    message.type === 'toolkit:get-job'
      ? {}
      : { job: { id: 'whois-job', tool: 'whois', status: 'running', progress: [] } })
  const contains = vi.fn(async () => true)
  const request = vi.fn(async () => true)
  vi.stubGlobal('chrome', {
    runtime: { sendMessage },
    tabs: { query: vi.fn(async () => []) },
    permissions: { contains, request },
    storage: {
      session: {
        get: vi.fn(async () => ({ [draftKey]: draft })),
        set: vi.fn(async () => {}),
        remove: vi.fn(async () => {}),
      },
      local: { get: vi.fn(async () => ({ history: [] })) },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  await showTools()

  const whoisTab = [...document.querySelectorAll<HTMLButtonElement>('.check-host-mode-tabs button')]
    .find(button => button.querySelector('strong')?.textContent === 'Whois')!
  expect(whoisTab.getAttribute('aria-selected')).toBe('true')
  expect(document.querySelector<HTMLInputElement>('#target')?.value).toBe(' Example.COM. ')
  expect(document.querySelector<HTMLInputElement>('#target')?.placeholder).toContain('Tên miền')
  expect(document.querySelector('#check-host-nodes')).toBeNull()
  document.querySelector<HTMLButtonElement>('.check-host-workspace .inline-check')!.click()
  const expectedOrigin = new URL(whoisApiEndpoint()).origin + '/*'
  await vi.waitFor(() => expect(contains).toHaveBeenCalledWith({ origins: [expectedOrigin] }))
  expect(request).not.toHaveBeenCalled()
  await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({
    type: 'toolkit:start-job',
    request: expect.objectContaining({ tool: 'whois', input: 'example.com' }),
  })))
})

it('links to Settings instead of prompting for host access inside the popup', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  Element.prototype.scrollIntoView = vi.fn()
  const draft = {
    input: '', httpCount: 4, tool: 'whois', whoisInput: 'example.com',
  }
  const sendMessage = vi.fn(async (message: { type: string }) =>
    message.type === 'toolkit:get-job' ? {} : { job: { id: 'whois-job', tool: 'whois', status: 'running', progress: [] } })
  const request = vi.fn(async () => true)
  vi.stubGlobal('chrome', {
    runtime: { sendMessage },
    tabs: { query: vi.fn(async () => []) },
    permissions: { contains: vi.fn(async () => false), request },
    storage: {
      session: {
        get: vi.fn(async () => ({ [draftKey]: draft })),
        set: vi.fn(async () => {}),
        remove: vi.fn(async () => {}),
      },
      local: { get: vi.fn(async () => ({ history: [] })) },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  await showTools()
  document.querySelector<HTMLButtonElement>('.check-host-workspace .inline-check')!.click()

  await vi.waitFor(() => expect(document.querySelector('.error')?.textContent)
    .toContain('Chưa cấp quyền truy cập host'))
  expect(document.querySelector<HTMLAnchorElement>('a[href="options.html#portal-access"]')).not.toBeNull()
  expect(request).not.toHaveBeenCalled()
  expect(sendMessage).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'toolkit:start-job' }))
})

it('refuses to show a Check-Host result when the background worker is too old for IP Info', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  Element.prototype.scrollIntoView = vi.fn()
  const draft = {
    input: '8.8.8.8',
    httpCount: 4,
    checkHostMode: 'ip_info',
    checkHostNodes: 50,
    checkHostRegion: 'all',
    tool: 'check_host',
  }
  // An old background ignores checkHostMode and returns a job without the protocol marker.
  const sendMessage = vi.fn(async (message: { type: string }) =>
    message.type === 'toolkit:get-job'
      ? {}
      : { job: { id: 'old-worker', tool: 'check_host', status: 'running', progress: [] } })
  let onChanged: ((changes: Record<string, unknown>, area: string) => void) | undefined
  vi.stubGlobal('chrome', {
    runtime: { sendMessage, reload: vi.fn() },
    tabs: { query: vi.fn(async () => []) },
    storage: {
      session: {
        get: vi.fn(async () => ({ [draftKey]: draft })),
        set: vi.fn(async () => {}),
        remove: vi.fn(async () => {}),
      },
      local: { get: vi.fn(async () => ({ history: [] })) },
      onChanged: {
        addListener: (listener: typeof onChanged) => { onChanged = listener },
        removeListener: vi.fn(),
      },
    },
  })
  await import('./main')
  await showTools()
  document.querySelector<HTMLButtonElement>('.inline-check')!.click()

  await vi.waitFor(() => expect(document.querySelector('.error')?.textContent)
    .toContain('Background của extension vẫn đang chạy phiên bản cũ'))
  expect(document.querySelector('.error')?.textContent).toContain('Tải lại extension')

  // The stale worker still finishes its ICMP job; its result must not replace the error.
  onChanged?.({ [jobKey]: { newValue: {
    id: 'old-worker', tool: 'check_host', status: 'done', progress: [],
    record: {
      id: 'old-record', at: '2026-11-30T00:00:00Z', tool: 'Check-Host',
      target: 'Ping (ICMP) · 8.8.8.8', source: 'Check-Host.net · API kiểm tra đa điểm',
      status: 'ok', result: { mode: 'ping', modeLabel: 'Ping (ICMP)', nodes: [] },
    },
  } } }, 'session')
  expect(document.querySelector('.result')).toBeNull()
  expect(document.body.textContent).not.toContain('Ping (ICMP)')
})

it('shows Tag Element as a separate tab and copies a complete contact group', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  const writeText = vi.fn(async () => {})
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  const groups = [{
    id: 'vmware', name: 'Vmware', members: [{
      id: 'vuong', name: 'Lê Ngọc Vương', elementId: '@10.19530321:team.longvan.vn',
    }],
  }]
  vi.stubGlobal('chrome', {
    runtime: { sendMessage: vi.fn(async () => ({})) },
    tabs: { query: vi.fn(async () => []) },
    storage: {
      session: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}), remove: vi.fn(async () => {}) },
      local: { get: vi.fn(async (key: string) =>
        key === 'history' ? { history: [] } :
          key === tagElementsStorageKey ? { [tagElementsStorageKey]: groups } : {}) },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  })
  await import('./main')
  await vi.waitFor(() => expect([...document.querySelectorAll<HTMLButtonElement>('.popup-tabs button')]
    .find((button) => button.textContent?.includes('Tag'))).toBeDefined())
  const tagTab = [...document.querySelectorAll<HTMLButtonElement>('.popup-tabs button')]
    .find((button) => button.textContent?.includes('Tag'))!
  tagTab.click()
  const tagPanel = await vi.waitFor(() => {
    const panel = document.querySelector('.tag-tab-content')
    expect(panel).not.toBeNull()
    return panel!
  })
  expect(tagTab.getAttribute('aria-selected')).toBe('true')
  expect(tagPanel.textContent).toContain('Vmware')
  expect(tagPanel.textContent).toContain('Lê Ngọc Vương')
  tagPanel.querySelector<HTMLButtonElement>('.tag-tab-group-copy')!.click()
  await vi.waitFor(() => expect(writeText)
    .toHaveBeenCalledWith('[Lê Ngọc Vương](https://matrix.to/#/@10.19530321:team.longvan.vn)'))
  await vi.waitFor(() => expect(tagPanel.textContent).toContain('Đã chép'))
})
