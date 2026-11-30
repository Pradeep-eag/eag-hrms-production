
"use client";

import { useEffect, useState } from "react";
import * as XLSX from "xlsx";
import { useCan } from "@/components/CurrentUserProvider";
import { useApiData } from "@/lib/use-api-data";
import {
  Alert,
  Card,
  PageContainer,
  PageHeader,
  StatusBadge,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui";

type RequestStatus = "Pending" | "Approved" | "Rejected";

type EmployeeInfo = {
  _id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  email?: string;
};

type UserInfo = {
  _id: string;
  name?: string;
  email?: string;
  role?: string;
};

type EmployeeChangeRequest = {
  _id: string;
  employee: EmployeeInfo;
  requestedBy: UserInfo;
  reviewedBy?: UserInfo | null;
  requestedChanges: Record<string, unknown>;
  originalFileName: string;
  originalFileSize: number;
  originalContentType: string;
  status: RequestStatus;
  reviewRemarks?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
};

type ListResponse = {
  success: boolean;
  requests: EmployeeChangeRequest[];
  total: number;
  page: number;
  limit: number;
};

type EmployeeWorkbookExportResponse = {
  success: boolean;
  message?: string;
  totalEmployees: number;
  headers: string[];
  rows: string[][];
  includedSalary: boolean;
  includedBank: boolean;
};

type ReviewResponse = {
  success: boolean;
  message: string;
  status?: RequestStatus;
};

const PAGE_SIZE = 20;

function formatDate(value?: string) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatFieldName(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[._]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return "—";

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (value instanceof Date) {
    return formatDate(value.toISOString());
  }

  if (typeof value === "object") {
    return JSON.stringify(value);
  }

  return String(value);
}

function flattenChanges(
  value: Record<string, unknown>,
  prefix = ""
): { path: string; value: unknown }[] {
  const result: { path: string; value: unknown }[] = [];

  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;

    if (
      child !== null &&
      typeof child === "object" &&
      !Array.isArray(child) &&
      !(child instanceof Date)
    ) {
      result.push(
        ...flattenChanges(
          child as Record<string, unknown>,
          path
        )
      );
    } else {
      result.push({ path, value: child });
    }
  }

  return result;
}

