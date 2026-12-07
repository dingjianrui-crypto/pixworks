import { desc, eq } from "drizzle-orm";
import Link from "next/link";

import { db } from "@/lib/db";
import { creditAccounts, users } from "@/lib/db/schema";

const PAGE_SIZE = 50;
const creditFormat = new Intl.NumberFormat("en");
const dateFormat = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "UTC",
});

function Timestamp({ value }: { value: Date }) {
  return <time dateTime={value.toISOString()}>{dateFormat.format(value)}</time>;
}

export async function AdminUsers({ requestedPage }: { requestedPage: number }) {
  const totalUsers = await db.$count(users);
  const totalPages = Math.max(1, Math.ceil(totalUsers / PAGE_SIZE));
  const page = Number.isSafeInteger(requestedPage)
    ? Math.min(Math.max(1, requestedPage), totalPages)
    : 1;
  const registeredUsers = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      createdAt: users.createdAt,
      lastLoginAt: users.lastLoginAt,
      balance: creditAccounts.balance,
    })
    .from(users)
    .leftJoin(creditAccounts, eq(creditAccounts.userId, users.id))
    .orderBy(desc(users.createdAt), desc(users.id))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);

  return (
    <section className="simple-card" aria-label="Registered users">
      {registeredUsers.length === 0 ? (
        <div className="empty-state">
          <strong>No registered users on this page.</strong>
        </div>
      ) : (
        <div className="admin-table-scroll">
          <table className="admin-table admin-users-table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Email</th>
                <th scope="col">Registered (UTC)</th>
                <th scope="col">Last login (UTC)</th>
                <th scope="col" className="admin-credit-balance">
                  Remaining credits
                </th>
              </tr>
            </thead>
            <tbody>
              {registeredUsers.map((user) => (
                <tr key={user.id}>
                  <td>{user.name || "—"}</td>
                  <td>{user.email}</td>
                  <td>
                    <Timestamp value={user.createdAt} />
                  </td>
                  <td>
                    {user.lastLoginAt ? (
                      <Timestamp value={user.lastLoginAt} />
                    ) : (
                      "Unknown"
                    )}
                  </td>
                  <td className="admin-credit-balance">
                    {creditFormat.format(user.balance ?? 0n)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="admin-table-pagination">
        <span>
          {totalUsers} {totalUsers === 1 ? "user" : "users"}
        </span>
        {totalPages > 1 && (
          <div>
            {page > 1 && (
              <Link href={`/admin?tab=users&page=${page - 1}`} prefetch={false}>
                Previous
              </Link>
            )}
            <span>
              Page {page} of {totalPages}
            </span>
            {page < totalPages && (
              <Link href={`/admin?tab=users&page=${page + 1}`} prefetch={false}>
                Next
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
