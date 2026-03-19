import { ReactNode } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/utils/supabase/server";
import ThemeToggle from "@/components/ThemeToggle";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login?next=/dashboard");

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_superadmin,is_matrix_admin")
    .eq("id", user.id)
    .single();

  const allowed = !!profile?.is_superadmin || !!profile?.is_matrix_admin;
  if (!allowed) redirect("/login?next=/dashboard");

  return (
    <div className="mx-auto max-w-[1400px] p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="text-lg font-black tracking-tight">Prompt Chain Admin</div>
          <Link
            href="/dashboard"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-900
                       dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          >
            Dashboard
          </Link>
        </div>

        <div className="flex items-center gap-3">
          <ThemeToggle />

          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-900
                         dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>

      {children}
    </div>
  );
}