
import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";

import {
  CreditCard,
  IndianRupee,
  CheckCircle,
  Clock,
  AlertCircle,
  Plus,
  X,
  RefreshCw,
} from "lucide-react";

import { auth, db } from "../firebase/config";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";

function RentPayments() {
  const navigate = useNavigate();

  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [payments, setPayments] = useState(null);
  const [tenantPayments, setTenantPayments] = useState(null);
  const [error, setError] = useState("");

  const [selectedMonth, setSelectedMonth] = useState(() =>
    new Date().toISOString().slice(0, 7)
  );

  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState({
    tenantId: "",
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: "UPI",
  });

  const getToken = async () => {
    const user = auth.currentUser;

    if (!user) {
      throw new Error("Please log in again.");
    }

    return user.getIdToken();
  };

  // Load landlord payment records
  const loadPayments = useCallback(async (month) => {
    try {
      setPaymentsLoading(true);
      setError("");

      const token = await getToken();

      const response = await fetch(
        `http://localhost:5000/api/rent-payments?month=${month}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load rent payments.");
      }

      setPayments(data);
    } catch (err) {
      console.error("Error loading rent payments:", err);
      setError(err.message || "Unable to load rent payments.");
    } finally {
      setPaymentsLoading(false);
    }
  }, []);

  // Load tenant's own payment history
  const loadTenantPayments = useCallback(async () => {
    try {
      setPaymentsLoading(true);
      setError("");

      const token = await getToken();

      const response = await fetch(
        "http://localhost:5000/api/my-rent-payments",
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load payment history.");
      }

      setTenantPayments(data);
    } catch (err) {
      console.error("Error loading tenant payment history:", err);
      setError(err.message || "Unable to load payment history.");
    } finally {
      setPaymentsLoading(false);
    }
  }, []);

  // Check authentication and load the user's profile
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        navigate("/login");
        return;
      }

      try {
        setLoading(true);

        const userDoc = await getDoc(doc(db, "users", user.uid));

        if (!userDoc.exists()) {
          navigate("/login");
          return;
        }

        setUserData(userDoc.data());
      } catch (err) {
        console.error("Error loading profile:", err);
        setError("Unable to load your profile.");
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [navigate]);

  // Load the correct payment data based on the user's role
  useEffect(() => {
    if (!userData) return;

    if (userData.role === "landlord") {
      loadPayments(selectedMonth);
    } else if (userData.role === "tenant") {
      loadTenantPayments();
    }
  }, [userData, selectedMonth, loadPayments, loadTenantPayments]);

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/login");
  };

  const handleMonthChange = (event) => {
    setSelectedMonth(event.target.value);
  };

  const handleRecordPayment = async (event) => {
    event.preventDefault();

    if (!formData.tenantId) {
      alert("Please select a tenant.");
      return;
    }

    try {
      setSaving(true);

      const token = await getToken();

      const response = await fetch(
        "http://localhost:5000/api/rent-payments",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            tenantId: formData.tenantId,
            month: selectedMonth,
            paymentDate: formData.paymentDate,
            paymentMethod: formData.paymentMethod,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to record payment.");
      }

      alert("Rent payment recorded successfully!");

      setShowModal(false);

      setFormData({
        tenantId: "",
        paymentDate: new Date().toISOString().slice(0, 10),
        paymentMethod: "UPI",
      });

      await loadPayments(selectedMonth);
    } catch (err) {
      console.error("Payment error:", err);
      alert(err.message || "Unable to record payment.");
    } finally {
      setSaving(false);
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(amount || 0);
  };

  const formatMonth = (month) => {
    if (!month) return "";

    const [year, monthNumber] = month.split("-");

    return new Date(
      Number(year),
      Number(monthNumber) - 1
    ).toLocaleDateString("en-IN", {
      month: "long",
      year: "numeric",
    });
  };

  const formatDate = (date) => {
    if (!date) return "—";

    return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  if (loading) {
    return <h2 style={{ padding: "40px" }}>Loading rent payments...</h2>;
  }

  if (!userData) {
    return <h2 style={{ padding: "40px" }}>Unable to load profile.</h2>;
  }

  // ==========================================
  // TENANT PAYMENT HISTORY
  // ==========================================

  if (userData.role === "tenant") {
    const tenantRecords = tenantPayments?.records || [];

    const currentMonth = tenantPayments?.currentMonth;
    const currentRecord = tenantRecords.find(
      (record) => record.month === currentMonth
    );

    const currentStatus = currentRecord?.status || "Pending";

    return (
      <div className="dashboard-layout">
        <Sidebar role={userData.role} onLogout={handleLogout} />

        <main className="dashboard-main">
          <Header userName={userData.name} role={userData.role} />

          <div className="dashboard-content">
            <div className="dashboard-welcome">
              <div>
                <p className="welcome-label">MY RENTAL ACCOUNT</p>
                <h1>Rent Payments</h1>
                <p>View your monthly rent and payment history.</p>
              </div>

              <button
                className="secondary-button"
                type="button"
                onClick={loadTenantPayments}
                disabled={paymentsLoading}
              >
                <RefreshCw size={16} />
                Refresh
              </button>
            </div>

            {error && (
              <div className="payment-error">
                <AlertCircle size={18} />
                {error}
              </div>
            )}

            <div className="tenant-payment-summary">
              <div className="tenant-payment-summary-card">
                <div className="payment-stat-icon green">
                  <IndianRupee size={22} />
                </div>
                <p>Monthly Rent</p>
                <h2>
                  {formatCurrency(tenantPayments?.monthlyRent)}
                </h2>
                <span>Your property's monthly rent</span>
              </div>

              <div className="tenant-payment-summary-card">
                <div className="payment-stat-icon blue">
                  <CreditCard size={22} />
                </div>
                <p>Current Month</p>
                <h2>{formatMonth(currentMonth)}</h2>
                <span>Rent payment period</span>
              </div>

              <div className="tenant-payment-summary-card">
                <div className="payment-stat-icon orange">
                  {currentStatus === "Paid" ? (
                    <CheckCircle size={22} />
                  ) : currentStatus === "Overdue" ? (
                    <AlertCircle size={22} />
                  ) : (
                    <Clock size={22} />
                  )}
                </div>
                <p>Current Payment Status</p>
                <h2>
                  <span
                    className={`payment-status ${currentStatus.toLowerCase()}`}
                  >
                    {currentStatus}
                  </span>
                </h2>
                <span>
                  {currentRecord
                    ? `Due date: ${formatDate(currentRecord.dueDate)}`
                    : "Payment information unavailable"}
                </span>
              </div>
            </div>

            <div className="payment-table-panel">
              <div className="payment-table-heading">
                <div>
                  <h2>My Payment History</h2>
                  <p>Your recent monthly rent records</p>
                </div>

                <span>{tenantRecords.length} months</span>
              </div>

              {paymentsLoading ? (
                <p className="payment-empty">
                  Loading your payment history...
                </p>
              ) : tenantRecords.length === 0 ? (
                <div className="payment-empty">
                  <CreditCard size={36} />
                  <h3>No payment history found</h3>
                  <p>Your rent payment records will appear here.</p>
                </div>
              ) : (
                <div className="payment-table-wrapper">
                  <table className="payment-table">
                    <thead>
                      <tr>
                        <th>Month</th>
                        <th>Property</th>
                        <th>Rent Amount</th>
                        <th>Due Date</th>
                        <th>Payment Date</th>
                        <th>Payment Method</th>
                        <th>Status</th>
                      </tr>
                    </thead>

                    <tbody>
                      {tenantRecords.map((record) => (
                        <tr key={record.month}>
                          <td>
                            <strong>{formatMonth(record.month)}</strong>
                          </td>

                          <td>{record.propertyName || "—"}</td>

                          <td>{formatCurrency(record.amount)}</td>

                          <td>{formatDate(record.dueDate)}</td>

                          <td>{formatDate(record.paymentDate)}</td>

                          <td>{record.paymentMethod || "—"}</td>

                          <td>
                            <span
                              className={`payment-status ${record.status.toLowerCase()}`}
                            >
                              {record.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ==========================================
  // LANDLORD PAYMENT MANAGEMENT
  // ==========================================

  if (userData.role !== "landlord") {
    return <h2 style={{ padding: "40px" }}>Access denied.</h2>;
  }

  const records = payments?.records || [];

  return (
    <div className="dashboard-layout">
      <Sidebar role={userData.role} onLogout={handleLogout} />

      <main className="dashboard-main">
        <Header userName={userData.name} role={userData.role} />

        <div className="dashboard-content">
          <div className="dashboard-welcome">
            <div>
              <p className="welcome-label">FINANCIAL MANAGEMENT</p>
              <h1>Rent Payments</h1>
              <p>Track monthly rent collections and payment status.</p>
            </div>

            <button
              className="primary-button"
              onClick={() => setShowModal(true)}
              type="button"
            >
              <Plus size={18} />
              Record Payment
            </button>
          </div>

          <div className="payment-toolbar">
            <div>
              <label htmlFor="payment-month">Select month</label>
              <input
                id="payment-month"
                type="month"
                value={selectedMonth}
                onChange={handleMonthChange}
              />
            </div>

            <button
              className="secondary-button"
              type="button"
              onClick={() => loadPayments(selectedMonth)}
              disabled={paymentsLoading}
            >
              <RefreshCw size={16} />
              Refresh
            </button>
          </div>

          {error && (
            <div className="payment-error">
              <AlertCircle size={18} />
              {error}
            </div>
          )}

          <div className="payment-stats-grid">
            <div className="payment-stat-card">
              <div className="payment-stat-icon green">
                <IndianRupee size={22} />
              </div>
              <p>Expected Rent</p>
              <h2>{formatCurrency(payments?.totalRent)}</h2>
              <span>{payments?.totalTenants || 0} assigned tenants</span>
            </div>

            <div className="payment-stat-card">
              <div className="payment-stat-icon blue">
                <CheckCircle size={22} />
              </div>
              <p>Paid</p>
              <h2>{payments?.paidCount || 0}</h2>
              <span>Payments completed</span>
            </div>

            <div className="payment-stat-card">
              <div className="payment-stat-icon orange">
                <Clock size={22} />
              </div>
              <p>Pending</p>
              <h2>{payments?.pendingCount || 0}</h2>
              <span>Awaiting payment</span>
            </div>

            <div className="payment-stat-card">
              <div className="payment-stat-icon red">
                <AlertCircle size={22} />
              </div>
              <p>Overdue</p>
              <h2>{payments?.overdueCount || 0}</h2>
              <span>Past due date</span>
            </div>
          </div>

          <div className="payment-table-panel">
            <div className="payment-table-heading">
              <div>
                <h2>Monthly Payment Records</h2>
                <p>{formatMonth(selectedMonth)}</p>
              </div>
              <span>{records.length} records</span>
            </div>

            {paymentsLoading ? (
              <p className="payment-empty">Loading payment records...</p>
            ) : records.length === 0 ? (
              <div className="payment-empty">
                <CreditCard size={36} />
                <h3>No payment records found</h3>
                <p>
                  Assign tenants to properties to see their monthly rent here.
                </p>
              </div>
            ) : (
              <div className="payment-table-wrapper">
                <table className="payment-table">
                  <thead>
                    <tr>
                      <th>Tenant</th>
                      <th>Property</th>
                      <th>Rent Amount</th>
                      <th>Due Date</th>
                      <th>Payment Date</th>
                      <th>Status</th>
                    </tr>
                  </thead>

                  <tbody>
                    {records.map((record) => (
                      <tr key={record.tenantId}>
                        <td>
                          <strong>{record.tenantName}</strong>
                          <small>{record.tenantEmail}</small>
                        </td>

                        <td>{record.propertyName}</td>

                        <td>{formatCurrency(record.amount)}</td>

                        <td>{record.dueDate}</td>

                        <td>{record.paymentDate || "—"}</td>

                        <td>
                          <span
                            className={`payment-status ${record.status.toLowerCase()}`}
                          >
                            {record.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </main>

      {showModal && (
        <div
          className="payment-modal-overlay"
          onClick={() => setShowModal(false)}
        >
          <div
            className="payment-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="payment-modal-header">
              <div>
                <h2>Record Rent Payment</h2>
                <p>Record a tenant's rent for {formatMonth(selectedMonth)}.</p>
              </div>

              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleRecordPayment}>
              <div className="payment-form-group">
                <label>Select Tenant</label>

                <select
                  value={formData.tenantId}
                  onChange={(event) =>
                    setFormData({
                      ...formData,
                      tenantId: event.target.value,
                    })
                  }
                  required
                >
                  <option value="">Choose a tenant</option>

                  {records
                    .filter((record) => record.status !== "Paid")
                    .map((record) => (
                      <option key={record.tenantId} value={record.tenantId}>
                        {record.tenantName} — {formatCurrency(record.amount)}
                      </option>
                    ))}
                </select>
              </div>

              <div className="payment-form-group">
                <label>Payment Date</label>
                <input
                  type="date"
                  value={formData.paymentDate}
                  onChange={(event) =>
                    setFormData({
                      ...formData,
                      paymentDate: event.target.value,
                    })
                  }
                  required
                />
              </div>

              <div className="payment-form-group">
                <label>Payment Method</label>
                <select
                  value={formData.paymentMethod}
                  onChange={(event) =>
                    setFormData({
                      ...formData,
                      paymentMethod: event.target.value,
                    })
                  }
                >
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div className="payment-form-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setShowModal(false)}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="primary-button"
                  disabled={saving}
                >
                  {saving ? "Saving..." : "Save Payment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default RentPayments;
