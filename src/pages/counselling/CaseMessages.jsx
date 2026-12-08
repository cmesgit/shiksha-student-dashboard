// CaseMessages — the thread with this appointment's counsellor (decision
// D2). The server owns every rule (who, when it's open, length, rate), so
// this renders `closed_reason` and any refusal's `detail` verbatim instead of
// guessing. Polls every 20s only while it's on screen.

import { useCallback, useEffect, useRef, useState } from "react";
import { getCaseMessages, sendCaseMessage } from "../../api/counsellingService";

const fmt = (iso) => new Date(iso).toLocaleString("en-IN", {
  day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true,
});

export default function CaseMessages({ appointmentId }) {
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef(null);

  const load = useCallback(() => getCaseMessages(appointmentId)
    .then(setData)
    .catch((e) => setError(e?.response?.data?.detail || "Couldn't load messages.")), [appointmentId]);

  useEffect(() => {
    load();
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest" }); }, [data?.results?.length]);

  const send = async () => {
    const body = draft.trim();
    if (!body) return;
    setBusy(true); setError("");
    try {
      const msg = await sendCaseMessage(appointmentId, body);
      setData((d) => ({ ...d, results: [...(d?.results || []), msg] }));
      setDraft("");
    } catch (e) {
      setError(e?.response?.data?.detail || "Couldn't send — please try again.");
    }
    setBusy(false);
  };

  if (data === null && !error) return <div className="mc-skel" style={{ height: 90 }} />;
  const list = data?.results || [];
  return (
    <div className="mc-msgs">
      <div className="mc-msgs-list">
        {list.length === 0 && <div className="mc-msgs-empty">No messages yet. Ask {data?.counterpart || "your counsellor"} anything before or after your session.</div>}
        {list.map((m) => (
          <div key={m.id} className={`mc-msg${m.mine ? " mc-msg--mine" : ""}`}>
            <div className="mc-msg-body">{m.body}</div>
            <div className="mc-msg-meta">{fmt(m.created_at)}</div>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      {error && <div className="mc-error">{error}</div>}
      {data?.closed_reason ? (
        <div className="mc-msgs-closed">{data.closed_reason}</div>
      ) : (
        <div className="mc-msgs-compose">
          <textarea className="mc-textarea" rows={2} maxLength={2000} value={draft}
            placeholder={`Message ${data?.counterpart || "your counsellor"}`}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send(); }} />
          <button className="mc-btn" disabled={busy || !draft.trim()} onClick={send}>
            {busy ? "Sending…" : "Send"}
          </button>
        </div>
      )}
    </div>
  );
}
