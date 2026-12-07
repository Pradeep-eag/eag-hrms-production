
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isValidObjectId, jsonError, readJson } from "@/lib/api";
import EmployeeFeedback, {
  EMPLOYEE_FEEDBACK_CATEGORIES,
  type EmployeeFeedbackCategory,
} from "@/models/EmployeeFeedback";
import Employee from "@/models/Employee";

const HR_ROLES = ["HR", "SUPER_ADMIN"] as const;

function isHRRole(role: string) {
  return HR_ROLES.includes(role as (typeof HR_ROLES)[number]);
}

function isObjectBody(body: unknown): body is Record<string, unknown> {
  return typeof body === "object" && body !== null && !Array.isArray(body);
}

export async function POST(request: Request) {
  const auth = await authorize(["performance.feedback.submit.self"]);

  if (!auth.ok) return auth.response;

  if (!auth.user.employeeId) {
    return jsonError(
      "Your account is not linked to an employee record.",
      400
    );
  }

  const body = await readJson(request);

  if (!isObjectBody(body)) {
    return jsonError("Invalid request body.", 400);
  }

  const category = body.category;
  const message =
    typeof body.message === "string" ? body.message.trim() : "";

  if (
    typeof category !== "string" ||
    !EMPLOYEE_FEEDBACK_CATEGORIES.includes(
      category as EmployeeFeedbackCategory
    )
  ) {
    return jsonError("Please select a valid feedback category.", 400);
  }

  if (!message) {
    return jsonError("Please enter your feedback message.", 400);
  }

  if (message.length > 2000) {
    return jsonError(
      "Feedback cannot be longer than 2000 characters.",
      400
    );
  }

  try {
    await connectDB();

    const employeeExists = await Employee.exists({
      _id: auth.user.employeeId,
    });

    if (!employeeExists) {
      return jsonError("Your linked employee record was not found.", 404);
    }

    const feedback = await EmployeeFeedback.create({
      employee: auth.user.employeeId,
      submittedBy: auth.user.id,
      category: category as EmployeeFeedbackCategory,
      message,
      status: "Pending",
    });

    return NextResponse.json(
      {
        success: true,
        message: "Your feedback has been submitted successfully.",
        feedback: {
          id: String(feedback._id),
          category: feedback.category,
          message: feedback.message,
          status: feedback.status,
          createdAt: feedback.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Employee feedback submission error:", error);
    return jsonError("Unable to submit feedback. Please try again.", 500);
  }
}

export async function GET() {
  const auth = await authorize([]);

  if (!auth.ok) return auth.response;

  try {
    await connectDB();

    if (isHRRole(auth.user.role)) {
      const allowed = await authorize(["performance.feedback.read.all"]);
      if (!allowed.ok) return allowed.response;

      const feedback = await EmployeeFeedback.find()
        .populate("employee", "employeeId firstName lastName email")
        .sort({ createdAt: -1 })
        .limit(200)
        .lean();

      return NextResponse.json(
        { success: true, feedback },
        {
          headers: {
            "Cache-Control": "private, no-store",
          },
        }
      );
    }

    // Anyone who may send feedback (Employee, Team Manager) sees their own
    if (
      !auth.user.permissions.includes("performance.feedback.submit.self") ||
      !auth.user.employeeId
    ) {
      return jsonError(
        "You do not have permission to view employee feedback.",
        403
      );
    }

    const feedback = await EmployeeFeedback.find({
      employee: auth.user.employeeId,
    })
      .select("category message hrReply repliedAt status createdAt updatedAt")
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    return NextResponse.json(
      { success: true, feedback },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch (error) {
    console.error("Employee feedback fetch error:", error);
    return jsonError("Unable to load employee feedback.", 500);
  }
}

export async function PATCH(request: Request) {
  const auth = await authorize(["performance.feedback.read.all"]);

  if (!auth.ok) return auth.response;

  if (!isHRRole(auth.user.role)) {
    return jsonError("Only HR or Super Admin can manage feedback.", 403);
  }

  const body = await readJson(request);

  if (!isObjectBody(body)) {
    return jsonError("Invalid request body.", 400);
  }

  const id = body.id;
  const action = body.action;

  if (!isValidObjectId(id)) {
    return jsonError("Invalid feedback ID.", 400);
  }

  if (action !== "edit" && action !== "reply") {
    return jsonError("Invalid feedback action.", 400);
  }

  const message =
    typeof body.message === "string" ? body.message.trim() : "";

  if (!message) {
    return jsonError(
      action === "edit"
        ? "Please enter the edited feedback message."
        : "Please enter your reply.",
      400
    );
  }

  if (message.length > 2000) {
    return jsonError("Message cannot be longer than 2000 characters.", 400);
  }

  try {
    await connectDB();

    if (action === "edit") {
      const updated = await EmployeeFeedback.findOneAndUpdate(
        { _id: id, status: "Pending" },
        {
          $set: {
            message,
            editedBy: auth.user.id,
            editedAt: new Date(),
          },
        },
        { returnDocument: "after", runValidators: true }
      ).lean();

      if (!updated) {
        return jsonError(
          "Feedback not found or it has already been reviewed.",
          404
        );
      }

      return NextResponse.json({
        success: true,
        message: "Employee feedback updated successfully.",
        feedback: updated,
      });
    }

    const updated = await EmployeeFeedback.findOneAndUpdate(
      { _id: id, status: "Pending" },
      {
        $set: {
          hrReply: message,
          repliedBy: auth.user.id,
          repliedAt: new Date(),
          status: "Reviewed",
        },
      },
      { returnDocument: "after", runValidators: true }
    ).lean();

    if (!updated) {
      return jsonError(
        "Feedback not found or it has already been reviewed.",
        404
      );
    }

    return NextResponse.json({
      success: true,
      message: "Your reply has been sent to the employee.",
      feedback: updated,
    });
  } catch (error) {
    console.error("Employee feedback update error:", error);
    return jsonError("Unable to update employee feedback.", 500);
  }
}
