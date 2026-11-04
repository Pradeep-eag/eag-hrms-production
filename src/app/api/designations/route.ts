import { createOrgUnitCollectionRoutes, designationConfig } from "@/lib/org-unit-routes";

export const { GET, POST } = createOrgUnitCollectionRoutes(designationConfig);
