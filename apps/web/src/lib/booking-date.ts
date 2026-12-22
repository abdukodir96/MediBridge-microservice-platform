// The backend only accepts a preferred date in the future, and a plain
// "YYYY-MM-DD" means midnight UTC — so tomorrow is the first bookable day.
export function isPastOrToday(isoDate: string): boolean {
  const now = new Date();
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
  return isoDate <= today;
}
