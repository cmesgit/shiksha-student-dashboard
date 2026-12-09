/**
 * student_dashboard/src/components/Header.jsx
 *
 * The design's 60px header (Academy Dashboard.dc.html lines 598–636):
 *   left  — current page title (Montserrat 800 15px) over today's long date
 *   right — track switcher, messages, notification bell, avatar
 *
 * The title comes from the active nav label via pageTitleFor(), so every page
 * is identified in the header (previously only the dashboard had a heading
 * here, and it was a greeting — the greeting now lives on the dashboard page
 * itself, as the design's H1).
 *
 * The design's Student/Teacher pill switcher is deliberately NOT reproduced:
 * it exists so one prototype file can demo both roles. Here the roles are two
 * separate apps behind separate logins, so that slot holds the real controls —
 * MessagesPopover, NotificationBell and ProfileSwitcher. The Academy/Skill Dev
 * LearnerTrackSwitcher was removed from here 2026-11-30 to match the design's
 * header exactly (it has no other entry point in any corresponding design
 * screen); its "switch learning track" action now lives as a Quick action in
 * ProfileSwitcher's menu instead (below), via the app-specific `quickActions`
 * prop — not edited in the shared, generated ProfileSwitcher.jsx itself,
 * since Academy/Skill-Dev "learning tracks" are a student_dashboard-only
 * concept the other two apps sharing that file don't have.
 */
import { useLocation, useNavigate } from "react-router-dom";
import { useCourse } from "../contexts/CourseContext";
import { useAuth } from "../contexts/AuthContext";
import { HiOutlineMenu, HiOutlineX } from "react-icons/hi";
import { RiDashboardLine, RiBookOpenLine, RiGraduationCapFill, RiSparkling2Fill, RiUserHeartLine } from "react-icons/ri";
import ProfileSwitcher from "../shared/ProfileSwitcher";
import "../styles/header.css";
import "../shared/ProfileSwitcher.css";
import MessagesPopover from "../shared/MessagesPopover";
import "../shared/ChatPanel.css";
import "../shared/MessagesPopover.css";
import NotificationBell from "./NotificationBell";
import { pageTitleFor } from "../utils/academyNav";
import { pageTitleForSkill, firstName } from "../utils/skillNav";
import { HOME_URL, TEACHER_DASHBOARD_URL as TEACHER_URL, TEACHER_COUNSELLOR_URL } from "../config/urls";

// "Saturday, 25 July 2026" — en-GB, matching the design's date sub-line.
const DATE_FMT = { weekday: "long", day: "numeric", month: "long", year: "numeric" };

export default function Header({ toggleMenu, menuOpen }) {
  const { activeTrack, setTrack } = useCourse();
  const { activeProfile, user, hasRole } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const isSkill = activeTrack === "skill";
  const title = isSkill
    ? pageTitleForSkill(pathname, firstName(activeProfile, user))
    : pageTitleFor(pathname);
  const todayLong = new Date().toLocaleDateString("en-GB", DATE_FMT);

  return (
    <header className={"header" + (isSkill ? " header--skill" : "")}>
      <div className="header__hamburger" data-tour="header.hamburger" onClick={toggleMenu}>
        {menuOpen ? <HiOutlineX size={26} /> : <HiOutlineMenu size={26} />}
      </div>

      <div className="header__left">
        <h1 className="header__title">{title}</h1>
        <p className="header__subtitle">{todayLong}</p>
      </div>

      <div className="header__right">
        <MessagesPopover viewAllHref={isSkill ? "/skill-messages" : "/chat"} />
        <NotificationBell />
        <ProfileSwitcher
          compact
          teacherSignupUrl={`${HOME_URL}/signup?role=teacher`}
          learnUrl={window.location.origin}
          teachUrl={TEACHER_URL}
          quickActions={[
            { label: "Dashboard", icon: <RiDashboardLine />, onClick: () => navigate("/") },
            isSkill
              ? { label: "My sessions", icon: <RiBookOpenLine />, onClick: () => navigate("/skill-dev/sessions") }
              : { label: "My courses", icon: <RiBookOpenLine />, onClick: () => navigate("/my-courses") },
            /* Replaces the removed header LearnerTrackSwitcher — same
               setTrack + navigate("/") the pill used to call. */
            isSkill
              ? { label: "Switch to Academy", icon: <RiGraduationCapFill />, onClick: () => { setTrack("academy"); navigate("/"); } }
              : { label: "Switch to Skill Dev", icon: <RiSparkling2Fill />, onClick: () => { setTrack("skill"); navigate("/"); } },
            /* An approved counsellor (COUNSELOR role) had no link from here
               back to the counsellor console in the teacher app. */
            ...(hasRole?.("COUNSELOR")
              ? [{ label: "Counsellor console", icon: <RiUserHeartLine />, onClick: () => { window.location.href = TEACHER_COUNSELLOR_URL; } }]
              : []),
          ]}
        />
      </div>
    </header>
  );
}
