// Cleared with updateTag whenever a profile or a committee link changes, so the
// committee pages read the database once per change rather than once per visit.
export const COMMITTEES_TAG = "committees";
