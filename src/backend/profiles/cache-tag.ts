// Cleared with updateTag whenever a member saves their profile or photo, so member
// photos are read from the database once per change rather than once per visit.
export const MEMBERS_TAG = "members";
