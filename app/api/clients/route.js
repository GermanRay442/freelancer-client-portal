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

// GET: Retrieve clients
export async function GET() {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { message: "Unauthorized" },
        { status: 401 }
      );
    }

    if (!["admin", "freelancer"].includes(user.role)) {
      return NextResponse.json(
        { message: "Access denied" },
        { status: 403 }
      );
    }

    let clients;

    if (user.role === "admin") {
      [clients] = await pool.execute(
        `SELECT clients.*, users.full_name AS owner_name
         FROM clients
         JOIN users ON clients.user_id = users.id
         ORDER BY clients.id DESC`
      );
    } else {
      [clients] = await pool.execute(
        `SELECT * FROM clients
         WHERE user_id = ?
         ORDER BY id DESC`,
        [user.id]
      );
    }

    return NextResponse.json(clients);
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { message: "Failed to retrieve clients" },
      { status: 500 }
    );
  }
}

// POST: Add or link a client
export async function POST(request) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { message: "Unauthorized" },
        { status: 401 }
      );
    }

    if (!["admin", "freelancer"].includes(user.role)) {
      return NextResponse.json(
        { message: "Access denied" },
        { status: 403 }
      );
    }

    const body = await request.json();

    const { client_user_id, phone, company } = body;

    let name = body.name;
    let email = body.email;
    let linkedUserId = null;

    if (
      client_user_id !== undefined &&
      client_user_id !== null &&
      client_user_id !== ""
    ) {
      linkedUserId = Number(client_user_id);

      if (
        !Number.isSafeInteger(linkedUserId) ||
        linkedUserId <= 0
      ) {
        return NextResponse.json(
          { message: "Invalid registered client" },
          { status: 400 }
        );
      }

      const [registeredClients] = await pool.execute(
        `SELECT id, full_name, email
         FROM users
         WHERE id = ? AND role = 'client'
         LIMIT 1`,
        [linkedUserId]
      );

      if (registeredClients.length === 0) {
        return NextResponse.json(
          { message: "Registered client not found" },
          { status: 404 }
        );
      }

      name = registeredClients[0].full_name;
      email = registeredClients[0].email;
    }

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      !name.trim() ||
      !email.trim()
    ) {
      return NextResponse.json(
        { message: "Name and email are required" },
        { status: 400 }
      );
    }

    const [existingClients] = await pool.execute(
      `SELECT id FROM clients
       WHERE user_id = ?
       AND (email = ? OR client_user_id = ?)
       LIMIT 1`,
      [user.id, email.trim(), linkedUserId]
    );

    if (existingClients.length > 0) {
      return NextResponse.json(
        { message: "This client already exists" },
        { status: 409 }
      );
    }

    const [result] = await pool.execute(
      `INSERT INTO clients
       (user_id, client_user_id, name, email, phone, company)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        user.id,
        linkedUserId,
        name.trim(),
        email.trim(),
        typeof phone === "string" ? phone.trim() || null : null,
        typeof company === "string" ? company.trim() || null : null,
      ]
    );

    return NextResponse.json(
      {
        message: "Client added successfully",
        id: result.insertId,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { message: "Failed to add client" },
      { status: 500 }
    );
  }
}

// DELETE: Remove a client
export async function DELETE(request) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { message: "Unauthorized" },
        { status: 401 }
      );
    }

    if (!["admin", "freelancer"].includes(user.role)) {
      return NextResponse.json(
        { message: "Access denied" },
        { status: 403 }
      );
    }

    const { id } = await request.json();

    if (!Number.isSafeInteger(Number(id)) || Number(id) <= 0) {
      return NextResponse.json(
        { message: "Invalid client ID" },
        { status: 400 }
      );
    }

    let result;

    if (user.role === "admin") {
      [result] = await pool.execute(
        "DELETE FROM clients WHERE id = ?",
        [id]
      );
    } else {
      [result] = await pool.execute(
        "DELETE FROM clients WHERE id = ? AND user_id = ?",
        [id, user.id]
      );
    }

    if (result.affectedRows === 0) {
      return NextResponse.json(
        { message: "Client not found or access denied" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: "Client deleted successfully",
    });
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { message: "Failed to delete client" },
      { status: 500 }
    );
  }
}