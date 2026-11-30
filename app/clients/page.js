"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useCallback } from "react";

export default function ClientsPage() {
  const router = useRouter();

  const [clients, setClients] = useState([]);
  const [registeredClients, setRegisteredClients] = useState([]);
  const [selectedClient, setSelectedClient] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [company, setCompany] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetchClients = useCallback(async (signal) => {
    try {
      const response = await fetch("/api/clients", {
        cache: "no-store",
        signal,
      });

      const data = await response.json();

      if (signal?.aborted) return;

      if (response.status === 401) {
        router.replace("/login");
        return;
      }

      if (response.status === 403) {
        setAccessDenied(true);
        return;
      }

      if (!response.ok) {
        setMessage(data.message);
        return;
      }

      setClients(data);
    } catch (error) {
      if (error.name !== "AbortError" && !signal?.aborted) {
        setMessage("Failed to load clients.");
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, [router]);

  const fetchRegisteredClients = useCallback(async (signal) => {
    try {
      const response = await fetch("/api/registered-clients", {
        cache: "no-store",
        signal,
      });

      const data = await response.json();

      if (signal?.aborted) return;

      if (response.ok && Array.isArray(data)) {
        setRegisteredClients(data);
      }
    } catch (error) {
      if (error.name !== "AbortError" && !signal?.aborted) {
        setMessage("Failed to load registered clients.");
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        fetchClients(controller.signal);
        fetchRegisteredClients(controller.signal);
      }
    });

    return () => controller.abort();
  }, [fetchClients, fetchRegisteredClients]);

  function selectRegisteredClient(id) {
    setSelectedClient(id);
    setMessage("");

    if (!id) {
      setName("");
      setEmail("");
      return;
    }

    const client = registeredClients.find(
      (item) => String(item.id) === String(id)
    );

    if (client) {
      setName(client.full_name);
      setEmail(client.email);
    }
  }

  async function addClient(e) {
    e.preventDefault();
    setMessage("");

    const duplicate = clients.some(
      (client) =>
        selectedClient &&
        String(client.client_user_id) === String(selectedClient)
    );

    if (duplicate) {
      setMessage("This registered client has already been added.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/clients", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          client_user_id: selectedClient
            ? Number(selectedClient)
            : null,
          name,
          email,
          phone,
          company,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message);
        return;
      }

      setSelectedClient("");
      setName("");
      setEmail("");
      setPhone("");
      setCompany("");
      setMessage("Client added successfully.");

      await fetchClients();
    } catch {
      setMessage("Failed to add client.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteClient(id) {
    if (
      !window.confirm(
        "Are you sure you want to delete this client?"
      )
    ) {
      return;
    }

    try {
      const response = await fetch("/api/clients", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id }),
      });

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message);
        return;
      }

      setMessage("Client deleted successfully.");
      await fetchClients();
    } catch {
      setMessage("Failed to delete client.");
    }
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

  if (loading) {
    return (
      <p style={{ padding: "40px" }}>
        Loading clients...
      </p>
    );
  }

  if (accessDenied) {
    return (
      <main className="dashboard-page">
        <div className="dashboard-container">
          <h1>Access Denied</h1>

          <p>
            You do not have permission to manage clients.
          </p>

          <Link href="/dashboard">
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
              CLIENT MANAGEMENT
            </p>

            <h1>Clients</h1>

            <p>
              Manage your freelance clients in one place.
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
          className="dashboard-panel"
          style={{ marginBottom: "30px" }}
        >
          <div className="dashboard-panel-heading">
            <h2>Add New Client</h2>
          </div>

          <form
            onSubmit={addClient}
            style={{
              display: "grid",
              gap: "18px",
              marginTop: "20px",
            }}
          >
            <label style={{ fontWeight: "600" }}>
              Select Registered Client
            </label>

            <select
              value={selectedClient}
              onChange={(e) =>
                selectRegisteredClient(e.target.value)
              }
              style={inputStyle}
            >
              <option value="">
                Add Client Manually
              </option>

              {registeredClients.map((client) => (
                <option
                  key={client.id}
                  value={client.id}
                >
                  {client.full_name} — {client.email}
                </option>
              ))}
            </select>

            <input
              type="text"
              placeholder="Client Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              style={inputStyle}
              maxLength={150}
              readOnly={Boolean(selectedClient)}
              required
            />

            <input
              type="email"
              placeholder="Client Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={inputStyle}
              maxLength={150}
              readOnly={Boolean(selectedClient)}
              required
            />

            <input
              type="text"
              placeholder="Phone Number (Optional)"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              style={inputStyle}
              maxLength={30}
            />

            <input
              type="text"
              placeholder="Company (Optional)"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              style={inputStyle}
              maxLength={150}
            />

            <button
              type="submit"
              className="dashboard-primary-btn"
              disabled={saving}
              style={{
                border: "none",
                cursor: "pointer",
                justifySelf: "start",
              }}
            >
              {saving ? "Adding..." : "Add Client"}
            </button>
          </form>

          {message && (
            <p
              style={{
                marginTop: "18px",
                color: "#2563eb",
              }}
            >
              {message}
            </p>
          )}
        </div>

        <section className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <h2>Client Records ({clients.length})</h2>
          </div>

          {clients.length === 0 ? (
            <div className="dashboard-empty">
              <h3>No clients added yet</h3>

              <p>Add a client using the form above.</p>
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
                      "Name",
                      "Email",
                      "Phone",
                      "Company",
                      "Account",
                      "Action",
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
                  {clients.map((client) => (
                    <tr
                      key={client.id}
                      style={{
                        borderBottom: "1px solid #e2e8f0",
                      }}
                    >
                      <td style={{ padding: "16px" }}>
                        {client.id}
                      </td>

                      <td style={{ padding: "16px" }}>
                        {client.name}
                      </td>

                      <td style={{ padding: "16px" }}>
                        {client.email}
                      </td>

                      <td style={{ padding: "16px" }}>
                        {client.phone || "—"}
                      </td>

                      <td style={{ padding: "16px" }}>
                        {client.company || "—"}
                      </td>

                      <td style={{ padding: "16px" }}>
                        <span
                          style={{
                            padding: "7px 14px",
                            borderRadius: "20px",
                            fontSize: "13px",
                            fontWeight: "700",
                            background: client.client_user_id
                              ? "#dcfce7"
                              : "#f1f5f9",
                            color: client.client_user_id
                              ? "#15803d"
                              : "#64748b",
                          }}
                        >
                          {client.client_user_id
                            ? "Linked"
                            : "Manual"}
                        </span>
                      </td>

                      <td style={{ padding: "16px" }}>
                        <button
                          onClick={() =>
                            deleteClient(client.id)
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
                      </td>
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