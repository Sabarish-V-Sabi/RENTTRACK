
import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import {
  Wrench,
  Plus,
  Clock,
  CheckCircle,
  AlertCircle,
  X,
} from "lucide-react";

import { auth, db } from "../firebase/config";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";

const API_URL = "http://localhost:5000/api/maintenance";

function Maintenance() {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState("");
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    category: "Plumbing",
    description: "",
    priority: "Medium",
  });

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const getToken = async () => {
    if (!user) return null;
    return await user.getIdToken();
  };

  const loadRequests = async (currentUser = user) => {
    if (!currentUser) return;

    try {
      const token = await currentUser.getIdToken();

      const response = await fetch(API_URL, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not load requests");
      }

      setRequests(data.requests || []);
    } catch (err) {
      console.error("Maintenance loading error:", err);
      setError(err.message);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        window.location.href = "/login";
        return;
      }

      setUser(currentUser);

      try {
        const userDoc = await getDoc(doc(db, "users", currentUser.uid));

        if (!userDoc.exists()) {
          setError("User profile not found");
          setLoading(false);
          return;
        }

        setRole(userDoc.data().role);

        await loadRequests(currentUser);
      } catch (err) {
        console.error("Maintenance setup error:", err);
        setError("Could not load your account information");
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const handleFormChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.description.trim()) {
      setError("Please enter a description");
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const token = await getToken();

      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(form),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not submit request");
      }

      setSuccess("Maintenance request submitted successfully!");
      setForm({
        category: "Plumbing",
        description: "",
        priority: "Medium",
      });
      setShowForm(false);

      await loadRequests();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (requestId, status) => {
    setError("");
    setSuccess("");

    try {
      const token = await getToken();

      const response = await fetch(`${API_URL}/${requestId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not update status");
      }

      setSuccess("Maintenance status updated successfully!");
      await loadRequests();
    } catch (err) {
      setError(err.message);
    }
  };

  const getStatusIcon = (status) => {
    if (status === "Completed") return <CheckCircle size={16} />;
    if (status === "In Progress") return <Clock size={16} />;
    return <AlertCircle size={16} />;
  };

  const formatDate = (date) => {
    if (!date) return "N/A";

    const parsedDate = date._seconds
      ? new Date(date._seconds * 1000)
      : new Date(date);

    if (Number.isNaN(parsedDate.getTime())) return "N/A";

    return parsedDate.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  if (loading) {
    return <div className="page-loading">Loading maintenance...</div>;
  }

  return (
    <div className="app-layout">
      <Sidebar role={role} />

      <main className="main-content">
        <Header />

        <div className="maintenance-page">
          <div className="maintenance-heading">
            <div>
              <h1>Maintenance</h1>
              <p>
                {role === "landlord"
                  ? "Manage and track property maintenance requests."
                  : "Report property issues and track their progress."}
              </p>
            </div>

            {role === "tenant" && (
              <button
                className="maintenance-primary-btn"
                onClick={() => {
                  setShowForm(!showForm);
                  setError("");
                }}
              >
                <Plus size={18} />
                New Request
              </button>
            )}
          </div>

          {error && (
            <div className="maintenance-alert error">
              {error}
              <button onClick={() => setError("")}>
                <X size={16} />
              </button>
            </div>
          )}

          {success && (
            <div className="maintenance-alert success">
              {success}
              <button onClick={() => setSuccess("")}>
                <X size={16} />
              </button>
            </div>
          )}

          {showForm && role === "tenant" && (
            <div className="maintenance-form-card">
              <div className="maintenance-form-heading">
                <div>
                  <h2>Submit Maintenance Request</h2>
                  <p>Describe the issue you are experiencing.</p>
                </div>

                <button
                  className="maintenance-close-btn"
                  onClick={() => setShowForm(false)}
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSubmit}>
                <div className="maintenance-form-grid">
                  <div className="maintenance-field">
                    <label>Issue Category</label>
                    <select
                      name="category"
                      value={form.category}
                      onChange={handleFormChange}
                    >
                      <option>Plumbing</option>
                      <option>Electrical</option>
                      <option>Water Leakage</option>
                      <option>Appliance</option>
                      <option>Structural Damage</option>
                      <option>Other</option>
                    </select>
                  </div>

                  <div className="maintenance-field">
                    <label>Priority</label>
                    <select
                      name="priority"
                      value={form.priority}
                      onChange={handleFormChange}
                    >
                      <option>Low</option>
                      <option>Medium</option>
                      <option>High</option>
                    </select>
                  </div>
                </div>

                <div className="maintenance-field">
                  <label>Description</label>
                  <textarea
                    name="description"
                    value={form.description}
                    onChange={handleFormChange}
                    placeholder="Explain the issue in detail..."
                    maxLength={1000}
                    rows={5}
                    required
                  />
                  <span className="maintenance-character-count">
                    {form.description.length}/1000 characters
                  </span>
                </div>

                <button
                  type="submit"
                  className="maintenance-primary-btn"
                  disabled={submitting}
                >
                  {submitting ? "Submitting..." : "Submit Request"}
                </button>
              </form>
            </div>
          )}

          <div className="maintenance-stats">
            <div className="maintenance-stat-card">
              <div className="maintenance-stat-icon total">
                <Wrench size={21} />
              </div>
              <div>
                <p>Total Requests</p>
                <h3>{requests.length}</h3>
              </div>
            </div>

            <div className="maintenance-stat-card">
              <div className="maintenance-stat-icon pending">
                <AlertCircle size={21} />
              </div>
              <div>
                <p>Pending</p>
                <h3>
                  {requests.filter((r) => r.status === "Pending").length}
                </h3>
              </div>
            </div>

            <div className="maintenance-stat-card">
              <div className="maintenance-stat-icon progress">
                <Clock size={21} />
              </div>
              <div>
                <p>In Progress</p>
                <h3>
                  {requests.filter((r) => r.status === "In Progress").length}
                </h3>
              </div>
            </div>

            <div className="maintenance-stat-card">
              <div className="maintenance-stat-icon completed">
                <CheckCircle size={21} />
              </div>
              <div>
                <p>Completed</p>
                <h3>
                  {requests.filter((r) => r.status === "Completed").length}
                </h3>
              </div>
            </div>
          </div>

          <div className="maintenance-list-card">
            <div className="maintenance-list-heading">
              <div>
                <h2>
                  {role === "landlord"
                    ? "Maintenance Requests"
                    : "My Requests"}
                </h2>
                <p>
                  {role === "landlord"
                    ? "Requests submitted by your tenants."
                    : "Your submitted maintenance requests."}
                </p>
              </div>
            </div>

            {requests.length === 0 ? (
              <div className="maintenance-empty">
                <div className="maintenance-empty-icon">
                  <Wrench size={30} />
                </div>
                <h3>No maintenance requests yet</h3>
                <p>
                  {role === "landlord"
                    ? "Tenant requests will appear here."
                    : "Submit a request when you need something repaired."}
                </p>
              </div>
            ) : (
              <div className="maintenance-request-list">
                {requests.map((request) => (
                  <div
                    className="maintenance-request-card"
                    key={request.id}
                  >
                    <div className="maintenance-request-top">
                      <div className="maintenance-request-category">
                        <div className="maintenance-request-icon">
                          <Wrench size={20} />
                        </div>

                        <div>
                          <h3>{request.category}</h3>
                          <p>{request.propertyName || "Property"}</p>
                        </div>
                      </div>

                      <span
                        className={`maintenance-status ${request.status
                          .toLowerCase()
                          .replace(" ", "-")}`}
                      >
                        {getStatusIcon(request.status)}
                        {request.status}
                      </span>
                    </div>

                    <p className="maintenance-description">
                      {request.description}
                    </p>

                    <div className="maintenance-request-details">
                      {role === "landlord" && (
                        <span>
                          Tenant: <strong>{request.tenantName}</strong>
                        </span>
                      )}

                      <span>
                        Priority:{" "}
                        <strong
                          className={`priority-${request.priority.toLowerCase()}`}
                        >
                          {request.priority}
                        </strong>
                      </span>

                      <span>
                        Submitted: <strong>{formatDate(request.createdAt)}</strong>
                      </span>
                    </div>

                    {role === "landlord" && (
                      <div className="maintenance-status-control">
                        <label>Update Status</label>
                        <select
                          value={request.status}
                          onChange={(e) =>
                            handleStatusChange(request.id, e.target.value)
                          }
                        >
                          <option>Pending</option>
                          <option>In Progress</option>
                          <option>Completed</option>
                        </select>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default Maintenance;
