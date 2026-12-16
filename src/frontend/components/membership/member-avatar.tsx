import Image from "next/image";
import { initialsOf } from "@/frontend/components/committees/initials";
import { cn } from "@/frontend/lib/utils";

// A member's photo, or their initials on the society's colours when there is none.
export function MemberAvatar({
  name,
  photoUrl,
  sizes,
  className,
  imageClassName,
  initialsClassName = "text-6xl",
}: {
  name: string;
  photoUrl: string | null;
  sizes: string;
  className?: string;
  imageClassName?: string;
  initialsClassName?: string;
}) {
  return (
    <div className={cn("relative overflow-hidden bg-cream-dark", className)}>
      {photoUrl ? (
        <Image
          src={photoUrl}
          alt={name}
          fill
          sizes={sizes}
          // Members' photos are already resized when they upload them.
          unoptimized
          className={cn("object-cover object-top", imageClassName)}
        />
      ) : (
        <div
          role="img"
          aria-label={name}
          className="absolute inset-0 flex items-center justify-center bg-brand-dark-teal"
        >
          <span
            className={cn(
              "font-heading font-black tracking-tight text-brand-gold",
              initialsClassName
            )}
          >
            {initialsOf(name)}
          </span>
        </div>
      )}
    </div>
  );
}
