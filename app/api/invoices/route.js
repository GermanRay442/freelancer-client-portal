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

async function validateInvoice(data, user) {
  const {
    project_id,
    invoice_number,
    amount,
    status,
    due_date,
  } = data;

  if (!validId(project_id)) {
    return { error: "Please select a valid project." };
  }

  if (
    typeof invoice_number !== "string" ||
    !invoice_number.trim() ||
    invoice_number.trim().length > 50
  ) {
    return { error: "A valid invoice number is required." };
  }

  const invoiceAmount = Number(amount);

  if (
    !Number.isFinite(invoiceAmount) ||
    invoiceAmount <= 0 ||
    invoiceAmount > 9999999999.99
  ) {
    return { error: "Please enter a valid invoice amount." };
  }

  const invoiceStatus = status || "unpaid";

  if (!["unpaid", "paid", "overdue"].includes(invoiceStatus)) {
    return { error: "Invalid invoice status." };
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
      invoice_number.trim(),
      invoiceAmount,
      invoiceStatus,
      due_date || null,
    ],
  };
}

// GET: Retrieve invoices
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
        i.id,
        i.user_id,
        i.project_id,
        i.invoice_number,
        i.amount,
        i.status,
        DATE_FORMAT(i.due_date, '%Y-%m-%d') AS due_date,
        i.created_at,
        p.title AS project_title,
        c.name AS client_name
      FROM invoices i
      INNER JOIN projects p ON i.project_id = p.id
      INNER JOIN clients c ON p.client_id = c.id
    `;

    const params = [];

    if (user.role === "freelancer") {
      query += `
        WHERE i.user_id = ?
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

    query += " ORDER BY i.id DESC";

    const [invoices] = await pool.execute(query, params);

    return NextResponse.json(invoices);
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { message: "Failed to retrieve invoices" },
      { status: 500 }
    );
  }
}

// POST: Create an invoice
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
    const invoice = await validateInvoice(data, user);

    if (invoice.error) {
      return NextResponse.json(
        { message: invoice.error },
        { status: 400 }
      );
    }

    const [existing] = await pool.execute(
      `SELECT id FROM invoices
       WHERE user_id = ? AND invoice_number = ?`,
      [invoice.ownerId, invoice.values[1]]
    );

    if (existing.length) {
      return NextResponse.json(
        { message: "Invoice number already exists." },
        { status: 409 }
      );
    }

    const [result] = await pool.execute(
      `INSERT INTO invoices
       (user_id, project_id, invoice_number,
        amount, status, due_date)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [invoice.ownerId, ...invoice.values]
    );

    return NextResponse.json(
      {
        message: "Invoice created successfully",
        id: result.insertId,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { message: "Failed to create invoice" },
      { status: 500 }
    );
  }
}

// PUT: Update an invoice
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
        { message: "Invalid invoice ID" },
        { status: 400 }
      );
    }

    const invoice = await validateInvoice(data, user);

    if (invoice.error) {
      return NextResponse.json(
        { message: invoice.error },
        { status: 400 }
      );
    }

    const [existing] = await pool.execute(
      `SELECT id FROM invoices
       WHERE user_id = ?
       AND invoice_number = ?
       AND id != ?`,
      [
        invoice.ownerId,
        invoice.values[1],
        Number(data.id),
      ]
    );

    if (existing.length) {
      return NextResponse.json(
        { message: "Invoice number already exists." },
        { status: 409 }
      );
    }

    let query = `
      UPDATE invoices i
      INNER JOIN projects p ON i.project_id = p.id
      INNER JOIN clients c ON p.client_id = c.id
      SET i.user_id = ?,
          i.project_id = ?,
          i.invoice_number = ?,
          i.amount = ?,
          i.status = ?,
          i.due_date = ?
      WHERE i.id = ?
    `;

    const params = [
      invoice.ownerId,
      ...invoice.values,
      Number(data.id),
    ];

    if (user.role === "freelancer") {
      query += `
        AND i.user_id = ?
        AND p.user_id = ?
        AND c.user_id = ?
      `;

      params.push(user.id, user.id, user.id);
    }

    const [result] = await pool.execute(query, params);

    if (result.affectedRows === 0) {
      return NextResponse.json(
        { message: "Invoice not found or access denied" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: "Invoice updated successfully",
    });
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { message: "Failed to update invoice" },
      { status: 500 }
    );
  }
}

// DELETE: Remove an invoice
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
        { message: "Invalid invoice ID" },
        { status: 400 }
      );
    }

    let query = `
      DELETE i FROM invoices i
      INNER JOIN projects p ON i.project_id = p.id
      INNER JOIN clients c ON p.client_id = c.id
      WHERE i.id = ?
    `;

    const params = [Number(id)];

    if (user.role === "freelancer") {
      query += `
        AND i.user_id = ?
        AND p.user_id = ?
        AND c.user_id = ?
      `;

      params.push(user.id, user.id, user.id);
    }

    const [result] = await pool.execute(query, params);

    if (result.affectedRows === 0) {
      return NextResponse.json(
        { message: "Invoice not found or access denied" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: "Invoice deleted successfully",
    });
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { message: "Failed to delete invoice" },
      { status: 500 }
    );
  }
}