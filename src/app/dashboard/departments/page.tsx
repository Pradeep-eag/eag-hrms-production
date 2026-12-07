import OrgUnitManager from "@/components/OrgUnitManager";

export default function DepartmentsPage() {
  return (
    <OrgUnitManager
      title="Departments"
      singular="Department"
      endpoint="/api/departments"
      managePermission="department.manage"
      description="Create, edit and deactivate departments."
      examples="e.g. Engineering, HR, Finance"
    />
  );
}
