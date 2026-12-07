
"use client";

import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Card,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui";

type SubmissionResponse = {
  success?: boolean;
  message?: string;
  requestId?: string;
  status?: string;
  errors?: Record<string, string>;
  personalWorkbookUpdated?: boolean;
  personalWorkbookMessage?: string;
};

type PersonalWorkbookStatusResponse = {
  success?: boolean;
  hasPersonalWorkbook?: boolean;
  message?: string;
};

export default function EmployeeDetailsUpdate() {
  const fileRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [statusError, setStatusError] = useState("");
  const [validationErrors, setValidationErrors] = useState<
    Record<string, string>
  >({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [requestId, setRequestId] = useState("");

  const [hasPersonalWorkbook, setHasPersonalWorkbook] = useState<
    boolean | null
  >(null);
  const [isCheckingWorkbook, setIsCheckingWorkbook] = useState(true);

  // Retry button / after submitting: show "checking" again, then ask the server
  async function loadPersonalWorkbookStatus() {
    setIsCheckingWorkbook(true);
    setStatusError("");
    await fetchPersonalWorkbookStatus();
  }

  // State is only set after the request returns, so this is safe to start
  // from an effect (the first render already shows "checking").
  async function fetchPersonalWorkbookStatus() {
    try {
      const response = await fetch(
        "/api/employees/details-request/personal-workbook",
        {
          method: "GET",
          cache: "no-store",
        }
      );

      const result =
        (await response.json().catch(() => null)) as
          | PersonalWorkbookStatusResponse
          | null;

      if (!response.ok || !result?.success) {
        setHasPersonalWorkbook(null);
        setStatusError(
          result?.message ||
            "Unable to check your saved personal workbook. Please try again."
        );
        return;
      }

      setHasPersonalWorkbook(Boolean(result.hasPersonalWorkbook));
    } catch {
      setHasPersonalWorkbook(null);
      setStatusError(
        "Unable to connect to the server to check your personal workbook."
      );
    } finally {
      setIsCheckingWorkbook(false);
    }
  }

  useEffect(() => {
    void fetchPersonalWorkbookStatus();
  }, []);

  function handleFileChange(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    setError("");
    setValidationErrors({});
    setSuccessMessage("");
    setRequestId("");
    setSelectedFile(null);

    if (!file) return;

    if (!/\.xlsx$/i.test(file.name)) {
      setError(
        "Please select the blank Excel template or a completed .xlsx workbook."
      );
      event.target.value = "";
      return;
    }

    if (file.size === 0) {
      setError("The selected workbook is empty.");
      event.target.value = "";
      return;
    }

    if (file.size > 4 * 1024 * 1024) {
      setError("The maximum workbook upload size is 4 MB.");
      event.target.value = "";
      return;
    }

    setSelectedFile(file);
  }

  function resetFile() {
    if (isSubmitting) return;

    setSelectedFile(null);
    setError("");
    setValidationErrors({});
    setSuccessMessage("");
    setRequestId("");

    if (fileRef.current) {
      fileRef.current.value = "";
    }
  }

  async function handleSubmit() {
    if (!selectedFile || isSubmitting) return;

    setError("");
    setValidationErrors({});
    setSuccessMessage("");
    setRequestId("");
    setIsSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);

      const response = await fetch(
        "/api/employees/details-request",
        {
          method: "POST",
          body: formData,
        }
      );

      const result =
        (await response.json().catch(() => null)) as
          | SubmissionResponse
          | null;

      if (!response.ok || !result?.success) {
        setError(
          result?.message ||
            "Your request could not be submitted. Please try again."
        );

        if (result?.errors) {
          setValidationErrors(result.errors);
        }

        return;
      }

      setSuccessMessage(
        result.personalWorkbookMessage ||
          result.message ||
          "Your employee details change request has been submitted for HR review."
      );

      setRequestId(result.requestId || "");

      if (result.personalWorkbookUpdated !== false) {
        setHasPersonalWorkbook(true);
        setStatusError("");
      } else {
        // The HR request succeeded, but the personal workbook pointer
        // may not have been updated. Recheck its saved status.
        await loadPersonalWorkbookStatus();
      }

      setSelectedFile(null);

      if (fileRef.current) {
        fileRef.current.value = "";
      }
    } catch {
      setError(
        "Unable to connect to the server. Please check your connection and try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card title="Employee Details Update">
      <div className="space-y-4 p-6">
        <p className="text-sm text-slate-600">
          Download your Excel workbook, enter your updated information,
          and keep the original column headings and order unchanged.
          Your submission will be sent to HR for review before your
          employee record is updated.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          {isCheckingWorkbook ? (
            <span className="text-sm text-slate-500">
              Checking your saved workbook...
            </span>
          ) : hasPersonalWorkbook === true ? (
            <a
              href="/api/employees/details-request/personal-workbook/download"
              download
              className={secondaryButtonClass}
            >
              Download My Personal Excel
            </a>
          ) : hasPersonalWorkbook === false ? (
            <a
              href="/api/employees/details-request/template"
              download
              className={secondaryButtonClass}
            >
              Download Blank Excel Template
            </a>
          ) : (
            <button
              type="button"
              onClick={() => void loadPersonalWorkbookStatus()}
              className={secondaryButtonClass}
            >
              Retry Workbook Check
            </button>
          )}

          <label
            className={`${primaryButtonClass} cursor-pointer ${
              isSubmitting || isCheckingWorkbook
                ? "pointer-events-none opacity-50"
                : ""
            }`}
          >
            Choose Completed Excel File
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={handleFileChange}
              disabled={isSubmitting || isCheckingWorkbook}
              className="sr-only"
            />
          </label>
        </div>

        {statusError && (
          <Alert tone="error">{statusError}</Alert>
        )}

        {selectedFile && (
          <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
            <span>
              Selected file: <strong>{selectedFile.name}</strong>
            </span>

            <button
              type="button"
              onClick={resetFile}
              disabled={isSubmitting}
              className="text-blue-700 underline disabled:opacity-50"
            >
              Remove
            </button>
          </div>
        )}

        {error && <Alert tone="error">{error}</Alert>}

        {Object.keys(validationErrors).length > 0 && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="mb-2 text-sm font-semibold text-red-800">
              Please correct these workbook fields:
            </p>

            <ul className="list-disc space-y-1 pl-5 text-sm text-red-700">
              {Object.entries(validationErrors).map(([field, message]) => (
                <li key={field}>
                  <strong>{field}:</strong> {message}
                </li>
              ))}
            </ul>
          </div>
        )}

        {successMessage && (
          <Alert tone="info">
            <div className="space-y-1">
              <p className="font-semibold">{successMessage}</p>
              <p>
                Status: <strong>Pending HR Review</strong>
              </p>
              {requestId && (
                <p>
                  Request ID: <strong>{requestId}</strong>
                </p>
              )}
            </div>
          </Alert>
        )}

        {selectedFile && !successMessage && (
          <div className="space-y-2">
            <p className="text-xs text-slate-500">
              Maximum file size: 4 MB. Only completed .xlsx workbooks are accepted.
            </p>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting}
              className={`${primaryButtonClass} disabled:cursor-not-allowed disabled:opacity-50`}
            >
              {isSubmitting
                ? "Submitting..."
                : "Submit for HR Review"}
            </button>
          </div>
        )}

        {!selectedFile && !successMessage && !error && (
          <Alert tone="info">
            {hasPersonalWorkbook
              ? "Choose your saved personal workbook after editing it, then submit it for HR review."
              : "Download the blank template, complete your employee details, and select the completed workbook to submit it for HR review."}
          </Alert>
        )}
      </div>
    </Card>
  );
}
