import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";
import { getDashboardPathByRole } from "@/lib/supabase/proxy";

export default async function DashboardRedirectPage() {
  const profile = await getCurrentProfile();

  if (!profile) {
    redirect("/login");
  }

  redirect(getDashboardPathByRole(profile.role));
}
