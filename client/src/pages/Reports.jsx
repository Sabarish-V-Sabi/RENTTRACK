
import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import {
  IndianRupee,
  Users,
  CheckCircle,
  Clock,
  AlertCircle,
  FileBarChart,
  RefreshCw,
} from "lucide-react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
} from "recharts";

import { auth, db } from "../firebase/config";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";

const API_URL = "http://localhost:5000/api/rent-payments";

function Reports() {
  const [role, setRole] = useState("");
  const [loading, setLoading] = useState(true);
  const [reportLoading, setReportLoading] = useState(false);
  const [user, setUser] = useState(null);
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");

  const [month, setMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });

  const formatCurrency = (amount) =>
    `₹${Number(amount || 0).toLocaleString("en-IN")}`;

  const loadReport = async (currentUser, selectedMonth) => {
    setReportLoading(true);
    setError("");

    try {
      const token = await currentUser.getIdToken();

      const response = await fetch(
        `${API_URL}?month=${selectedMonth}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not load reports");
      }

      setReport(data);
    } catch (err) {
      console.error("Reports loading error:", err);
      setError(err.message);
      setReport(null);
    } finally {
      setReportLoading(false);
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
        const userDoc = await getDoc(
          doc(db, "users", currentUser.uid)
        );

        if (!userDoc.exists()) {
          setError("User profile not found");
          setLoading(false);
          return;
        }

        const userRole = userDoc.data().role;
        setRole(userRole);

        if (userRole !== "landlord") {
          setError("Reports are available only to landlords.");
          setLoading(false);
          return;
        }

        await loadReport(currentUser, month);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const handleMonthChange = async (e) => {
    const selectedMonth = e.target.value;
    setMonth(selectedMonth);

    if (user && selectedMonth) {
      await loadReport(user, selectedMonth);
    }
  };

  const refreshReport = () => {
    if (user) {
      loadReport(user, month);
    }
  };

  const records = report?.records || [];

  const collectedRent = records
    .filter((record) => record.status === "Paid")
    .reduce(
      (total, record) => total + Number(record.rentAmount || 0),
      0
    );

  const pendingRent = records
    .filter((record) => record.status === "Pending")
    .reduce(
      (total, record) => total + Number(record.rentAmount || 0),
      0
    );

  const overdueRent = records
    .filter((record) => record.status === "Overdue")
    .reduce(
      (total, record) => total + Number(record.rentAmount || 0),
      0
    );

  const collectionRate =
    report?.totalRent > 0
      ? Math.round((collectedRent / report.totalRent) * 100)
      : 0;

  const chartData = [
    { name: "Paid", value: report?.paidCount || 0, color: "#26966b" },
    { name: "Pending", value: report?.pendingCount || 0, color: "#e5a93d" },
    { name: "Overdue", value: report?.overdueCount || 0, color: "#dc6262" },
  ].filter((item) => item.value > 0);

  if (loading) {
    return <div className="page-loading">Loading reports...</div>;
  }

  return (
    <div className="app-layout">
      <Sidebar role={role} />

      <main className="main-content">
        <Header />

        <div className="reports-page">
          <div className="reports-heading">
            <div>
              <h1>Reports & Analytics</h1>
              <p>Track your rental income and payment performance.</p>
            </div>

            <button
              className="reports-refresh-btn"
              onClick={refreshReport}
              disabled={reportLoading}
            >
              <RefreshCw size={17} />
              Refresh
            </button>
          </div>

          <div className="reports-filter">
            <div>
              <label htmlFor="report-month">Select Report Month</label>
              <input
                id="report-month"
                type="month"
                value={month}
                onChange={handleMonthChange}
              />
            </div>
          </div>

          {error && (
            <div className="reports-error">
              <AlertCircle size={18} />
              {error}
            </div>
          )}

          {reportLoading ? (
            <div className="reports-loading">
              <RefreshCw size={22} />
              Loading report data...
            </div>
          ) : report ? (
            <>
              <div className="reports-stats">
                <div className="report-stat-card">
                  <div className="report-stat-icon total">
                    <IndianRupee size={22} />
                  </div>
                  <div>
                    <p>Total Expected Rent</p>
                    <h3>{formatCurrency(report.totalRent)}</h3>
                    <span>{report.totalTenants} assigned tenants</span>
                  </div>
                </div>

                <div className="report-stat-card">
                  <div className="report-stat-icon collected">
                    <CheckCircle size={22} />
                  </div>
                  <div>
                    <p>Rent Collected</p>
                    <h3>{formatCurrency(collectedRent)}</h3>
                    <span>{report.paidCount} payments received</span>
                  </div>
                </div>

                <div className="report-stat-card">
                  <div className="report-stat-icon pending">
                    <Clock size={22} />
                  </div>
                  <div>
                    <p>Pending Rent</p>
                    <h3>{formatCurrency(pendingRent)}</h3>
                    <span>{report.pendingCount} pending payments</span>
                  </div>
                </div>

                <div className="report-stat-card">
                  <div className="report-stat-icon overdue">
                    <AlertCircle size={22} />
                  </div>
                  <div>
                    <p>Overdue Rent</p>
                    <h3>{formatCurrency(overdueRent)}</h3>
                    <span>{report.overdueCount} overdue payments</span>
                  </div>
                </div>
              </div>

              <div className="reports-overview">
                <div className="reports-chart-card">
                  <div className="reports-card-heading">
                    <div>
                      <h2>Payment Overview</h2>
                      <p>Tenant payment status for the selected month.</p>
                    </div>
                  </div>

                  {chartData.length > 0 ? (
                    <div className="reports-chart">
                      <ResponsiveContainer width="100%" height={280}>
                        <PieChart>
                          <Pie
                            data={chartData}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="45%"
                            innerRadius={65}
                            outerRadius={95}
                            paddingAngle={4}
                          >
                            {chartData.map((entry) => (
                              <Cell
                                key={entry.name}
                                fill={entry.color}
                              />
                            ))}
                          </Pie>
                          <Tooltip />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="reports-empty-chart">
                      No payment records available for this month.
                    </div>
                  )}
                </div>

                <div className="reports-collection-card">
                  <div className="reports-card-heading">
                    <div>
                      <h2>Collection Performance</h2>
                      <p>Rent collection progress.</p>
                    </div>
                  </div>

                  <div className="collection-percentage">
                    {collectionRate}%
                  </div>

                  <div className="collection-progress">
                    <div
                      style={{ width: `${collectionRate}%` }}
                    />
                  </div>

                  <div className="collection-details">
                    <div>
                      <span>Collected</span>
                      <strong>{formatCurrency(collectedRent)}</strong>
                    </div>

                    <div>
                      <span>Remaining</span>
                      <strong>
                        {formatCurrency(
                          Math.max(
                            0,
                            Number(report.totalRent || 0) - collectedRent
                          )
                        )}
                      </strong>
                    </div>
                  </div>

                  <div className="collection-total">
                    <Users size={19} />
                    <span>
                      {report.paidCount} out of {report.totalTenants} tenants
                      have paid.
                    </span>
                  </div>
                </div>
              </div>

              <div className="reports-table-card">
                <div className="reports-card-heading">
                  <div>
                    <h2>Tenant Payment Report</h2>
                    <p>Detailed payment information for each tenant.</p>
                  </div>
                  <FileBarChart size={22} />
                </div>

                {records.length === 0 ? (
                  <div className="reports-empty">
                    No tenant payment records found for this month.
                  </div>
                ) : (
                  <div className="reports-table-wrapper">
                    <table className="reports-table">
                      <thead>
                        <tr>
                          <th>Tenant</th>
                          <th>Property</th>
                          <th>Rent Amount</th>
                          <th>Payment Date</th>
                          <th>Method</th>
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
                            <td>{formatCurrency(record.rentAmount)}</td>
                            <td>
                              {record.paymentDate || "—"}
                            </td>
                            <td>
                              {record.paymentMethod || "—"}
                            </td>
                            <td>
                              <span
                                className={`report-status ${record.status.toLowerCase()}`}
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
            </>
          ) : null}
        </div>
      </main>
    </div>
  );
}

export default Reports;
