import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { jwtVerify } from "jose";
import pool from "../../../lib/db";

async function getCurrentUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  const secret = process.env.JWT_SECRET;

  if (!token || !secret) return null;

  let payload;

  try {
    const verified = await jwtVerify(
      token,
      new TextEncoder().encode(secret),
      { algorithms: ["HS256"] }
    );

    payload = verified.payload;
  } catch {
    return null;
  }

  const [users] = await pool.execute(
    "SELECT id, role FROM users WHERE id = ? LIMIT 1",
    [payload.sub]
  );

  return users[0] || null;
}

function canManage(user) {
  return ["admin", "freelancer"].includes(user.role);
}

function validId(id) {
  return Number.isSafeInteger(Number(id)) && Number(id) > 0;
}

async function validateDeadline(data, user) {
  const { project_id, title, due_date, status } = data;

  if (
    !validId(project_id) ||
    typeof title !== "string" ||
    !title.trim() ||
    title.trim().length > 200
  ) {
    return {
      error: "Valid project and deadline title are required.",
    };
  }

  if (
    typeof due_date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(due_date) ||
    Number.isNaN(Date.parse(due_date)) ||
    new Date(due_date).toISOString().slice(0, 10) !== due_date
  ) {
    return { error: "Valid due date is required." };
  }

  const deadlineStatus = status || "upcoming";

  if (!["upcoming", "completed"].includes(deadlineStatus)) {
    return { error: "Invalid deadline status." };
  }

  let query = `
    SELECT p.id, p.user_id
    FROM projects p
    INNER JOIN clients c ON p.client_id = c.id
    WHERE p.id = ?
  `;

  const params = [Number(project_id)];

  if (user.role === "freelancer") {
    query += " AND p.user_id = ? AND c.user_id = ?";
    params.push(user.id, user.id);
  }

  const [projects] = await pool.execute(query, params);

  if (!projects.length) {
    return { error: "Project not found or access denied." };
  }

  return {
    ownerId: projects[0].user_id,
    values: [
      Number(project_id),
      title.trim(),
      due_date,
      deadlineStatus,
    ],
  };
}

// GET: Retrieve deadlines
export async function GET() {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { message: "Unauthorized" },
        { status: 401 }
      );
    }

    let query = `
      SELECT
        d.id,
        d.user_id,
        d.project_id,
        d.title,
        DATE_FORMAT(d.due_date, '%Y-%m-%d') AS due_date,
        d.status,
        d.created_at,
        p.title AS project_title,
        c.name AS client_name,
        CASE
          WHEN d.status = 'completed' THEN 'completed'
          WHEN d.due_date < DATE(
            UTC_TIMESTAMP() + INTERVAL 7 HOUR
          ) THEN 'overdue'
          ELSE 'upcoming'
        END AS display_status
      FROM deadlines d
      INNER JOIN projects p ON d.project_id = p.id
      INNER JOIN clients c ON p.client_id = c.id
    `;

    const params = [];

    if (user.role === "freelancer") {
      query += `
        WHERE d.user_id = ?
        AND p.user_id = ?
        AND c.user_id = ?
      `;

      params.push(user.id, user.id, user.id);
    } else if (user.role === "client") {
      query += " WHERE c.client_user_id = ?";
      params.push(user.id);
    } else if (user.role !== "admin") {
      return NextResponse.json(
        { message: "Access denied" },
        { status: 403 }
      );
    }

    query += " ORDER BY d.due_date ASC, d.id DESC";

    const [deadlines] = await pool.execute(query, params);

    return NextResponse.json(deadlines);
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { message: "Failed to retrieve deadlines" },
      { status: 500 }
    );
  }
}

// POST: Create a deadline
export async function POST(request) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { message: "Unauthorized" },
        { status: 401 }
      );
    }

    if (!canManage(user)) {
      return NextResponse.json(
        { message: "Access denied" },
        { status: 403 }
      );
    }

    const data = await request.json();
    const deadline = await validateDeadline(data, user);

    if (deadline.error) {
      return NextResponse.json(
        { message: deadline.error },
        { status: 400 }
      );
    }

    const [result] = await pool.execute(
      `INSERT INTO deadlines
       (user_id, project_id, title, due_date, status)
       VALUES (?, ?, ?, ?, ?)`,
      [deadline.ownerId, ...deadline.values]
    );

    return NextResponse.json(
      {
        message: "Deadline created successfully",
        id: result.insertId,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { message: "Failed to create deadline" },
      { status: 500 }
    );
  }
}

// PUT: Update a deadline
export async function PUT(request) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { message: "Unauthorized" },
        { status: 401 }
      );
    }

    if (!canManage(user)) {
      return NextResponse.json(
        { message: "Access denied" },
        { status: 403 }
      );
    }

    const data = await request.json();

    if (!validId(data.id)) {
      return NextResponse.json(
        { message: "Invalid deadline ID" },
        { status: 400 }
      );
    }

    const deadline = await validateDeadline(data, user);

    if (deadline.error) {
      return NextResponse.json(
        { message: deadline.error },
        { status: 400 }
      );
    }

    let query = `
      UPDATE deadlines d
      INNER JOIN projects p ON d.project_id = p.id
      INNER JOIN clients c ON p.client_id = c.id
      SET d.user_id = ?,
          d.project_id = ?,
          d.title = ?,
          d.due_date = ?,
          d.status = ?
      WHERE d.id = ?
    `;

    const params = [
      deadline.ownerId,
      ...deadline.values,
      Number(data.id),
    ];

    if (user.role === "freelancer") {
      query += `
        AND d.user_id = ?
        AND p.user_id = ?
        AND c.user_id = ?
      `;

      params.push(user.id, user.id, user.id);
    }

    const [result] = await pool.execute(query, params);

    if (result.affectedRows === 0) {
      return NextResponse.json(
        { message: "Deadline not found or access denied" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: "Deadline updated successfully",
    });
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { message: "Failed to update deadline" },
      { status: 500 }
    );
  }
}

// DELETE: Remove a deadline
export async function DELETE(request) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { message: "Unauthorized" },
        { status: 401 }
      );
    }

    if (!canManage(user)) {
      return NextResponse.json(
        { message: "Access denied" },
        { status: 403 }
      );
    }

    const { id } = await request.json();

    if (!validId(id)) {
      return NextResponse.json(
        { message: "Invalid deadline ID" },
        { status: 400 }
      );
    }

    let query = `
      DELETE d FROM deadlines d
      INNER JOIN projects p ON d.project_id = p.id
      INNER JOIN clients c ON p.client_id = c.id
      WHERE d.id = ?
    `;

    const params = [Number(id)];

    if (user.role === "freelancer") {
      query += `
        AND d.user_id = ?
        AND p.user_id = ?
        AND c.user_id = ?
      `;

      params.push(user.id, user.id, user.id);
    }

    const [result] = await pool.execute(query, params);

    if (result.affectedRows === 0) {
      return NextResponse.json(
        { message: "Deadline not found or access denied" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: "Deadline deleted successfully",
    });
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { message: "Failed to delete deadline" },
      { status: 500 }
    );
  }
}