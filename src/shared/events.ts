import { firstConferenceBrochure } from "@/shared/conferences/first-2023";
import { secondConferenceBrochure } from "@/shared/conferences/second-2025";
import { thirdConferenceBrochure } from "@/shared/conferences/third-2026";
import type { Event, RegistrationOption } from "@/shared/types";
import { mauritius2027Details } from "./mauritius-2027";

export const upcomingEvents: Event[] = [
  {
    id: "mauritius-2027",
    title: "4th International Conference of SASS - Mauritius 2027",
    shortTitle: "Mauritius 2027 Conference",
    theme:
      "Artificial Intelligence and Society: Interdisciplinary Perspectives on Human Development, Governance, Innovation and Sustainability",
    date: "2027-01-29",
    endDate: "2027-02-02",
    dateLabel: "January 29 - February 2, 2027",
    location: "Curepipe, Mauritius",
    format: "hybrid",
    status: "upcoming",
    image: "/images/events/mauritius-2027.svg",
    details: mauritius2027Details,
    registration: {
      numberCode: "MU27",
      options: [
        {
          id: "offline",
          label: "Offline (in person, Mauritius)",
          amountMinor: 500_000,
          currency: "INR",
          closesAt: "2026-11-25T23:59:59+05:30",
        },
        // The society takes the rest of the registrations through its own
        // Google Form, so the website stopped on 15 Dec 2026. The brochure's
        // closing date (20 Jan 2027) is in mauritius-2027.ts and still stands.
        {
          id: "online",
          label: "Online",
          amountMinor: 200_000,
          currency: "INR",
          closesAt: "2026-12-14T23:59:59+05:30",
        },
      ],
    },
  },
];

export const previousEvents: Event[] = [
  {
    id: "3rd-international-conference",
    title: "3rd International Conference of SASS - Singapore & Malaysia 2026",
    theme:
      "Science, Technology, and Society: Rethinking Knowledge, Power, and Innovation for an Inclusive and Sustainable Future",
    date: "2026-03-08",
    endDate: "2026-03-13",
    dateLabel: "8-13 March 2026",
    location: "Singapore & Malaysia",
    format: "hybrid",
    status: "completed",
    image: "/images/events/singapore-malaysia-2026.jpg",
    galleryLink: "/conferences/gallery",
    photos: "images/conferences/3rd-conference",
    brochure: thirdConferenceBrochure,
  },
  {
    id: "2nd-international-conference",
    title: "2nd International Conference of SASS - Dubai 2025",
    theme: "South Asian Society: Today and Tomorrow",
    date: "2025-03-23",
    endDate: "2025-03-26",
    dateLabel: "23-26 March 2025",
    location: "Dubai",
    format: "in-person",
    status: "completed",
    image: "/images/events/dubai-2025.jpg",
    galleryLink: "/conferences/gallery",
    photos: "images/conferences/2nd-conference",
    brochure: secondConferenceBrochure,
  },
  {
    id: "1st-international-conference",
    title: "1st International Conference of SASS - Online 2023",
    theme: "Sociology in South Asia",
    date: "2023-11-28",
    endDate: "2023-11-29",
    dateLabel: "28-29 November 2023",
    location: "Online",
    format: "online",
    status: "completed",
    image: "/images/events/online-2023.jpg",
    galleryLink: "/conferences/gallery",
    photos: "images/conferences/1st-conference",
    brochure: firstConferenceBrochure,
  },
];

export const findEvent = (id: string) =>
  [...upcomingEvents, ...previousEvents].find((event) => event.id === id);

export const isOptionOpen = (option: RegistrationOption, now: Date) =>
  now.getTime() <= new Date(option.closesAt).getTime();

export const openOption = (event: Event, optionId: string, now: Date) =>
  event.registration?.options.find(
    (option) => option.id === optionId && isOptionOpen(option, now)
  );
