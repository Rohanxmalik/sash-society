"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, ChevronUp, Copy, MapPin, Phone } from "lucide-react";
import { Container } from "@/frontend/components/ui/container";
import { SocialIcon, type SocialNetwork } from "@/frontend/components/ui/social-icon";
import { siteConfig } from "@/shared/site-config";
import { FIRST_TEAR, Grain, TornEdge } from "./footer-art";
import { FooterPin } from "./footer-pin";
import { VisitorCounter } from "./visitor-counter";

const quickLinks = [
  { label: "About Us", href: "/about" },
  { label: "Constitution", href: "/constitution" },
  { label: "Conferences", href: "/conferences" },
  { label: "Membership", href: "/membership" },
  { label: "Gallery", href: "/conferences/gallery" },
  { label: "Journal", href: "/journal" },
  { label: "Contact", href: "/contact" },
];

const resourceLinks = [
  { label: "Network & Publications", href: "/network-publications" },
  { label: "Student & Career", href: "/student-career" },
  { label: "Conference Guidelines", href: "/conferences/guidelines" },
  { label: "Members List", href: "/membership/members" },
];

const policyLinks = [
  { label: "Privacy Policy", href: "/privacy" },
  { label: "Terms & Conditions", href: "/terms" },
  { label: "Cancellation & Refund Policy", href: "/refund-policy" },
  { label: "Shipping & Delivery Policy", href: "/delivery-policy" },
];

const NO_PROFILE_YET = "#";

const socialLinks: { label: string; href: string; network: SocialNetwork }[] = [
  { label: "X", href: siteConfig.social.twitter, network: "x" },
  { label: "Instagram", href: siteConfig.social.instagram, network: "instagram" },
  { label: "Facebook", href: siteConfig.social.facebook, network: "facebook" },
  { label: "LinkedIn", href: siteConfig.social.linkedin, network: "linkedin" },
  { label: "YouTube", href: siteConfig.social.youtube, network: "youtube" },
];

const EASE = [0.25, 0.1, 0.25, 1] as const;

