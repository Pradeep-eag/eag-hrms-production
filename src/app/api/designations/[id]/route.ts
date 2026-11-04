import { createOrgUnitItemRoutes, designationConfig } from "@/lib/org-unit-routes";

export const { GET, PUT } = createOrgUnitItemRoutes(designationConfig);
