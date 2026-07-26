import { PriceBookAdmin } from "@/components/admin/price-book-admin";
import { requireCurrentAdmin } from "@/lib/auth/admin";
import { listAdminPriceBooks } from "@/lib/pricing/admin-service";

export default async function AdminPage() {
  const admin = await requireCurrentAdmin();
  const books = await listAdminPriceBooks();

  return <PriceBookAdmin adminEmail={admin.email} initialBooks={books} />;
}
