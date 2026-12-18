import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CheckRequest } from '../services/work'

const { runCheck, isTool } = vi.hoisted(() => ({
  runCheck: vi.fn(),
  isTool: vi.fn((tool: unknown) => ['doh_lookup', 'http_ping', 'public_ip', 'vm_info'].includes(String(tool))),
}))
vi.mock('../services/checks', () => ({ runCheck, isTool }))

const request: CheckRequest = {
  tool: 'http_ping', input: 'https://example.com/', httpCount: 2,
}

let receive: (message: unknown, sender: unknown, respond: (value: unknown) => void) => boolean
let stored: Record<string, unknown>

function send(message: unknown): Promise<{ job?: { protocol?: number; status: string; progress: { text: string }[]; record?: unknown }; error?: string }> {
  return new Promise((resolve) => {
    receive(message, {}, (value) => resolve(value as Awaited<ReturnType<typeof send>>))
  })
}

beforeEach(() => {
  stored = {}
  vi.stubGlobal('crypto', { randomUUID: () => 'job-1' })
  vi.stubGlobal('chrome', {
    runtime: { onMessage: { addListener: (listener: typeof receive) => { receive = listener } } },
    storage: { session: {
      get: vi.fn(async () => ({ ...stored })),
      set: vi.fn(async (items: Record<string, unknown>) => { Object.assign(stored, items) }),
    } },
  })
  runCheck.mockReset()
  isTool.mockClear()
})
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

describe('checks survive closing the popup', () => {
  it('keeps progress and final results in session storage while the popup is closed', async () => {
    let finish!: (record: unknown) => void
    runCheck.mockImplementation((_tool: unknown, _input: unknown, _count: unknown,
      progress: (value: { text: string }) => void) => {
      progress({ text: 'Đang gửi yêu cầu 1/2' })
      return new Promise((resolve) => { finish = resolve })
    })
    const { registerJobs } = await import('./jobs')
    registerJobs()
    expect((await send({ type: 'toolkit:start-job', request })).job?.status).toBe('running')
    expect((await send({ type: 'toolkit:get-job' })).job?.protocol).toBe(5)
    await vi.waitFor(() => expect((stored.currentCheck as { progress: unknown[] }).progress).toHaveLength(1))
    expect((await send({ type: 'toolkit:get-job' })).job?.progress[0]?.text).toBe('Đang gửi yêu cầu 1/2')
    const record = { id: 'check-1', tool: 'HTTP Ping', result: { success: true } }
    finish(record)
    await vi.waitFor(() => expect((stored.currentCheck as { status: string }).status).toBe('done'))
    expect((await send({ type: 'toolkit:get-job' })).job?.record).toEqual(record)
  })

  it('rejects a second job instead of overwriting the running check', async () => {
    runCheck.mockImplementation(() => new Promise(() => {}))
    const { registerJobs } = await import('./jobs')
    registerJobs()
    await send({ type: 'toolkit:start-job', request })
    expect((await send({ type: 'toolkit:start-job', request })).error).toContain('Đang có kiểm tra')
  })

  it('aborts the running check and persists a cancelled job', async () => {
    let receivedSignal!: AbortSignal
    runCheck.mockImplementation((_tool: unknown, _input: unknown, _count: unknown, _progress: unknown,
      _tabId: unknown, _method: unknown, _recordType: unknown, _resolver: unknown, signal: AbortSignal) => {
      receivedSignal = signal
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('The operation was aborted')), { once: true })
      })
    })
    const { registerJobs } = await import('./jobs')
    registerJobs()
    const started = await send({ type: 'toolkit:start-job', request })
    expect(started.job?.status).toBe('running')
    expect(await send({ type: 'toolkit:cancel-job', jobId: 'job-1' })).toMatchObject({ cancelled: true })
    expect(receivedSignal.aborted).toBe(true)
    await vi.waitFor(() => expect((stored.currentCheck as { status: string }).status).toBe('cancelled'))
    expect((stored.currentCheck as { error: string }).error).toBe('Đã hủy kiểm tra.')
  })

  it('marks a lost service-worker task as interrupted rather than leaving an endless spinner', async () => {
    stored.currentCheck = { id: 'old-job', tool: 'ping', status: 'running', progress: [{ text: '1/2' }] }
    const { registerJobs } = await import('./jobs')
    registerJobs()
    const response = await send({ type: 'toolkit:get-job' })
    expect(response.job?.status).toBe('interrupted')
    expect(response.job?.progress).toEqual([{ text: '1/2' }])
  })

  it('saves errors so they are still visible after reopening the popup', async () => {
    runCheck.mockRejectedValue(new Error('Fetch bị ngắt'))
    const { registerJobs } = await import('./jobs')
    registerJobs()
    await send({ type: 'toolkit:start-job', request })
    await vi.waitFor(() => expect((stored.currentCheck as { status: string }).status).toBe('error'))
    expect((stored.currentCheck as { error: string }).error).toBe('Fetch bị ngắt')
  })

  it('rejects retired native tools received through runtime messages', async () => {
    const { registerJobs } = await import('./jobs')
    registerJobs()
    const response = await send({
      type: 'toolkit:start-job',
      request: { tool: 'ping', input: 'example.com', httpCount: 4 },
    })
    expect(response.error).toContain('Browser-only')
    expect(runCheck).not.toHaveBeenCalled()
  })
})