// Fades each part up as the footer scrolls into view, unless the visitor
// prefers less motion.
function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const still = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={still ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.6, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

function SocialLink({ label, href, network }: { label: string; href: string; network: SocialNetwork }) {
  const hasProfile = href !== NO_PROFILE_YET;

  return (
    <a
      href={href}
      aria-label={label}
      target={hasProfile ? "_blank" : undefined}
      rel={hasProfile ? "noopener noreferrer" : undefined}
      onClick={hasProfile ? undefined : (event) => event.preventDefault()}
      className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-300 ${
        hasProfile ? "footer-icon-button text-white hover:bg-white/10 hover:text-brand-gold" : "text-white/40"
      }`}
    >
      <SocialIcon network={network} className="h-4 w-4" />
    </a>
  );
}

function BackToTop() {
  const still = useReducedMotion();
  return (
    <button
      type="button"
      aria-label="Back to top"
      onClick={() => window.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" })}
      className="footer-icon-button flex h-9 w-9 items-center justify-center rounded-full text-white hover:bg-white/10 hover:text-brand-gold transition-colors duration-300"
    >
      <ChevronUp className="h-5 w-5" />
    </button>
  );
}

function CopyEmail() {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(siteConfig.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Without clipboard access the address is still there to select.
    }
  };

  return (
    <div className="flex items-center gap-2">
      <a href={`mailto:${siteConfig.email}`} className="footer-underline text-sm text-white hover:text-brand-gold">
        {siteConfig.email}
      </a>
      <button
        type="button"
        onClick={copy}
        // Named by the address, so it is never mistaken for a form's "Email" field.
        aria-label={copied ? `Copied ${siteConfig.email}` : `Copy ${siteConfig.email}`}
        className="footer-icon-button flex h-8 w-8 items-center justify-center rounded-full text-white/80 hover:bg-white/10 hover:text-brand-gold transition-colors"
      >
        {copied ? <Check className="h-4 w-4 text-brand-gold" /> : <Copy className="h-4 w-4" />}
      </button>
      <span aria-live="polite" className="sr-only">
        {copied ? "Copied" : ""}
      </span>
    </div>
  );
}

// The time at the society's office. Shown only in the browser, so the page the
// server sends never disagrees with it.
function IndiaClock() {
  const [time, setTime] = useState<string | null>(null);

  useEffect(() => {
    const format = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const tick = () => setTime(format.format(new Date()));
    tick();
    const timer = setInterval(tick, 15_000);
    return () => clearInterval(timer);
  }, []);

  const [hours, minutes] = (time ?? "--:--").split(":");
  return (
    <p className="font-accent text-lg uppercase tracking-[0.2em] text-white/80 tabular-nums">
      IST {hours}
      <span aria-hidden="true" className="footer-clock-colon">
        :
      </span>
      <span className="sr-only">:</span>
      {minutes}
    </p>
  );
}

function LinkColumn({
  title,
  links,
  cta,
  align,
}: {
  title: string;
  links: { label: string; href: string }[];
  cta: { label: string; href: string };
  align: "left" | "right";
}) {
  const right = align === "right";
  return (
    <div className={`text-center ${right ? "md:text-right" : "md:text-left"}`}>
      <h3 className="font-accent text-lg uppercase tracking-[0.2em] text-brand-gold">{title}</h3>
      <ul
        className={`mt-3 grid justify-items-center gap-x-8 gap-y-2 ${
          links.length > 4 ? "grid-cols-2 md:w-fit" : "grid-cols-1"
        } ${right ? "md:ml-auto md:justify-items-end" : "md:justify-items-start"}`}
      >
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className={`footer-nudge text-sm text-white/85 hover:text-brand-gold ${
                right ? "footer-nudge--left" : ""
              }`}
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
      <Link
        href={cta.href}
        className="footer-cta mt-5 inline-block font-heading text-4xl font-bold tracking-tight text-white hover:text-brand-gold lg:text-5xl"
      >
        {cta.label}
      </Link>
    </div>
  );
}

function CreditLink() {
  return (
    <a
      href={siteConfig.credit.url}
      target="_blank"
      rel="noopener noreferrer"
      className="shrink-0 whitespace-nowrap text-xs text-ink-light hover:text-ink transition-colors duration-300"
    >
      Designed &amp; developed by{" "}
      <span className="credit-shimmer credit-shimmer--ink font-semibold">
        {siteConfig.credit.name}
      </span>
    </a>
  );
}

// On hover the label is underlined and the icon tips up, as in the inspiration.
function PaperSide({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="group/side flex flex-col items-center gap-2 text-center">
      <span className="footer-underline footer-side-label font-accent text-lg uppercase tracking-[0.2em] text-ink-light">
        {label}
      </span>
      <span className="footer-side-icon text-brand-dark-teal">{icon}</span>
      <div className="text-sm leading-relaxed text-ink-light">{children}</div>
    </div>
  );
}

function Sheet() {
  return (
    <Container className="relative z-10 pt-14 pb-10 md:pb-14 lg:pb-16">
      <Reveal className="grid items-center gap-6 md:grid-cols-3">
        <div className="flex items-center justify-center gap-1 md:justify-start">
          <BackToTop />
          <span className="mx-2 h-5 w-px bg-white/20" />
          {socialLinks.map((social) => (
            <SocialLink key={social.label} {...social} />
          ))}
        </div>
        <Link href="/" className="footer-logo flex items-center justify-center gap-3" aria-label="SASS home">
          <Image
            src="/images/logo.png"
            alt=""
            width={40}
            height={40}
            className="footer-logo-mark h-10 w-10 brightness-200"
          />
          <span className="font-heading text-3xl font-black tracking-tight text-white">SASS.</span>
        </Link>
        <div className="flex justify-center md:justify-end">
          <CopyEmail />
        </div>
      </Reveal>

      <Reveal delay={0.1} className="mt-10 grid gap-10 md:grid-cols-[1fr_auto_1fr] md:gap-8">
        <div className="order-2 space-y-6 md:order-1">
          <p className="hidden font-accent text-lg uppercase tracking-[0.2em] text-white/80 md:block">
            Est. 2025
          </p>
          <LinkColumn title="Explore" links={quickLinks} cta={{ label: "join.", href: "/membership" }} align="left" />
        </div>

        <div className="order-1 flex flex-col items-center gap-4 text-center md:order-2">
          <p className="text-sm text-white/85">{siteConfig.tagline}</p>
          <Link
            href="/membership"
            className="group/join flex w-72 max-w-full items-center justify-between gap-6 rounded-full bg-white py-1.5 pl-6 pr-1.5 text-sm font-medium text-brand-dark-teal shadow-lg shadow-black/10 hover:shadow-xl transition-shadow"
          >
            Become a member
            <span className="footer-knob flex h-9 w-9 items-center justify-center rounded-full bg-brand-gold text-ink">
              <ArrowRight className="h-4 w-4" />
            </span>
          </Link>
          <p className="flex items-center gap-2 text-base text-white">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-gold opacity-60 motion-reduce:animate-none" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-brand-gold" />
            </span>
            Memberships open
          </p>
        </div>

        <div className="order-3 space-y-6">
          <div className="hidden justify-end md:flex">
            <IndiaClock />
          </div>
          <LinkColumn
            title="Resources"
            links={resourceLinks}
            cta={{ label: "contact.", href: "/contact" }}
            align="right"
          />
        </div>
      </Reveal>
    </Container>
  );
}

function Paper() {
  const still = useReducedMotion();
  // Each pull of the pin tears a new edge.
  const [tear, setTear] = useState(FIRST_TEAR);
  const year = new Date().getFullYear();

  return (
    <div className="relative -mt-4 md:-mt-28 lg:-mt-40">
      <Grain className="z-[1] opacity-[0.18] mix-blend-multiply" />
      <motion.div
        initial={still ? false : { opacity: 0, y: 40 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-40px" }}
        transition={{ duration: 0.8, ease: EASE }}
      >
        <TornEdge seed={tear} className="block h-[150px] w-full md:h-[220px] lg:h-[300px]" />
      </motion.div>

      <div className="absolute left-1/2 z-20 top-[24px] w-9 -translate-x-1/2 md:top-[30px] md:w-12 lg:top-[40px] lg:w-[3.75rem]">
        <FooterPin className="w-full" onPull={() => setTear((seed) => seed + 1)} />
      </div>

      {/* flow-root keeps the content's negative margin from pulling this
          cream panel up over the torn edge. */}
      <div className="relative flow-root bg-cream text-ink">
        <Container className="relative z-[2] -mt-6 md:-mt-14 lg:-mt-32">
          <div className="grid items-end gap-10 pb-10 md:grid-cols-[1fr_auto_1fr]">
            <Reveal delay={0.3} className="order-2 md:order-1">
              <PaperSide icon={<MapPin className="h-5 w-5" />} label="Visit">
                <Link href="/contact" className="mx-auto block max-w-[16rem] hover:text-brand-dark-teal transition-colors">
                  {siteConfig.address}
                </Link>
              </PaperSide>
            </Reveal>

            <Reveal delay={0.45} className="order-1 text-center md:order-2">
              <p className="font-heading text-base text-ink-light">{siteConfig.name}</p>
              <Link
                href="/"
                className="footer-wordmark mt-2 font-heading text-7xl font-black leading-none tracking-tighter text-ink sm:text-8xl lg:text-9xl"
              >
                SASS<span className="text-brand-dark-teal">.</span>
              </Link>
            </Reveal>

            <Reveal delay={0.3} className="order-3 flex flex-col items-center gap-5">
              <VisitorCounter tone="paper" />
              <PaperSide icon={<Phone className="h-5 w-5" />} label="Call">
                {siteConfig.phones.map((phone) => (
                  <span key={phone} className="block">
                    <a
                      href={`tel:${phone.replace(/\s/g, "")}`}
                      className="footer-underline hover:text-brand-dark-teal"
                    >
                      {phone}
                    </a>
                  </span>
                ))}
              </PaperSide>
            </Reveal>
          </div>

          {/* Three equal-sided columns, so the middle line sits right under the
              SASS wordmark. */}
          <div className="grid items-center justify-items-center gap-5 border-t border-ink/10 py-6 lg:grid-cols-[1fr_auto_1fr]">
            <div className="w-fit text-center text-xs text-ink-muted sm:text-left lg:justify-self-start">
              <p className="sm:whitespace-nowrap">
                &copy; {year} South Asian Sociological Society. All rights reserved.
              </p>
              {/* From tablets up, exactly as wide as the line above: w-0 keeps the
                  links from setting the width, min-w-full stretches them to it.
                  On phones they simply wrap, centred. */}
              <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1.5 sm:grid sm:w-0 sm:min-w-full sm:grid-cols-2 sm:gap-x-0">
                {policyLinks.map((link, index) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`footer-underline sm:whitespace-nowrap hover:text-ink ${
                      index % 2 ? "justify-self-end" : "justify-self-start"
                    }`}
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            </div>
            <p className="font-accent text-base uppercase tracking-[0.25em] text-ink-muted">
              Maharashtra · India
            </p>
            <div className="lg:justify-self-end">
              <CreditLink />
            </div>
          </div>
        </Container>
      </div>
    </div>
  );
}

export function Footer() {
  return (
    <footer className="relative overflow-hidden bg-brand-dark-teal text-white">
      <Grain className="opacity-[0.16] mix-blend-overlay" />
      <Sheet />
      <Paper />
    </footer>
  );
}
