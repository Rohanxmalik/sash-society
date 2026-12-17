export function formatDateIndia(date: Date): string {
  return date.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// The date in India as YYYY-MM-DD, the value a date input expects.
export function isoDateIndia(date: Date | null | undefined): string {
  return date ? date.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : "";
}