export default function EmployeeChangeRequestsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState("Pending");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [remarks, setRemarks] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [reviewMessage, setReviewMessage] = useState("");
  const [reviewLoading, setReviewLoading] = useState(false);

  const can = useCan();

  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [exportMessage, setExportMessage] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);

    return () => clearTimeout(timer);
  }, [search]);

  const params = new URLSearchParams({
    page: String(page),
    limit: String(PAGE_SIZE),
    status,
  });

  if (debouncedSearch) {
    params.set("q", debouncedSearch);
  }

  const { data, error, loading, reload } =
    useApiData<ListResponse>(
      `/api/employees/details-request?${params}`
    );

  const requests = data?.requests ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const hasFilters = Boolean(search || status !== "All");

  function clearFilters() {
    setSearch("");
    setDebouncedSearch("");
    setStatus("All");
    setPage(1);
    setExpandedId(null);
  }

  function openReview(request: EmployeeChangeRequest) {
    setReviewingId(request._id);
    setRemarks("");
    setReviewError("");
    setReviewMessage("");
  }

  function closeReview() {
    if (reviewLoading) return;

    setReviewingId(null);
    setRemarks("");
    setReviewError("");
  }

  async function submitReview(
    requestId: string,
    action: "approve" | "reject"
  ) {
    if (reviewLoading) return;

    if (remarks.trim().length > 1000) {
      setReviewError("Remarks cannot exceed 1000 characters.");
      return;
    }

    const confirmation =
      action === "approve"
        ? "Approve this request and apply the changes to the employee record?"
        : "Reject this employee details change request?";

    if (!window.confirm(confirmation)) {
      return;
    }

    setReviewLoading(true);
    setReviewError("");
    setReviewMessage("");

    try {
      const response = await fetch(
        `/api/employees/details-request/${requestId}/review`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action,
            remarks: remarks.trim(),
          }),
        }
      );

      const result =
        (await response.json().catch(() => null)) as
          | ReviewResponse
          | null;

      if (!response.ok || !result?.success) {
        throw new Error(
          result?.message ||
            "Unable to review this request. Please try again."
        );
      }

      setReviewMessage(result.message);
      setReviewingId(null);
      setRemarks("");
      setExpandedId(null);

      await reload();
    } catch (error) {
      setReviewError(
        error instanceof Error
          ? error.message
          : "Something went wrong while reviewing the request."
      );
    } finally {
      setReviewLoading(false);
    }
  }

  async function handleEmployeeExport() {
    try {
      setExporting(true);
      setExportError("");
      setExportMessage("");

      const response = await fetch(
        "/api/employees/master-workbook/export",
        {
          method: "GET",
          credentials: "same-origin",
          headers: {
            Accept: "application/json",
          },
        }
      );

      const data =
        (await response.json()) as EmployeeWorkbookExportResponse;

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to export employee data."
        );
      }

      if (
        !Array.isArray(data.headers) ||
        data.headers.length !== 167
      ) {
        throw new Error(
          "The export returned an unexpected column structure."
        );
      }

      if (
        !Array.isArray(data.rows) ||
        data.rows.some(
          (row) =>
            !Array.isArray(row) ||
            row.length !== data.headers.length
        )
      ) {
        throw new Error(
          "The exported employee records do not match the template columns."
        );
      }

      const worksheet = XLSX.utils.aoa_to_sheet([
        data.headers,
        ...data.rows,
      ]);

      const workbook = XLSX.utils.book_new();

      XLSX.utils.book_append_sheet(
        workbook,
        worksheet,
        "Employee Master"
      );

      const today = new Date().toLocaleDateString("en-CA");

      const filename =
        `EAG-HRMS-Employee-Master-Export-${today}.xlsx`;

      XLSX.writeFile(workbook, filename);

      setExportMessage(
        `Successfully exported ${data.totalEmployees} employee records.`
      );
    } catch (error) {
      setExportError(
        error instanceof Error
          ? error.message
          : "Employee export failed."
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="Employee Change Requests"
        description="Review employee-submitted details changes and approve or reject requests."
        actions={
          <div className="flex flex-wrap gap-2">
            {can("employee.read.all") && (
              <button
                type="button"
                onClick={handleEmployeeExport}
                disabled={exporting}
                className={primaryButtonClass}
              >
                {exporting
                  ? "Exporting employee data..."
                  : "Download Current Employee Workbook"}
              </button>
            )}

            <button
              type="button"
              onClick={reload}
              disabled={loading}
              className={secondaryButtonClass}
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        }
      />

      {exportMessage && (
        <div className="mb-6">
          <Alert tone="success">{exportMessage}</Alert>
        </div>
      )}

      {exportError && (
        <div className="mb-6">
          <Alert tone="error">{exportError}</Alert>
        </div>
      )}

      {reviewMessage && (
        <div className="mb-6">
          <Alert tone="success">{reviewMessage}</Alert>
        </div>
      )}

      {reviewError && (
        <div className="mb-6">
          <Alert tone="error">{reviewError}</Alert>
        </div>
      )}

      <Card className="mb-6">
        <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search employee, requester or filename"
            aria-label="Search employee change requests"
            className={`${inputClass} md:col-span-2`}
          />

          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
              setExpandedId(null);
            }}
            aria-label="Filter by request status"
            className={inputClass}
          >
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
            <option value="All">All statuses</option>
          </select>
        </div>
      </Card>

      <Card
        title={`Change Requests${loading ? "" : ` (${total})`}`}
        actions={
          hasFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="text-sm font-medium text-blue-800 hover:underline"
            >
              Clear filters
            </button>
          ) : undefined
        }
      >
        {loading && requests.length === 0 ? (
          <p className="p-10 text-center text-slate-500">
            Loading employee change requests...
          </p>
        ) : error ? (
          <div className="p-6">
            <Alert tone="error">{error}</Alert>
          </div>
        ) : requests.length === 0 ? (
          <div className="p-10 text-center text-slate-500">
            {hasFilters
              ? "No requests match these filters."
              : "No employee change requests found."}
          </div>
        ) : (
          <div className={loading ? "opacity-60" : ""}>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50">
                  <tr>
                    {[
                      "Employee",
                      "Submitted By",
                      "Submitted On",
                      "Status",
                      "Actions",
                    ].map((heading) => (
                      <th
                        key={heading}
                        className="px-6 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap"
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200">
                  {requests.map((request) => {
                    const expanded =
                      expandedId === request._id;

                    const employeeName = request.employee
                      ? `${request.employee.firstName} ${request.employee.lastName}`
                      : "Employee unavailable";

                    const changes = flattenChanges(
                      request.requestedChanges ?? {}
                    );

                    return (
                      <tr key={request._id}>
                        <td colSpan={5} className="p-0">
                          <div className="grid grid-cols-1 md:grid-cols-[1.2fr_1fr_1fr_0.8fr_auto] items-center gap-3 px-6 py-4 hover:bg-slate-50">
                            <div>
                              <p className="font-semibold text-slate-900">
                                {employeeName}
                              </p>
                              <p className="text-sm text-slate-500">
                                {request.employee?.employeeId || "—"}
                              </p>
                            </div>

                            <div>
                              <p className="text-sm text-slate-800">
                                {request.requestedBy?.name || "Unknown"}
                              </p>
                              <p className="text-xs text-slate-500">
                                {request.requestedBy?.email || ""}
                              </p>
                            </div>

                            <p className="text-sm text-slate-600">
                              {formatDate(request.createdAt)}
                            </p>

                            <div>
                              <StatusBadge status={request.status} />
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setExpandedId(
                                  expanded ? null : request._id
                                )
                              }
                              className={secondaryButtonClass}
                            >
                              {expanded ? "Hide details" : "View details"}
                            </button>
                          </div>

                          {expanded && (
                            <div className="border-t border-slate-200 bg-slate-50 p-5 sm:p-6">
                              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-5">
                                <div>
                                  <h3 className="font-semibold text-slate-900">
                                    Requested Changes
                                  </h3>
                                  <p className="text-sm text-slate-500 mt-1">
                                    {changes.length} field
                                    {changes.length === 1 ? "" : "s"} requested
                                  </p>
                                </div>

                                <a
                                  href={`/api/employees/details-request/${request._id}/workbook`}
                                  className={secondaryButtonClass}
                                >
                                  Download Original Workbook
                                </a>
                              </div>

                              {changes.length === 0 ? (
                                <p className="text-sm text-slate-500">
                                  No requested changes are available.
                                </p>
                              ) : (
                                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                                  <table className="w-full">
                                    <thead className="bg-slate-100">
                                      <tr>
                                        <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-slate-500">
                                          Field
                                        </th>
                                        <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-slate-500">
                                          Requested Value
                                        </th>
                                      </tr>
                                    </thead>

                                    <tbody className="divide-y divide-slate-200">
                                      {changes.map((change) => (
                                        <tr key={change.path}>
                                          <td className="px-4 py-3 text-sm font-medium text-slate-700 whitespace-nowrap">
                                            {formatFieldName(change.path)}
                                          </td>
                                          <td className="px-4 py-3 text-sm text-slate-700 break-words">
                                            {formatValue(change.value)}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}

                              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                                <div>
                                  <p className="text-slate-500">
                                    Original workbook
                                  </p>
                                  <p className="font-medium text-slate-800 break-all">
                                    {request.originalFileName}
                                  </p>
                                  <p className="text-xs text-slate-500">
                                    {formatBytes(request.originalFileSize)}
                                  </p>
                                </div>

                                {request.status !== "Pending" && (
                                  <div>
                                    <p className="text-slate-500">
                                      Reviewed by
                                    </p>
                                    <p className="font-medium text-slate-800">
                                      {request.reviewedBy?.name || "—"}
                                    </p>
                                    <p className="text-xs text-slate-500">
                                      {formatDate(request.reviewedAt)}
                                    </p>
                                  </div>
                                )}
                              </div>

                              {request.reviewRemarks && (
                                <div className="mt-4 rounded-md border border-slate-200 bg-white p-4">
                                  <p className="text-xs font-semibold uppercase text-slate-500">
                                    Review Remarks
                                  </p>
                                  <p className="mt-1 text-sm text-slate-700 whitespace-pre-wrap">
                                    {request.reviewRemarks}
                                  </p>
                                </div>
                              )}

                              {request.status === "Pending" && (
                                <div className="mt-6 border-t border-slate-200 pt-5">
                                  <h4 className="font-semibold text-slate-900 mb-3">
                                    Review Request
                                  </h4>

                                  {reviewingId === request._id ? (
                                    <div className="space-y-3">
                                      <textarea
                                        value={remarks}
                                        onChange={(event) =>
                                          setRemarks(event.target.value)
                                        }
                                        maxLength={1000}
                                        rows={3}
                                        placeholder="Optional review remarks (maximum 1000 characters)"
                                        className={`${inputClass} w-full`}
                                        disabled={reviewLoading}
                                      />

                                      <div className="flex flex-wrap items-center justify-between gap-3">
                                        <span className="text-xs text-slate-500">
                                          {remarks.length}/1000 characters
                                        </span>

                                        <div className="flex flex-wrap gap-2">
                                          <button
                                            type="button"
                                            onClick={closeReview}
                                            disabled={reviewLoading}
                                            className={secondaryButtonClass}
                                          >
                                            Cancel
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() =>
                                              submitReview(
                                                request._id,
                                                "reject"
                                              )
                                            }
                                            disabled={reviewLoading}
                                            className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                                          >
                                            {reviewLoading
                                              ? "Processing..."
                                              : "Reject"}
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() =>
                                              submitReview(
                                                request._id,
                                                "approve"
                                              )
                                            }
                                            disabled={reviewLoading}
                                            className={primaryButtonClass}
                                          >
                                            {reviewLoading
                                              ? "Processing..."
                                              : "Approve"}
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => openReview(request)}
                                      className={primaryButtonClass}
                                    >
                                      Review this request
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {totalPages > 1 && (
          <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between text-sm">
            <span className="text-slate-500">
              Page {page} of {totalPages}
            </span>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setPage((current) => current - 1);
                  setExpandedId(null);
                }}
                disabled={page <= 1 || loading}
                className={secondaryButtonClass}
              >
                Previous
              </button>

              <button
                type="button"
                onClick={() => {
                  setPage((current) => current + 1);
                  setExpandedId(null);
                }}
                disabled={page >= totalPages || loading}
                className={secondaryButtonClass}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </Card>
    </PageContainer>
  );
}
