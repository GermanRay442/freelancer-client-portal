
import { NextResponse } from "next/server";
import { jwtVerify } from "jose";
import pool from "../../../lib/db";

export async function GET(request) {
  const token = request.cookies.get("token")?.value;

  if (!token || !process.env.JWT_SECRET) {
    return NextResponse.json(
      { message: "Not authenticated." },
      { status: 401 }
    );
  }

  let payload;

  try {
    const verified = await jwtVerify(
      token,
      new TextEncoder().encode(process.env.JWT_SECRET),
      { algorithms: ["HS256"] }
    );

    payload = verified.payload;
  } catch {
    return NextResponse.json(
      { message: "Session expired or invalid." },
      { status: 401 }
    );
  }

  try {
    const [users] = await pool.execute(
      `SELECT id, full_name, email, role
       FROM users
       WHERE id = ?
       LIMIT 1`,
      [payload.sub]
    );

    if (users.length === 0) {
      return NextResponse.json(
        { message: "User not found." },
        { status: 401 }
      );
    }

    const user = users[0];

    return NextResponse.json({
      user: {
        id: String(user.id),
        name: user.full_name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { message: "Failed to retrieve user information." },
      { status: 500 }
    );
  }
}
