import Link from "next/link";

import { AdminUsers } from "@/components/admin/admin-users";
import { PriceBookAdmin } from "@/components/admin/price-book-admin";
import { requireCurrentAdmin } from "@/lib/auth/admin";
import { listAdminPriceBooks } from "@/lib/pricing/admin-service";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[]; page?: string | string[] }>;
}) {
  const { tab, page } = await searchParams;
  const showUsers = tab === "users";
  const returnTo = showUsers ? "/admin?tab=users" : "/admin";
  const admin = await requireCurrentAdmin(returnTo);

  return (
    <div className="simple-page admin-page">
      <div className="page-heading admin-heading">
        <h1>Administration</h1>
        <p>Signed in as {admin.email}.</p>
      </div>
      <nav aria-label="Administration sections" className="admin-tabs">
        <Link
          href="/admin"
          prefetch={false}
          aria-current={showUsers ? undefined : "page"}
        >
          Price Books
        </Link>
        <Link
          href="/admin?tab=users"
          prefetch={false}
          aria-current={showUsers ? "page" : undefined}
        >
          Users
        </Link>
      </nav>
      {showUsers ? (
        <AdminUsers
          requestedPage={typeof page === "string" ? Number(page) : 1}
        />
      ) : (
        <PriceBookAdmin initialBooks={await listAdminPriceBooks()} />
      )}
    </div>
  );
}
