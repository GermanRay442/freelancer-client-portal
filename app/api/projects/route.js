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

async function validateProject(data, user) {
  const {
    client_id,
    title,
    description,
    status,
    budget,
    due_date,
  } = data;

  if (
    !validId(client_id) ||
    typeof title !== "string" ||
    !title.trim() ||
    title.trim().length > 200
  ) {
    return { error: "Valid client and project title are required." };
  }

  const projectStatus = status || "pending";

  if (
    !["pending", "in_progress", "completed"].includes(
      projectStatus
    )
  ) {
    return { error: "Invalid project status." };
  }

  const projectBudget = Number(budget || 0);

  if (
    !Number.isFinite(projectBudget) ||
    projectBudget < 0 ||
    projectBudget > 9999999999.99
  ) {
    return { error: "Invalid project budget." };
  }

  if (
    due_date &&
    (typeof due_date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(due_date) ||
      Number.isNaN(Date.parse(due_date)) ||
      new Date(due_date).toISOString().slice(0, 10) !== due_date)
  ) {
    return { error: "Invalid due date." };
  }

  if (description != null && typeof description !== "string") {
    return { error: "Invalid description." };
  }

  let query = "SELECT id, user_id FROM clients WHERE id = ?";
  const params = [Number(client_id)];

  if (user.role === "freelancer") {
    query += " AND user_id = ?";
    params.push(user.id);
  }

  const [clients] = await pool.execute(query, params);

  if (!clients.length) {
    return { error: "Client not found or access denied." };
  }

  return {
    ownerId: clients[0].user_id,
    values: [
      Number(client_id),
      title.trim(),
      description?.trim() || null,
      projectStatus,
      projectBudget,
      due_date || null,
    ],
  };
}

// GET: Retrieve projects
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
        p.id,
        p.user_id,
        p.client_id,
        p.title,
        p.description,
        p.status,
        p.budget,
        DATE_FORMAT(p.due_date, '%Y-%m-%d') AS due_date,
        p.created_at,
        c.name AS client_name
      FROM projects p
      INNER JOIN clients c ON p.client_id = c.id
    `;

    const params = [];

    if (user.role === "freelancer") {
      query += " WHERE p.user_id = ? AND c.user_id = ?";
      params.push(user.id, user.id);
    } else if (user.role === "client") {
      query += " WHERE c.client_user_id = ?";
      params.push(user.id);
    } else if (user.role !== "admin") {
      return NextResponse.json(
        { message: "Access denied" },
        { status: 403 }
      );
    }

    query += " ORDER BY p.id DESC";

    const [projects] = await pool.execute(query, params);

    return NextResponse.json(projects);
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { message: "Failed to retrieve projects" },
      { status: 500 }
    );
  }
}

// POST: Create a project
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
    const project = await validateProject(data, user);

    if (project.error) {
      return NextResponse.json(
        { message: project.error },
        { status: 400 }
      );
    }

    const [result] = await pool.execute(
      `INSERT INTO projects
       (user_id, client_id, title, description,
        status, budget, due_date)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [project.ownerId, ...project.values]
    );

    return NextResponse.json(
      {
        message: "Project created successfully",
        id: result.insertId,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { message: "Failed to create project" },
      { status: 500 }
    );
  }
}

// PUT: Update a project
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
        { message: "Invalid project ID" },
        { status: 400 }
      );
    }

    const project = await validateProject(data, user);

    if (project.error) {
      return NextResponse.json(
        { message: project.error },
        { status: 400 }
      );
    }

    let query = `
      UPDATE projects
      SET user_id = ?, client_id = ?, title = ?,
          description = ?, status = ?,
          budget = ?, due_date = ?
      WHERE id = ?
    `;

    const params = [
      project.ownerId,
      ...project.values,
      Number(data.id),
    ];

    if (user.role === "freelancer") {
      query += " AND user_id = ?";
      params.push(user.id);
    }

    const [result] = await pool.execute(query, params);

    if (result.affectedRows === 0) {
      return NextResponse.json(
        { message: "Project not found or access denied" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: "Project updated successfully",
    });
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { message: "Failed to update project" },
      { status: 500 }
    );
  }
}

// DELETE: Remove a project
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
        { message: "Invalid project ID" },
        { status: 400 }
      );
    }

    let query = "DELETE FROM projects WHERE id = ?";
    const params = [Number(id)];

    if (user.role === "freelancer") {
      query += " AND user_id = ?";
      params.push(user.id);
    }

    const [result] = await pool.execute(query, params);

    if (result.affectedRows === 0) {
      return NextResponse.json(
        { message: "Project not found or access denied" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: "Project deleted successfully",
    });
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { message: "Failed to delete project" },
      { status: 500 }
    );
  }
}