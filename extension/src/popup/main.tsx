import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowRight,
  BellRing,
  ClipboardCopy,
  Clock3,
  Cloud,
  Globe2,
  HardDrive,
  KeyRound,
  LockKeyhole,
  MapPin,
  Radar,
  RotateCw,
  Search,
  Settings2,
  Sun,
  Moon,
  Tags,
  Wrench,
  Zap,
  X,
} from "lucide-react";
import { HistoryItem } from "../components/HistoryItem";
import { Result } from "../components/Result";
import { CheckHostResult } from "../components/CheckHostResult";
import { PasswordGenerator } from "../components/PasswordGenerator";
import { Authenticator } from "../components/Authenticator";
import { TagElements } from "../components/TagElements";
import { PortalMonitor } from "../components/PortalMonitor";
import { isTool, labels, type Tool } from "../services/checks";
import { applyTheme, getHistory, getSettings, type CheckRecord, type Theme } from "../services/storage";
import { hasHostAccess, missingHostPermissionMessage } from "../services/permissions";
import { dohQuery, dohRecordTypes, dohResolvers, type DoHRecordType, type DoHResolver } from "../services/network/dns-lookup";
import { parseHTTPURL, type HTTPMethod } from "../services/network/http-ping";
import { parseIPGeolocationTarget } from "../services/network/ip-geolocation";
import { calculateIPv4Subnet, formatIPv4SubnetCalculation, type IPv4SubnetCalculation } from "../services/network/ip-calculator";
import { parseWhoisDomain, whoisApiEndpoint } from "../services/network/whois";
import { defaultToolOrder, type ToolButtonId } from "../services/toolOrder";
import {
  buildCheckHostConnectionTarget,
  checkHostModeLabels,
  checkHostMaxNodes,
  checkHostRecordTypeLabels,
  checkHostRecordTypes,
  checkHostRegionLabels,
  checkHostRegions,
  parseCheckHostTarget,
  safeCheckHostMode,
  safeCheckHostNodeCount,
  safeCheckHostRecordType,
  type CheckHostMode,
  type CheckHostRecordType,
  type CheckHostRegion,
} from "../services/network/check-host";
import { checkHostProtocol, draftKey, jobKey, type CheckJob, type PopupDraft } from "../services/work";
import {
  buildVmName,
  copyServiceConfig,
  isPortalServiceUrl,
  isPortalVmConfig,
  portalVmConfigKey,
  type PortalVmConfig,
} from "../services/portalVmConfig";
import type { VMInfo } from "../services/vmInfo";
import "../style.css";

const tools: { id: Tool; icon: React.ReactNode; detail: string }[] = [
  { id: "vm_info", icon: <HardDrive size={19} />, detail: "Đọc từ tab Portal hiện tại" },
  { id: "public_ip", icon: <Zap size={19} />, detail: "IP Internet nhìn thấy" },
  { id: "http_ping", icon: <Activity size={19} />, detail: "Độ trễ phản hồi HTTP" },
  { id: "doh_lookup", icon: <Cloud size={19} />, detail: "DNS qua HTTPS" },
  { id: "check_host", icon: <Radar size={19} />, detail: "Ping/HTTP/TCP/UDP/Record và IP Info" },
  { id: "whois", icon: <Globe2 size={19} />, detail: "Tra cứu thông tin tên miền" },
];
const instantTools: Tool[] = ["public_ip", "vm_info"];
const dohTypeLabels: Record<DoHRecordType, string> = {
  AUTO: "Tự động (domain → A, IP → PTR)",
  A: "A (IPv4)",
  AAAA: "AAAA (IPv6)",
  CNAME: "CNAME",
  MX: "MX",
  TXT: "TXT",
  NS: "NS",
  SOA: "SOA",
  PTR: "PTR",
  CAA: "CAA",
  SRV: "SRV",
};
const inputTools = tools.filter(item => !instantTools.includes(item.id));
const vmTools = tools.filter(item => item.id === "vm_info");
const networkInfoTools = tools.filter(item => item.id === "public_ip");
const checkHostModeDetails: Record<CheckHostMode, { label: string; icon: React.ReactNode }> = {
  ping: { label: "Ping", icon: <Activity size={17} /> },
  http: { label: "HTTP", icon: <Globe2 size={17} /> },
  tcp: { label: "TCP", icon: <HardDrive size={17} /> },
  udp: { label: "UDP", icon: <Radar size={17} /> },
  dns: { label: "Record", icon: <Cloud size={17} /> },
  ip_info: { label: "IP Info", icon: <MapPin size={17} /> },
};

function toolForRecord(record: CheckRecord): Tool | undefined {
  return tools.find(candidate => labels[candidate.id] === record.tool)?.id;
}

