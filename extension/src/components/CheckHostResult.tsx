import { ExternalLink } from "lucide-react";
import { checkHostModes, type CheckHostMode, type CheckHostNodeResult } from "../services/network/check-host";
import { IPInfoResult } from "./IPInfoResult";

const stateLabels: Record<CheckHostNodeResult["state"], string> = {
  ok: "OK",
  warn: "Có lỗi",
  fail: "Lỗi",
  pending: "Đang chờ",
};

function nodesOf(result: Record<string, unknown>): CheckHostNodeResult[] {
  if (!Array.isArray(result.nodes)) return [];
  return result.nodes.filter(
    (node): node is CheckHostNodeResult =>
      Boolean(node) && typeof node === "object" && typeof (node as CheckHostNodeResult).id === "string",
  );
}

function modeOf(value: unknown): CheckHostMode {
  return typeof value === "string" && checkHostModes.includes(value as CheckHostMode) ? (value as CheckHostMode) : "ping";
}

function countryFlag(countryCode: string): string {
  const code = countryCode.toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return "";
  return String.fromCodePoint(...[...code].map(character => 127397 + character.charCodeAt(0)));
}

function formatMilliseconds(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return "—";
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function formatRTT(node: CheckHostNodeResult): string {
  if (node.minLatencyMs === undefined || node.avgLatencyMs === undefined || node.maxLatencyMs === undefined) return "—";
  return (
    `${formatMilliseconds(node.minLatencyMs)} / ${formatMilliseconds(node.avgLatencyMs)} / ` +
    `${formatMilliseconds(node.maxLatencyMs)} ms`
  );
}

function formatSeconds(milliseconds: number | undefined): string {
  return milliseconds === undefined ? "—" : `${(milliseconds / 1000).toFixed(3)} s`;
}

function LocationCell({ node }: { node: CheckHostNodeResult }) {
  const flag = countryFlag(node.countryCode);
  return (
    <td className="check-host-node">
      <strong>
        {flag && <span aria-hidden="true">{flag} </span>}
        {[node.country, node.city].filter(Boolean).join(", ")}
      </strong>
      <small>{[node.id, node.asn].filter(Boolean).join(" · ")}</small>
    </td>
  );
}

function StateCell({ node, text }: { node: CheckHostNodeResult; text?: string }) {
  return (
    <td>
      <span className={`check-host-state is-${node.state}`}>{text ?? stateLabels[node.state]}</span>
    </td>
  );
}

function PingCells({ node }: { node: CheckHostNodeResult }) {
  const result = node.sent === undefined ? stateLabels[node.state] : `${node.received ?? 0} / ${node.sent}`;
  return (
    <>
      <StateCell node={node} text={result} />
      <td className="check-host-rtt-cell">{formatRTT(node)}</td>
      <td className="check-host-address-cell">{node.address ?? "—"}</td>
    </>
  );
}

function HTTPCells({ node }: { node: CheckHostNodeResult }) {
  const code = node.statusCode === undefined ? "—" : `${node.statusCode}${node.statusText ? ` (${node.statusText})` : ""}`;
  return (
    <>
      <StateCell node={node} />
      <td className="check-host-code-cell">{code}</td>
      <td className="check-host-time-cell">{formatSeconds(node.latencyMs)}</td>
      <td className="check-host-address-cell">{node.address ?? "—"}</td>
    </>
  );
}

function TCPCells({ node }: { node: CheckHostNodeResult }) {
  return (
    <>
      <StateCell node={node} text={node.message} />
      <td className="check-host-time-cell">{formatSeconds(node.latencyMs)}</td>
      <td className="check-host-address-cell">{node.address ?? "—"}</td>
    </>
  );
}

function UDPCells({ node }: { node: CheckHostNodeResult }) {
  return (
    <>
      <StateCell node={node} text={node.message} />
      <td className="check-host-address-cell">{node.address ?? "—"}</td>
    </>
  );
}

function DNSCells({ node }: { node: CheckHostNodeResult }) {
  return (
    <>
      <td className="check-host-record-cell">
        {node.records?.length ? (
          node.records.map(record => <span key={record}>{record}</span>)
        ) : (
          <span className={`check-host-state is-${node.state}`}>{node.message ?? stateLabels[node.state]}</span>
        )}
      </td>
      <td className="check-host-ttl-cell">{node.ttl === undefined ? "—" : `${node.ttl} s`}</td>
    </>
  );
}

function Headers({ mode }: { mode: CheckHostMode }) {
  if (mode === "ping") {
    return (
      <tr>
        <th>VỊ TRÍ</th>
        <th>KẾT QUẢ</th>
        <th>RTT MIN / AVG / MAX</th>
        <th>ĐỊA CHỈ IP</th>
      </tr>
    );
  }
  if (mode === "http") {
    return (
      <tr>
        <th>VỊ TRÍ</th>
        <th>KẾT QUẢ</th>
        <th>MÃ PHẢN HỒI</th>
        <th>THỜI GIAN</th>
        <th>ĐỊA CHỈ IP</th>
      </tr>
    );
  }
  if (mode === "tcp") {
    return (
      <tr>
        <th>VỊ TRÍ</th>
        <th>KẾT QUẢ</th>
        <th>THỜI GIAN</th>
        <th>ĐỊA CHỈ IP</th>
      </tr>
    );
  }
  if (mode === "udp") {
    return (
      <tr>
        <th>VỊ TRÍ</th>
        <th>KẾT QUẢ</th>
        <th>ĐỊA CHỈ IP</th>
      </tr>
    );
  }
  return (
    <tr>
      <th>VỊ TRÍ</th>
      <th>RECORD</th>
      <th>TTL THẤP NHẤT</th>
    </tr>
  );
}

function ResultCells({ mode, node }: { mode: CheckHostMode; node: CheckHostNodeResult }) {
  if (mode === "ping") return <PingCells node={node} />;
  if (mode === "http") return <HTTPCells node={node} />;
  if (mode === "tcp") return <TCPCells node={node} />;
  if (mode === "udp") return <UDPCells node={node} />;
  return <DNSCells node={node} />;
}

export function CheckHostResult({ result }: { result: Record<string, unknown> }) {
  const nodes = nodesOf(result);
  const mode = modeOf(result.mode);
  if (mode === "ip_info") return <IPInfoResult result={result} />;
  const links = Array.isArray(result.permanentLinks)
    ? result.permanentLinks.filter((link): link is string => typeof link === "string" && Boolean(link))
    : typeof result.permanentLink === "string" && result.permanentLink
      ? [result.permanentLink]
      : [];
  return (
    <div className="check-host-result">
      <div className="check-host-report-meta">
        <span>{nodes.length} node kiểm tra</span>
        {mode != "dns" &&
          links.map((link, index) => (
            <a key={link} href={link} target="_blank" rel="noreferrer">
              {links.length === 1 ? "Liên kết báo cáo" : `Báo cáo ${index + 1}`} <ExternalLink size={11} />
            </a>
          ))}
      </div>
      <div className="check-host-table-wrap">
        <table className={`check-host-table mode-${mode}`}>
          <thead>
            <Headers mode={mode} />
          </thead>
          <tbody>
            {nodes.map(node => (
              <tr key={node.id}>
                <LocationCell node={node} />
                <ResultCells mode={mode} node={node} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
