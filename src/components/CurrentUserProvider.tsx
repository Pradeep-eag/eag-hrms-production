"use client";

import { createContext, useContext } from "react";
import type { Permission, Role } from "@/lib/permissions";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  employeeId: string | null;
  permissions: readonly Permission[];
};

const CurrentUserContext = createContext<CurrentUser | null>(null);

export function CurrentUserProvider({
  user,
  children,
}: {
  user: CurrentUser;
  children: React.ReactNode;
}) {
  return <CurrentUserContext.Provider value={user}>{children}</CurrentUserContext.Provider>;
}

export function useCurrentUser() {
  const user = useContext(CurrentUserContext);
  if (!user) throw new Error("useCurrentUser must be used inside the dashboard layout");
  return user;
}

// For showing/hiding UI only. The API checks permissions again on every request.
export function useCan() {
  const user = useCurrentUser();
  return (permission: Permission) => user.permissions.includes(permission);
}
