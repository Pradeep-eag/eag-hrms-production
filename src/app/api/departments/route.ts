import { createOrgUnitCollectionRoutes, departmentConfig } from "@/lib/org-unit-routes";

export const { GET, POST } = createOrgUnitCollectionRoutes(departmentConfig);
