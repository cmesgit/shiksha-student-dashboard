// skill/SkillSessions.jsx — Skill Dev Student.dc.html dc:601-647 (list) +
// dc:754-798 (cancel / rate modals).

import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Avatar } from "./SkillUI";
import { useAuth } from "../contexts/AuthContext";
import { LoadingState, EmptyState } from "../components/StateViews";
import SkillReviewModal from "../components/SkillReviewModal";
import SkillModal from "../components/SkillModal";
import { useSkillToast } from "../components/useSkillToast";
import * as AV from "./availability";
import "../styles/skillSessions.css";

// "lapsed" = the slot passed without the session being held (the backend's
// skills/tasks.lapse_unheld_sessions closes these out). Before that status
// existed they stayed "confirmed" and sat in Upcoming forever.
const STATUS_LABEL = {
  requested: "Requested",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
  completed: "Completed",
  lapsed: "Didn't take place",
};

/* Cancellation policy (backend skills/cancellation.py). Every decision —
   free or late, what is still allowed — comes from the server's fields on
   each session (`late_if_cancelled`, `can_cancel`, `can_reschedule`,
   `can_report_no_show`, `refund_due`…). This screen used to compute a
   hard-coded 12-hour window itself and promise a free reschedule that did
   not exist; now the window is each teacher's own and the reschedule is
   real. */
const fmtWhen = (iso) => (iso
  ? new Date(iso).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })
  : "");

/** One line under a cancelled / not-held session saying what happened. */
function outcomeNote(s) {
  if (s.teacher_no_show) return "You reported that the teacher didn't join. It counts against them.";
  if (s.status !== "cancelled") return null;
  if (s.cancelled_by === "expert") return "Cancelled by the teacher.";
  if (s.cancelled_by === "learner") {
    return s.late_cancel
      ? "You cancelled inside the teacher's notice window — a late cancellation."
      : "You cancelled with enough notice — no penalty.";
  }
  return null;
}

