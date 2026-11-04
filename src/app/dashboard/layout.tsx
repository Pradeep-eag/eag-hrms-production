import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/session";
import DashboardShell from "@/components/DashboardShell";

// Every /dashboard page goes through this layout. It loads the user on the
// server; if the token is valid but the account was deactivated or deleted,
// the user is sent back to the login page.
export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const user = await getSessionUser();

  if (!user) redirect("/?session=expired");

  return <DashboardShell user={{ ...user, permissions: [...user.permissions] }}>{children}</DashboardShell>;
}
