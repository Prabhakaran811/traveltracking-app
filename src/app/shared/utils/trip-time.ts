const day = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export const localDay = (date = new Date()) => day.format(date);
export const elapsed = (started: string, ended: number) =>
  Math.max(0, Math.floor((ended - Date.parse(started)) / 1000));
export function durationLabel(seconds: number) {
  if (!Number.isFinite(seconds)) return "—";
  const minutes = Math.floor(seconds / 60);
  return [Math.floor(minutes / 60), minutes % 60, seconds % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}
export const tripDistance = (start: number, end: number) =>
  (Math.round(end * 1000) - Math.round(start * 1000)) / 1000;
export function historyStart(
  period: "day" | "week" | "month",
  today = localDay(),
) {
  if (period === "day") return today;
  if (period === "month") return today.slice(0, 7) + "-01";
  const date = new Date(today + "T12:00:00+05:30");
  const offset = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - offset);
  return localDay(date);
}
export const formatTime = (value?: string) =>
  value
    ? new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value))
    : "—";
