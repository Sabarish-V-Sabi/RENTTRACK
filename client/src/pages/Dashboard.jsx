
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { onAuthStateChanged, signOut } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
} from "firebase/firestore";

import { auth, db } from "../firebase/config";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";
import StatCard from "../components/StatCard";

import {
  Building2,
  Users,
  IndianRupee,
  Clock,
  Wallet,
} from "lucide-react";

const API_URL = "http://localhost:5000";

function Dashboard() {
  const navigate = useNavigate();

  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [stats, setStats] = useState({
    properties: 0,
    tenants: 0,
    monthlyRent: 0,
    pendingPayments: 0,
    paidRent: 0,
    maintenanceRequests: 0,
    myProperty: "Not assigned",
  });

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        navigate("/login");
        return;
      }

      try {
        const userDoc = await getDoc(doc(db, "users", user.uid));

        if (!userDoc.exists()) {
          await signOut(auth);
          navigate("/login");
          return;
        }

        const profile = userDoc.data();
        setUserData(profile);

        const token = await user.getIdToken();

        if (profile.role === "landlord") {
          await loadLandlordDashboard(user.uid, token);
        } else {
          await loadTenantDashboard(user.uid, token);
        }
      } catch (error) {
        console.error("Dashboard loading error:", error);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [navigate]);

  const loadLandlordDashboard = async (uid, token) => {
    try {
      const currentMonth = new Date().toISOString().slice(0, 7);

      const [propertySnapshot, tenantSnapshot, rentResponse, maintenanceResponse] =
        await Promise.all([
          getDocs(
            query(
              collection(db, "properties"),
              where("landlordId", "==", uid)
            )
          ),

          getDocs(
            query(
              collection(db, "users"),
              where("role", "==", "tenant"),
              where("landlordId", "==", uid)
            )
          ),

          fetch(
            `${API_URL}/api/rent-payments?month=${currentMonth}`,
            {
              headers: {
                Authorization: `Bearer ${token}`,
              },
            }
          ),

          fetch(`${API_URL}/api/maintenance`, {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }),
        ]);

      let rentData = {};
      let maintenanceData = {};

      if (rentResponse.ok) {
        rentData = await rentResponse.json();
      } else {
        console.error("Rent dashboard API error:", await rentResponse.text());
      }

      if (maintenanceResponse.ok) {
        maintenanceData = await maintenanceResponse.json();
      } else {
        console.error(
          "Maintenance dashboard API error:",
          await maintenanceResponse.text()
        );
      }

      const records = rentData.records || [];

      const maintenanceRecords = Array.isArray(maintenanceData)
        ? maintenanceData
        : maintenanceData.requests || maintenanceData.records || [];

      const paidRent = records
        .filter((record) => record.status === "Paid")
        .reduce(
          (total, record) =>
            total + Number(record.rentAmount || record.amount || 0),
          0
        );

      setStats({
        properties: propertySnapshot.size,
        tenants: tenantSnapshot.size,
        monthlyRent: Number(rentData.totalRent || 0),
        pendingPayments:
          Number(rentData.pendingCount || 0) +
          Number(rentData.overdueCount || 0),
        paidRent,
        maintenanceRequests: maintenanceRecords.filter(
          (request) => request.status !== "Completed"
        ).length,
        myProperty: "Not assigned",
      });
    } catch (error) {
      console.error("Landlord dashboard error:", error);
    }
  };

  const loadTenantDashboard = async (uid, token) => {
    try {
      const [leaseResponse, maintenanceResponse] = await Promise.all([
        fetch(`${API_URL}/api/leases`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }),

        fetch(`${API_URL}/api/maintenance`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }),
      ]);

      let leases = [];
      let maintenanceRecords = [];

      if (leaseResponse.ok) {
        const data = await leaseResponse.json();
        leases = Array.isArray(data) ? data : data.leases || [];
      }

      if (maintenanceResponse.ok) {
        const data = await maintenanceResponse.json();
        maintenanceRecords = Array.isArray(data)
          ? data
          : data.requests || data.records || [];
      }

      const activeLease =
        leases.find((lease) => lease.status === "Active") || leases[0];

      setStats((previous) => ({
        ...previous,
        monthlyRent: Number(activeLease?.monthlyRent || 0),
        myProperty: activeLease?.propertyName || "Not assigned",
        maintenanceRequests: maintenanceRecords.filter(
          (request) => request.status !== "Completed"
        ).length,
      }));
    } catch (error) {
      console.error("Tenant dashboard error:", error);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/login");
  };

  if (loading) {
    return <h2 style={{ padding: "40px" }}>Loading dashboard...</h2>;
  }

  if (!userData) {
    return <h2 style={{ padding: "40px" }}>Unable to load profile.</h2>;
  }

  const isLandlord = userData.role === "landlord";

  const formatCurrency = (amount) =>
    `₹${Number(amount || 0).toLocaleString("en-IN")}`;

  return (
    <div className="dashboard-layout">
      <Sidebar role={userData.role} onLogout={handleLogout} />

      <main className="dashboard-main">
        <Header userName={userData.name} role={userData.role} />

        <div className="dashboard-content">
          <div className="dashboard-welcome">
            <div>
              <p className="welcome-label">OVERVIEW</p>
              <h1>Good day, {userData.name.split(" ")[0]}!</h1>
              <p>Here's what's happening with your rental account.</p>
            </div>

            <div className="date-label">
              {new Date().toLocaleDateString("en-IN", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </div>
          </div>

          <div className="stats-grid">
            {isLandlord ? (
              <>
                <StatCard
                  title="Total Properties"
                  value={stats.properties}
                  change="Properties managed"
                  icon={Building2}
                  color="green"
                />

                <StatCard
                  title="Total Tenants"
                  value={stats.tenants}
                  change="Linked tenants"
                  icon={Users}
                  color="blue"
                />

                <StatCard
                  title="Monthly Rent"
                  value={formatCurrency(stats.monthlyRent)}
                  change="Expected collection"
                  icon={IndianRupee}
                  color="purple"
                />

                <StatCard
                  title="Pending Payments"
                  value={stats.pendingPayments}
                  change="Pending and overdue"
                  icon={Clock}
                  color="orange"
                />
              </>
            ) : (
              <>
                <StatCard
                  title="Monthly Rent"
                  value={formatCurrency(stats.monthlyRent)}
                  change="Your monthly rent"
                  icon={IndianRupee}
                  color="green"
                />

                <StatCard
                  title="Pending Amount"
                  value="—"
                  change="Payment balance"
                  icon={Clock}
                  color="orange"
                />

                <StatCard
                  title="Total Paid"
                  value="—"
                  change="Payment history"
                  icon={Wallet}
                  color="purple"
                />

                <StatCard
                  title="My Property"
                  value={stats.myProperty}
                  change="Assigned property"
                  icon={Building2}
                  color="blue"
                />
              </>
            )}
          </div>

          <div className="dashboard-panel">
            <h2>
              {isLandlord ? "Property Overview" : "My Rental Overview"}
            </h2>

            {isLandlord ? (
              <div>
                <p>
                  You currently manage <strong>{stats.properties}</strong>{" "}
                  properties and <strong>{stats.tenants}</strong> tenants.
                </p>

                <p>
                  Rent collected this month:{" "}
                  <strong>{formatCurrency(stats.paidRent)}</strong>
                </p>

                <p>
                  Open maintenance requests:{" "}
                  <strong>{stats.maintenanceRequests}</strong>
                </p>
              </div>
            ) : (
              <div>
                <p>
                  Your assigned property: <strong>{stats.myProperty}</strong>
                </p>

                <p>
                  Your monthly rent:{" "}
                  <strong>{formatCurrency(stats.monthlyRent)}</strong>
                </p>

                <p>
                  Open maintenance requests:{" "}
                  <strong>{stats.maintenanceRequests}</strong>
                </p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default Dashboard;
