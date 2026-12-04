import { requireRole } from "@/lib/auth";
import { DashboardNavbar } from "@/components/dashboard/DashboardNavbar";

export default async function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await requireRole("student");

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <DashboardNavbar profile={profile} />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        {children}
      </main>
    </div>
  );
}
