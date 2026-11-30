import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { jwtVerify } from "jose";
import pool from "../../../lib/db";

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  const secret = process.env.JWT_SECRET;

  try {
    if (!token || !secret) {
      return NextResponse.json(
        { message: "Unauthorized" },
        { status: 401 }
      );
    }

    let payload;

    try {
      const verified = await jwtVerify(
        token,
        new TextEncoder().encode(secret),
        { algorithms: ["HS256"] }
      );

      payload = verified.payload;
    } catch {
      return NextResponse.json(
        { message: "Invalid session" },
        { status: 401 }
      );
    }

    const [users] = await pool.execute(
      "SELECT id, role FROM users WHERE id = ? LIMIT 1",
      [payload.sub]
    );

    const user = users[0];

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

    const [clients] = await pool.execute(
      `SELECT id, full_name, email
       FROM users
       WHERE role = 'client'
       ORDER BY full_name ASC`
    );

    return NextResponse.json(clients);
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { message: "Failed to retrieve registered clients" },
      { status: 500 }
    );
  }
}