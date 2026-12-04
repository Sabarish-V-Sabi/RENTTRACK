
import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import {
  FileText,
  Plus,
  CalendarDays,
  IndianRupee,
  X,
  Clock,
  CheckCircle,
  AlertCircle,
} from "lucide-react";

import { auth, db } from "../firebase/config";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";

const API_URL = "http://localhost:5000/api/leases";

function Leases() {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState("");
  const [loading, setLoading] = useState(true);
  const [leases, setLeases] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState({
    tenantId: "",
    startDate: "",
    endDate: "",
    monthlyRent: "",
    securityDeposit: "",
  });

  const getToken = async () => {
    if (!user) return null;
    return user.getIdToken();
  };

  const loadLeases = async (currentUser) => {
    const token = await currentUser.getIdToken();

    const response = await fetch(API_URL, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Could not load leases");
    }

    setLeases(data.leases || []);
  };

  const loadTenants = async (currentUser) => {
    const { collection, getDocs, query, where } = await import(
      "firebase/firestore"
    );

    const tenantsQuery = query(
      collection(db, "users"),
      where("role", "==", "tenant"),
      where("landlordId", "==", currentUser.uid)
    );

    const snapshot = await getDocs(tenantsQuery);

    const assignedTenants = snapshot.docs
      .map((tenantDoc) => ({
        id: tenantDoc.id,
        ...tenantDoc.data(),
      }))
      .filter((tenant) => tenant.propertyId);

    setTenants(assignedTenants);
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
          return;
        }

        const userRole = userDoc.data().role;
        setRole(userRole);

        await loadLeases(currentUser);

        if (userRole === "landlord") {
          await loadTenants(currentUser);
        }
      } catch (err) {
        console.error("Lease loading error:", err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  const handleTenantChange = (e) => {
    const selectedTenant = tenants.find(
      (tenant) => tenant.id === e.target.value
    );

    setForm({
      ...form,
      tenantId: e.target.value,
      monthlyRent: selectedTenant?.propertyRent
        ? String(selectedTenant.propertyRent)
        : form.monthlyRent,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (form.endDate <= form.startDate) {
      setError("Lease end date must be after the start date");
      return;
    }

    setSubmitting(true);

    try {
      const token = await getToken();

      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...form,
          monthlyRent: Number(form.monthlyRent),
          securityDeposit: Number(form.securityDeposit),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not create lease");
      }

      setSuccess("Lease created successfully!");

      setForm({
        tenantId: "",
        startDate: "",
        endDate: "",
        monthlyRent: "",
        securityDeposit: "",
      });

      setShowForm(false);
      await loadLeases(user);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (date) => {
    if (!date) return "N/A";

    return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const formatCurrency = (amount) =>
    `₹${Number(amount || 0).toLocaleString("en-IN")}`;

  const getStatusIcon = (status) => {
    if (status === "Active") return <CheckCircle size={15} />;
    if (status === "Expiring") return <Clock size={15} />;
    return <AlertCircle size={15} />;
  };

  if (loading) {
    return <div className="page-loading">Loading leases...</div>;
  }

  return (
    <div className="app-layout">
      <Sidebar role={role} />

      <main className="main-content">
        <Header />

        <div className="leases-page">
          <div className="leases-heading">
            <div>
              <h1>Lease Management</h1>
              <p>
                {role === "landlord"
                  ? "Create and manage your tenant lease agreements."
                  : "View your rental agreement and lease details."}
              </p>
            </div>

            {role === "landlord" && (
              <button
                className="leases-primary-btn"
                onClick={() => {
                  setShowForm(!showForm);
                  setError("");
                }}
              >
                <Plus size={18} />
                Create Lease
              </button>
            )}
          </div>

          {error && (
            <div className="leases-alert error">
              {error}
              <button onClick={() => setError("")}>
                <X size={16} />
              </button>
            </div>
          )}

          {success && (
            <div className="leases-alert success">
              {success}
              <button onClick={() => setSuccess("")}>
                <X size={16} />
              </button>
            </div>
          )}

          {showForm && role === "landlord" && (
            <div className="leases-form-card">
              <div className="leases-form-heading">
                <div>
                  <h2>Create New Lease</h2>
                  <p>Enter the tenant's rental agreement details.</p>
                </div>

                <button
                  className="leases-close-btn"
                  onClick={() => setShowForm(false)}
                >
                  <X size={20} />
                </button>
              </div>

              {tenants.length === 0 ? (
                <p className="leases-no-tenants">
                  No assigned tenants found. Link a tenant and assign a
                  property before creating a lease.
                </p>
              ) : (
                <form onSubmit={handleSubmit}>
                  <div className="leases-form-grid">
                    <div className="leases-field">
                      <label>Select Tenant</label>
                      <select
                        name="tenantId"
                        value={form.tenantId}
                        onChange={handleTenantChange}
                        required
                      >
                        <option value="">Choose a tenant</option>
                        {tenants.map((tenant) => (
                          <option key={tenant.id} value={tenant.id}>
                            {tenant.name} — {tenant.email}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="leases-field">
                      <label>Monthly Rent (₹)</label>
                      <input
                        type="number"
                        name="monthlyRent"
                        value={form.monthlyRent}
                        onChange={handleChange}
                        min="1"
                        required
                        placeholder="Enter monthly rent"
                      />
                    </div>

                    <div className="leases-field">
                      <label>Lease Start Date</label>
                      <input
                        type="date"
                        name="startDate"
                        value={form.startDate}
                        onChange={handleChange}
                        required
                      />
                    </div>

                    <div className="leases-field">
                      <label>Lease End Date</label>
                      <input
                        type="date"
                        name="endDate"
                        value={form.endDate}
                        onChange={handleChange}
                        min={form.startDate || undefined}
                        required
                      />
                    </div>

                    <div className="leases-field">
                      <label>Security Deposit (₹)</label>
                      <input
                        type="number"
                        name="securityDeposit"
                        value={form.securityDeposit}
                        onChange={handleChange}
                        min="0"
                        required
                        placeholder="Enter security deposit"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="leases-primary-btn"
                    disabled={submitting}
                  >
                    {submitting ? "Creating..." : "Create Lease"}
                  </button>
                </form>
              )}
            </div>
          )}

          <div className="leases-stats">
            <div className="leases-stat-card">
              <div className="leases-stat-icon total">
                <FileText size={21} />
              </div>
              <div>
                <p>Total Leases</p>
                <h3>{leases.length}</h3>
              </div>
            </div>

            <div className="leases-stat-card">
              <div className="leases-stat-icon active">
                <CheckCircle size={21} />
              </div>
              <div>
                <p>Active</p>
                <h3>
                  {leases.filter((l) => l.status === "Active").length}
                </h3>
              </div>
            </div>

            <div className="leases-stat-card">
              <div className="leases-stat-icon expiring">
                <Clock size={21} />
              </div>
              <div>
                <p>Expiring Soon</p>
                <h3>
                  {leases.filter((l) => l.status === "Expiring").length}
                </h3>
              </div>
            </div>

            <div className="leases-stat-card">
              <div className="leases-stat-icon expired">
                <AlertCircle size={21} />
              </div>
              <div>
                <p>Expired</p>
                <h3>
                  {leases.filter((l) => l.status === "Expired").length}
                </h3>
              </div>
            </div>
          </div>

          <div className="leases-list-card">
            <div className="leases-list-heading">
              <div>
                <h2>{role === "landlord" ? "All Leases" : "My Lease"}</h2>
                <p>Rental agreement details and current lease status.</p>
              </div>
            </div>

            {leases.length === 0 ? (
              <div className="leases-empty">
                <div className="leases-empty-icon">
                  <FileText size={30} />
                </div>
                <h3>No leases found</h3>
                <p>
                  {role === "landlord"
                    ? "Create a lease for one of your assigned tenants."
                    : "Your landlord has not created a lease yet."}
                </p>
              </div>
            ) : (
              <div className="leases-grid">
                {leases.map((lease) => (
                  <div className="lease-card" key={lease.id}>
                    <div className="lease-card-top">
                      <div className="lease-card-icon">
                        <FileText size={21} />
                      </div>

                      <span
                        className={`lease-status ${lease.status.toLowerCase()}`}
                      >
                        {getStatusIcon(lease.status)}
                        {lease.status}
                      </span>
                    </div>

                    <h3>{lease.propertyName}</h3>

                    <p className="lease-tenant-name">
                      {role === "landlord"
                        ? lease.tenantName
                        : "Your rental agreement"}
                    </p>

                    <div className="lease-details">
                      <div>
                        <span>
                          <CalendarDays size={15} /> Start Date
                        </span>
                        <strong>{formatDate(lease.startDate)}</strong>
                      </div>

                      <div>
                        <span>
                          <CalendarDays size={15} /> End Date
                        </span>
                        <strong>{formatDate(lease.endDate)}</strong>
                      </div>

                      <div>
                        <span>
                          <IndianRupee size={15} /> Monthly Rent
                        </span>
                        <strong>{formatCurrency(lease.monthlyRent)}</strong>
                      </div>

                      <div>
                        <span>
                          <IndianRupee size={15} /> Security Deposit
                        </span>
                        <strong>
                          {formatCurrency(lease.securityDeposit)}
                        </strong>
                      </div>
                    </div>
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

export default Leases;
