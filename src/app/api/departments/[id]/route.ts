import { createOrgUnitItemRoutes, departmentConfig } from "@/lib/org-unit-routes";

export const { GET, PUT } = createOrgUnitItemRoutes(departmentConfig);
