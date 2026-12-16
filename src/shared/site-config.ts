export const ACTIVE_MEMBERS_LABEL = "Active Members";

export const siteConfig = {
  name: "South Asian Sociological Society",
  shortName: "SASS",
  tagline: "Promoting excellence in research and academics",
  mission:
    "The Society aims to enhance research collaboration through meaningful academic exchange, conferences, workshops, and scholarly publications, fostering capacity building and global sociological dialogue.",
  address:
    "H NO-2, Sec-K, Near Rashtrawadi Bhavan, Cidco, N-11, Aurangabad, Maharashtra – 431001",
  phone: "+91 9415688058",
  // Every number shown under "Call" in the footer.
  phones: ["+91 9415688058", "+91 80877 88689"],
  email: "info@sass-socio.org",
  // "#" is a placeholder until the client sends the profile link.
  social: {
    twitter: "https://x.com/asian_south1",
    youtube: "https://youtu.be/HD8phbH5Bpk?si=uqUgt97OKo6kLYcG",
    instagram: "#",
    facebook: "https://www.facebook.com/profile.php?id=61574723854217",
    linkedin: "#",
  },
  credit: { name: "GenosAI", url: "https://genosai.tech" },
  stats: [
    { value: "3", label: "International Conferences" },
    { value: "6+", label: "Countries Represented" },
    // The number of active members is read from the database; see home-stats.ts.
    { value: "", label: ACTIVE_MEMBERS_LABEL },
    { value: "2025", label: "Year Established" },
  ],
};
