// Where an appointment is relative to its room's window. The window itself
// is the server's (join_opens_at / join_closes_at); this only reads the clock.
export function joinPhase(a, now = new Date()) {
  if (a.status !== "confirmed" || !a.join_opens_at) return null;
  if (now < new Date(a.join_opens_at)) return "early";
  if (now > new Date(a.join_closes_at)) return "over";
  return "open";
}
