import {
  useRoomContext,
  useLocalParticipant,
} from "@livekit/components-react";
import { useState, useEffect, useRef } from "react";
import RaiseHandButton from "./RaiseHandButton";
import { ROOM_COMMANDS, isRoomAuthority } from "./roomAuthority";

export default function ControlBar({
  onLeave,
  role,
  activePanel,
  onTogglePanel,
  session,
  isHost = false,
  onHostEndSession = null,
  unrestricted = false,   // 1-on-1 skill call: no teacher-permission gating
  hideTimer = false,      // new conference redesign moves the timer into the sidebar
  hideRailToggle = false, // new conference redesign folds Info/People/Chat/Notes into sidebar tabs
  whiteboardOpen = false,
  onToggleWhiteboard = null,
}) {
  const isStudent = role !== "PRESENTER";
  const gated = isStudent && !unrestricted;   // only group-class students are gated

  const room = useRoomContext();
  const {
    localParticipant,
    isMicrophoneEnabled,
    isCameraEnabled,
    isScreenShareEnabled,
  } = useLocalParticipant();

  const [micOn, setMicOn] = useState(false);
  const [videoOn, setVideoOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [canUnmute, setCanUnmute] = useState(false);
  const [canVideo, setCanVideo] = useState(false);
  const [otherOpen, setOtherOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [micBusy, setMicBusy] = useState(false);
  const [videoBusy, setVideoBusy] = useState(false);
  const [micError, setMicError] = useState("");
  const [videoError, setVideoError] = useState("");

  const [elapsed, setElapsed] = useState(0);
  const startRef = useRef(Date.now());
  const otherRef = useRef(null);

  const roomCode = session?.shortCode || session?.short_code || session?.id || "";
  const roomCodeText = roomCode ? String(roomCode) : "—";

  /* ── close Other menu on outside click ── */
  useEffect(() => {
    const onClick = (e) => {
      if (otherRef.current && !otherRef.current.contains(e.target)) {
        setOtherOpen(false);
      }
    };
    if (otherOpen) document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [otherOpen]);

  /* ── gated group-class students join with mic + camera off ── */
  useEffect(() => {
    if (!gated || !localParticipant) return;
    localParticipant.setMicrophoneEnabled(false);
    localParticipant.setCameraEnabled(false);
    setMicOn(false);
    setVideoOn(false);
  }, [gated, localParticipant]);

  /* ── presenter / 1-on-1: reflect the participant's real track state ──
     Keyed on the reactive enabled-flags so the icon re-syncs once the track
     actually publishes, instead of catching a stale `false` on mount. ── */
  useEffect(() => {
    if (gated || !localParticipant) return;
    setMicOn(!!isMicrophoneEnabled);
    setVideoOn(!!isCameraEnabled);
    setScreenOn(!!isScreenShareEnabled);
  }, [gated, localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled]);

  /* ── timer ── */
  useEffect(() => {
    const id = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startRef.current) / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const formatTime = (s) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  };

  /* ── mic ── */
  const toggleMic = async () => {
    if (!localParticipant) return;
    if (gated && !canUnmute && !micOn) return;
    if (micBusy) return;
    setMicBusy(true);
    setMicError("");
    const next = !micOn;
    try {
      await localParticipant.setMicrophoneEnabled(next);
      setMicOn(next);
    } catch (e) {
      console.error("Failed to toggle microphone:", e);
      setMicError("Couldn't access mic");
      setTimeout(() => setMicError(""), 3000);
    } finally {
      setMicBusy(false);
    }
  };

  /* ── video ── */
  const toggleVideo = async () => {
    if (!localParticipant) return;
    if (gated && !canVideo && !videoOn) return;
    if (videoBusy) return;
    setVideoBusy(true);
    setVideoError("");
    const next = !videoOn;
    try {
      await localParticipant.setCameraEnabled(next);
      setVideoOn(next);
    } catch (e) {
      console.error("Failed to toggle camera:", e);
      setVideoError("Couldn't access camera");
      setTimeout(() => setVideoError(""), 3000);
    } finally {
      setVideoBusy(false);
    }
  };

  /* ── screen share ── */
  const toggleScreen = async () => {
    if (!localParticipant) return;
    const next = !screenOn;
    try {
      await localParticipant.setScreenShareEnabled(next);
      setScreenOn(next);
    } catch (e) {
      console.error("screen share failed", e);
    }
  };

  /* ── teacher/host commands received ── */
  useEffect(() => {
    if (!room || !localParticipant) return;

    const handleData = (payload, participant) => {
      try {
        const text = new TextDecoder().decode(payload);
        const msg = JSON.parse(text);
        if (ROOM_COMMANDS.has(msg?.type) && !isRoomAuthority(participant)) return;

        if (msg.type === "force-mute") {
          localParticipant.setMicrophoneEnabled(false);
          setMicOn(false);
          setCanUnmute(false);
        }
        if (msg.type === "force-unmute" || msg.type === "allow-mic") {
          setCanUnmute(true);
          if (msg.type === "force-unmute") {
            localParticipant.setMicrophoneEnabled(true);
            setMicOn(true);
          }
        }
        if (msg.type === "revoke-mic") {
          setCanUnmute(false);
          localParticipant.setMicrophoneEnabled(false);
          setMicOn(false);
        }
        if (msg.type === "force-camera-off") {
          localParticipant.setCameraEnabled(false);
          setVideoOn(false);
          setCanVideo(false);
        }
        if (msg.type === "force-camera-on" || msg.type === "allow-camera") {
          setCanVideo(true);
          if (msg.type === "force-camera-on") {
            localParticipant.setCameraEnabled(true);
            setVideoOn(true);
          }
        }
        if (msg.type === "revoke-camera") {
          setCanVideo(false);
          localParticipant.setCameraEnabled(false);
          setVideoOn(false);
        }
      } catch {
        /* ignore malformed data-channel payloads */
      }
    };

    room.on("dataReceived", handleData);
    return () => room.off("dataReceived", handleData);
  }, [room, localParticipant]);

  const leaveRoom = async () => {
    if (isHost && onHostEndSession) {
      onHostEndSession();
      return;
    }

    await room.disconnect();
    if (onLeave) onLeave();
  };

  const copySessionId = async () => {
    try {
      await navigator.clipboard.writeText(roomCodeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      window.prompt("Copy this session ID:", roomCodeText);
    }
  };

  const muteOthers = async () => {
    if (!isHost || !localParticipant) return;

    try {
      const payload = new TextEncoder().encode(JSON.stringify({ type: "force-mute" }));
      await localParticipant.publishData(payload, { reliable: true });
      setOtherOpen(false);
    } catch (e) {
      console.error("Mute others failed", e);
    }
  };

  return (
    <div className={`control-bar${hideTimer && hideRailToggle ? "" : " control-bar--legacy"}`}>

      {/* LEFT — TIMER (legacy callers only — the new conference redesign
          shows duration in the sidebar instead, see ClassroomUI.jsx) */}
      {!hideTimer && <div className="cb-timer">{formatTime(elapsed)}</div>}

      {/* Center — main actions */}
      <div className="cb-center">

        {/* Mute */}
        <button
          className={`cb-btn ${micOn ? "" : "cb-btn--off"}`}
          onClick={toggleMic}
          disabled={micBusy}
          title={micError || (micOn ? "Mute" : "Unmute")}
        >
          <span className="cb-icon">
            {micOn ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
                <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
                <line x1="12" y1="19" x2="12" y2="23"/>
                <line x1="8" y1="23" x2="16" y2="23"/>
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="1" y1="1" x2="23" y2="23"/>
                <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"/>
                <path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23"/>
                <line x1="12" y1="19" x2="12" y2="23"/>
                <line x1="8" y1="23" x2="16" y2="23"/>
              </svg>
            )}
          </span>
          <span className="cb-label">{micError || (micOn ? "Mute" : "Unmute")}</span>
        </button>

        {/* Video */}
        <button
          className={`cb-btn ${videoOn ? "" : "cb-btn--off"}`}
          onClick={toggleVideo}
          disabled={videoBusy}
          title={videoError || (videoOn ? "Turn off camera" : "Turn on camera")}
        >
          <span className="cb-icon">
            {videoOn ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="23 7 16 12 23 17 23 7"/>
                <rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M16 16v1a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2m5.66 0H14a2 2 0 0 1 2 2v3.34l1 1L23 7v10"/>
                <line x1="1" y1="1" x2="23" y2="23"/>
              </svg>
            )}
          </span>
          <span className="cb-label">{videoError || "Video"}</span>
        </button>

        {/* Screen Share */}
        <button className={`cb-btn ${screenOn ? "cb-btn--active" : ""}`} onClick={toggleScreen} title="Share screen">
          <span className="cb-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
              <polyline points="8 21 12 17 16 21"/>
              <line x1="12" y1="17" x2="12" y2="11"/>
              <polyline points="9 14 12 11 15 14"/>
            </svg>
          </span>
          <span className="cb-label">Share</span>
        </button>

        {/* Raise Hand — students only */}
        {isStudent && <RaiseHandButton />}

        {/* Other — secondary/rare actions folded behind a subtle affordance
            so the 5 primary buttons read as the visual group the redesign
            spec calls for (mute / camera / share / raise-hand / end call). */}
        <div className="cb-other-wrap" ref={otherRef}>
          <button
            className={`cb-btn cb-btn--other ${otherOpen ? "cb-btn--active" : ""}`}
            title="More options"
            onClick={() => setOtherOpen((v) => !v)}
          >
            <span className="cb-icon">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="5" r="1"/>
                <circle cx="12" cy="12" r="1"/>
                <circle cx="12" cy="19" r="1"/>
              </svg>
            </span>
          </button>

          {otherOpen && (
            <div className="cb-other-menu">
              <div className="cb-other-session">
                <span className="cb-other-label">Session ID</span>
                <div className="cb-other-code-row">
                  <strong>{roomCodeText}</strong>
                  <button type="button" onClick={copySessionId} title="Copy session ID">
                    {copied ? "✓" : (
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="9" y="9" width="13" height="13" rx="2"/>
                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              <button type="button" className="cb-other-item" disabled={!isHost} onClick={muteOthers}>
                <span>Mute Others</span>
                <span className="cb-other-check" />
              </button>

              <button type="button" className="cb-other-item" onClick={() => setOtherOpen(false)}>
                <span>Voice &amp; Video Settings</span>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="3"/>
                  <path d="M19.4 15a1.7 1.7 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6 1.7 1.7 0 0 0-.4 1.1V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 8.6 19.4a1.7 1.7 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.6-1 1.7 1.7 0 0 0-1.1-.4H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 8.6a1.7 1.7 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.6 1.7 1.7 0 0 0 .4-1.1V3a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 15.4 4.6a1.7 1.7 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.24.34.6.58 1 .6h.6a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1.4z"/>
                </svg>
              </button>
            </div>
          )}
        </div>

        {/* End Call / Leave — visually distinct, separated from the other
            controls (this is the destructive/final action). */}
        <button className="cb-btn cb-btn--end" onClick={leaveRoom} title={isHost ? "End session" : "Leave session"}>
          <span className="cb-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" transform="rotate(135 12 12)"/>
            </svg>
          </span>
          <span className="cb-label">{isHost ? "End Call" : "Leave"}</span>
        </button>
      </div>

      {/* RIGHT — Info / People / Chat / Notes (legacy toggle-button system;
          the new conference redesign folds these into sidebar tabs instead —
          see ClassroomUI.jsx — but this keeps working unchanged for any
          caller that still passes activePanel/onTogglePanel). */}
      {!hideRailToggle && (
        <div className="cb-right">
          <button
            className={`cb-side-btn ${activePanel === "info" ? "cb-side-btn--active" : ""}`}
            onClick={() => onTogglePanel("info")}
            title="Session info"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="16" x2="12" y2="12"/>
              <line x1="12" y1="8" x2="12.01" y2="8"/>
            </svg>
            <span>Info</span>
          </button>

          <button
            className={`cb-side-btn ${activePanel === "people" ? "cb-side-btn--active" : ""}`}
            onClick={() => onTogglePanel("people")}
            title="Participants"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
              <circle cx="9" cy="7" r="4"/>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
            </svg>
            <span>People</span>
          </button>

          <button
            className={`cb-side-btn ${activePanel === "chat" ? "cb-side-btn--active" : ""}`}
            onClick={() => onTogglePanel("chat")}
            title="Chat"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
            </svg>
            <span>Chat</span>
          </button>

          <button
            className={`cb-side-btn ${activePanel === "notes" ? "cb-side-btn--active" : ""}`}
            onClick={() => onTogglePanel("notes")}
            title="Notes"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <polyline points="14 2 14 8 20 8"/>
              <line x1="16" y1="13" x2="8" y2="13"/>
              <line x1="16" y1="17" x2="8" y2="17"/>
            </svg>
            <span>Notes</span>
          </button>

          <button
            className={`cb-side-btn ${activePanel === "files" ? "cb-side-btn--active" : ""}`}
            onClick={() => onTogglePanel("files")}
            title="Files"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>
            <span>Files</span>
          </button>

          {onToggleWhiteboard && (
            <button
              className={`cb-side-btn ${whiteboardOpen ? "cb-side-btn--active" : ""}`}
              onClick={onToggleWhiteboard}
              title="Whiteboard"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="12" rx="2"/>
                <path d="M8 20h8"/>
                <path d="M12 16v4"/>
                <path d="M7 10l3 2 3-3 4 2.5"/>
              </svg>
              <span>Board</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