function App() {
  const [activeTab, setActiveTab] = useState<"tools" | "auth" | "password" | "tags" | "monitor">("auth");
  const [input, setInput] = useState("");
  const [whoisInput, setWhoisInput] = useState("");
  const [pendingWhois, setPendingWhois] = useState<string | null>(null);
  const [pendingCheckHost, setPendingCheckHost] = useState<string | null>(null);
  const [httpCount, setHttpCount] = useState(4);
  const [httpMethod, setHttpMethod] = useState<HTTPMethod>("HEAD");
  const [dohRecordType, setDohRecordType] = useState<DoHRecordType>("AUTO");
  const [dohResolver, setDohResolver] = useState<DoHResolver>("cloudflare");
  const [checkHostMode, setCheckHostMode] = useState<CheckHostMode>("ping");
  const [checkHostRecordType, setCheckHostRecordType] = useState<CheckHostRecordType>("A/AAAA");
  const [checkHostNodes, setCheckHostNodes] = useState(checkHostMaxNodes);
  const [checkHostPort, setCheckHostPort] = useState("443");
  const [checkHostRegion, setCheckHostRegion] = useState<CheckHostRegion>("all");
  const [showIpCalculator, setShowIpCalculator] = useState(false);
  const [ipCalculatorInput, setIpCalculatorInput] = useState("");
  const [ipCalculatorPrefixes, setIpCalculatorPrefixes] = useState("");
  const [ipCalculatorResults, setIpCalculatorResults] = useState<IPv4SubnetCalculation[]>([]);
  const [ipCalculatorError, setIpCalculatorError] = useState("");
  const [ipCalculatorCopied, setIpCalculatorCopied] = useState(false);
  const [toolOrder, setToolOrder] = useState<ToolButtonId[]>(defaultToolOrder);
  const [tool, setTool] = useState<Tool | null>("check_host");
  const [ready, setReady] = useState(false);
  const [starting, setStarting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [job, setJob] = useState<CheckJob | null>(null);
  const [error, setError] = useState("");
  const [record, setRecord] = useState<CheckRecord | null>(null);
  const [recent, setRecent] = useState<CheckRecord[]>([]);
  const [isServicePage, setIsServicePage] = useState(false);
  const [vmConfig, setVmConfig] = useState<PortalVmConfig | null>(null);
  const [configBusy, setConfigBusy] = useState(false);
  const [configMessage, setConfigMessage] = useState("");
  const [configFailed, setConfigFailed] = useState(false);
  const [copyingCurrentVM, setCopyingCurrentVM] = useState(false);
  const [copiedCurrentVM, setCopiedCurrentVM] = useState(false);
  const [portalToolsEnabled, setPortalToolsEnabled] = useState(true);
  const [portalToggleBusy, setPortalToggleBusy] = useState(false);
  const [theme, setTheme] = useState<Theme>("light");
  const [themeBusy, setThemeBusy] = useState(false);
  const [themeError, setThemeError] = useState("");
  const resultRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLPreElement>(null);
  const staleJobRef = useRef<string | null>(null);
  const cancelRequestedRef = useRef(false);
  const busy = starting || job?.status === "running";
  const progress = job?.progress ?? [];
  const checkHostRecent = recent.filter(item => item.tool === labels.check_host || item.tool === labels.whois);
  const inputPlaceholder =
    tool === "whois"
      ? "Tên miền, ví dụ example.com"
      : checkHostMode === "http"
        ? "Domain hoặc URL, ví dụ https://example.com/"
        : checkHostMode === "ip_info"
          ? "Địa chỉ IPv4 hoặc IPv6"
          : checkHostMode === "dns"
            ? "Tên miền, ví dụ example.com"
            : "Domain hoặc IP";

  function calculateSubnet() {
    try {
      const prefixes = [...new Set(ipCalculatorPrefixes.split(/[\s,;]+/).map(value => value.trim().replace(/^\//, "")).filter(Boolean))];
      const results = prefixes.length
        ? prefixes.map(prefix => calculateIPv4Subnet(`${ipCalculatorInput.trim().split("/")[0]}/${prefix}`))
        : [calculateIPv4Subnet(ipCalculatorInput)];
      setIpCalculatorResults(results);
      setIpCalculatorError("");
      setIpCalculatorCopied(false);
    } catch (cause) {
      setIpCalculatorResults([]);
      setIpCalculatorError(cause instanceof Error ? cause.message : "Không tính được subnet.");
    }
  }

  async function copySubnetResult() {
    if (!ipCalculatorResults.length) return;
    try {
      await navigator.clipboard.writeText(ipCalculatorResults.map(formatIPv4SubnetCalculation).join("\n\n"));
      setIpCalculatorCopied(true);
      window.setTimeout(() => setIpCalculatorCopied(false), 1200);
    } catch {
      setIpCalculatorError("Không sao chép được kết quả.");
    }
  }

  useEffect(() => {
    let mounted = true;
    void chrome.tabs
      .query({ active: true, currentWindow: true })
      .then(([tab]) => {
        if (mounted) setIsServicePage(Boolean(tab?.url && isPortalServiceUrl(tab.url)));
      })
      .catch(() => {});
    void chrome.storage.session
      .get(portalVmConfigKey)
      .then(saved => {
        if (mounted && isPortalVmConfig(saved[portalVmConfigKey])) setVmConfig(saved[portalVmConfigKey]);
      })
      .catch(() => {});
    const changed = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (!mounted) return;
      if (area === "local" && changes.settings) {
        void getSettings().then(value => {
          applyTheme(value.theme);
          setTheme(value.theme);
          setPortalToolsEnabled(value.portalToolsEnabled);
          setToolOrder(value.toolOrder);
        });
      }
      if (area === "session" && changes[jobKey]) {
        const next = changes[jobKey].newValue as CheckJob | undefined;
        if (next?.tool !== "check_host" && next?.tool !== "whois") return;
        if (next.id && next.id === staleJobRef.current) return;
        setJob(next ?? null);
        if (next?.status !== "running") {
          cancelRequestedRef.current = false;
          setCancelling(false);
        }
        if (next?.status === "done" && next.record) {
          setRecord(next.record);
          setTool(next.tool);
          setRecent(items => [next.record!, ...items.filter(item => item.id !== next.record!.id)].slice(0, 5));
        }
        if (next?.status === "error" || next?.status === "interrupted" || next?.status === "cancelled") {
          setError(next.error ?? (next.status === "cancelled" ? "Đã hủy kiểm tra." : "Kiểm tra bị gián đoạn"));
        }
      }
    };
    chrome.storage.onChanged.addListener(changed);
    void (async () => {
      const [stored, response, history, settings] = await Promise.all([
        chrome.storage.session.get([draftKey, "selectedTarget", "selectedTool", "displayedRecord"]),
        chrome.runtime.sendMessage({ type: "toolkit:get-job" }) as Promise<{ job?: CheckJob; error?: string }>,
        getHistory(),
        getSettings(),
      ]);
      if (!mounted) return;
      applyTheme(settings.theme);
      setTheme(settings.theme);
      setPortalToolsEnabled(settings.portalToolsEnabled);
      setToolOrder(settings.toolOrder);
      const draft = stored[draftKey] as PopupDraft | undefined;
      let restoredMode: CheckHostMode = "ping";
      if (draft) {
        const legacyDraft = draft as PopupDraft & { pingCount?: number };
        restoredMode = safeCheckHostMode(draft.checkHostMode);
        let restoredInput = draft.input;
        let restoredPort = String(draft.checkHostPort ?? 443);
        if (draft.checkHostPort === undefined && (restoredMode === "tcp" || restoredMode === "udp")) {
          try {
            const legacyTarget = parseCheckHostTarget(restoredMode, draft.input);
            restoredInput = legacyTarget.host;
            restoredPort = String(legacyTarget.port ?? 443);
          } catch {}
        }
        setInput(restoredInput);
        setHttpCount(draft.httpCount ?? legacyDraft.pingCount ?? 4);
        setHttpMethod(draft.httpMethod ?? "HEAD");
        setDohRecordType(draft.dohRecordType ?? "AUTO");
        setDohResolver(draft.dohResolver ?? "cloudflare");
        setCheckHostMode(restoredMode);
        setCheckHostRecordType(safeCheckHostRecordType(draft.checkHostRecordType));
        setCheckHostNodes(
          draft.checkHostNodeLimit === undefined && draft.checkHostNodes === 10
            ? checkHostMaxNodes
            : safeCheckHostNodeCount(draft.checkHostNodes),
        );
        setCheckHostPort(restoredPort);
        setCheckHostRegion(draft.checkHostRegion ?? "all");
        setWhoisInput(draft.whoisInput ?? "");
        setTool(draft.tool === "whois" ? "whois" : "check_host");
      }
      if (typeof stored.selectedTarget === "string" && stored.selectedTarget) {
        // The context-menu action is a direct entry point to the network tools.
        // Do not leave the selected IP/domain hidden behind the default Auth tab.
        setActiveTab("tools");
        if (stored.selectedTool === "whois") {
          setWhoisInput(stored.selectedTarget);
          setTool("whois");
          setPendingWhois(stored.selectedTarget);
        } else {
          setCheckHostMode("ping");
          setInput(stored.selectedTarget);
          setTool("check_host");
          setPendingCheckHost(stored.selectedTarget);
        }
        void chrome.storage.session.remove(["selectedTarget", "selectedTool"]);
      } else if (!draft) {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!mounted) return;
        if (tab?.url && /^https?:\/\//.test(tab.url)) {
          try {
            setInput(new URL(tab.url).hostname);
          } catch {
            /* no active website */
          }
        }
      }
      if (response.job?.tool === "check_host" || response.job?.tool === "whois") {
        setJob(current => (current && current.id === response.job?.id && current.status !== "running" ? current : response.job!));
        setTool(response.job.tool);
        if (response.job.status === "error" || response.job.status === "interrupted" || response.job.status === "cancelled") {
          setError(response.job.error ?? "");
        }
      } else if (response.error) setError(response.error);
      const restoredRecord = (stored.displayedRecord as CheckRecord | undefined) ?? response.job?.record;
      const restoredRecordMode = (restoredRecord?.result as Record<string, unknown> | undefined)?.mode;
      // Do not show a Ping/TCP/... result while the IP Info tab is selected (or vice versa):
      // it looks like the new mode produced that result.
      if (
        restoredRecord?.tool === labels.whois ||
        (restoredRecord?.tool === labels.check_host &&
          (typeof restoredRecordMode !== "string" || restoredRecordMode === restoredMode))
      )
        setRecord(current => current ?? restoredRecord);
      const supportedHistory = history.filter(item => item.tool === labels.check_host || item.tool === labels.whois);
      setRecent(current =>
        [...current, ...supportedHistory.filter(item => !current.some(saved => saved.id === item.id))].slice(0, 5),
      );
      setReady(true);
    })().catch(cause => {
      if (mounted) {
        setError(String(cause));
        setReady(true);
      }
    });
    return () => {
      mounted = false;
      chrome.storage.onChanged.removeListener(changed);
    };
  }, []);

  useLayoutEffect(() => {
    if (!ready) return;
    const draft: PopupDraft = {
      input,
      whoisInput,
      httpCount,
      httpMethod,
      dohRecordType,
      dohResolver,
      checkHostMode,
      checkHostRecordType,
      checkHostNodes,
      checkHostNodeLimit: checkHostMaxNodes,
      checkHostPort: Number(checkHostPort),
      checkHostRegion,
      tool,
    };
    void chrome.storage.session.set({ [draftKey]: draft });
  }, [
    ready,
    input,
    whoisInput,
    httpCount,
    httpMethod,
    dohRecordType,
    dohResolver,
    checkHostMode,
    checkHostRecordType,
    checkHostNodes,
    checkHostPort,
    checkHostRegion,
    tool,
  ]);

  useEffect(() => {
    progressRef.current?.scrollTo({ top: progressRef.current.scrollHeight });
  }, [progress]);

  useEffect(() => {
    if (!ready || !pendingWhois) return;
    const target = pendingWhois;
    setPendingWhois(null);
    void run("whois", target);
    // Chỉ chạy một lần khi popup được mở từ menu chuột phải.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, pendingWhois]);

  useEffect(() => {
    if (!ready || !pendingCheckHost) return;
    const target = pendingCheckHost;
    setPendingCheckHost(null);
    void run("check_host", target);
    // Chỉ chạy một lần khi popup được mở từ menu chuột phải.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, pendingCheckHost]);

  function scrollToResult() {
    requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  async function run(selectedTool: Tool | null = tool, overrideInput?: string) {
    if (!ready || busy) return;
    cancelRequestedRef.current = false;
    setCancelling(false);
    setError("");
    staleJobRef.current = null;
    setRecord(null);
    setJob(null);
    void chrome.storage.session.remove("displayedRecord");
    let startedJobId: string | null = null;
    if (!selectedTool) {
      setError("Hãy chọn một công cụ trước khi kiểm tra");
      scrollToResult();
      return;
    }
    const sourceInput = overrideInput ?? (selectedTool === "whois" ? whoisInput : input);
    if (selectedTool === "whois" && overrideInput !== undefined) setWhoisInput(overrideInput);
    if (selectedTool === "check_host" && overrideInput !== undefined) setInput(overrideInput);
    let requestInput = sourceInput;
    try {
      if (selectedTool === "http_ping") parseHTTPURL(sourceInput);
      else if (selectedTool === "doh_lookup") dohQuery(sourceInput, dohRecordType);
      else if (selectedTool === "whois") {
        requestInput = parseWhoisDomain(sourceInput);
        if (!whoisApiEndpoint()) throw new Error("Bản build chưa cấu hình WHOIS API endpoint");
      } else if (selectedTool === "check_host") {
        requestInput =
          checkHostMode === "tcp" || checkHostMode === "udp"
            ? buildCheckHostConnectionTarget(checkHostMode, sourceInput, checkHostPort)
            : sourceInput;
        if (checkHostMode === "ip_info") parseIPGeolocationTarget(requestInput);
        else parseCheckHostTarget(checkHostMode, requestInput);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      scrollToResult();
      return;
    }
    setTool(selectedTool);
    setStarting(true);
    scrollToResult();
    try {
      if (selectedTool === "http_ping" && !(await hasHostAccess(parseHTTPURL(sourceInput).href))) {
        throw new Error(missingHostPermissionMessage);
      }
      if (selectedTool === "whois" && !(await hasHostAccess(whoisApiEndpoint()))) {
        throw new Error(missingHostPermissionMessage);
      }
      if (cancelRequestedRef.current) {
        setError("Đã hủy kiểm tra.");
        return;
      }
      const [tab] = selectedTool === "vm_info" ? await chrome.tabs.query({ active: true, currentWindow: true }) : [undefined];
      if (cancelRequestedRef.current) {
        setError("Đã hủy kiểm tra.");
        return;
      }
      const response = (await chrome.runtime.sendMessage({
        type: "toolkit:start-job",
        request: {
          tool: selectedTool,
          input: requestInput,
          httpCount,
          httpMethod,
          dohRecordType,
          dohResolver,
          checkHostMode,
          checkHostRecordType,
          ...(checkHostMode === "dns"
            ? {}
            : {
                checkHostNodes: safeCheckHostNodeCount(checkHostNodes),
                checkHostRegion,
              }),
          tabId: tab?.id,
        },
      })) as { job?: CheckJob; error?: string };
      if (response.error) {
        if (selectedTool === "check_host" && response.error.includes("Công cụ không được hỗ trợ")) {
          throw new Error(
            "Background của extension vẫn đang chạy phiên bản cũ. Hãy nhấn “Tải lại extension” rồi mở lại công cụ.",
          );
        }
        throw new Error(response.error);
      }
      if (selectedTool === "check_host" && response.job?.tool === "check_host" && response.job.protocol !== checkHostProtocol) {
        staleJobRef.current = response.job.id;
        throw new Error("Background của extension vẫn đang chạy phiên bản cũ. Hãy nhấn “Tải lại extension” rồi mở lại công cụ.");
      }
      if (response.job)
        startedJobId = response.job.id;
      if (response.job)
        setJob(current => (current && current.id === response.job?.id && current.status !== "running" ? current : response.job!));
      if (cancelRequestedRef.current && response.job?.status === "running") {
        await chrome.runtime.sendMessage({ type: "toolkit:cancel-job", jobId: response.job.id });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      scrollToResult();
    } finally {
      setStarting(false);
      if (cancelRequestedRef.current && !startedJobId) {
        cancelRequestedRef.current = false;
        setCancelling(false);
      }
    }
  }

  function showRecord(item: CheckRecord) {
    if (busy) return;
    const recordTool = toolForRecord(item);
    if (recordTool !== "check_host" && recordTool !== "whois") return;
    setTool(recordTool);
    setRecord(item);
    setError("");
    void chrome.storage.session.set({ displayedRecord: item });
    requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  async function copyPortalConfig() {
    if (configBusy || busy) return;
    setConfigBusy(true);
    setConfigMessage("");
    setConfigFailed(false);
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id || !tab.url) throw new Error("Không tìm thấy tab Portal đang mở.");
      const config = await copyServiceConfig(tab.id, tab.url);
      setVmConfig(config);
      setConfigMessage("Đã sao chép cấu hình và thông tin kiểm tra vào phiên trình duyệt. Mở trang Tạo computing để dán.");
    } catch (cause) {
      setConfigFailed(true);
      setConfigMessage(cause instanceof Error ? cause.message : "Không thể chuyển cấu hình VM.");
    } finally {
      setConfigBusy(false);
    }
  }

  async function copyCurrentVM() {
    if (copyingCurrentVM) return;
    setCopyingCurrentVM(true);
    setCopiedCurrentVM(false);
    setError("");
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) throw new Error("Không tìm thấy tab chi tiết computing đang mở.");
      const response = (await chrome.runtime.sendMessage({
        type: "toolkit:get-current-vm-info",
        tabId: tab.id,
      })) as { info?: VMInfo; text?: string; error?: string };
      if (response.error) throw new Error(response.error);
      if (!response.info || !response.text) throw new Error("Không có thông tin VM để sao chép.");
      await navigator.clipboard.writeText(response.text);
      const info = response.info;
      const complete = info.vmName && info.vmp && info.host && info.resourcePool && info.group;
      const next: CheckRecord = {
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        tool: labels.vm_info,
        target: info.computingName,
        source: "Tab hiện tại · Portal nội bộ",
        status: complete ? "ok" : "warn",
        result: { ...info },
      };
      setTool("vm_info");
      setRecord(next);
      setRecent(items => [next, ...items.filter(item => item.id !== next.id)].slice(0, 5));
      await chrome.storage.session.set({ displayedRecord: next });
      setCopiedCurrentVM(true);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Không thể lấy và sao chép VM hiện tại.";
      setError(message);
      setCopiedCurrentVM(false);
      throw cause;
    } finally {
      setCopyingCurrentVM(false);
    }
  }

  async function toggleTheme() {
    if (themeBusy) return;
    setThemeBusy(true);
    setThemeError("");
    const next = theme === "light" ? "dark" : "light";
    try {
      const current = await getSettings();
      await chrome.storage.local.set({ settings: { ...current, theme: next } });
      applyTheme(next);
      setTheme(next);
    } catch {
      setThemeError("Không lưu được giao diện. Hãy thử lại.");
    } finally {
      setThemeBusy(false);
    }
  }

  async function cancelCheck() {
    if (!busy || cancelling) return;
    cancelRequestedRef.current = true;
    setCancelling(true);
    if (job?.status !== "running") return;
    try {
      const response = (await chrome.runtime.sendMessage({
        type: "toolkit:cancel-job",
        jobId: job.id,
      })) as { error?: string };
      if (response.error) throw new Error(response.error);
    } catch (cause) {
      cancelRequestedRef.current = false;
      setCancelling(false);
      setError(cause instanceof Error ? cause.message : "Không thể hủy kiểm tra.");
    }
  }

  async function togglePortalTools() {
    if (portalToggleBusy) return;
    setPortalToggleBusy(true);
    try {
      const response = (await chrome.runtime.sendMessage({
        type: "toolkit:set-portal-tools-enabled",
        enabled: !portalToolsEnabled,
      })) as { enabled?: boolean; error?: string };
      if (response.error) throw new Error(response.error);
      setPortalToolsEnabled(response.enabled !== false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể thay đổi hiển thị công cụ Portal.");
    } finally {
      setPortalToggleBusy(false);
    }
  }

  function toolOutput(groupTools: Tool[]) {
    if (!tool || !groupTools.includes(tool)) return null;
    if ((tool === "check_host" || tool === "whois") && !busy && !error && !record) return null;
    const latestProgress = progress.at(-1);
    const liveCheckHostResult = [...progress].reverse().find(item => item.checkHostResult)?.checkHostResult;
    return (
      <div className="tool-group-output" ref={resultRef}>
        {tool !== "check_host" && (
          <div className="source-hint">
            <span className="hint-icon">
              <Globe2 size={15} />
            </span>
            {tool === "vm_info"
              ? "Chỉ đọc tab chi tiết computing của Portal khi bạn nhấn nút"
              : tool === "http_ping"
                ? "Chạy trong trình duyệt · cần cấp quyền host"
                : tool === "doh_lookup"
                  ? "Truy vấn DNS over HTTPS trong trình duyệt"
                  : tool === "whois"
                    ? "Tra cứu tên miền qua WHOIS API"
                    : "Lấy IP Public trực tiếp trong trình duyệt"}
          </div>
        )}
        {tool === "check_host" && busy && (
          <div className="check-host-waiting" role="status">
            <div className="check-host-waiting-heading">
              <span className="check-host-spinner" aria-hidden="true" />
              <div>
                <strong>
                  {checkHostMode === "ip_info" ? "Đang tra cứu thông tin IP" : "Đang kiểm tra từ các node Check‑Host"}
                </strong>
                <small>{latestProgress?.text ?? "Đang khởi tạo yêu cầu kiểm tra..."}</small>
              </div>
              {latestProgress?.total && (
                <b>
                  {latestProgress.completed ?? 0}/{latestProgress.total}
                </b>
              )}
            </div>
            {liveCheckHostResult && <CheckHostResult result={liveCheckHostResult} />}
          </div>
        )}
        {tool !== "check_host" && (busy || (error && progress.length > 0)) && (
          <div className="checking" role="status">
            <div>
              {busy ? `Đang kiểm tra ${labels[tool]}` : `Tiến trình ${labels[tool]} đã dừng`}
              {busy && progress.at(-1)?.total ? ` · ${progress.at(-1)?.completed}/${progress.at(-1)?.total} cổng` : ""}
            </div>
            {progress.length > 0 && (
              <pre ref={progressRef} className="live-output" aria-label="Kết quả trong quá trình chạy">
                {progress.map(item => item.text).join("\n")}
              </pre>
            )}
          </div>
        )}
        {error && (
          <div className="error" role="alert">
            <div>{error}</div>
            {tool === "vm_info" && (
              <button type="button" className="retry-vm" disabled={busy} onClick={() => void run("vm_info")}>
                <RotateCw size={14} /> Thử lại
              </button>
            )}
            {tool === "whois" && (
              <button
                type="button"
                className="retry-vm"
                disabled={busy}
                onClick={() => void run("whois")}
              >
                <RotateCw size={14} /> Thử lại
              </button>
            )}
            {tool === "check_host" && error.includes("Background của extension") && (
              <button type="button" className="retry-vm" disabled={busy} onClick={() => chrome.runtime.reload()}>
                <RotateCw size={14} /> Tải lại extension
              </button>
            )}
            {tool === "check_host" && error.includes("IPGeolocation.io API key") && (
              <a className="retry-vm" href="options.html#preferences" target="_blank" rel="noreferrer">
                <Settings2 size={14} /> Mở cài đặt API key
              </a>
            )}
            {error.includes("Chưa cấp quyền truy cập host") && (
              <a className="retry-vm" href="options.html#portal-access" target="_blank" rel="noreferrer">
                <Settings2 size={14} /> Mở cài đặt quyền
              </a>
            )}
          </div>
        )}
        {record && (
          <Result
            record={record}
            onCopyCurrentVM={record.tool === labels.vm_info ? copyCurrentVM : undefined}
            copyingCurrentVM={copyingCurrentVM}
            copiedCurrentVM={copiedCurrentVM}
          />
        )}
      </div>
    );
  }

  if (!ready)
    return (
      <main className="popup">
        <p role="status">Đang khôi phục phiên kiểm tra...</p>
      </main>
    );

  return (
    <main className={`popup${activeTab === "password" ? " has-password-tab" : ""}`}>
      <header className="popup-header">
        <div className="popup-brand">
          <img src="/icons/icon-32.png" width="24" height="24" alt="" />
          <strong>LongVanSupport Toolkit</strong>
          <button
            type="button"
            className={`portal-tools-toggle ${portalToolsEnabled ? "is-enabled" : "is-disabled"}`}
            role="switch"
            aria-checked={portalToolsEnabled}
            aria-label="Hiển thị công cụ trên Portal"
            title={portalToolsEnabled ? "Ẩn toàn bộ công cụ được chèn trên Portal" : "Hiện lại công cụ trên Portal"}
            disabled={portalToggleBusy}
            onClick={() => void togglePortalTools()}
          >
            <span className="portal-tools-toggle-label">Portal</span>
            <span className="portal-tools-toggle-state">{portalToolsEnabled ? "Enable" : "Disable"}</span>
            <span className="portal-tools-toggle-track" aria-hidden="true">
              <span className="portal-tools-toggle-thumb" />
            </span>
          </button>
        </div>
        <button type="button" role="switch" className={`popup-theme-toggle is-${theme}`}
          aria-checked={theme === "dark"} aria-label="Giao diện tối"
          title={theme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
          disabled={themeBusy} onClick={() => void toggleTheme()}>
          <Sun size={12} aria-hidden="true" />
          <Moon size={12} aria-hidden="true" />
          <span className="popup-theme-thumb" aria-hidden="true" />
        </button>
        <a className="popup-settings" href="options.html" target="_blank" rel="noreferrer">
          <Settings2 size={16} /> Cài đặt
        </a>
      </header>
      {themeError && <p role="alert" className="popup-theme-error">{themeError}</p>}
      <nav className="popup-tabs" role="tablist" aria-label="Chức năng">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "auth"}
          className={activeTab === "auth" ? "active" : ""}
          onClick={() => setActiveTab("auth")}
        >
          <KeyRound size={18} /> Authenticator
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "tools"}
          className={activeTab === "tools" ? "active" : ""}
          onClick={() => setActiveTab("tools")}
        >
          <Wrench size={18} /> Công cụ
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "monitor"}
          className={activeTab === "monitor" ? "active" : ""}
          onClick={() => setActiveTab("monitor")}
        >
          <BellRing size={18} /> Theo dõi
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "password"}
          className={activeTab === "password" ? "active" : ""}
          onClick={() => setActiveTab("password")}
        >
          <LockKeyhole size={18} /> Mật khẩu
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "tags"}
          className={activeTab === "tags" ? "active" : ""}
          onClick={() => setActiveTab("tags")}
        >
          <Tags size={18} /> Tag
        </button>
      </nav>
      {activeTab === "tools" ? (
        <div className="main-content check-host-tab">
          <section className="check-host-workspace" aria-label="Check-Host">
            <div className="check-host-mode-tabs" role="tablist" aria-label="Kiểu kiểm tra">
              {toolOrder.map(id => {
                if (id === "whois") {
                  const selected = !showIpCalculator && tool === "whois";
                  return (
                    <button
                      type="button"
                      role="tab"
                      key="whois"
                      aria-selected={selected}
                      disabled={busy}
                      className={selected ? "is-selected" : ""}
                      onClick={() => {
                        setShowIpCalculator(false);
                        setTool("whois");
                        setError("");
                        setRecord(null);
                      }}
                    >
                      <strong>Whois</strong>
                    </button>
                  );
                }
                const item = checkHostModeDetails[id];
                const selected = !showIpCalculator && tool === "check_host" && checkHostMode === id;
                return (
                  <button
                    type="button"
                    role="tab"
                    key={id}
                    aria-selected={selected}
                    disabled={busy}
                    className={selected ? "is-selected" : ""}
                    onClick={() => {
                      setShowIpCalculator(false);
                      setCheckHostMode(id);
                      setTool("check_host");
                      setError("");
                      setRecord(null);
                    }}
                  >
                    <strong>{item.label}</strong>
                  </button>
                );
              })}
              <button
                type="button"
                role="tab"
                aria-selected={showIpCalculator}
                className={showIpCalculator ? "is-selected" : ""}
                onClick={() => {
                  setShowIpCalculator(true);
                  setError("");
                  setRecord(null);
                }}
              >
                <strong>IP Subnet</strong>
              </button>
            </div>

            {showIpCalculator ? (
              <section className="ip-subnet-calculator" aria-label="Tính toán subnet IPv4">
                <div className="ip-subnet-input-row">
                  <div>
                    <label htmlFor="ip-subnet-input">IPv4 / địa chỉ mạng</label>
                    <input
                        id="ip-subnet-input"
                        type="text"
                        inputMode="text"
                        placeholder="192.168.1.10 hoặc 192.168.1.10/24"
                        value={ipCalculatorInput}
                        onChange={event => setIpCalculatorInput(event.target.value)}
                        onKeyDown={event => { if (event.key === "Enter") calculateSubnet(); }}
                      />
                  </div>
                  <div>
                    <label htmlFor="ip-subnet-prefixes">CIDR nhanh (có thể nhập nhiều)</label>
                    <input
                      id="ip-subnet-prefixes"
                      type="text"
                      inputMode="text"
                      placeholder="24 25 26"
                      value={ipCalculatorPrefixes}
                      onChange={event => setIpCalculatorPrefixes(event.target.value)}
                      onKeyDown={event => { if (event.key === "Enter") calculateSubnet(); }}
                    />
                  </div>
                  <div className="ip-subnet-prefix-shortcuts" aria-label="CIDR phổ biến">
                    {[24, 25, 26].map(prefix => (
                      <button key={prefix} type="button" onClick={() => {
                        const values = ipCalculatorPrefixes.split(/[\s,;]+/).filter(Boolean);
                        const value = String(prefix);
                        setIpCalculatorPrefixes(values.includes(value) ? values.filter(item => item !== value).join(" ") : [...values, value].join(" "));
                      }}>/{prefix}</button>
                    ))}
                  </div>
                  <div className="ip-subnet-calculate-action">
                    <button type="button" className="inline-check" onClick={calculateSubnet}>
                      Tính subnet <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
                <p className="ip-subnet-hint">Nhập một IPv4, sau đó nhập một hoặc nhiều prefix CIDR, ví dụ 24 25 26 để so sánh nhanh.</p>
                {ipCalculatorError && <p className="ip-subnet-error" role="alert">{ipCalculatorError}</p>}
                {ipCalculatorResults.length > 0 && (
                  <div className="ip-subnet-result" aria-live="polite">
                    <div className="ip-subnet-result-heading">
                      <strong>{ipCalculatorResults.length > 1 ? `${ipCalculatorResults.length} phương án subnet` : "Kết quả subnet"}</strong>
                      <button type="button" onClick={() => void copySubnetResult()}>
                        <ClipboardCopy size={14} /> {ipCalculatorCopied ? "Đã sao chép" : "Sao chép"}
                      </button>
                    </div>
                    <div className="ip-subnet-result-cards">
                      {ipCalculatorResults.map(result => (
                        <article className="ip-subnet-result-card" key={result.prefix}>
                          <div className="ip-subnet-result-line ip-subnet-result-line-primary">
                            <div><span>IP / CIDR</span><strong>{result.address}/{result.prefix}</strong></div>
                            <div><span>Subnet mask</span><strong>{result.subnetMask}</strong></div>
                            <div><span>Network</span><strong>{result.network}</strong></div>
                            <div><span>Broadcast</span><strong>{result.broadcast}</strong></div>
                          </div>
                          <div className="ip-subnet-result-line ip-subnet-result-line-secondary">
                            <div className="ip-subnet-host-range"><span>Dải host</span><strong>{result.firstHost} – {result.lastHost}</strong></div>
                            <div><span>Tổng IP</span><strong>{result.totalAddresses.toLocaleString("vi-VN")}</strong></div>
                            <div><span>Host dùng được</span><strong>{result.usableHosts.toLocaleString("vi-VN")}</strong></div>
                          </div>
                        </article>
                      ))}
                    </div>
                    {ipCalculatorResults.length === 1 && (
                      <p className="ip-subnet-meta">Wildcard: {ipCalculatorResults[0].wildcardMask} · Lớp {ipCalculatorResults[0].addressClass} · {ipCalculatorResults[0].scope}</p>
                    )}
                  </div>
                )}
              </section>
            ) : (
            <>
            <div className="check-host-target-card">
              {/* <label htmlFor="target">
                {checkHostMode === "http" ? "DOMAIN HOẶC URL" : checkHostMode === "ip_info" ? "ĐỊA CHỈ IP" : "DOMAIN HOẶC IP"}
              </label> */}
              <div className="input-wrap">
                {tool === "whois" ? <Globe2 size={18} /> : <Search size={18} />}
                <input
                  id="target"
                  aria-label={tool === "whois" ? "Nhập tên miền cần tra cứu WHOIS" : "Nhập domain hoặc IP"}
                  placeholder={inputPlaceholder}
                  value={tool === "whois" ? whoisInput : input}
                  onChange={event => (tool === "whois" ? setWhoisInput(event.target.value) : setInput(event.target.value))}
                  onKeyDown={event => {
                    if (event.key === "Enter") void run(tool === "whois" ? "whois" : "check_host");
                  }}
                />
                <button
                  type="button"
                  className={`inline-check${busy ? " is-cancel" : ""}`}
                  disabled={cancelling}
                  aria-label={busy ? "Hủy kiểm tra đang chạy" : "Bắt đầu kiểm tra"}
                  onClick={() => busy ? void cancelCheck() : void run(tool === "whois" ? "whois" : "check_host")}
                >
                  {busy
                    ? <><X size={15} /> {cancelling ? "Đang hủy..." : "Hủy"}</>
                    : <>{tool === "whois" ? "Tra cứu" : "Kiểm tra"} <ArrowRight size={14} /></>}
                </button>
              </div>
              {tool === "whois" && <p className="whois-hint">Bôi đen tên miền, nhấn chuột phải và chọn “Tra cứu WHOIS nhanh”.</p>}

              {tool !== "whois" && checkHostMode !== "ip_info" && (
                <div
                  className={`check-host-settings ${
                    checkHostMode === "tcp" || checkHostMode === "udp" ? "has-port" : checkHostMode === "dns" ? "record-only" : ""
                  }`}
                >
                  {checkHostMode !== "dns" && (
                    <div>
                      <label htmlFor="check-host-nodes">SỐ NODE</label>
                      <div className="check-host-stepper">
                        <button
                          type="button"
                          aria-label="Giảm số node"
                          disabled={busy || checkHostNodes <= 1}
                          onClick={() => setCheckHostNodes(value => Math.max(1, safeCheckHostNodeCount(value) - 1))}
                        >
                          −
                        </button>
                        <input
                          id="check-host-nodes"
                          type="number"
                          min={1}
                          max={checkHostMaxNodes}
                          step={1}
                          value={checkHostNodes}
                          onChange={event => setCheckHostNodes(Number(event.target.value))}
                        />
                        <button
                          type="button"
                          aria-label="Tăng số node"
                          disabled={busy || checkHostNodes >= checkHostMaxNodes}
                          onClick={() =>
                            setCheckHostNodes(value => Math.min(checkHostMaxNodes, safeCheckHostNodeCount(value) + 1))
                          }
                        >
                          +
                        </button>
                      </div>
                    </div>
                  )}
                  {(checkHostMode === "tcp" || checkHostMode === "udp") && (
                    <div>
                      <label htmlFor="check-host-port">CỔNG</label>
                      <input
                        id="check-host-port"
                        className="check-host-port-input"
                        type="number"
                        min={1}
                        max={65535}
                        step={1}
                        inputMode="numeric"
                        aria-label={`Cổng ${checkHostMode.toUpperCase()}`}
                        value={checkHostPort}
                        disabled={busy}
                        onChange={event => setCheckHostPort(event.target.value)}
                        onKeyDown={event => {
                          if (event.key === "Enter") void run("check_host");
                        }}
                      />
                    </div>
                  )}
                  {checkHostMode === "dns" && (
                    <div>
                      <label htmlFor="check-host-record-type">LOẠI RECORD</label>
                      <select
                        id="check-host-record-type"
                        value={checkHostRecordType}
                        disabled={busy}
                        onChange={event => setCheckHostRecordType(event.target.value as CheckHostRecordType)}
                      >
                        {checkHostRecordTypes.map(type => (
                          <option key={type} value={type}>
                            {checkHostRecordTypeLabels[type]}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {checkHostMode !== "dns" && (
                    <div>
                      <label htmlFor="check-host-region">KHU VỰC NODE</label>
                      <select
                        id="check-host-region"
                        value={checkHostRegion}
                        disabled={busy}
                        onChange={event => setCheckHostRegion(event.target.value as CheckHostRegion)}
                      >
                        {checkHostRegions.map(region => (
                          <option key={region} value={region}>
                            {checkHostRegionLabels[region]}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}
            </div>

            {toolOutput(["check_host", "whois"])}
            </>)}
          </section>

          {isServicePage && (
            <section className="vm-transfer" aria-label="Sao chép cấu hình từ trang Dịch vụ">
              <div className="vm-transfer-title">
                CẤU HÌNH VM <span>PORTAL</span>
              </div>
              <p>
                Lấy OS, CORE, RAM, Internet và STORAGE để dán VM; Site Provider chỉ dùng đối chiếu Khu vực. Không lấy IP hoặc
                Backup.
              </p>
              {vmConfig && (
                <p>
                  Đã lưu tạm: {vmConfig.cpu} Core · {vmConfig.ramGB} GB RAM · {vmConfig.internetMbps} Mb/s · {vmConfig.diskGB} GB{" "}
                  {vmConfig.diskType.replace("_STORAGE", "")} · OS: {vmConfig.os || vmConfig.osId || "Không có"} · Loại dịch vụ:{" "}
                  {vmConfig.serviceType || vmConfig.serviceTypeId || "Không có"} · Site Provider:{" "}
                  {vmConfig.siteProvider || vmConfig.siteProviderId || "Không có"}
                  {buildVmName(vmConfig.ownerName, vmConfig.serviceCode)
                    ? ` · Tên VM: ${buildVmName(vmConfig.ownerName, vmConfig.serviceCode)}`
                    : ""}
                  .
                </p>
              )}
              <button type="button" disabled={configBusy || busy} onClick={() => void copyPortalConfig()}>
                <ClipboardCopy size={15} /> {configBusy ? "Đang sao chép..." : "Sao chép thông số"}
              </button>
              {configMessage && (
                <p
                  className={`vm-transfer-message${configFailed ? " vm-transfer-error" : ""}`}
                  role={configFailed ? "alert" : "status"}
                >
                  {configMessage}
                </p>
              )}
            </section>
          )}

          <div className="section-title history-title">
            <span>GẦN ĐÂY</span>
            <button
              className="history-link"
              onClick={() => {
                void chrome.windows
                  .getCurrent()
                  .then(w => chrome.sidePanel.open({ windowId: w.id! }))
                  .catch(() => chrome.tabs.create({ url: chrome.runtime.getURL("sidepanel.html") }));
              }}
            >
              Xem tất cả <ArrowRight size={13} />
            </button>
          </div>
          {checkHostRecent.length ? (
            checkHostRecent.map(item => (
              <HistoryItem key={item.id} record={item} selected={record?.id === item.id} onClick={() => showRecord(item)} />
            ))
          ) : (
            <p className="empty">
              <Clock3 size={16} /> Chưa có lượt kiểm tra nào.
            </p>
          )}
        </div>
      ) : activeTab === "password" ? (
        <div className="password-tab-content">
          <PasswordGenerator standalone />
        </div>
      ) : activeTab === "tags" ? (
        <TagElements />
      ) : activeTab === "monitor" ? (
        <PortalMonitor />
      ) : (
        <Authenticator />
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
