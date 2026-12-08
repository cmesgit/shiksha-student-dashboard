// JoinControl — the one place the student app decides what "Join" looks
// like for a counselling appointment (decision D1).
//
// The window comes from the server (join_opens_at / join_closes_at), so this
// file never re-derives the rule — it only reads the clock against it, and
// re-renders each 30s so "Room opens at 6:00 PM" turns into "Join session"
// without a refresh. Before this, Join was an external meeting link that
// vanished from both lists the moment the session started.

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { joinPhase } from "./joinPhase";

const fmtOpen = (iso) => {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return d.toLocaleString("en-IN", sameDay
    ? { hour: "numeric", minute: "2-digit", hour12: true }
    : { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
};


export default function JoinControl({ appointment: a }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, []);
  const phase = joinPhase(a);
  if (!phase || phase === "over") return null;
  return (
    <>
      {phase === "open" ? (
        <Link className="mc-btn" to={`/counseling/room/${a.id}`}>
          Join session{a.counselor_joined_at ? " · counsellor is here" : ""}
        </Link>
      ) : (
        <span className="mc-btn mc-btn--disabled" title="The room opens 10 minutes before your session">
          Room opens {fmtOpen(a.join_opens_at)}
        </span>
      )}
      {a.meeting_link && (
        <a className="mc-btn mc-btn--outline" href={a.meeting_link} target="_blank" rel="noreferrer"
           title="Your counsellor also shared an external link">
          External link
        </a>
      )}
    </>
  );
}
