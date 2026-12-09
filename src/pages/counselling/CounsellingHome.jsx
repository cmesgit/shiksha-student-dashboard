import { Link } from "react-router-dom";
import { HOME_URL } from "../../config/urls";
import JoinControl from "./JoinControl";
import { joinPhase } from "./joinPhase";
import { myCounsellors, pickNextSession } from "./counsellingModel";

const fmtWhen = (value) => new Date(value).toLocaleString("en-IN", {
  weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true,
});
const fmtDay = (value) => new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

// A photo when the counsellor uploaded one, the initial otherwise.
const Avatar = ({ person }) => <span className="mc-avatar">
  {person?.photo_url ? <img src={person.photo_url} alt="" /> : (person?.display_name || "?")[0]}
</span>;

export default function CounsellingHome({ profile, user, intake, upcoming, past, progress, bookUrl }) {
  const completed = (past || []).filter((s) => s.status === "completed");
  const bookedCount = (upcoming || []).length + (past || []).length;
  const counsellors = myCounsellors(upcoming, past);
  const next = pickNextSession(upcoming);
  const nextIsRequest = next?.status === "pending";
  const latestGuide = progress?.find((g) => g.last_chapter_slug);
  const guideUrl = latestGuide && `${HOME_URL}/counselling/guides/${encodeURIComponent(latestGuide.guide_slug)}?chapter=${encodeURIComponent(latestGuide.last_chapter_slug)}`;
  const guideCount = (progress || []).filter((g) => g.has_read).length;
  const name = profile?.display_name || user?.full_name || user?.username || "Student";
  const classLabel = intake?.learner?.current_class ? `Class ${intake.learner.current_class}` : "";
  const stream = intake?.learner?.stream || "";

  return <div className="mc-home">
    <div className="mc-home-hero mc-card">
      <span className="mc-avatar">{name[0]}</span>
      <div className="mc-card-main"><h1>Welcome, {name}</h1>
        {(classLabel || stream) && <p>{[classLabel, stream].filter(Boolean).join(" · ")}</p>}
      </div>
      <a className="mc-btn" href={bookUrl}>Book a session</a>
      {/* The counselling profile is the wizard's intake, not the account
          page — that's what the counsellor reads before a session. */}
      <a className="mc-btn mc-btn--outline" href={`${HOME_URL}/counselling/profile`}>Edit your profile</a>
    </div>

    <div className="mc-home-stats">
      {[["Sessions booked", bookedCount], ["Completed", completed.length],
        ["Counsellors met", [...new Set(completed.map((s) => s.counselor?.id).filter(Boolean))].length],
        ["Guides read", progress === null ? "…" : guideCount]].map(([label, value]) =>
        <div className="mc-card mc-home-stat" key={label}><strong>{value}</strong><span>{label}</span></div>)}
    </div>

    <div className="mc-home-grid">
      <section className="mc-card mc-home-panel" aria-labelledby="mc-next-h">
        <h2 id="mc-next-h">{nextIsRequest ? "Next request" : "Next session"}</h2>
        {upcoming === null ? <div className="mc-skel" style={{ height: 96 }} /> : next ? <>
          <div className="mc-home-person"><Avatar person={next.counselor} />
            <div className="mc-card-main"><strong>{next.counselor?.display_name}</strong>
              <p>{fmtWhen(next.scheduled_at)} · {next.duration_minutes} min</p></div>
            {joinPhase(next) === "open"
              ? <span className="mc-chip mc-chip--green">Happening now</span>
              : nextIsRequest && <span className="mc-chip mc-chip--amber">Awaiting approval</span>}
          </div>
          {next.student_note && <p className="mc-note">{next.student_note}</p>}
          <div className="mc-actions">
            <JoinControl appointment={next} />
            {next.status === "confirmed" && next.has_assessment && !next.assessment_submitted &&
              <Link className="mc-btn mc-btn--outline" to={`/counseling/appointments/${next.id}/assessment`}>Complete assessment</Link>}
            <Link className="mc-btn mc-btn--outline" to={`/counseling/appointments/${next.id}`}>View all sessions</Link>
          </div>
          <p className="mc-home-hint">{nextIsRequest
            ? `${next.counselor?.display_name || "The counsellor"} hasn't accepted yet — you'll get a notification either way.`
            : "Assessment results will be shared with your counsellor before the session."}</p>
        </> : <><p>No session is coming up.</p><a className="mc-btn" href={bookUrl}>Find a counsellor →</a></>}
      </section>
      <section className="mc-card mc-home-panel" aria-labelledby="mc-mine-h">
        <h2 id="mc-mine-h">My counsellors</h2>
        {upcoming === null || past === null ? <div className="mc-skel" style={{ height: 96 }} />
          : counsellors.length ? <ul className="mc-people">{counsellors.map(({ counselor: c, completed: done, nextAt, lastAt }) =>
            <li className="mc-home-person" key={c.id}>
              <Avatar person={c} />
              <div className="mc-card-main"><strong>{c.display_name}</strong>
                <p>{c.qualifications || "Career counsellor"}</p>
                <p>{[nextAt ? `Next: ${fmtWhen(nextAt)}` : lastAt ? `Last met ${fmtDay(lastAt)}` : "",
                  done ? `${done} session${done > 1 ? "s" : ""} done` : ""].filter(Boolean).join(" · ")}</p></div>
              <a className="mc-btn mc-btn--outline mc-btn--sm" href={`${HOME_URL}/counselling/counsellors/${c.id}`}
                aria-label={`${nextAt ? "View profile of" : "Book again with"} ${c.display_name}`}>{nextAt ? "Profile" : "Book again"}</a>
            </li>)}</ul>
          : <p>Counsellors appear here once a session is confirmed.</p>}
        <a className="mc-btn mc-btn--outline" href={bookUrl}>Find counsellors →</a>
      </section>
    </div>

    {latestGuide && <section className="mc-card mc-home-panel mc-continue">
      <h2>Continue reading</h2>
      <p><strong>{latestGuide.guide_title}</strong> · {latestGuide.last_chapter_title}</p>
      <a className="mc-btn mc-btn--outline" href={guideUrl}>Resume →</a>
    </section>}

    <section className="mc-home-journey">
      <h2>Keep moving forward</h2>
      <div className="mc-home-stats">
        {[["Spark Finder", "A quick way to notice what excites you", "/counselling/spark"],
          ["Profile Wizard", "Build a clearer picture of your goals", "/counselling/profile"],
          ["Career Report", "Review your directions and next steps", "/counselling/path"]].map(([title, body, path]) =>
          <a className="mc-card mc-journey-card" href={`${HOME_URL}${path}`} key={title}>
            <strong>{title}</strong><span>{body}</span><b>Open →</b>
          </a>)}
      </div>
    </section>
  </div>;
}
