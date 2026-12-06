import type { Metadata } from "next";
import { AuthShell } from "@/frontend/components/auth/auth-shell";
import { ForgotPasswordForm } from "@/frontend/components/auth/forgot-password-form";
import { emailSchema } from "@/shared/validation/auth";

export const metadata: Metadata = {
  title: "Forgot Password",
  description: "Reset your SASS account password.",
};

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  // Filled in from the welcome email's link. Anything that is not an email
  // address is ignored.
  const parsed = emailSchema.safeParse({ email: (await searchParams).email });

  return (
    <AuthShell
      title="Forgot Password"
      subtitle="We will email you a link to choose a new password."
    >
      <ForgotPasswordForm defaultEmail={parsed.success ? parsed.data.email : ""} />
    </AuthShell>
  );
}
