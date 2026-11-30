import pool from "../../../../lib/db";
import { cookies } from "next/headers";
import { jwtVerify } from "jose";
import { NextResponse } from "next/server";

export async function PATCH(request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("token")?.value;

    if (!token) {
      return NextResponse.json(
        { message: "Unauthorized." },
        { status: 401 }
      );
    }

    const secret = process.env.JWT_SECRET;

    if (!secret) {
      throw new Error("JWT_SECRET is not configured.");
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
        { message: "Invalid or expired session." },
        { status: 401 }
      );
    }

    const [currentUsers] = await pool.execute(
      "SELECT role FROM users WHERE id = ? LIMIT 1",
      [payload.sub]
    );

    if (currentUsers[0]?.role !== "admin") {
      return NextResponse.json(
        { message: "Access denied. Admin only." },
        { status: 403 }
      );
    }

    const { userId, role } = await request.json();

    const allowedRoles = [
      "admin",
      "freelancer",
      "client",
    ];

    if (
      !Number.isSafeInteger(Number(userId)) ||
      Number(userId) <= 0 ||
      !allowedRoles.includes(role)
    ) {
      return NextResponse.json(
        { message: "Invalid user ID or role." },
        { status: 400 }
      );
    }

    if (Number(userId) === Number(payload.sub)) {
      return NextResponse.json(
        { message: "You cannot change your own role." },
        { status: 400 }
      );
    }

    const [users] = await pool.execute(
      "SELECT id FROM users WHERE id = ? LIMIT 1",
      [Number(userId)]
    );

    if (users.length === 0) {
      return NextResponse.json(
        { message: "User not found." },
        { status: 404 }
      );
    }

    await pool.execute(
      "UPDATE users SET role = ? WHERE id = ?",
      [role, Number(userId)]
    );

    return NextResponse.json({
      message: "User role updated successfully.",
    });

  } catch (error) {
    console.error("Update role error:", error);

    return NextResponse.json(
      { message: "Failed to update user role." },
      { status: 500 }
    );
  }
}