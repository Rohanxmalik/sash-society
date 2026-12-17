"use client";

import { useState, type ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { saveProfileAction } from "@/backend/profiles/actions";
import { Button } from "@/frontend/components/ui/button";
import { FormAlert } from "@/frontend/components/ui/form-alert";
import { FormField, SelectField, TextAreaField } from "@/frontend/components/ui/form-field";
import { PhoneField } from "@/frontend/components/ui/phone-field";
import { COUNTRIES } from "@/shared/countries";
import { profileSchema } from "@/shared/validation/profile";

type ProfileFormInput = z.input<typeof profileSchema>;
type SaveProfile = (values: unknown) => Promise<{ ok: boolean; message?: string }>;

// The admin form hides the name and phone, which the server ignores for it, so
// they must not stop the form submitting.
const adminFormSchema = profileSchema.extend({ fullName: z.string(), phone: z.string() });

export type ProfileFormValues = {
  fullName: string;
  phone: string;
  designation: string;
  institution: string;
  country: string;
  bio: string;
  researchInterests: string;
  website: string;
  linkedin: string;
  twitter: string;
  scholar: string;
  education: string;
  experience: string;
  publications: string;
  showInDirectory: boolean;
  showEmail: boolean;
};

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="border-t border-ink/10 pt-6 first:border-t-0 first:pt-0">
      <legend className="sr-only">{title}</legend>
      <h3 aria-hidden className="text-sm font-bold uppercase tracking-wider text-brand-dark-teal">
        {title}
      </h3>
      <p className="mt-1 mb-5 text-sm text-ink-muted">{description}</p>
      <div className="space-y-5">{children}</div>
    </fieldset>
  );
}

function CountrySelect({ saved, ...props }: { saved: string } & React.ComponentProps<"select">) {
  // A country typed before the list existed stays selectable.
  const known = COUNTRIES.some((country) => country.name === saved);
  return (
    <SelectField label="Country" {...props}>
      <option value="">Choose a country</option>
      {!known && saved ? <option value={saved}>{saved}</option> : null}
      {COUNTRIES.map((country) => (
        <option key={country.code} value={country.name}>
          {country.name}
        </option>
      ))}
    </SelectField>
  );
}

function Checkbox({ children, ...props }: React.ComponentProps<"input">) {
  return (
    <label className="flex gap-3 text-sm text-ink-light cursor-pointer">
      <input {...props} type="checkbox" className="mt-0.5 accent-brand-dark-teal" />
      <span>{children}</span>
    </label>
  );
}

// With admin, an admin fills in a member's profile from their admin page: the
// name and phone are edited there with the member's details instead.
export function ProfileForm({
  initial,
  save = saveProfileAction,
  admin = false,
}: {
  initial: ProfileFormValues;
  save?: SaveProfile;
  admin?: boolean;
}) {
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormInput>({
    resolver: zodResolver(admin ? adminFormSchema : profileSchema),
    defaultValues: initial,
  });

  const onSubmit = async (values: ProfileFormInput) => {
    setSaved(false);
    const result = await save(values);
    setProblem(result.ok ? null : (result.message ?? "Please try again."));
    setSaved(result.ok);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-8" noValidate>
      {problem && <FormAlert>{problem}</FormAlert>}

      <Section
        title="Basic information"
        description="Your name, designation, institution and country appear on your profile page."
      >
        <div className="grid gap-5 sm:grid-cols-2">
          {!admin && (
            <FormField
              {...register("fullName")}
              label="Full Name *"
              autoComplete="name"
              error={errors.fullName?.message}
            />
          )}
          <FormField
            {...register("designation")}
            label="Designation *"
            autoComplete="organization-title"
            placeholder="Assistant Professor"
            error={errors.designation?.message}
          />
          <FormField
            {...register("institution")}
            label="Institution"
            autoComplete="organization"
            placeholder="University or college"
            error={errors.institution?.message}
          />
          <CountrySelect {...register("country")} saved={initial.country} />
        </div>
        {!admin && (
          <>
            <Controller
              control={control}
              name="phone"
              render={({ field }) => (
                <PhoneField
                  label="Phone Number *"
                  name={field.name}
                  value={field.value ?? ""}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={errors.phone?.message}
                />
              )}
            />
            <p className="-mt-3 text-xs text-ink-muted">
              Your phone number is never shown to other members.
            </p>
          </>
        )}
      </Section>

      <Section title="About you" description="A short introduction for other members.">
        <TextAreaField
          {...register("bio")}
          label="Short Bio"
          rows={5}
          maxLength={1000}
          placeholder="Your work, teaching and research in a few sentences"
          hint="Up to 1,000 characters."
          error={errors.bio?.message}
        />
        <FormField
          {...register("researchInterests")}
          label="Research Interests"
          maxLength={300}
          placeholder="Gender studies, Migration, Rural sociology"
          hint="Separate each interest with a comma."
          error={errors.researchInterests?.message}
        />
      </Section>

      <Section title="Links" description="Where other members can follow your work.">
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField
            {...register("linkedin")}
            label="LinkedIn"
            type="url"
            placeholder="linkedin.com/in/your-name"
            error={errors.linkedin?.message}
          />
          <FormField
            {...register("twitter")}
            label="X (Twitter)"
            placeholder="@your_name"
            error={errors.twitter?.message}
          />
          <FormField
            {...register("scholar")}
            label="Google Scholar or ORCID"
            type="url"
            placeholder="scholar.google.com/citations?user=..."
            error={errors.scholar?.message}
          />
          <FormField
            {...register("website")}
            label="Website"
            type="url"
            autoComplete="url"
            placeholder="www.yourwebsite.com"
            error={errors.website?.message}
          />
        </div>
      </Section>

      <Section title="Background" description="Your academic record, shown on your profile page.">
        <TextAreaField
          {...register("education")}
          label="Education"
          placeholder="Degrees, and the universities you attended"
          error={errors.education?.message}
        />
        <TextAreaField
          {...register("experience")}
          label="Experience"
          placeholder="Positions and roles"
          error={errors.experience?.message}
        />
        <TextAreaField
          {...register("publications")}
          label="Publications"
          placeholder="Articles, books and chapters"
          error={errors.publications?.message}
        />
      </Section>

      <Section title="Privacy" description="Choose what others can see.">
        <Checkbox {...register("showInDirectory")}>
          Show me in the public Members Directory, with my profile page
        </Checkbox>
        <Checkbox {...register("showEmail")}>
          Show my email address on my profile page to members who are logged in
        </Checkbox>
      </Section>

      <div className="flex flex-wrap items-center gap-4 border-t border-ink/10 pt-6">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Saving..." : "Save Profile"}
        </Button>
        {saved && (
          <FormAlert tone="success">{admin ? "Profile saved." : "Your profile has been saved."}</FormAlert>
        )}
      </div>
    </form>
  );
}
