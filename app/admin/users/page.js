import Link from "next/link";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { jwtVerify } from "jose";
import pool from "../../../lib/db";
import RoleEditor from "./RoleEditor";

export default function ManageUsersPage() {
  return (
    <Suspense fallback={<p>Loading users...</p>}>
      <ManageUsers />
    </Suspense>
  );
}

async function ManageUsers() {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;

  if (!token) {
    redirect("/login");
  }

  let payload;

  try {
    const secret = process.env.JWT_SECRET;

    if (!secret) {
      throw new Error("JWT_SECRET is not configured");
    }

    const verified = await jwtVerify(
      token,
      new TextEncoder().encode(secret),
      { algorithms: ["HS256"] }
    );

    payload = verified.payload;
  } catch {
    redirect("/login");
  }

  const [currentUsers] = await pool.execute(
    "SELECT role FROM users WHERE id = ? LIMIT 1",
    [payload.sub]
  );

  if (currentUsers[0]?.role !== "admin") {
    redirect("/dashboard");
  }

  const [users] = await pool.execute(
    `SELECT id, full_name, email, role
     FROM users
     ORDER BY id ASC`
  );

  const cards = [
    {
      title: "Total Users",
      value: users.length,
    },
    {
      title: "Administrators",
      value: users.filter((u) => u.role === "admin").length,
    },
    {
      title: "Freelancers",
      value: users.filter((u) => u.role === "freelancer").length,
    },
    {
      title: "Clients",
      value: users.filter((u) => u.role === "client").length,
    },
  ];

  return (
    <main className="dashboard-page">
      <div className="dashboard-container">
        <div className="dashboard-header">
          <div>
            <p className="dashboard-eyebrow">
              ADMIN WORKSPACE
            </p>

            <h1>Manage Users</h1>

            <p>
              View registered accounts and manage user roles.
            </p>
          </div>

          <Link
            href="/dashboard"
            className="dashboard-primary-btn"
          >
            Back to Dashboard
          </Link>
        </div>

        <div className="dashboard-stats">
          {cards.map((card) => (
            <div
              className="dashboard-stat-card"
              key={card.title}
            >
              <p>{card.title}</p>
              <h2>{card.value}</h2>
              <span>Registered accounts</span>
            </div>
          ))}
        </div>

        <section className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <h2>All Registered Users</h2>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                textAlign: "left",
              }}
            >
              <thead>
                <tr style={{ background: "#f4f7fb" }}>
                  {[
                    "ID",
                    "Full Name",
                    "Email",
                    "Role",
                    "Action",
                  ].map((heading) => (
                    <th
                      key={heading}
                      style={{
                        padding: "16px",
                        color: "#14243f",
                        fontWeight: "700",
                      }}
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {users.map((user) => (
                  <tr
                    key={user.id}
                    style={{
                      borderBottom: "1px solid #e2e8f0",
                    }}
                  >
                    <td style={{ padding: "16px" }}>
                      {user.id}
                    </td>

                    <td style={{ padding: "16px" }}>
                      {user.full_name}
                    </td>

                    <td style={{ padding: "16px" }}>
                      {user.email}
                    </td>

                    <td style={{ padding: "16px" }}>
                      <span
                        style={{
                          padding: "7px 14px",
                          borderRadius: "20px",
                          fontSize: "13px",
                          fontWeight: "700",
                          textTransform: "capitalize",
                          background:
                            user.role === "admin"
                              ? "#dbeafe"
                              : user.role === "freelancer"
                              ? "#dcfce7"
                              : "#fef3c7",
                          color:
                            user.role === "admin"
                              ? "#1d4ed8"
                              : user.role === "freelancer"
                              ? "#15803d"
                              : "#b45309",
                        }}
                      >
                        {user.role}
                      </span>
                    </td>

                    <td style={{ padding: "16px" }}>
                      <RoleEditor
                        key={`${user.id}-${user.role}`}
                        userId={user.id}
                        currentRole={user.role}
                        isCurrentUser={
                          String(user.id) === String(payload.sub)
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}