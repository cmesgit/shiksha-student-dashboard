// /counseling/room/:id — full-screen, outside the dashboard chrome, like the
// other live rooms. See components/live/CounsellingRoom.jsx.

import { useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import CounsellingRoom from "../../components/live/CounsellingRoom";
import { joinCounsellingRoom } from "../../api/counsellingService";

export default function CounsellingRoomPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const join = useCallback(() => joinCounsellingRoom(id), [id]);
  return (
    <CounsellingRoom
      join={join}
      title="Counselling session"
      onLeave={() => navigate(`/counseling/appointments/${id}`)}
    />
  );
}
