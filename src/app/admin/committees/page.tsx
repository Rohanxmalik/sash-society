import { linkCommitteeAction, unlinkCommitteeAction } from "@/backend/admin/actions";
import { requireAdmin } from "@/backend/auth/session";
import { listCommitteeLinks, listLinkableMembers } from "@/backend/committees/links";
import { suggestMember } from "@/backend/committees/suggest";
import { getDb } from "@/backend/db";
import { AdminTable, Cell } from "@/frontend/components/admin/admin-table";
import { Button } from "@/frontend/components/ui/button";
import { FormAlert } from "@/frontend/components/ui/form-alert";
import { committeePeople } from "@/shared/committees";

const SELECT_CLASSES =
  "min-w-64 border border-ink/20 rounded-sm px-3 py-2 text-sm bg-white";

export default async function AdminCommitteesPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  await requireAdmin();
  const { notice } = await searchParams;

  const db = getDb();
  const [links, members] = await Promise.all([
    listCommitteeLinks(db),
    listLinkableMembers(db),
  ]);
  const linkFor = new Map(links.map((link) => [link.personId, link]));
  const people = committeePeople();
  const linkedCount = people.filter(({ id }) => linkFor.has(id)).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-ink font-heading">
          Committees ({linkedCount} of {people.length} linked)
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-ink-light">
          Link each person on the committee pages to their member account. Their
          cards then show the name, photo, designation and institution from their
          own profile, and change whenever they update it. Anyone not linked keeps
          the details written in the committee lists.
        </p>
      </div>

      {notice && <FormAlert tone="success">{notice}</FormAlert>}

      <AdminTable headers={["Committee card", "Committees", "Member account", ""]}>
        {people.map((person) => {
          const link = linkFor.get(person.id);
          const suggested = link ? null : suggestMember(person.name, members);

          return (
            <tr key={person.id}>
              <Cell>{person.name}</Cell>
              <Cell>{person.committees.join(", ")}</Cell>
              <Cell>
                <p className="mb-2 text-xs font-semibold text-ink">
                  {link ? `Linked to ${link.fullName}` : "Not linked"}
                </p>
                <form action={linkCommitteeAction} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="personId" value={person.id} />
                  <select
                    name="userId"
                    required
                    aria-label={`Member account for ${person.name}`}
                    defaultValue={link?.userId ?? suggested ?? ""}
                    className={SELECT_CLASSES}
                  >
                    <option value="" disabled>
                      Choose a member
                    </option>
                    {members.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.fullName} ({member.email ?? "no email"})
                      </option>
                    ))}
                  </select>
                  <Button type="submit" variant="secondary" size="sm">
                    {link ? "Change" : "Link"}
                  </Button>
                </form>
                {suggested && (
                  <p className="mt-1 text-xs text-ink-muted">
                    Suggested from the name. Check it before linking.
                  </p>
                )}
              </Cell>
              <Cell>
                {link && (
                  <form action={unlinkCommitteeAction}>
                    <input type="hidden" name="personId" value={person.id} />
                    <Button type="submit" variant="outline" size="sm">
                      Unlink
                    </Button>
                  </form>
                )}
              </Cell>
            </tr>
          );
        })}
      </AdminTable>
    </div>
  );
}
