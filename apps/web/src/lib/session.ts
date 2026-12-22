// Everything the login writes to the browser, plus unfinished booking forms
// (they hold allergies and birth dates). Logging out must remove all of it:
// clinics and hotels share computers, and the next person to log in would
// otherwise see the previous one's name, email, photo and medical draft.
const SESSION_KEYS = ["accessToken", "memberType", "memberEmail", "memberNick", "memberImage"];
const BOOKING_DRAFT_PREFIX = "medibridge-booking-draft:";

export function clearSession() {
  SESSION_KEYS.forEach((key) => localStorage.removeItem(key));
  Object.keys(sessionStorage)
    .filter((key) => key.startsWith(BOOKING_DRAFT_PREFIX))
    .forEach((key) => sessionStorage.removeItem(key));
  // "storage" only fires in other tabs by itself
  window.dispatchEvent(new Event("storage"));
}
