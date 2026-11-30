
import pool from "../../../lib/db";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";

export async function POST(request) {
  try {
    const body = await request.json();

    const fullName = body.fullname?.trim();
    const email = body.email?.trim().toLowerCase();
    const password = body.password;
    const role = body.role;

    if (
      !fullName ||
      !email ||
      typeof password !== "string" ||
      password.length < 8
    ) {
      return NextResponse.json(
        {
          message:
            "Please enter your name, email, and a password of at least 8 characters.",
        },
        { status: 400 }
      );
    }

    if (
      fullName.length > 100 ||
      email.length > 150 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return NextResponse.json(
        { message: "Please enter a valid name and email." },
        { status: 400 }
      );
    }

    if (!["client", "freelancer"].includes(role)) {
      return NextResponse.json(
        { message: "Please select a valid account type." },
        { status: 400 }
      );
    }

    const [existingUsers] = await pool.execute(
      "SELECT id FROM users WHERE email = ?",
      [email]
    );

    if (existingUsers.length > 0) {
      return NextResponse.json(
        { message: "This email is already registered." },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);

    await pool.execute(
      `INSERT INTO users
       (full_name, email, password_hash, role)
       VALUES (?, ?, ?, ?)`,
      [fullName, email, passwordHash, role]
    );

    return NextResponse.json(
      { message: "Account registered successfully!" },
      { status: 201 }
    );
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        { message: "This email is already registered." },
        { status: 409 }
      );
    }

    console.error("Registration error:", error);

    return NextResponse.json(
      { message: "Registration failed. Please try again." },
      { status: 500 }
    );
  }
}
