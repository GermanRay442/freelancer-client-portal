"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect, useCallback } from "react";

const emptyForm = {
  project_id: "",
  invoice_number: "",
  amount: "",
  status: "unpaid",
  due_date: "",
};

export default function InvoicesPage() {
  const router = useRouter();

  const [user, setUser] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [projects, setProjects] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);

  const canManage = ["admin", "freelancer"].includes(
    user?.role
  );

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

      if (!userResponse.ok) {
        throw new Error("Failed to load user.");
      }

      const userData = await userResponse.json();

      if (signal?.aborted) return;

      setUser(userData.user);

      const invoiceResponse = await fetch("/api/invoices", {
        cache: "no-store",
        signal,
      });

      if (invoiceResponse.status === 401) {
        router.replace("/login");
        return;
      }

      if (invoiceResponse.status === 403) {
        setAccessDenied(true);
        return;
      }

      const invoiceData = await invoiceResponse.json();

      if (!invoiceResponse.ok) {
        throw new Error(invoiceData.message);
      }

      if (signal?.aborted) return;

      setInvoices(invoiceData);

      if (
        ["admin", "freelancer"].includes(userData.user.role)
      ) {
        const projectResponse = await fetch("/api/projects", {
          cache: "no-store",
          signal,
        });

        const projectData = await projectResponse.json();

        if (!projectResponse.ok) {
          throw new Error(projectData.message);
        }

        if (!signal?.aborted) {
          setProjects(projectData);
        }
      } else {
        setProjects([]);
      }
    } catch (error) {
      if (error.name !== "AbortError" && !signal?.aborted) {
        setMessage(error.message || "Failed to load invoices.");
        setIsError(true);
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

  useEffect(() => {
    if (!message) return;

    const timer = setTimeout(() => {
      setMessage("");
    }, 4000);

    return () => clearTimeout(timer);
  }, [message]);

  function updateField(field, value) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
  }

  async function saveInvoice(e) {
    e.preventDefault();

    if (!canManage || saving) return;

    setSaving(true);
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch("/api/invoices", {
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

      if (response.status === 401) {
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(data.message);
      }

      resetForm();
      setMessage(data.message);
      await loadData();
    } catch (error) {
      setMessage(error.message || "Failed to save invoice.");
      setIsError(true);
    } finally {
      setSaving(false);
    }
  }

  function editInvoice(invoice) {
    if (!canManage) return;

    setEditingId(invoice.id);
    setMessage("");

    setForm({
      project_id: String(invoice.project_id),
      invoice_number: invoice.invoice_number,
      amount: String(invoice.amount),
      status: invoice.status,
      due_date: invoice.due_date
        ? String(invoice.due_date).slice(0, 10)
        : "",
    });

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  async function deleteInvoice(id) {
    if (!canManage || saving) return;

    if (
      !window.confirm(
        "Are you sure you want to delete this invoice?"
      )
    ) {
      return;
    }

    setMessage("");
    setIsError(false);
    setSaving(true);

    try {
      const response = await fetch("/api/invoices", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id }),
      });

      const data = await response.json();

      if (response.status === 401) {
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(data.message);
      }

      if (editingId === id) {
        resetForm();
      }

      setMessage(data.message);
      await loadData();
    } catch (error) {
      setMessage(error.message || "Failed to delete invoice.");
      setIsError(true);
    } finally {
      setSaving(false);
    }
  }

  function formatMoney(amount) {
    return new Intl.NumberFormat("en-TH", {
      style: "currency",
      currency: "THB",
    }).format(Number(amount || 0));
  }

  function statusStyle(status) {
    const colors = {
      unpaid: {
        background: "#fef3c7",
        color: "#b45309",
      },
      paid: {
        background: "#dcfce7",
        color: "#15803d",
      },
      overdue: {
        background: "#fee2e2",
        color: "#dc2626",
      },
    };

    return {
      ...colors[status],
      display: "inline-block",
      padding: "6px 12px",
      borderRadius: "20px",
      fontSize: "13px",
      fontWeight: "600",
      textTransform: "capitalize",
    };
  }

  const inputStyle = {
    width: "100%",
    padding: "14px",
    border: "1px solid #d1d9e6",
    borderRadius: "8px",
    background: "#ffffff",
    color: "#14243f",
    fontSize: "15px",
  };

  const buttonStyle = {
    border: "none",
    cursor: "pointer",
    padding: "10px 16px",
    borderRadius: "8px",
    fontWeight: "600",
  };

  const unpaidCount = invoices.filter(
    (invoice) => invoice.status === "unpaid"
  ).length;

  const paidCount = invoices.filter(
    (invoice) => invoice.status === "paid"
  ).length;

  const overdueCount = invoices.filter(
    (invoice) => invoice.status === "overdue"
  ).length;

  const totalAmount = invoices.reduce(
    (sum, invoice) => sum + Number(invoice.amount),
    0
  );

  const paidAmount = invoices
    .filter((invoice) => invoice.status === "paid")
    .reduce(
      (sum, invoice) => sum + Number(invoice.amount),
      0
    );

  const statistics = [
    {
      label: "Total Invoices",
      value: invoices.length,
      description: "All invoice records",
    },
    {
      label: "Unpaid",
      value: unpaidCount,
      description: "Awaiting payment",
    },
    {
      label: "Paid",
      value: paidCount,
      description: "Completed payments",
    },
    {
      label: "Overdue",
      value: overdueCount,
      description: "Marked as overdue",
    },
  ];

  if (loading) {
    return (
      <p style={{ padding: "40px" }}>
        Loading invoices...
      </p>
    );
  }

  if (accessDenied || !user) {
    return (
      <main className="dashboard-page">
        <div className="dashboard-container">
          <h1>Unable to access invoices</h1>
          <p>{message || "Access denied."}</p>

          <Link
            href="/dashboard"
            className="dashboard-primary-btn"
          >
            Back to Dashboard
          </Link>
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
              INVOICE MANAGEMENT
            </p>

            <h1>Invoices</h1>

            <p>
              {canManage
                ? "Manage invoices, payments and outstanding balances."
                : "View your invoices and payment status."}
            </p>
          </div>

          <Link
            href="/dashboard"
            className="dashboard-primary-btn"
          >
            Back to Dashboard
          </Link>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(200px, 1fr))",
            gap: "20px",
            marginBottom: "30px",
          }}
        >
          {statistics.map((item) => (
            <div
              key={item.label}
              className="dashboard-panel"
              style={{ padding: "28px" }}
            >
              <p
                style={{
                  color: "#64748b",
                  fontWeight: "600",
                  fontSize: "14px",
                }}
              >
                {item.label}
              </p>

              <h2
                style={{
                  fontSize: "36px",
                  margin: "24px 0",
                  color: "#14243f",
                }}
              >
                {item.value}
              </h2>

              <p
                style={{
                  color: "#94a3b8",
                  fontSize: "13px",
                }}
              >
                {item.description}
              </p>
            </div>
          ))}
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(220px, 1fr))",
            gap: "20px",
            marginBottom: "30px",
          }}
        >
          {[
            {
              label: "Total Invoice Amount",
              amount: totalAmount,
              color: "#14243f",
            },
            {
              label: "Paid Amount",
              amount: paidAmount,
              color: "#15803d",
            },
            {
              label: "Outstanding Balance",
              amount: totalAmount - paidAmount,
              color: "#b45309",
            },
          ].map((item) => (
            <div
              key={item.label}
              className="dashboard-panel"
              style={{ padding: "24px" }}
            >
              <p
                style={{
                  color: "#64748b",
                  fontWeight: "600",
                  fontSize: "14px",
                }}
              >
                {item.label}
              </p>

              <h2
                style={{
                  fontSize: "26px",
                  marginTop: "16px",
                  color: item.color,
                }}
              >
                {formatMoney(item.amount)}
              </h2>
            </div>
          ))}
        </div>

        {message && (
          <p
            style={{
              color: isError ? "#dc2626" : "#15803d",
              marginBottom: "20px",
              fontWeight: "500",
            }}
          >
            {message}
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
                  ? "Edit Invoice"
                  : "Create New Invoice"}
              </h2>
            </div>

            <form
              onSubmit={saveInvoice}
              style={{
                display: "grid",
                gap: "18px",
                marginTop: "20px",
              }}
            >
              <label>
                Project

                <select
                  value={form.project_id}
                  onChange={(e) =>
                    updateField("project_id", e.target.value)
                  }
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
                      {project.title} — {project.client_name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Invoice Number

                <input
                  type="text"
                  placeholder="e.g. INV-001"
                  value={form.invoice_number}
                  onChange={(e) =>
                    updateField(
                      "invoice_number",
                      e.target.value
                    )
                  }
                  style={inputStyle}
                  maxLength={50}
                  required
                />
              </label>

              <label>
                Amount (THB)

                <input
                  type="number"
                  placeholder="0.00"
                  min="0.01"
                  max="9999999999.99"
                  step="0.01"
                  value={form.amount}
                  onChange={(e) =>
                    updateField("amount", e.target.value)
                  }
                  style={inputStyle}
                  required
                />
              </label>

              <label>
                Payment Status

                <select
                  value={form.status}
                  onChange={(e) =>
                    updateField("status", e.target.value)
                  }
                  style={inputStyle}
                >
                  <option value="unpaid">Unpaid</option>
                  <option value="paid">Paid</option>
                  <option value="overdue">Overdue</option>
                </select>
              </label>

              <label>
                Due Date

                <input
                  type="date"
                  value={form.due_date}
                  onChange={(e) =>
                    updateField("due_date", e.target.value)
                  }
                  style={inputStyle}
                />
              </label>

              <div
                style={{
                  display: "flex",
                  gap: "12px",
                  flexWrap: "wrap",
                }}
              >
                <button
                  type="submit"
                  className="dashboard-primary-btn"
                  disabled={saving}
                  style={{
                    border: "none",
                    cursor: "pointer",
                  }}
                >
                  {saving
                    ? "Saving..."
                    : editingId
                    ? "Update Invoice"
                    : "Create Invoice"}
                </button>

                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    disabled={saving}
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

        <section className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <h2>
              Invoice Records ({invoices.length})
            </h2>
          </div>

          {invoices.length === 0 ? (
            <div className="dashboard-empty">
              <h3>No invoices yet</h3>

              <p>
                {canManage
                  ? "Create your first invoice using the form above."
                  : "Your invoices will appear here."}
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
                      "Invoice Number",
                      "Project",
                      "Client",
                      "Amount",
                      "Status",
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
                  {invoices.map((invoice) => (
                    <tr
                      key={invoice.id}
                      style={{
                        borderBottom: "1px solid #e2e8f0",
                      }}
                    >
                      <td style={{ padding: "16px" }}>
                        <strong>
                          {invoice.invoice_number}
                        </strong>
                      </td>

                      <td style={{ padding: "16px" }}>
                        {invoice.project_title}
                      </td>

                      <td style={{ padding: "16px" }}>
                        {invoice.client_name}
                      </td>

                      <td style={{ padding: "16px" }}>
                        {formatMoney(invoice.amount)}
                      </td>

                      <td style={{ padding: "16px" }}>
                        <span style={statusStyle(invoice.status)}>
                          {invoice.status}
                        </span>
                      </td>

                      <td style={{ padding: "16px" }}>
                        {invoice.due_date
                          ? String(invoice.due_date).slice(0, 10)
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
                                editInvoice(invoice)
                              }
                              disabled={saving}
                              style={{
                                ...buttonStyle,
                                background: "#dbeafe",
                                color: "#2563eb",
                              }}
                            >
                              Edit
                            </button>

                            <button
                              onClick={() =>
                                deleteInvoice(invoice.id)
                              }
                              disabled={saving}
                              style={{
                                ...buttonStyle,
                                background: "#fee2e2",
                                color: "#dc2626",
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