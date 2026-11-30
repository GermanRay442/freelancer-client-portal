"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect, useCallback } from "react";

const emptyForm = {
  client_id: "",
  title: "",
  description: "",
  status: "pending",
  budget: "",
  due_date: "",
};

const statusLabels = {
  pending: "Pending",
  in_progress: "In Progress",
  completed: "Completed",
};

const inputStyle = {
  width: "100%",
  padding: "14px",
  border: "1px solid #d1d9e6",
  borderRadius: "8px",
  background: "#ffffff",
  color: "#14243f",
  fontSize: "15px",
};

export default function ProjectsPage() {
  const router = useRouter();

  const [user, setUser] = useState(null);
  const [projects, setProjects] = useState([]);
  const [clients, setClients] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notification, setNotification] = useState(null);
  const [error, setError] = useState("");

  const canManage =
    user?.role === "admin" ||
    user?.role === "freelancer";

  // Automatically clear success messages after 3 seconds.
  useEffect(() => {
    if (!notification) return;

    const timer = setTimeout(() => {
      setNotification(null);
    }, 3000);

    return () => clearTimeout(timer);
  }, [notification]);

  const loadData = useCallback(async (signal) => {
    try {
      const userResponse = await fetch("/api/me", {
        cache: "no-store",
        signal,
      });

      if (userResponse.status === 401) {
        router.replace("/login");
        return;
      }

      const userData = await userResponse.json();

      if (!userResponse.ok) {
        throw new Error(userData.message);
      }

      const currentUser = userData.user;

      const projectResponse = await fetch("/api/projects", {
        cache: "no-store",
        signal,
      });

      const projectData = await projectResponse.json();

      if (!projectResponse.ok) {
        throw new Error(projectData.message);
      }

      let clientData = [];

      if (
        ["admin", "freelancer"].includes(currentUser.role)
      ) {
        const clientResponse = await fetch("/api/clients", {
          cache: "no-store",
          signal,
        });

        clientData = await clientResponse.json();

        if (!clientResponse.ok) {
          throw new Error(clientData.message);
        }
      }

      if (signal?.aborted) return;

      // Remove notifications belonging to another account.
      setNotification((previous) =>
        previous &&
        previous.userId === String(currentUser.id) &&
        previous.role === currentUser.role
          ? previous
          : null
      );

      setUser(currentUser);
      setProjects(projectData);
      setClients(clientData);
    } catch (err) {
      if (!signal?.aborted) {
        setError(err.message || "Failed to load projects.");
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, [router]);

  useEffect(() => {
    const controller = new AbortController();

    Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        loadData(controller.signal);
      }
    });

    return () => controller.abort();
  }, [loadData]);

  function showSuccess(message) {
    setNotification({
      message,
      userId: String(user?.id),
      role: user?.role,
    });
  }

  function updateField(e) {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
  }

  async function saveProject(e) {
    e.preventDefault();

    if (!canManage) return;

    setSaving(true);
    setNotification(null);
    setError("");

    try {
      const response = await fetch("/api/projects", {
        method: editingId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...form,
          ...(editingId ? { id: editingId } : {}),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message);
      }

      showSuccess(data.message);
      resetForm();
      await loadData();
    } catch (err) {
      setError(err.message || "Failed to save project.");
    } finally {
      setSaving(false);
    }
  }

  function editProject(project) {
    if (!canManage) return;

    setEditingId(project.id);

    setForm({
      client_id: String(project.client_id),
      title: project.title,
      description: project.description || "",
      status: project.status,
      budget: String(project.budget ?? ""),
      due_date: project.due_date
        ? String(project.due_date).slice(0, 10)
        : "",
    });

    setNotification(null);
    setError("");

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  async function deleteProject(id) {
    if (!canManage) return;

    if (
      !window.confirm(
        "Delete this project? Related invoices and deadlines may also be affected."
      )
    ) {
      return;
    }

    setNotification(null);
    setError("");

    try {
      const response = await fetch("/api/projects", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message);
      }

      if (editingId === id) {
        resetForm();
      }

      showSuccess(data.message);
      await loadData();
    } catch (err) {
      setError(err.message || "Failed to delete project.");
    }
  }

  const stats = [
    {
      title: "Total Projects",
      value: projects.length,
    },
    {
      title: "Pending",
      value: projects.filter(
        (p) => p.status === "pending"
      ).length,
    },
    {
      title: "In Progress",
      value: projects.filter(
        (p) => p.status === "in_progress"
      ).length,
    },
    {
      title: "Completed",
      value: projects.filter(
        (p) => p.status === "completed"
      ).length,
    },
  ];

  if (loading) {
    return (
      <p style={{ padding: "40px" }}>
        Loading projects...
      </p>
    );
  }

  return (
    <main className="dashboard-page">
      <div className="dashboard-container">
        <div className="dashboard-header">
          <div>
            <p className="dashboard-eyebrow">
              PROJECT MANAGEMENT
            </p>

            <h1>Projects</h1>

            <p>
              {canManage
                ? "Manage projects, clients, budgets and progress."
                : "View your assigned projects and their progress."}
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
          {stats.map((stat) => (
            <div
              className="dashboard-stat-card"
              key={stat.title}
            >
              <p>{stat.title}</p>
              <h2>{stat.value}</h2>
              <span>Project overview</span>
            </div>
          ))}
        </div>

        {canManage &&
          notification &&
          notification.userId === String(user?.id) &&
          notification.role === user?.role && (
            <p
              style={{
                color: "#15803d",
                marginBottom: "20px",
              }}
            >
              {notification.message}
            </p>
          )}

        {error && (
          <p
            style={{
              color: "#dc2626",
              marginBottom: "20px",
            }}
          >
            {error}
          </p>
        )}

        {canManage && (
          <section
            className="dashboard-panel"
            style={{ marginBottom: "30px" }}
          >
            <div className="dashboard-panel-heading">
              <h2>
                {editingId
                  ? "Edit Project"
                  : "Create New Project"}
              </h2>
            </div>

            {clients.length === 0 && (
              <p style={{ marginTop: "20px" }}>
                You need to add a client first.{" "}
                <Link href="/clients">
                  Go to Clients
                </Link>
              </p>
            )}

            <form
              onSubmit={saveProject}
              style={{
                display: "grid",
                gap: "18px",
                marginTop: "20px",
              }}
            >
              <label>
                Client
                <select
                  name="client_id"
                  value={form.client_id}
                  onChange={updateField}
                  style={inputStyle}
                  required
                >
                  <option value="">
                    Select a client
                  </option>

                  {clients.map((client) => (
                    <option
                      key={client.id}
                      value={client.id}
                    >
                      {client.name} — {client.email}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Project Title
                <input
                  name="title"
                  value={form.title}
                  onChange={updateField}
                  placeholder="Enter project title"
                  style={inputStyle}
                  maxLength={200}
                  required
                />
              </label>

              <label>
                Description
                <textarea
                  name="description"
                  value={form.description}
                  onChange={updateField}
                  placeholder="Describe the project"
                  rows={4}
                  style={inputStyle}
                />
              </label>

              <label>
                Project Status
                <select
                  name="status"
                  value={form.status}
                  onChange={updateField}
                  style={inputStyle}
                >
                  <option value="pending">
                    Pending
                  </option>

                  <option value="in_progress">
                    In Progress
                  </option>

                  <option value="completed">
                    Completed
                  </option>
                </select>
              </label>

              <label>
                Budget (THB)
                <input
                  type="number"
                  name="budget"
                  value={form.budget}
                  onChange={updateField}
                  placeholder="0.00"
                  min="0"
                  max="9999999999.99"
                  step="0.01"
                  style={inputStyle}
                />
              </label>

              <label>
                Due Date
                <input
                  type="date"
                  name="due_date"
                  value={form.due_date}
                  onChange={updateField}
                  style={inputStyle}
                />
              </label>

              <div
                style={{
                  display: "flex",
                  gap: "12px",
                }}
              >
                <button
                  type="submit"
                  className="dashboard-primary-btn"
                  disabled={saving || clients.length === 0}
                  style={{
                    border: "none",
                    cursor: "pointer",
                  }}
                >
                  {saving
                    ? "Saving..."
                    : editingId
                    ? "Update Project"
                    : "Create Project"}
                </button>

                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    style={{
                      padding: "12px 20px",
                      background: "#e2e8f0",
                      color: "#14243f",
                      border: "none",
                      borderRadius: "8px",
                      cursor: "pointer",
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </section>
        )}

        <section className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <h2>
              Project Records ({projects.length})
            </h2>
          </div>

          {projects.length === 0 ? (
            <div className="dashboard-empty">
              <h3>No projects yet</h3>

              <p>
                {canManage
                  ? "Create your first project using the form above."
                  : "No projects have been assigned to you."}
              </p>
            </div>
          ) : (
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
                      "Project",
                      "Client",
                      "Status",
                      "Budget",
                      "Due Date",
                      ...(canManage ? ["Actions"] : []),
                    ].map((heading) => (
                      <th
                        key={heading}
                        style={{ padding: "16px" }}
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {projects.map((project) => (
                    <tr
                      key={project.id}
                      style={{
                        borderBottom: "1px solid #e2e8f0",
                      }}
                    >
                      <td style={{ padding: "16px" }}>
                        {project.id}
                      </td>

                      <td style={{ padding: "16px" }}>
                        <strong>{project.title}</strong>

                        <p
                          style={{
                            fontSize: "13px",
                            color: "#64748b",
                            marginTop: "6px",
                            maxWidth: "260px",
                            overflowWrap: "anywhere",
                          }}
                        >
                          {project.description}
                        </p>
                      </td>

                      <td style={{ padding: "16px" }}>
                        {project.client_name}
                      </td>

                      <td style={{ padding: "16px" }}>
                        <span
                          style={{
                            padding: "7px 12px",
                            borderRadius: "20px",
                            fontSize: "13px",
                            fontWeight: "700",
                            whiteSpace: "nowrap",
                            background:
                              project.status === "completed"
                                ? "#dcfce7"
                                : project.status === "in_progress"
                                ? "#dbeafe"
                                : "#fef3c7",
                            color:
                              project.status === "completed"
                                ? "#15803d"
                                : project.status === "in_progress"
                                ? "#1d4ed8"
                                : "#b45309",
                          }}
                        >
                          {statusLabels[project.status]}
                        </span>
                      </td>

                      <td style={{ padding: "16px" }}>
                        ฿{Number(
                          project.budget || 0
                        ).toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>

                      <td style={{ padding: "16px" }}>
                        {project.due_date
                          ? String(project.due_date).slice(0, 10)
                          : "—"}
                      </td>

                      {canManage && (
                        <td style={{ padding: "16px" }}>
                          <div
                            style={{
                              display: "flex",
                              gap: "8px",
                            }}
                          >
                            <button
                              onClick={() =>
                                editProject(project)
                              }
                              style={{
                                background: "#dbeafe",
                                color: "#1d4ed8",
                                border: "none",
                                padding: "10px 16px",
                                borderRadius: "8px",
                                cursor: "pointer",
                                fontWeight: "600",
                              }}
                            >
                              Edit
                            </button>

                            <button
                              onClick={() =>
                                deleteProject(project.id)
                              }
                              style={{
                                background: "#fee2e2",
                                color: "#dc2626",
                                border: "none",
                                padding: "10px 16px",
                                borderRadius: "8px",
                                cursor: "pointer",
                                fontWeight: "600",
                              }}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}