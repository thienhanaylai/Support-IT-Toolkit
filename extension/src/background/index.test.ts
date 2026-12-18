import { afterEach, describe, expect, it, vi } from 'vitest'
import { defaultToolOrder } from '../services/toolOrder'

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })

describe('context menu popup', () => {
  it('opens at a width that accommodates the full extension layout', async () => {
    let onClicked: ((info: { menuItemId: string; selectionText?: string }) => void) | undefined
    const set = vi.fn(async () => {})
    const create = vi.fn(async () => ({}))
    vi.stubGlobal('chrome', {
      runtime: { onInstalled: { addListener: vi.fn() }, onMessage: { addListener: vi.fn() },
        getURL: (file: string) => `chrome-extension://test/${file}` },
      contextMenus: { onClicked: { addListener: (fn: typeof onClicked) => { onClicked = fn } } },
      storage: { session: { set } },
      windows: { create },
    })
    await import('./index')
    onClicked!({ menuItemId: 'check-selection', selectionText: ' example.com ' })
    await vi.waitFor(() => expect(create).toHaveBeenCalledOnce())
    expect(set).toHaveBeenCalledWith({ selectedTarget: 'example.com', selectedTool: 'check_host' })
    expect(create).toHaveBeenCalledWith({
      url: 'chrome-extension://test/popup.html', type: 'popup', width: 578, height: 720,
    })
  })

  it('opens the WHOIS quick lookup without asking for host access inside the popup', async () => {
    let onClicked: ((info: { menuItemId: string; selectionText?: string }) => void) | undefined
    const set = vi.fn(async () => {})
    const create = vi.fn(async () => ({}))
    const request = vi.fn(async () => true)
    vi.stubGlobal('chrome', {
      runtime: { onInstalled: { addListener: vi.fn() }, onMessage: { addListener: vi.fn() },
        getURL: (file: string) => `chrome-extension://test/${file}` },
      contextMenus: { onClicked: { addListener: (fn: typeof onClicked) => { onClicked = fn } } },
      permissions: { request },
      storage: { session: { set } },
      windows: { create },
    })
    await import('./index')
    onClicked!({ menuItemId: 'whois-selection', selectionText: ' Example.COM. ' })
    await vi.waitFor(() => expect(create).toHaveBeenCalledOnce())
    expect(request).not.toHaveBeenCalled()
    expect(set).toHaveBeenCalledWith({ selectedTarget: 'Example.COM.', selectedTool: 'whois' })
  })

  it('opens Browser-only onboarding only on first install, not on extension updates', async () => {    let onInstalled: ((details: { reason: string }) => void) | undefined
    const create = vi.fn(async () => ({}))
    vi.stubGlobal('chrome', {
      runtime: {
        onInstalled: { addListener: (listener: typeof onInstalled) => { onInstalled = listener } },
        onMessage: { addListener: vi.fn() },
        getURL: (file: string) => `chrome-extension://test/${file}`,
      },
      contextMenus: { removeAll: (callback: () => void) => callback(), create: vi.fn(), onClicked: { addListener: vi.fn() } },
      sidePanel: { setPanelBehavior: vi.fn(async () => {}) },
      tabs: { create },
    })
    await import('./index')
    onInstalled!({ reason: 'update' })
    expect(create).not.toHaveBeenCalled()
    onInstalled!({ reason: 'install' })
    await vi.waitFor(() => expect(create).toHaveBeenCalledOnce())
    expect(create).toHaveBeenCalledWith({ url: 'chrome-extension://test/welcome.html' })
  })

  it('removes the retired ipify host permission', async () => {
    const remove = vi.fn(async () => true)
    vi.stubGlobal('chrome', {
      runtime: { onInstalled: { addListener: vi.fn() }, onMessage: { addListener: vi.fn() } },
      permissions: { remove },
      contextMenus: { onClicked: { addListener: vi.fn() } },
    })
    await import('./index')
    await vi.waitFor(() => expect(remove).toHaveBeenCalledWith({ origins: ['https://api.ipify.org/*'] }))
  })

  it('removes API keys left by retired MXToolbox and WHOIS tools', async () => {
    const set = vi.fn(async () => {})
    vi.stubGlobal('chrome', {
      runtime: { onInstalled: { addListener: vi.fn() }, onMessage: { addListener: vi.fn() } },
      contextMenus: { onClicked: { addListener: vi.fn() } },
      storage: { local: {
        get: vi.fn(async () => ({
          settings: { timeoutMs: 2500, saveHistory: true, mxtoolboxApiKey: 'retired', bknsApiKey: 'retired' },
        })),
        set,
      } },
    })
    await import('./index')
    await vi.waitFor(() => expect(set).toHaveBeenCalledWith({
      settings: { timeoutMs: 2500, saveHistory: true },
    }))
  })

  it('allows OTP and Tag Element lookup on Portal pages and rejects other origins', async () => {
    type Listener = (
      message: { type?: string },
      sender: { tab?: { id?: number; url?: string } },
      respond: (value: unknown) => void,
    ) => boolean | void
    const listeners: Listener[] = []
    const groups = [{ id: 'vmware', name: 'Vmware', members: [] }]
    const templates = [{ id: 'notice', name: 'Thông báo', content: 'Nội dung mẫu' }]
    vi.stubGlobal('chrome', {
      runtime: {
        onInstalled: { addListener: vi.fn() },
        onMessage: { addListener: (listener: Listener) => listeners.push(listener) },
      },
      contextMenus: { create: vi.fn(), onClicked: { addListener: vi.fn() } },
      sidePanel: { setPanelBehavior: vi.fn(async () => {}) },
      storage: { local: { get: vi.fn(async (key: string) =>
        key === 'tagElements' ? { tagElements: groups } :
          key === 'messageTemplates' ? { messageTemplates: templates } : {}) } },
    })
    await import('./index')
    const listener = listeners.at(-1)!
    const allowed = vi.fn()
    expect(listener(
      { type: 'toolkit:get-authenticator-codes' },
      { tab: { id: 8, url: 'https://portal.longvan.vn/cloud-service-manager/manager/web-hosting-service-detail.xhtml?id=1' } },
      allowed,
    )).toBe(true)
    await vi.waitFor(() => expect(allowed).toHaveBeenCalledWith({ codes: [] }))

    const tags = vi.fn()
    expect(listener(
      { type: 'toolkit:get-tag-elements' },
      { tab: { id: 8, url: 'https://portal.longvan.vn/computing-manager/manager/computing/computing_detail.xhtml?id=1' } },
      tags,
    )).toBe(true)
    await vi.waitFor(() => expect(tags).toHaveBeenCalledWith({ groups, theme: 'light' }))

    const messageTemplates = vi.fn()
    expect(listener(
      { type: 'toolkit:get-message-templates' },
      { tab: { id: 8, url: 'https://portal.longvan.vn/computing-manager/manager/computing/computing_detail.xhtml?id=1' } },
      messageTemplates,
    )).toBe(true)
    await vi.waitFor(() => expect(messageTemplates).toHaveBeenCalledWith({ templates }))

    const denied = vi.fn()
    expect(listener(
      { type: 'toolkit:get-authenticator-codes' },
      { tab: { id: 9, url: 'https://portal.longvan.vn.evil.test/cloud-service-manager/manager/web-hosting-service-detail.xhtml' } },
      denied,
    )).toBe(false)
    expect(denied).toHaveBeenCalledWith({ error: 'Chỉ có thể điền OTP trên trang Portal Long Vân.' })

    const deniedTags = vi.fn()
    expect(listener(
      { type: 'toolkit:get-tag-elements' },
      { tab: { id: 9, url: 'https://portal.longvan.vn.evil.test/' } },
      deniedTags,
    )).toBe(false)
    expect(deniedTags).toHaveBeenCalledWith({ error: 'Chỉ có thể dùng Tag Element trên trang Portal Long Vân.' })

    const deniedTemplates = vi.fn()
    expect(listener(
      { type: 'toolkit:get-message-templates' },
      { tab: { id: 9, url: 'https://portal.longvan.vn.evil.test/' } },
      deniedTemplates,
    )).toBe(false)
    expect(deniedTemplates).toHaveBeenCalledWith({
      error: 'Chỉ có thể dùng template tin nhắn trên trang Portal Long Vân.',
    })
  })

  it('persists and broadcasts the Portal tool visibility preference', async () => {
    type Listener = (
      message: { type?: string; enabled?: unknown },
      sender: { tab?: { id?: number; url?: string } },
      respond: (value: unknown) => void,
    ) => boolean | void
    const listeners: Listener[] = []
    const set = vi.fn(async () => {})
    const query = vi.fn(async () => [{ id: 31 }, { id: 32 }])
    const sendMessage = vi.fn(async () => {})
    vi.stubGlobal('chrome', {
      runtime: {
        onInstalled: { addListener: vi.fn() },
        onMessage: { addListener: (listener: Listener) => listeners.push(listener) },
      },
      contextMenus: { create: vi.fn(), onClicked: { addListener: vi.fn() } },
      sidePanel: { setPanelBehavior: vi.fn(async () => {}) },
      storage: {
        local: {
          get: vi.fn(async () => ({
            settings: { timeoutMs: 3200, saveHistory: true, theme: 'dark', portalToolsEnabled: true },
          })),
          set,
        },
      },
      tabs: { query, sendMessage },
    })
    await import('./index')
    const respond = vi.fn()

    expect(listeners.at(-1)!({ type: 'toolkit:set-portal-tools-enabled', enabled: false }, {}, respond)).toBe(true)

    await vi.waitFor(() => expect(respond).toHaveBeenCalledWith({ enabled: false }))
    expect(set).toHaveBeenCalledWith({ settings: {
      timeoutMs: 3200,
      saveHistory: true,
      theme: 'dark',
      portalToolsEnabled: false,
      ipGeolocationApiKey: '',
      toolOrder: defaultToolOrder,
      portalAutofill: {
        template: false, vmName: true, resources: true, disk: true, deployment: true, cloneFull: true,
        order: ['template', 'vmName', 'deployment', 'resources', 'disk', 'cloneFull'],
      },
      portalTabGroup: { enabled: true, collapsed: false },
    } })
    expect(query).toHaveBeenCalledWith({ url: ['https://portal.longvan.vn/*'] })
    expect(sendMessage).toHaveBeenCalledWith(31, {
      type: 'toolkit:portal-tools-enabled',
      enabled: false,
    })
    expect(sendMessage).toHaveBeenCalledWith(32, {
      type: 'toolkit:portal-tools-enabled',
      enabled: false,
    })
  })

  it('opens the QR region picker on the active tab', async () => {
    type Listener = (
      message: { type?: string },
      sender: { tab?: { id?: number; url?: string } },
      respond: (value: unknown) => void,
    ) => boolean | void
    const listeners: Listener[] = []
    const set = vi.fn(async () => {})
    const executeScript = vi.fn(async () => [{ result: undefined }])
    vi.stubGlobal('crypto', { randomUUID: () => 'qr-token' })
    vi.stubGlobal('chrome', {
      runtime: {
        onInstalled: { addListener: vi.fn() },
        onMessage: { addListener: (listener: Listener) => listeners.push(listener) },
      },
      contextMenus: { create: vi.fn(), onClicked: { addListener: vi.fn() } },
      sidePanel: { setPanelBehavior: vi.fn(async () => {}) },
      storage: {
        session: { set, remove: vi.fn(async () => {}) },
        local: { get: vi.fn(async () => ({})) },
      },
      tabs: { query: vi.fn(async () => [{ id: 21, windowId: 7, url: 'https://example.com/qr' }]) },
      scripting: { executeScript },
    })
    await import('./index')
    const respond = vi.fn()
    expect(listeners.at(-1)!({ type: 'toolkit:start-auth-qr-region' }, {}, respond)).toBe(true)
    await vi.waitFor(() => expect(respond).toHaveBeenCalledWith({ started: true }))
    expect(set).toHaveBeenCalledWith({
      authenticatorQRPicker: expect.objectContaining({
        token: 'qr-token', tabId: 21, windowId: 7,
      }),
    })
    expect(executeScript).toHaveBeenCalledWith({
      target: { tabId: 21 },
      func: expect.any(Function),
      args: ['qr-token'],
    })
  })

  it('routes Portal page buttons through the service worker with the sender tab', async () => {
    const listeners: Array<(message: { type?: string }, sender: { tab?: { id?: number; url?: string } }, respond: (value: unknown) => void) => boolean | void> = []
    const config = {
      cpu: 2, ramGB: 4, internetMbps: 200, diskGB: 50, diskType: 'NVME_STORAGE',
      os: 'Windows Server 2022 Standard (64-bit)', osId: '118498',
      siteProvider: 'HCM', siteProviderId: '106066',
      serviceType: 'Smart Cloud Server', serviceTypeId: 'SMART_CLOUD_SERVER',
      ownerName: 'Chu Xuân Hà', serviceCode: '20.2985.9322',
    }
    const executeScript = vi.fn(async (options: { world?: string }) =>
      options.world === 'MAIN' ? [{ result: { applied: ['CPU', 'RAM', 'Internet', 'Disk'] } }] : [{ result: config }])
    const set = vi.fn(async () => {})
    const sendTabMessage = vi.fn(async () => {})
    const queryTabs = vi.fn(async () => [{ id: 10 }, { id: 11 }])
    vi.stubGlobal('chrome', {
      runtime: {
        onInstalled: { addListener: vi.fn() },
        onMessage: { addListener: (listener: typeof listeners[number]) => listeners.push(listener) },
      },
      contextMenus: { create: vi.fn(), onClicked: { addListener: vi.fn() } },
      sidePanel: { setPanelBehavior: vi.fn(async () => {}) },
      storage: {
        session: { get: vi.fn(async () => ({ portalVmConfig: config })), set },
        local: { get: vi.fn(async () => ({})) },
      },
      scripting: { executeScript },
      tabs: { query: queryTabs, sendMessage: sendTabMessage },
    })
    await import('./index')
    const portalListener = listeners.at(-1)!

    const copied = vi.fn()
    expect(portalListener(
      { type: 'toolkit:copy-vm-config' },
      { tab: { id: 9, url: 'https://portal.longvan.vn/cloud-service-manager/manager/cloud-service-detail.xhtml?id=1' } },
      copied,
    )).toBe(true)
    await vi.waitFor(() => expect(copied).toHaveBeenCalledWith({
      config, vmName: 'chuxuanha-20.2985.9322',
    }))
    expect(set).toHaveBeenCalledWith({ portalVmConfig: config })
    expect(executeScript).toHaveBeenCalledWith(expect.objectContaining({ target: { tabId: 9 } }))
    expect(queryTabs).toHaveBeenCalledWith({ url: [
      'https://portal.longvan.vn/computing-manager/manager/computing/computing_create.xhtml*',
      'https://portal.longvan.vn/computing-manager/manager/computing/computing_create_plus.xhtml*',
    ] })
    expect(sendTabMessage).toHaveBeenCalledWith(10, {
      type: 'toolkit:vm-config-updated',
      config,
      vmName: 'chuxuanha-20.2985.9322',
    })
    expect(sendTabMessage).toHaveBeenCalledWith(11, {
      type: 'toolkit:vm-config-updated',
      config,
      vmName: 'chuxuanha-20.2985.9322',
    })

    const fetched = vi.fn()
    expect(portalListener({ type: 'toolkit:get-vm-config' }, {}, fetched)).toBe(true)
    await vi.waitFor(() => expect(fetched).toHaveBeenCalledWith({
      config, vmName: 'chuxuanha-20.2985.9322',
    }))

    const pasted = vi.fn()
    expect(portalListener(
      { type: 'toolkit:paste-vm-config' },
      { tab: { id: 10, url: 'https://portal.longvan.vn/computing-manager/manager/computing/computing_create.xhtml?id=1' } },
      pasted,
    )).toBe(true)
    await vi.waitFor(() => expect(pasted).toHaveBeenCalledWith({ applied: ['CPU', 'RAM', 'Internet', 'Disk'] }))
    expect(executeScript).toHaveBeenCalledWith(expect.objectContaining({
      target: { tabId: 10 }, world: 'MAIN', args: [config, expect.objectContaining({ template: false, cloneFull: true })],
    }))

    const pastedAdvanced = vi.fn()
    expect(portalListener(
      { type: 'toolkit:paste-vm-config' },
      { tab: { id: 11, url: 'https://portal.longvan.vn/computing-manager/manager/computing/computing_create_plus.xhtml?wsId=1' } },
      pastedAdvanced,
    )).toBe(true)
    await vi.waitFor(() => expect(pastedAdvanced).toHaveBeenCalledWith({ applied: ['CPU', 'RAM', 'Internet', 'Disk'] }))
    expect(executeScript).toHaveBeenCalledWith(expect.objectContaining({
      target: { tabId: 11 }, world: 'MAIN', args: [config, expect.objectContaining({ template: false, cloneFull: true })],
    }))
  })

  it('generates a Portal password and stores timestamped history persistently', async () => {
    type Listener = (
      message: { type?: string; options?: unknown },
      sender: { tab?: { id?: number; url?: string } },
      respond: (value: unknown) => void,
    ) => boolean | void
    const listeners: Listener[] = []
    const localValues: Record<string, unknown> = {
      passwordGeneratorOptions: {
        length: 12, specialCount: 3, numbers: true, lowercase: false, uppercase: false, special: false,
        excludeEnabled: true, excludeChars: '012345678',
      },
    }
    const sessionValues: Record<string, unknown> = { passwordGeneratorRecent: ['old-password'] }
    const setLocal = vi.fn(async (value: Record<string, unknown>) => { Object.assign(localValues, value) })
    const removeSession = vi.fn(async (key: string) => { delete sessionValues[key] })
    const setSession = vi.fn(async () => {})
    vi.stubGlobal('chrome', {
      runtime: {
        onInstalled: { addListener: vi.fn() },
        onMessage: { addListener: (listener: Listener) => listeners.push(listener) },
      },
      contextMenus: { create: vi.fn(), onClicked: { addListener: vi.fn() } },
      storage: {
        local: {
          get: vi.fn(async () => ({ ...localValues })),
          set: setLocal,
        },
        session: {
          get: vi.fn(async () => ({ ...sessionValues })),
          set: setSession,
          remove: removeSession,
        },
      },
    })
    await import('./index')
    const respond = vi.fn()
    const listener = listeners.at(-1)!
    expect(listener(
      { type: 'toolkit:generate-password' },
      { tab: { id: 12, url: 'https://portal.longvan.vn/computing-manager/manager/computing/computing_create.xhtml' } },
      respond,
    )).toBe(true)
    await vi.waitFor(() => expect(respond).toHaveBeenCalledWith({
      password: '999999999999',
      options: {
        length: 12, specialCount: 3, numbers: true, lowercase: false, uppercase: false, special: false,
        excludeEnabled: true, excludeChars: '012345678',
      },
    }))
    expect(setLocal).toHaveBeenCalledWith({
      passwordGeneratorOptions: {
        length: 12, specialCount: 3, numbers: true, lowercase: false, uppercase: false, special: false,
        excludeEnabled: true, excludeChars: '012345678',
      },
    })
    await vi.waitFor(() => expect(localValues.passwordGeneratorRecent).toHaveLength(2))
    expect(localValues.passwordGeneratorRecent).toEqual([
      { password: '999999999999', createdAt: expect.any(String) },
      { password: 'old-password', createdAt: '' },
    ])
    expect(localValues.passwordGeneratorRecentMigrated).toBe(true)
    expect(removeSession).toHaveBeenCalledWith('passwordGeneratorRecent')
    expect(setSession).not.toHaveBeenCalled()

    const denied = vi.fn()
    expect(listener(
      { type: 'toolkit:generate-password' },
      { tab: { id: 13, url: 'https://portal.longvan.vn/cloud-service-manager/manager/cloud-service-detail.xhtml' } },
      denied,
    )).toBe(false)
    expect(denied).toHaveBeenCalledWith({ error: 'Chỉ có thể tạo nhanh mật khẩu tại trang Tạo computing.' })
  })
})
