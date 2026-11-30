import Link from "next/link";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { jwtVerify } from "jose";
import { redirect } from "next/navigation";
import pool from "../../lib/db";

export default function DashboardPage() {
  return (
    <Suspense fallback={<p>Loading dashboard...</p>}>
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;

  if (!token) {
    redirect("/login");
  }

  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }

  let user;

  try {
    const { payload } = await jwtVerify(
      token,
      new TextEncoder().encode(secret),
      { algorithms: ["HS256"] }
    );

    user = payload;
  } catch {
    redirect("/login");
  }

  const role = user.role;
  const userId = Number(user.sub);

  if (
    !["admin", "freelancer", "client"].includes(role) ||
    !Number.isSafeInteger(userId) ||
    userId <= 0
  ) {
    redirect("/login");
  }

  const isAdmin = role === "admin";
  const isClient = role === "client";

  let clients = [];
  let projects = [];
  let invoices = [];
  let deadlines = [];

  if (isAdmin) {
    [clients] = await pool.query(
      "SELECT id FROM clients"
    );

    [projects] = await pool.query(`
      SELECT p.*
      FROM projects p
      ORDER BY p.id DESC
    `);

    [invoices] = await pool.query(`
      SELECT i.*
      FROM invoices i
    `);

    [deadlines] = await pool.query(`
      SELECT d.*,
             DATE_FORMAT(d.due_date, '%Y-%m-%d') AS formatted_due_date
      FROM deadlines d
      ORDER BY d.due_date ASC
    `);
  } else if (isClient) {
    [projects] = await pool.query(
      `SELECT p.*
       FROM projects p
       INNER JOIN clients c ON p.client_id = c.id
       WHERE c.client_user_id = ?
       ORDER BY p.id DESC`,
      [userId]
    );

    [invoices] = await pool.query(
      `SELECT i.*
       FROM invoices i
       INNER JOIN projects p ON i.project_id = p.id
       INNER JOIN clients c ON p.client_id = c.id
       WHERE c.client_user_id = ?`,
      [userId]
    );

    [deadlines] = await pool.query(
      `SELECT d.*,
              DATE_FORMAT(d.due_date, '%Y-%m-%d') AS formatted_due_date
       FROM deadlines d
       INNER JOIN projects p ON d.project_id = p.id
       INNER JOIN clients c ON p.client_id = c.id
       WHERE c.client_user_id = ?
       ORDER BY d.due_date ASC`,
      [userId]
    );
  } else {
    [clients] = await pool.query(
      "SELECT id FROM clients WHERE user_id = ?",
      [userId]
    );

    [projects] = await pool.query(
      `SELECT p.*
       FROM projects p
       INNER JOIN clients c ON p.client_id = c.id
       WHERE p.user_id = ?
       AND c.user_id = ?
       ORDER BY p.id DESC`,
      [userId, userId]
    );

    [invoices] = await pool.query(
      `SELECT i.*
       FROM invoices i
       INNER JOIN projects p ON i.project_id = p.id
       INNER JOIN clients c ON p.client_id = c.id
       WHERE i.user_id = ?
       AND p.user_id = ?
       AND c.user_id = ?`,
      [userId, userId, userId]
    );

    [deadlines] = await pool.query(
      `SELECT d.*,
              DATE_FORMAT(d.due_date, '%Y-%m-%d') AS formatted_due_date
       FROM deadlines d
       INNER JOIN projects p ON d.project_id = p.id
       INNER JOIN clients c ON p.client_id = c.id
       WHERE d.user_id = ?
       AND p.user_id = ?
       AND c.user_id = ?
       ORDER BY d.due_date ASC`,
      [userId, userId, userId]
    );
  }

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const activeProjects = projects.filter(
    (project) =>
      String(project.status)
        .toLowerCase()
        .replaceAll(" ", "_") === "in_progress"
  ).length;

  const pendingInvoices = invoices.filter(
    (invoice) =>
      invoice.status === "unpaid" ||
      invoice.status === "overdue"
  ).length;

  const upcomingDeadlines = deadlines.filter(
    (deadline) =>
      deadline.status === "upcoming" &&
      deadline.formatted_due_date >= today
  );

  const recentProjects = projects.slice(0, 5);

  let cards = [
    {
      title: "Total Clients",
      value: clients.length,
      description: "Manage registered clients",
      link: "/clients",
    },
    {
      title: "Active Projects",
      value: activeProjects,
      description: "Projects currently in progress",
      link: "/projects",
    },
    {
      title: "Pending Invoices",
      value: pendingInvoices,
      description: "Invoices awaiting payment",
      link: "/invoices",
    },
    {
      title: "Upcoming Deadlines",
      value: upcomingDeadlines.length,
      description: "Upcoming project deadlines",
      link: "/deadlines",
    },
  ];

  if (isAdmin) {
    cards = [
      {
        title: "Manage Users",
        value: "Users",
        description: "Manage accounts and assign roles",
        link: "/admin/users",
      },
      ...cards,
    ];
  }

  if (isClient) {
    cards = [
      {
        title: "My Projects",
        value: projects.length,
        description: "View your project progress",
        link: "/projects",
      },
      {
        title: "My Invoices",
        value: invoices.length,
        description: "View your payment records",
        link: "/invoices",
      },
      {
        title: "Upcoming Deadlines",
        value: upcomingDeadlines.length,
        description: "View your project deadlines",
        link: "/deadlines",
      },
    ];
  }

  const dashboardTitle = isAdmin
    ? "Admin Dashboard"
    : isClient
    ? "Client Dashboard"
    : "Freelancer Dashboard";

  const dashboardDescription = isAdmin
    ? "Manage users, roles, and monitor the entire system."
    : isClient
    ? "Track your projects, invoices, and upcoming deadlines."
    : "Manage your freelance business from one central workspace.";

  function formatStatus(status) {
    return String(status)
      .replaceAll("_", " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  function statusStyle(status) {
    const normalized = String(status)
      .toLowerCase()
      .replaceAll(" ", "_");

    const colors = {
      pending: {
        background: "#fef3c7",
        color: "#b45309",
      },
      in_progress: {
        background: "#dbeafe",
        color: "#1d4ed8",
      },
      completed: {
        background: "#dcfce7",
        color: "#15803d",
      },
      upcoming: {
        background: "#dbeafe",
        color: "#1d4ed8",
      },
    };

    return {
      display: "inline-block",
      padding: "6px 12px",
      borderRadius: "20px",
      fontSize: "12px",
      fontWeight: "600",
      whiteSpace: "nowrap",
      ...(colors[normalized] || {
        background: "#f1f5f9",
        color: "#475569",
      }),
    };
  }

  const recordStyle = {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "16px",
    padding: "20px 0",
    borderBottom: "1px solid #e2e8f0",
  };

  return (
    <main className="dashboard-page">
      <div className="dashboard-container">
        <div className="dashboard-header">
          <div>
            <p className="dashboard-eyebrow">
              {role.toUpperCase()} WORKSPACE
            </p>

            <h1>{dashboardTitle}</h1>

            <p>Welcome back, {user.name}!</p>

            <p>{dashboardDescription}</p>
          </div>

          <Link
            href={isAdmin ? "/admin/users" : "/projects"}
            className="dashboard-primary-btn"
          >
            {isAdmin ? "Manage Users" : "View Projects"}
          </Link>
        </div>

        <div className="dashboard-stats">
          {cards.map((card) => (
            <Link
              href={card.link}
              className="dashboard-stat-card"
              key={card.title}
            >
              <p>{card.title}</p>
              <h2>{card.value}</h2>
              <span>{card.description}</span>
            </Link>
          ))}
        </div>

        <div className="dashboard-sections">
          <section className="dashboard-panel">
            <div className="dashboard-panel-heading">
              <h2>
                {isClient ? "My Projects" : "Recent Projects"}
              </h2>

              <Link href="/projects">View All</Link>
            </div>

            {recentProjects.length === 0 ? (
              <div className="dashboard-empty">
                <h3>No projects yet</h3>

                <p>
                  {isClient
                    ? "You do not have any assigned projects yet."
                    : "Your recent projects will appear here."}
                </p>

                <Link href="/projects">Go to Projects</Link>
              </div>
            ) : (
              <div>
                {recentProjects.map((project) => (
                  <div key={project.id} style={recordStyle}>
                    <div>
                      <h3
                        style={{
                          fontSize: "16px",
                          marginBottom: "8px",
                          fontWeight: "600",
                        }}
                      >
                        {project.title}
                      </h3>

                      <p
                        style={{
                          fontSize: "14px",
                          color: "#64748b",
                        }}
                      >
                        THB{" "}
                        {Number(project.budget || 0).toLocaleString(
                          "en-US",
                          {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          }
                        )}
                      </p>
                    </div>

                    <span style={statusStyle(project.status)}>
                      {formatStatus(project.status)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="dashboard-panel">
            <div className="dashboard-panel-heading">
              <h2>Upcoming Deadlines</h2>

              <Link href="/deadlines">View All</Link>
            </div>

            {upcomingDeadlines.length === 0 ? (
              <div className="dashboard-empty">
                <h3>No upcoming deadlines</h3>

                <p>
                  Your upcoming project deadlines will appear here.
                </p>

                <Link href="/deadlines">View Deadlines</Link>
              </div>
            ) : (
              <div>
                {upcomingDeadlines.slice(0, 5).map((deadline) => (
                  <div key={deadline.id} style={recordStyle}>
                    <div>
                      <h3
                        style={{
                          fontSize: "16px",
                          marginBottom: "8px",
                          fontWeight: "600",
                        }}
                      >
                        {deadline.title}
                      </h3>

                      <p
                        style={{
                          fontSize: "14px",
                          color: "#64748b",
                        }}
                      >
                        Due: {deadline.formatted_due_date}
                      </p>
                    </div>

                    <span style={statusStyle(deadline.status)}>
                      Upcoming
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}