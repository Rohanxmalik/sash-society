"use client";

import { useState } from "react";
import type { CommitteeMember } from "@/shared/types";
import { TeamCard } from "./team-card";

type Tab = { id: string; label: string; members: CommitteeMember[] };

export function CommitteeTabs({ committees }: { committees: Tab[] }) {
  const [activeId, setActiveId] = useState(committees[0]?.id);
  const active = committees.find((tab) => tab.id === activeId) ?? committees[0];

  return (
    <>
      <div className="flex flex-wrap gap-2 mb-8">
        {committees.map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={tab.id === activeId}
            onClick={() => setActiveId(tab.id)}
            className={`px-4 py-2 text-sm font-medium rounded-full border transition-all duration-300 ${
              tab.id === activeId
                ? "bg-brand-dark-teal text-white border-brand-dark-teal shadow-md"
                : "bg-white text-ink-light border-ink/15 hover:border-brand-dark-teal hover:text-brand-dark-teal hover:shadow-sm"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {active?.members.map((member) => (
          <TeamCard key={member.id} member={member} />
        ))}
      </div>
    </>
  );
}
