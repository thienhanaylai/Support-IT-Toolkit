import { isTool, runCheck } from '../services/checks'
import { checkHostMaxNodes } from '../services/network/check-host'
import { jobKey, type CheckJob, type CheckRequest, checkHostProtocol } from '../services/work'

let activeJob: string | null = null
let activeController: AbortController | null = null

async function currentJob(): Promise<CheckJob | null> {
  const stored = (await chrome.storage.session.get(jobKey))[jobKey] as CheckJob | undefined
  if (stored?.status === 'running' && stored.id !== activeJob) {
    const interrupted: CheckJob = {
      ...stored, status: 'interrupted',
      error: 'Tiến trình đã bị ngắt khi trình duyệt khởi động lại hoặc extension tải lại. Hãy chạy lại kiểm tra.',
    }
    await chrome.storage.session.set({ [jobKey]: interrupted })
    return interrupted
  }
  return stored ?? null
}

async function startJob(request: CheckRequest): Promise<CheckJob> {
  if (!isTool(request?.tool)) throw new Error('Công cụ không được hỗ trợ trong chế độ Browser-only.')
  if (activeJob) throw new Error('Đang có kiểm tra khác chạy. Hãy đợi kết quả.')
  await currentJob()
  if (activeJob) throw new Error('Đang có kiểm tra khác chạy. Hãy đợi kết quả.')
  const job: CheckJob = {
    id: crypto.randomUUID(), tool: request.tool, protocol: checkHostProtocol, status: 'running', progress: [],
  }
  activeJob = job.id
  const controller = new AbortController()
  activeController = controller
  try {
    await chrome.storage.session.set({ [jobKey]: job })
  } catch (error) {
    activeJob = null
    activeController = null
    throw error
  }
  void execute(job, request, controller.signal)
  return job
}

async function execute(job: CheckJob, request: CheckRequest, signal: AbortSignal): Promise<void> {
  let writes = Promise.resolve()
  const write = () => {
    const snapshot = { ...job, progress: [...job.progress] }
    writes = writes.then(() => chrome.storage.session.set({ [jobKey]: snapshot }))
      .catch((error) => { console.error('Không lưu được tiến trình kiểm tra', error) })
  }
  try {
    const record = await runCheck(
      request.tool, request.input, request.httpCount, (event) => {
        job.progress = [...job.progress, { ...event, text: event.text.slice(0, 2000) }].slice(-100)
        write()
      }, request.tabId, request.httpMethod ?? 'HEAD',
      request.dohRecordType ?? 'AUTO', request.dohResolver ?? 'cloudflare',
      signal,
      request.checkHostMode ?? 'ping', request.checkHostNodes ?? checkHostMaxNodes, request.checkHostRegion ?? 'all',
      request.checkHostRecordType ?? 'A/AAAA',
    )
    job.status = 'done'
    job.record = record
  } catch (error) {
    job.status = signal.aborted ? 'cancelled' : 'error'
    job.error = signal.aborted ? 'Đã hủy kiểm tra.' : error instanceof Error ? error.message : String(error)
  } finally {
    if (activeJob === job.id) activeController = null
    try {
      await writes
      await chrome.storage.session.set({ [jobKey]: { ...job, progress: [...job.progress] } })
    } catch (error) {
      console.error('Không lưu được kết quả kiểm tra', error)
    } finally {
      if (activeJob === job.id) activeJob = null
    }
  }
}

export function registerJobs(): void {
  chrome.runtime.onMessage.addListener((message: { type?: string; request?: CheckRequest; jobId?: string }, _sender, respond) => {
    if (message?.type === 'toolkit:get-job') {
      void currentJob().then((job) => respond({ job }), (error) => respond({ error: String(error) }))
      return true
    }
    if (message?.type === 'toolkit:start-job' && message.request) {
      void startJob(message.request).then((job) => respond({ job }), (error) =>
        respond({ error: error instanceof Error ? error.message : String(error) }))
      return true
    }
    if (message?.type === 'toolkit:cancel-job') {
      if (!message.jobId || message.jobId !== activeJob || !activeController) {
        respond({ cancelled: false })
        return false
      }
      activeController.abort()
      respond({ cancelled: true })
      return false
    }
    return false
  })
}
