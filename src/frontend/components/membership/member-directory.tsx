"use client";

import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Badge } from "@/frontend/components/ui/badge";
import { MemberAvatar } from "./member-avatar";

export type DirectoryEntry = {
  href: string;
  fullName: string;
  memberType: string;
  designation: string;
  institution: string;
  country: string;
  photoUrl: string | null;
};

const ALL_TYPES = "All Members";

const matches = (entry: DirectoryEntry, query: string) =>
  `${entry.fullName} ${entry.designation} ${entry.institution} ${entry.country}`
    .toLowerCase()
    .includes(query);

function MemberCard({ entry }: { entry: DirectoryEntry }) {
  return (
    <Link
      href={entry.href}
      className="group block h-full bg-white border border-ink/8 rounded-lg overflow-hidden shadow-sm hover:shadow-xl hover:border-brand-gold/30 hover:-translate-y-1.5 transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
    >
      <MemberAvatar
        name={entry.fullName}
        photoUrl={entry.photoUrl}
        sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
        className="aspect-square"
        imageClassName="group-hover:scale-105 transition-transform duration-700 ease-out"
      />
      <div className="p-5">
        <h3 className="text-base font-bold text-ink font-heading group-hover:text-brand-dark-teal transition-colors duration-300">
          {entry.fullName}
        </h3>
        {entry.designation && (
          <p className="mt-1 text-sm text-brand-dark-teal font-medium">{entry.designation}</p>
        )}
        {entry.institution && <p className="mt-1 text-xs text-ink-muted">{entry.institution}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Badge variant="outline">{entry.memberType}</Badge>
          {entry.country && <span className="text-xs text-ink-muted">{entry.country}</span>}
        </div>
        <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-brand-teal">
          View profile →
        </p>
      </div>
    </Link>
  );
}

export function MemberDirectory({ members }: { members: DirectoryEntry[] }) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState(ALL_TYPES);

  const types = [...new Set(members.map((entry) => entry.memberType))].sort();
  const visible = members.filter(
    (entry) =>
      (type === ALL_TYPES || entry.memberType === type) &&
      matches(entry, query.trim().toLowerCase())
  );

  return (
    <>
      <div className="max-w-md mx-auto mb-6">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-ink-muted" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name, institution or country..."
            aria-label="Search members"
            className="w-full border border-ink/20 rounded-sm pl-12 pr-4 py-3 text-sm bg-white focus:outline-none focus:border-brand-teal focus:ring-1 focus:ring-brand-teal"
          />
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-2 mb-3">
        {[ALL_TYPES, ...types].map((label) => (
          <button
            key={label}
            type="button"
            aria-pressed={label === type}
            onClick={() => setType(label)}
            className={`px-4 py-2 text-sm font-medium rounded-full border transition-all duration-300 ${
              label === type
                ? "bg-brand-dark-teal text-white border-brand-dark-teal shadow-md"
                : "bg-white text-ink-light border-ink/15 hover:border-brand-dark-teal hover:text-brand-dark-teal hover:shadow-sm"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <p className="mb-10 text-center text-sm text-ink-muted">
        Showing {visible.length} of {members.length} members
      </p>

      {visible.length > 0 ? (
        <ul className="grid gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {visible.map((entry) => (
            <li key={entry.href}>
              <MemberCard entry={entry} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-center text-ink-light">No members found.</p>
      )}
    </>
  );
}
