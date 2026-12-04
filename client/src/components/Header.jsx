
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";

import {
  Bell,
  Search,
  User,
  LogOut,
  X,
  CheckCircle,
  Wrench,
  IndianRupee,
} from "lucide-react";

import { auth, db } from "../firebase/config";

const API_BASE = "http://localhost:5000/api";

const formatDate = (date) => {
  if (!date) return "Recently";

  let parsedDate;

  if (date._seconds) {
    parsedDate = new Date(date._seconds * 1000);
  } else if (date.seconds) {
    parsedDate = new Date(date.seconds * 1000);
  } else {
    parsedDate = new Date(date);
  }

  if (Number.isNaN(parsedDate.getTime())) {
    return "Recently";
  }

  return parsedDate.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

function Header({ userName, role }) {
  const navigate = useNavigate();

  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  const [accountName, setAccountName] = useState("");
  const [accountRole, setAccountRole] = useState("");
  const [notifications, setNotifications] = useState([]);
  const [seenIds, setSeenIds] = useState([]);

  const displayName = userName || accountName || "User";
  const displayRole = role || accountRole || "User";

  const unreadCount = notifications.filter(
    (item) => !seenIds.includes(item.id)
  ).length;

  useEffect(() => {
    let intervalId;
    let active = true;

    const getCurrentMonth = () => {
      const now = new Date();
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, "0");
      return `${year}-${month}`;
    };

    const getDateValue = (value) => {
      if (!value) return 0;

      if (value._seconds) return value._seconds * 1000;
      if (value.seconds) return value.seconds * 1000;

      const parsed = new Date(value).getTime();
      return Number.isNaN(parsed) ? 0 : parsed;
    };

    const formatDate = (value) => {
      const timestamp = getDateValue(value);

      if (!timestamp) return "Recently";

      return new Date(timestamp).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
      });
    };

    const loadNotifications = async (currentUser, currentRole) => {
      try {
        const token = await currentUser.getIdToken();

        const headers = {
          Authorization: `Bearer ${token}`,
        };

        const maintenanceResponse = await fetch(
          `${API_BASE}/maintenance`,
          { headers }
        );

        if (!maintenanceResponse.ok) {
          throw new Error("Could not load maintenance notifications");
        }

        const maintenanceData = await maintenanceResponse.json();

        let nextNotifications = [];

        // Maintenance notifications
        (maintenanceData.requests || []).forEach((request) => {
          nextNotifications.push({
            id: `maintenance:${request.id}:${request.status}`,
            type: "maintenance",
            title:
              currentRole === "landlord"
                ? "Maintenance Request"
                : "Maintenance Update",
            message:
              currentRole === "landlord"
                ? `${request.tenantName || "Tenant"} submitted a ${request.category} request.`
                : `Your ${request.category} request is ${request.status}.`,
            status: request.status,
            date: request.updatedAt || request.createdAt,
            timestamp: getDateValue(
              request.updatedAt || request.createdAt
            ),
          });
        });

        // Rent payment notifications
        const month = getCurrentMonth();

        const rentEndpoint =
          currentRole === "landlord"
            ? `${API_BASE}/rent-payments?month=${month}`
            : `${API_BASE}/my-rent-payments`;

        const rentResponse = await fetch(rentEndpoint, { headers });

        if (!rentResponse.ok) {
          throw new Error("Could not load rent notifications");
        }

        const rentData = await rentResponse.json();

        if (currentRole === "landlord") {
          (rentData.records || []).forEach((record) => {
            nextNotifications.push({
              id: `rent:${record.tenantId}:${record.month}:${record.status}`,
              type: "rent",
              title:
                record.status === "Paid"
                  ? "Rent Payment Received"
                  : record.status === "Overdue"
                  ? "Rent Payment Overdue"
                  : "Rent Payment Pending",
              message: `${record.tenantName} · ${record.propertyName} · ₹${Number(record.amount || 0).toLocaleString("en-IN")}`,
              status: record.status,
              date: record.paymentDate || record.dueDate,
              timestamp: getDateValue(
                record.paymentDate || record.dueDate
              ),
            });
          });
        } else {
          const currentRecord = (rentData.records || []).find(
            (record) => record.month === rentData.currentMonth
          );

          if (currentRecord) {
            nextNotifications.push({
              id: `rent:${currentRecord.month}:${currentRecord.status}`,
              type: "rent",
              title:
                currentRecord.status === "Paid"
                  ? "Rent Payment Received"
                  : currentRecord.status === "Overdue"
                  ? "Rent Payment Overdue"
                  : "Rent Payment Reminder",
              message: `Your monthly rent is ₹${Number(currentRecord.amount || 0).toLocaleString("en-IN")}. Status: ${currentRecord.status}.`,
              status: currentRecord.status,
              date:
                currentRecord.paymentDate ||
                currentRecord.dueDate,
              timestamp: getDateValue(
                currentRecord.paymentDate ||
                currentRecord.dueDate
              ),
            });
          }
        }

        nextNotifications.sort(
          (a, b) => b.timestamp - a.timestamp
        );

        nextNotifications = nextNotifications.slice(0, 15);

        if (!active) return;

        setNotifications(nextNotifications);

        // First visit: treat existing records as already seen.
        const storageKey = `renttrack_seen_notifications_${currentUser.uid}`;
        const initializedKey = `renttrack_notifications_initialized_${currentUser.uid}`;

        const initialized = localStorage.getItem(initializedKey);
        const savedSeen = JSON.parse(
          localStorage.getItem(storageKey) || "[]"
        );

        if (!initialized) {
          const initialIds = nextNotifications.map((item) => item.id);

          localStorage.setItem(
            storageKey,
            JSON.stringify(initialIds)
          );

          localStorage.setItem(initializedKey, "true");

          setSeenIds(initialIds);
        } else {
          setSeenIds(savedSeen);
        }
      } catch (error) {
        console.error("Notification loading error:", error);
      }
    };

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (intervalId) {
        clearInterval(intervalId);
      }

      if (!currentUser) {
        setNotifications([]);
        setSeenIds([]);
        setAccountName("");
        setAccountRole("");
        return;
      }

      try {
        const userDoc = await getDoc(
          doc(db, "users", currentUser.uid)
        );

        if (!userDoc.exists()) return;

        const profile = userDoc.data();

        if (!active) return;

        setAccountName(profile.name || "");
        setAccountRole(profile.role || "");

        await loadNotifications(currentUser, profile.role);

        if (active) {
          intervalId = setInterval(() => {
            loadNotifications(currentUser, profile.role);
          }, 60000);
        }
      } catch (error) {
        console.error("Header setup error:", error);
      }
    });

    return () => {
      active = false;
      unsubscribe();

      if (intervalId) {
        clearInterval(intervalId);
      }
    };
  }, []);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      navigate("/login");
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  const toggleNotifications = () => {
    const willOpen = !showNotifications;

    setShowNotifications(willOpen);
    setShowProfile(false);

    // Opening notifications marks the currently displayed items as read.
    if (willOpen && auth.currentUser) {
      const ids = notifications.map((item) => item.id);

      const storageKey = `renttrack_seen_notifications_${auth.currentUser.uid}`;

      const updatedSeen = [
        ...new Set([...seenIds, ...ids]),
      ];

      localStorage.setItem(
        storageKey,
        JSON.stringify(updatedSeen)
      );

      setSeenIds(updatedSeen);
    }
  };

  const toggleProfile = () => {
    setShowProfile(!showProfile);
    setShowNotifications(false);
  };

  return (
    <header className="dashboard-header">
      <div className="header-search">
        <Search size={18} />
        <input type="text" placeholder="Search anything..." />
      </div>

      <div className="header-right">

        {/* Notifications */}
        <div className="header-dropdown-container">
          <button
            className="notification-button"
            type="button"
            onClick={toggleNotifications}
            aria-label={`Notifications, ${unreadCount} unread`}
            aria-expanded={showNotifications}
          >
            <Bell size={20} />

            {unreadCount > 0 && (
              <span className="notification-dot"></span>
            )}
          </button>

          {showNotifications && (
            <div className="header-dropdown notification-dropdown">
              <div className="dropdown-heading">
                <h3>Notifications</h3>

                <button
                  type="button"
                  onClick={() => setShowNotifications(false)}
                  aria-label="Close notifications"
                >
                  <X size={17} />
                </button>
              </div>

              <div className="notification-list">
                {notifications.length === 0 ? (
                  <div className="notification-empty">
                    <Bell size={25} />
                    <p>No notifications yet.</p>
                  </div>
                ) : (
                  notifications.map((item) => (
                    <div
                      className="notification-item"
                      key={item.id}
                    >
                      <div className="notification-icon">
                        {item.type === "maintenance" ? (
                          <Wrench size={18} />
                        ) : item.status === "Paid" ? (
                          <CheckCircle size={18} />
                        ) : (
                          <IndianRupee size={18} />
                        )}
                      </div>

                      <div className="notification-content">
                        <strong>{item.title}</strong>
                        <p>{item.message}</p>
                        <span className="notification-date">
                          {formatDate(item.date)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="notification-footer">
                {unreadCount > 0
                  ? "Notifications marked as read when opened"
                  : "You're all caught up!"}
              </div>
            </div>
          )}
        </div>

        {/* User Profile */}
        <div className="header-dropdown-container">
          <button
            className="header-profile"
            type="button"
            onClick={toggleProfile}
            aria-expanded={showProfile}
          >
            <div className="profile-avatar">
              {displayName.charAt(0).toUpperCase()}
            </div>

            <div className="profile-info">
              <strong>{displayName}</strong>
              <span>{displayRole}</span>
            </div>
          </button>

          {showProfile && (
            <div className="header-dropdown profile-dropdown">
              <div className="profile-dropdown-info">
                <div className="profile-avatar">
                  {displayName.charAt(0).toUpperCase()}
                </div>

                <div>
                  <strong>{displayName}</strong>
                  <span>{displayRole}</span>
                </div>
              </div>

              <div className="dropdown-divider"></div>

              <button
                type="button"
                className="profile-menu-item"
                onClick={() => {
                  setShowProfile(false);
                  navigate("/settings");
                }}
              >
                <User size={17} />
                Account Settings
              </button>

              <button
                type="button"
                className="profile-menu-item logout-item"
                onClick={handleLogout}
              >
                <LogOut size={17} />
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export default Header;
