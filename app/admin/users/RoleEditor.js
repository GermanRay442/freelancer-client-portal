"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function RoleEditor({
  userId,
  currentRole,
  isCurrentUser,
}) {
  const router = useRouter();

  const [role, setRole] = useState(currentRole);
  const [savedRole, setSavedRole] = useState(currentRole);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  async function handleSave() {
    setLoading(true);
    setMessage("");
    setError(false);

    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId,
          role,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message);
      }

      setSavedRole(role);
      setMessage("Role updated successfully.");
      router.refresh();
    } catch (err) {
      setError(true);
      setMessage(err.message || "Failed to update role.");
    } finally {
      setLoading(false);
    }
  }

  if (isCurrentUser) {
    return (
      <span
        style={{
          color: "#64748b",
          fontSize: "13px",
          fontWeight: "600",
        }}
      >
        Current account
      </span>
    );
  }

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "10px",
        }}
      >
        <select
          value={role}
          disabled={loading}
          onChange={(e) => {
            setRole(e.target.value);
            setMessage("");
          }}
          style={{
            padding: "10px 14px",
            border: "1px solid #cbd5e1",
            borderRadius: "8px",
            background: "#ffffff",
            color: "#14243f",
            fontSize: "14px",
          }}
        >
          <option value="admin">Admin</option>
          <option value="freelancer">Freelancer</option>
          <option value="client">Client</option>
        </select>

        <button
          onClick={handleSave}
          disabled={loading || role === savedRole}
          style={{
            padding: "10px 18px",
            background: "#2563eb",
            color: "#ffffff",
            border: "none",
            borderRadius: "8px",
            fontWeight: "600",
            cursor:
              loading || role === savedRole
                ? "not-allowed"
                : "pointer",
            opacity:
              loading || role === savedRole ? 0.5 : 1,
          }}
        >
          {loading ? "Saving..." : "Save"}
        </button>
      </div>

      {message && (
        <p
          role={error ? "alert" : "status"}
          style={{
            marginTop: "8px",
            fontSize: "12px",
            color: error ? "#dc2626" : "#15803d",
          }}
        >
          {message}
        </p>
      )}
    </div>
  );
}