export default function SkillSessions({ setTab = () => {} }) {
  const { api } = useAuth();
  const navigate = useNavigate();
  const showToast = useSkillToast();

  const [tab, setLocalTab] = useState("upcoming");
  const [upcoming, setUpcoming] = useState([]);
  const [past, setPast] = useState([]);
  const [reschedule, setReschedule] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rateFor, setRateFor] = useState(null);
  const [cancelFor, setCancelFor] = useState(null);
  const [moveFor, setMoveFor] = useState(null);
  const [noShowFor, setNoShowFor] = useState(null);
  const [standing, setStanding] = useState(null);

  const load = useCallback((quiet = false) => {
    if (!quiet) setLoading(true);
    Promise.all([
      api.get("/skill/student/dashboard/"),
      api.get("/skill/my-sessions/"),
    ])
      .then(([dash, sessions]) => {
        setUpcoming(dash.data.upcoming_sessions || []);
        setPast(dash.data.past_sessions || []);
        setStanding(dash.data.booking_standing || null);
        const awaiting = (Array.isArray(sessions.data) ? sessions.data : [])
          .find((s) => s.status === "needs_reconfirmation");
        setReschedule(awaiting || null);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [api]);

  useEffect(() => {
    // load()'s setState calls all happen inside its own .then()/.finally()
    // callbacks once the request settles, never synchronously in this effect
    // body — a standard mount-fetch, not the cascading-render pattern this
    // rule targets. (The linter's static analysis can't see across the
    // async boundary; CancelModal/RateModal below use the identical
    // shape unflagged.)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load(true);
    const id = setInterval(() => load(true), 15000);
    return () => clearInterval(id);
  }, [load]);

  const joinSession = (sessionId) => navigate(`/skill-session/live/${sessionId}`);

  const resolveReschedule = async (accept) => {
    if (!reschedule) return;
    try {
      await api.post(`/skill/sessions/${reschedule.id}/${accept ? "confirm-reschedule" : "decline-reschedule"}/`);
      showToast(accept ? "New time accepted." : "Kept your original time.");
      load(true);
    } catch {
      showToast("Couldn't update — please try again.");
    }
  };

  const confirmRefund = async (s) => {
    try {
      await api.post(`/skill/sessions/${s.session_id || s.id}/refund-received/`);
      showToast("Thanks — the teacher has been told.");
      load(true);
    } catch (e) {
      showToast(e?.response?.data?.detail || "Couldn't save that — please try again.");
    }
  };

  const rows = tab === "upcoming" ? upcoming : past;

  return (
    <div className="ss-screen">
      <SkillReviewModal onDone={() => load(true)} />

      <StandingBanner standing={standing} />

      <div className="ss-seg">
        <button className={`ss-seg__btn ${tab === "upcoming" ? "is-active" : ""}`} onClick={() => setLocalTab("upcoming")}>Upcoming</button>
        <button className={`ss-seg__btn ${tab === "past" ? "is-active" : ""}`} onClick={() => setLocalTab("past")}>Past</button>
      </div>

      {loading ? (
        <LoadingState label="Loading sessions" />
      ) : rows.length === 0 ? (
        <EmptyState
          plain
          icon="video"
          title={tab === "upcoming" ? "No upcoming sessions" : "No past sessions yet"}
          message={
            tab === "upcoming"
              ? "Book a session with an expert and it'll show up here until it's confirmed."
              : "Sessions you've finished move here, so you can review notes or book a follow-up."
          }
          action={tab === "upcoming" ? { label: "Explore tutors", onClick: () => setTab("explore") } : undefined}
        />
      ) : (
        <div className="ss-rows">
          {rows.map((s) => {
            const resched = tab === "upcoming" && reschedule && reschedule.id === s.id;
            return (
              <div className={`ss-row ${s.status === "cancelled" ? "ss-tag--cancelled-row" : ""}`} key={s.id}>
                <Avatar name={s.expert_name} img={s.expert_img} size={46} />
                <div className="ss-body">
                  <div className="ss-topic">{s.topic}</div>
                  <div className="ss-meta">
                    with {s.expert_name} · {s.when}
                    {s.status !== "cancelled" && (
                      <> · ₹{s.amount_rupees} {s.payment_status === "paid" ? "· Paid ✓" : "· Payment pending"}</>
                    )}
                  </div>
                </div>
                <span className={`ss-tag ss-tag--${s.status}`}>{STATUS_LABEL[s.status] || s.status}</span>

                {tab === "upcoming" ? (
                  <>
                    {(s.live || s.joinable) && !s.can_report_no_show && (
                      <button className="ss-btn ss-btn--join" onClick={() => joinSession(s.session_id || s.id)}>Join session</button>
                    )}
                    {s.can_report_no_show && (
                      <button className="ss-btn ss-btn--cancel" onClick={() => setNoShowFor(s)}>Teacher didn't join?</button>
                    )}
                    {s.can_reschedule && (
                      <button className="ss-btn ss-btn--keep" onClick={() => setMoveFor(s)}>Change time</button>
                    )}
                    {s.can_cancel && (
                      <button className="ss-btn ss-btn--cancel" onClick={() => setCancelFor(s)}>Cancel</button>
                    )}
                  </>
                ) : s.refund_due && !s.refund_received_at ? (
                  <button className="ss-btn ss-btn--accept" onClick={() => confirmRefund(s)}>I got my refund</button>
                ) : s.can_report_no_show ? (
                  <button className="ss-btn ss-btn--cancel" onClick={() => setNoShowFor(s)}>Teacher didn't join?</button>
                ) : s.status === "cancelled" ? (
                  <span className="ss-lapsedNote">{s.refund_received_at ? "Refunded" : "Cancelled"}</span>
                ) : s.status === "lapsed" ? (
                  /* Nothing to rate — this session never happened. Offering
                     "Rate session" here would be insulting and would let a
                     no-show drag down the expert's rating. */
                  <span className="ss-lapsedNote">Not held</span>
                ) : s.reviewed ? (
                  <span className="ss-myStars">★★★★★</span>
                ) : (
                  <button className="ss-btn ss-btn--rate" onClick={() => setRateFor(s)}>Rate session</button>
                )}

                {outcomeNote(s) && (
                  <div className="ss-outcome">
                    {outcomeNote(s)}
                    {s.refund_due && !s.refund_received_at && " The teacher has been asked to refund your payment."}
                  </div>
                )}
                {/* Only promise a free deadline that is still ahead — once inside
                    the window, say so instead (QA on dev showed a deadline that
                    had already passed). */}
                {tab === "upcoming" && s.can_cancel && s.free_cancel_until && (
                  <div className="ss-outcome ss-outcome--quiet">
                    {s.late_if_cancelled
                      ? `Inside the ${s.notice_hours}-hour notice window — cancelling now counts as late.`
                      : `Free cancellation until ${fmtWhen(s.free_cancel_until)} (${s.notice_hours}-hour notice).`}
                  </div>
                )}

                {resched && (
                  <div className="ss-reschedPanel">
                    <div className="ss-reschedTitle">Reschedule requested</div>
                    <div className="ss-reschedLine">
                      {s.expert_name} proposed a new time: <strong>{reschedule.proposed_scheduled_for
                        ? new Date(reschedule.proposed_scheduled_for).toLocaleString("en-IN", { weekday: "short", hour: "numeric", minute: "2-digit" })
                        : "a new time"}</strong>
                    </div>
                    {reschedule.reschedule_reason && <div className="ss-reschedReason">&ldquo;{reschedule.reschedule_reason}&rdquo;</div>}
                    <div className="ss-reschedActions">
                      <button className="ss-btn ss-btn--accept" onClick={() => resolveReschedule(true)}>Accept new time</button>
                      <button className="ss-btn ss-btn--keep" onClick={() => resolveReschedule(false)}>Keep current time</button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {cancelFor && (
        <CancelModal
          session={cancelFor}
          api={api}
          onClose={() => setCancelFor(null)}
          onCancelled={() => { setCancelFor(null); showToast("Session cancelled."); load(true); }}
          onMoved={() => { setCancelFor(null); showToast("Session moved. The teacher has been told."); load(true); }}
        />
      )}

      {moveFor && (
        <MoveModal
          session={moveFor}
          api={api}
          onClose={() => setMoveFor(null)}
          onMoved={() => { setMoveFor(null); showToast("Session moved. The teacher has been told."); load(true); }}
        />
      )}

      {noShowFor && (
        <NoShowModal
          session={noShowFor}
          api={api}
          onClose={() => setNoShowFor(null)}
          onDone={() => { setNoShowFor(null); showToast("Reported. Thanks for letting us know."); load(true); }}
        />
      )}

      {rateFor && (
        <RateModal
          session={rateFor}
          api={api}
          onClose={() => setRateFor(null)}
          onSaved={() => {
            setPast((list) => list.map((x) => (x.id === rateFor.id ? { ...x, reviewed: true } : x)));
            setRateFor(null);
            load(true);
          }}
        />
      )}
    </div>
  );
}

function StandingBanner({ standing }) {
  if (!standing) return null;
  if (standing.paused_until) {
    return (
      <div className="ss-standing ss-standing--paused" role="status">
        <strong>New bookings are paused until {fmtWhen(standing.paused_until)}.</strong>{" "}
        You've had {standing.marks} late cancellations or missed sessions in the last 30 days.
        Your existing sessions are not affected.
      </div>
    );
  }
  if (standing.marks > 0) {
    return (
      <div className="ss-standing" role="status">
        {standing.marks} of {standing.limit} late cancellations or missed sessions in the last 30 days.
        At {standing.limit}, new bookings pause for 7 days.
      </div>
    );
  }
  return null;
}

function CancelModal({ session, api, onClose, onCancelled, onMoved }) {
  const id = session.session_id || session.id;
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [moving, setMoving] = useState(false);
  // Ask the server what cancelling NOW means — the list may be minutes old,
  // and a session can cross into the notice window while it sits open.
  const [policy, setPolicy] = useState(session);
  useEffect(() => {
    let live = true;
    api.get(`/skill/sessions/${id}/cancel/`).then((r) => { if (live) setPolicy({ ...session, ...r.data }); }).catch(() => {});
    return () => { live = false; };
  }, [api, id, session]);

  const confirmed = ["confirmed", "needs_reconfirmation"].includes(policy.status);
  const late = Boolean(policy.late_if_cancelled);
  const hours = policy.notice_hours;
  const paid = session.payment_status === "paid";

  const confirm = async () => {
    if (busy) return;
    setBusy(true); setErr("");
    try {
      await api.post(`/skill/sessions/${id}/cancel/`, { reason });
      onCancelled();
    } catch (e) {
      setErr(e?.response?.data?.detail || "Couldn't cancel — please try again.");
      setBusy(false);
    }
  };

  if (moving) {
    return <MoveModal session={session} api={api} onClose={() => setMoving(false)} onMoved={onMoved} />;
  }

  return (
    <SkillModal open onClose={onClose} title="Cancel this session?" maxWidth={460}>
      <div className="ss-cancelLabel">&ldquo;{session.topic}&rdquo; with {session.expert_name} · {session.when}</div>

      {!confirmed ? (
        <div className="ss-noticeBox ss-noticeBox--free">
          <strong>Free cancellation.</strong> {session.expert_name} hasn't confirmed yet, so there's no penalty and the time is released.
        </div>
      ) : late ? (
        <div className="ss-noticeBox ss-noticeBox--late">
          <strong>Late cancellation.</strong> This session starts within {session.expert_name}'s {hours}-hour notice window.
          It will count as a late cancellation{paid ? ", and the teacher may keep your payment" : ""}.
          Three late cancellations or missed sessions in 30 days pause new bookings for 7 days.
        </div>
      ) : (
        <div className="ss-noticeBox ss-noticeBox--free">
          <strong>Free cancellation.</strong> You're outside {session.expert_name}'s {hours}-hour notice window — no penalty.
          {paid && " The teacher will be asked to refund your payment."}
        </div>
      )}

      {confirmed && policy.can_reschedule && (
        <div className="ss-moveOffer">
          <div>
            <strong>Can't make this time?</strong> Move it to another open slot instead — free, once per session{late ? ", and it won't count against you" : ""}.
          </div>
          <button className="ss-btn ss-btn--keep" onClick={() => setMoving(true)} disabled={busy}>Change time</button>
        </div>
      )}

      <label className="ss-reasonLabel" htmlFor="ss-cancel-reason">Reason (optional, shared with the teacher)</label>
      <textarea
        id="ss-cancel-reason"
        className="ss-reasonInput"
        value={reason} onChange={(e) => setReason(e.target.value)}
        maxLength={500}
        placeholder="e.g. Something came up at work…"
      />

      {err && <div className="ss-reviewErr">{err}</div>}

      <div className="ss-cancelActions">
        <button className="ss-btn ss-btn--keepBooking" onClick={onClose} disabled={busy}>Keep booking</button>
        <button className="ss-btn ss-btn--cancelSession" onClick={confirm} disabled={busy}>
          {busy ? "Cancelling…" : late ? "Cancel anyway" : "Cancel session"}
        </button>
      </div>
    </SkillModal>
  );
}

/** The learner's one free move of a confirmed session to another open slot
    on the teacher's weekly grid (same grid the booking page uses). */
function MoveModal({ session, api, onClose, onMoved }) {
  const id = session.session_id || session.id;
  const [avail, setAvail] = useState(null);
  const [slot, setSlot] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    let live = true;
    api.get(`/skill/teachers/${session.expert_id}/availability/`)
      .then((r) => { if (live) setAvail({ open: r.data.open || [], booked: r.data.booked || [] }); })
      .catch(() => { if (live) setAvail({ open: [], booked: [] }); });
    return () => { live = false; };
  }, [api, session.expert_id]);

  const free = (avail?.open || []).filter((k) => {
    const [di, si] = k.split("-").map(Number);
    return !avail.booked.includes(k) && !AV.isPastToday(di, si);
  });
  const dayLabels = AV.shortDayLabels();

  const save = async () => {
    if (!slot || busy) return;
    setBusy(true); setErr("");
    try {
      await api.post(`/skill/sessions/${id}/reschedule/`, { slot_key: slot });
      onMoved();
    } catch (e) {
      setErr(e?.response?.data?.detail || "Couldn't move it — please try again.");
      setBusy(false);
    }
  };

  return (
    <SkillModal open onClose={onClose} title="Pick a new time" maxWidth={480}>
      <div className="ss-cancelLabel">
        &ldquo;{session.topic}&rdquo; with {session.expert_name} · now {session.when}.
        You can move a session once, for free.
      </div>
      {avail === null ? (
        <div className="ss-moveEmpty">Loading free times…</div>
      ) : free.length === 0 ? (
        <div className="ss-moveEmpty">{session.expert_name} has no other free times this week. You can still cancel, or message them.</div>
      ) : (
        <div className="ss-moveGrid">
          {AV.DAYS.map((d, di) => {
            const day = free.filter((k) => Number(k.split("-")[0]) === di);
            if (day.length === 0) return null;
            return (
              <div className="ss-moveDay" key={d}>
                <div className="ss-moveDayLabel">{dayLabels[di]}</div>
                <div className="ss-movePills">
                  {day.map((k) => (
                    <button
                      type="button" key={k}
                      className={`ss-movePill${slot === k ? " is-selected" : ""}`}
                      aria-pressed={slot === k}
                      onClick={() => setSlot(k)}
                    >
                      {AV.SLOTS[Number(k.split("-")[1])]}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {err && <div className="ss-reviewErr">{err}</div>}
      <div className="ss-cancelActions">
        <button className="ss-btn ss-btn--keepBooking" onClick={onClose} disabled={busy}>Back</button>
        <button className="ss-btn ss-btn--accept" onClick={save} disabled={!slot || busy}>
          {busy ? "Moving…" : slot ? `Move to ${AV.label(slot)}` : "Pick a time"}
        </button>
      </div>
    </SkillModal>
  );
}

function NoShowModal({ session, api, onClose, onDone }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const report = async () => {
    if (busy) return;
    setBusy(true); setErr("");
    try {
      await api.post(`/skill/sessions/${session.session_id || session.id}/report-no-show/`);
      onDone();
    } catch (e) {
      setErr(e?.response?.data?.detail || "Couldn't report it — please try again.");
      setBusy(false);
    }
  };
  return (
    <SkillModal open onClose={onClose} title="Did the teacher not join?" maxWidth={440}>
      <div className="ss-cancelLabel">&ldquo;{session.topic}&rdquo; with {session.expert_name} · {session.when}</div>
      <div className="ss-noticeBox ss-noticeBox--late">
        Report this only if {session.expert_name} never started the class. It counts as a strike against
        the teacher{session.payment_status === "paid" ? ", and they'll be asked to refund your payment" : ""}.
      </div>
      {err && <div className="ss-reviewErr">{err}</div>}
      <div className="ss-cancelActions">
        <button className="ss-btn ss-btn--keepBooking" onClick={onClose} disabled={busy}>Not now</button>
        <button className="ss-btn ss-btn--cancelSession" onClick={report} disabled={busy}>
          {busy ? "Reporting…" : "Report no-show"}
        </button>
      </div>
    </SkillModal>
  );
}

function RateModal({ session, api, onClose, onSaved }) {
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async () => {
    if (!rating || busy) return;
    setBusy(true); setErr("");
    try {
      await api.post(`/skill/sessions/${session.session_id || session.id}/review/`, { rating, body });
      onSaved();
    } catch (e) {
      const flat = JSON.stringify(e?.response?.data || "");
      if (flat.toLowerCase().includes("already reviewed")) onSaved();
      else setErr("Couldn't submit your review. Please try again.");
    } finally { setBusy(false); }
  };

  return (
    <SkillModal open onClose={onClose} title="How was your session?" maxWidth={400}>
      <div className="ss-rateSub">{session.topic} with {session.expert_name}</div>
      <div className="ss-starPicker">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" onClick={() => setRating(n)} className={`ss-starBtn ${n <= rating ? "is-filled" : ""}`}>★</button>
        ))}
      </div>
      <textarea className="ss-reviewInput" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Anything to share with the expert? (optional)" />
      {err && <div className="ss-reviewErr">{err}</div>}
      <button className={`ss-submitRate ${rating > 0 ? "is-enabled" : ""}`} disabled={!rating || busy} onClick={submit}>
        {busy ? "Submitting…" : rating > 0 ? "Submit rating" : "Tap a star to rate"}
      </button>
    </SkillModal>
  );
}
