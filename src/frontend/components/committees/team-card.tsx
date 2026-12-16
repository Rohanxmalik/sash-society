"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import type { CommitteeMember } from "@/shared/types";
import { initialsOf } from "./initials";

// A linked member's card opens their profile page.
export function TeamCard({ member }: { member: CommitteeMember }) {
  if (!member.profileHref) return <CardBody member={member} />;
  return (
    <Link
      href={member.profileHref}
      aria-label={`${member.name}, view profile`}
      className="block h-full rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
    >
      <CardBody member={member} />
    </Link>
  );
}

function CardBody({ member }: { member: CommitteeMember }) {
  return (
    <motion.div
      whileHover={{ y: -6 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="group bg-white border border-ink/8 rounded-lg overflow-hidden shadow-sm hover:shadow-xl hover:border-brand-gold/30 transition-all duration-300"
    >
      <div className="relative aspect-square bg-cream-dark overflow-hidden">
        {member.image ? (
          <Image
            src={member.image}
            alt={member.name}
            fill
            // Members' own photos are already resized when they upload them.
            unoptimized={member.image.startsWith("/api/")}
            className="object-cover object-top group-hover:scale-110 transition-transform duration-700 ease-out"
          />
        ) : (
          <div
            role="img"
            aria-label={member.name}
            className="absolute inset-0 flex items-center justify-center bg-brand-dark-teal"
          >
            <span className="font-heading text-6xl font-black tracking-tight text-brand-gold">
              {initialsOf(member.name)}
            </span>
          </div>
        )}
        {/* Gradient overlay on hover */}
        <div className="absolute inset-0 bg-gradient-to-t from-brand-dark-teal/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
      </div>
      <div className="p-5">
        <h3 className="text-base font-bold text-ink font-heading group-hover:text-brand-dark-teal transition-colors duration-300">
          {member.name}
        </h3>
        <p className="mt-1 text-sm text-brand-dark-teal font-medium">
          {member.title}
        </p>
        <p className="mt-1 text-xs text-ink-muted">{member.institution}</p>
        {member.profileHref && (
          <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-brand-teal">
            View profile →
          </p>
        )}
      </div>
    </motion.div>
  );
}
