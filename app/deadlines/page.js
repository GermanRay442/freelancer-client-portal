"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

const emptyForm = {
  project_id: "",
  title: "",
  due_date: "",
  status: "upcoming",
};

const inputStyle = {
  width: "100%",
  padding: "13px",
  border: "1px solid #dbe3ef",
  borderRadius: "8px",
  background: "#ffffff",
  color: "#14233b",
  fontSize: "14px",
};

const panelStyle = {
  background: "#ffffff",
  border: "1px solid #e0e7f1",
  borderRadius: "16px",
  padding: "26px",
  marginBottom: "28px",
};

const buttonStyle = {
  background: "#2563eb",
  color: "#ffffff",
  border: "none",
  borderRadius: "8px",
  padding: "14px 22px",
  fontWeight: "600",
  cursor: "pointer",
};

function dateOnly(value) {
  return value ? String(value).slice(0, 10) : "";
}

function getStatus(deadline) {
  if (deadline.status === "completed") {
    return "Completed";
  }

  const today = new Date();
  const localDate = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");

  if (
    deadline.due_date &&
    dateOnly(deadline.due_date) < localDate
  ) {
    return "Overdue";
  }

  return "Upcoming";
}

export default function DeadlinesPage() {
  const router = useRouter();

  const [user, setUser] = useState(null);
  const [deadlines, setDeadlines] = useState([]);
  const [projects, setProjects] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const canManage = ["admin", "freelancer"].includes(
    user?.role
  );

  useEffect(() => {
    const controller = new AbortController();

    async function loadPage() {
      try {
        const userRes = await fetch("/api/me", {
          cache: "no-store",
          signal: controller.signal,
        });

        if (userRes.status === 401) {
          router.replace("/login");
          return;
        }

        const userData = await userRes.json();

        if (!userRes.ok || !userData.user) {
          throw new Error("Failed to retrieve user.");
        }

        setUser(userData.user);

        const [deadlineRes, projectRes] =
          await Promise.all([
            fetch("/api/deadlines", {
              cache: "no-store",
              signal: controller.signal,
            }),
            fetch("/api/projects", {
              cache: "no-store",
              signal: controller.signal,
            }),
          ]);

        const deadlineData = await deadlineRes.json();
        const projectData = await projectRes.json();

        if (!deadlineRes.ok) {
          throw new Error(
            deadlineData.message ||
              "Failed to retrieve deadlines."
          );
        }

        if (!projectRes.ok) {
          throw new Error(
            projectData.message ||
              "Failed to retrieve projects."
          );
        }

        setDeadlines(deadlineData);
        setProjects(projectData);
      } catch (err) {
        if (err.name !== "AbortError") {
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadPage();

    return () => controller.abort();
  }, [router]);

  useEffect(() => {
    if (!message && !error) return;

    const timer = setTimeout(() => {
      setMessage("");
      setError("");
    }, 4000);

    return () => clearTimeout(timer);
  }, [message, error]);

  async function refreshDeadlines() {
    const res = await fetch("/api/deadlines", {
      cache: "no-store",
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(
        data.message || "Failed to retrieve deadlines."
      );
    }

    setDeadlines(data);
  }

  function handleChange(e) {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function resetForm() {
    setForm({ ...emptyForm });
    setEditingId(null);
  }

  async function handleSubmit(e) {
    e.preventDefault();

    if (!canManage || saving) return;

    setMessage("");
    setError("");
    setSaving(true);

    try {
      const res = await fetch("/api/deadlines", {
        method: editingId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...form,
          project_id: Number(form.project_id),
          ...(editingId ? { id: editingId } : {}),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(
          data.message || "Failed to save deadline."
        );
      }

      resetForm();
      await refreshDeadlines();

      setMessage(
        data.message || "Deadline saved successfully."
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function handleEdit(deadline) {
    setMessage("");
    setError("");
    setEditingId(deadline.id);

    setForm({
      project_id: String(deadline.project_id),
      title: deadline.title,
      due_date: dateOnly(deadline.due_date),
      status: deadline.status,
    });

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  async function handleDelete(id) {
    if (!canManage || saving) return;

    if (!window.confirm("Delete this deadline?")) {
      return;
    }

    setMessage("");
    setError("");
    setSaving(true);

    try {
      const res = await fetch("/api/deadlines", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(
          data.message || "Failed to delete deadline."
        );
      }

      if (editingId === id) {
        resetForm();
      }

      await refreshDeadlines();

      setMessage(
        data.message || "Deadline deleted successfully."
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const upcoming = deadlines.filter(
    (item) => getStatus(item) === "Upcoming"
  ).length;

  const completed = deadlines.filter(
    (item) => getStatus(item) === "Completed"
  ).length;

  const overdue = deadlines.filter(
    (item) => getStatus(item) === "Overdue"
  ).length;

  const stats = [
    {
      label: "Total Deadlines",
      value: deadlines.length,
      description: "All deadline records",
    },
    {
      label: "Upcoming",
      value: upcoming,
      description: "Upcoming project deadlines",
    },
    {
      label: "Completed",
      value: completed,
      description: "Completed deadlines",
    },
    {
      label: "Overdue",
      value: overdue,
      description: "Deadlines requiring attention",
    },
  ];

  function statusStyle(status) {
    const colors = {
      Upcoming: {
        background: "#dbeafe",
        color: "#1d4ed8",
      },
      Completed: {
        background: "#dcfce7",
        color: "#15803d",
      },
      Overdue: {
        background: "#fee2e2",
        color: "#dc2626",
      },
    };

    return {
      ...colors[status],
      padding: "7px 12px",
      borderRadius: "20px",
      fontSize: "12px",
      fontWeight: "600",
      display: "inline-block",
      whiteSpace: "nowrap",
    };
  }

  if (loading) {
    return (
      <main className="dashboard-page">
        <div className="dashboard-container">
          <p>Loading deadlines...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="dashboard-page">
      <div className="dashboard-container">
        <div className="dashboard-header">
          <div>
            <p className="dashboard-eyebrow">
              DEADLINE MANAGEMENT
            </p>

            <h1>Deadlines</h1>

            <p style={{ color: "#64748b" }}>
              {canManage
                ? "Manage project deadlines and track completion."
                : "View your upcoming project deadlines and progress."}
            </p>
          </div>

          <Link
            href="/dashboard"
            style={{
              ...buttonStyle,
              textDecoration: "none",
            }}
          >
            Back to Dashboard
          </Link>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(210px, 1fr))",
            gap: "20px",
            marginBottom: "28px",
          }}
        >
          {stats.map((stat) => (
            <div
              key={stat.label}
              style={{
                ...panelStyle,
                marginBottom: 0,
                minHeight: "170px",
              }}
            >
              <p
                style={{
                  color: "#64748b",
                  fontSize: "14px",
                  fontWeight: "600",
                }}
              >
                {stat.label}
              </p>

              <h2
                style={{
                  fontSize: "36px",
                  fontWeight: "800",
                  margin: "22px 0",
                  color: "#14233b",
                }}
              >
                {stat.value}
              </h2>

              <p
                style={{
                  color: "#94a3b8",
                  fontSize: "13px",
                }}
              >
                {stat.description}
              </p>
            </div>
          ))}
        </div>

        {message && (
          <p
            style={{
              color: "#15803d",
              marginBottom: "20px",
            }}
          >
            {message}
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
          <section style={panelStyle}>
            <h2
              style={{
                fontSize: "20px",
                fontWeight: "800",
                paddingBottom: "18px",
                marginBottom: "20px",
                borderBottom: "1px solid #e2e8f0",
              }}
            >
              {editingId
                ? "Edit Deadline"
                : "Create New Deadline"}
            </h2>

            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>Project</label>

                <select
                  name="project_id"
                  value={form.project_id}
                  onChange={handleChange}
                  style={inputStyle}
                  required
                >
                  <option value="">
                    Select a project
                  </option>

                  {projects.map((project) => (
                    <option
                      key={project.id}
                      value={project.id}
                    >
                      {project.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Deadline Title</label>

                <input
                  type="text"
                  name="title"
                  value={form.title}
                  onChange={handleChange}
                  placeholder="Enter deadline title"
                  style={inputStyle}
                  maxLength={200}
                  required
                />
              </div>

              <div className="form-group">
                <label>Due Date</label>

                <input
                  type="date"
                  name="due_date"
                  value={form.due_date}
                  onChange={handleChange}
                  style={inputStyle}
                  required
                />
              </div>

              <div className="form-group">
                <label>Deadline Status</label>

                <select
                  name="status"
                  value={form.status}
                  onChange={handleChange}
                  style={inputStyle}
                >
                  <option value="upcoming">
                    Upcoming
                  </option>

                  <option value="completed">
                    Completed
                  </option>
                </select>
              </div>

              <div
                style={{
                  display: "flex",
                  gap: "12px",
                  marginTop: "18px",
                }}
              >
                <button
                  type="submit"
                  style={buttonStyle}
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingId
                    ? "Update Deadline"
                    : "Create Deadline"}
                </button>

                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    style={{
                      ...buttonStyle,
                      background: "#e2e8f0",
                      color: "#334155",
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </section>
        )}

        <section style={panelStyle}>
          <h2
            style={{
              fontSize: "20px",
              fontWeight: "800",
              paddingBottom: "18px",
              marginBottom: "20px",
              borderBottom: "1px solid #e2e8f0",
            }}
          >
            Deadline Records ({deadlines.length})
          </h2>

          {deadlines.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                padding: "60px 20px",
              }}
            >
              <h3
                style={{
                  fontSize: "16px",
                  fontWeight: "700",
                }}
              >
                No deadlines yet
              </h3>

              <p
                style={{
                  color: "#64748b",
                  marginTop: "10px",
                  fontSize: "14px",
                }}
              >
                {canManage
                  ? "Create your first deadline using the form above."
                  : "Your project deadlines will appear here."}
              </p>
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  textAlign: "left",
                  fontSize: "14px",
                }}
              >
                <thead>
                  <tr
                    style={{
                      background: "#f1f5f9",
                    }}
                  >
                    {[
                      "ID",
                      "Deadline",
                      "Project",
                      "Client",
                      "Due Date",
                      "Status",
                      ...(canManage ? ["Actions"] : []),
                    ].map((heading) => (
                      <th
                        key={heading}
                        style={{
                          padding: "18px 15px",
                          fontWeight: "700",
                        }}
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {deadlines.map((deadline) => {
                    const project = projects.find(
                      (item) =>
                        Number(item.id) ===
                        Number(deadline.project_id)
                    );

                    const status = getStatus(deadline);

                    return (
                      <tr
                        key={deadline.id}
                        style={{
                          borderBottom:
                            "1px solid #e2e8f0",
                        }}
                      >
                        <td style={{ padding: "18px 15px" }}>
                          {deadline.id}
                        </td>

                        <td
                          style={{
                            padding: "18px 15px",
                            fontWeight: "700",
                          }}
                        >
                          {deadline.title}
                        </td>

                        <td style={{ padding: "18px 15px" }}>
                          {deadline.project_title ||
                            project?.title ||
                            "—"}
                        </td>

                        <td style={{ padding: "18px 15px" }}>
                          {deadline.client_name ||
                            project?.client_name ||
                            "—"}
                        </td>

                        <td style={{ padding: "18px 15px" }}>
                          {dateOnly(deadline.due_date)}
                        </td>

                        <td style={{ padding: "18px 15px" }}>
                          <span style={statusStyle(status)}>
                            {status}
                          </span>
                        </td>

                        {canManage && (
                          <td
                            style={{
                              padding: "18px 15px",
                              whiteSpace: "nowrap",
                            }}
                          >
                            <button
                              onClick={() =>
                                handleEdit(deadline)
                              }
                              disabled={saving}
                              style={{
                                background: "#dbeafe",
                                color: "#2563eb",
                                border: "none",
                                borderRadius: "7px",
                                padding: "10px 14px",
                                marginRight: "8px",
                                fontWeight: "600",
                                cursor: "pointer",
                              }}
                            >
                              Edit
                            </button>

                            <button
                              onClick={() =>
                                handleDelete(deadline.id)
                              }
                              disabled={saving}
                              style={{
                                background: "#fee2e2",
                                color: "#dc2626",
                                border: "none",
                                borderRadius: "7px",
                                padding: "10px 14px",
                                fontWeight: "600",
                                cursor: "pointer",
                              }}
                            >
                              Delete
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}