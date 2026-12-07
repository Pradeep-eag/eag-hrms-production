import OrgUnitManager from "@/components/OrgUnitManager";

export default function DesignationsPage() {
  return (
    <OrgUnitManager
      title="Designations"
      singular="Designation"
      endpoint="/api/designations"
      managePermission="designation.manage"
      description="Create, edit and deactivate job designations."
      examples="e.g. Software Developer, HR Executive"
    />
  );
}
