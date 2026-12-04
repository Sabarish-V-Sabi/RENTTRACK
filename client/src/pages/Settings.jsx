
import { useEffect, useState } from "react";
import { onAuthStateChanged, EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase/config";

import Sidebar from "../components/Sidebar";
import Header from "../components/Header";
import { User, Bell, Lock, Save, CheckCircle } from "lucide-react";

function Settings() {
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [notifications, setNotifications] = useState({
    rentReminders: true,
    maintenanceUpdates: true,
  });

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");

  const [preferenceMessage, setPreferenceMessage] = useState("");

  useEffect(() => {
    const savedPreferences = localStorage.getItem("renttrack_notification_preferences");

    if (savedPreferences) {
      try {
        setNotifications(JSON.parse(savedPreferences));
      } catch (error) {
        console.error("Could not load notification preferences:", error);
      }
    }

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setUserData(null);
        setLoading(false);
        return;
      }

      try {
        const userDoc = await getDoc(doc(db, "users", user.uid));

        if (userDoc.exists()) {
          setUserData(userDoc.data());
        }
      } catch (error) {
        console.error("Settings error:", error);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const handleNotificationChange = (name) => {
    setNotifications((previous) => ({
      ...previous,
      [name]: !previous[name],
    }));

    setPreferenceMessage("");
  };

  const savePreferences = () => {
    localStorage.setItem(
      "renttrack_notification_preferences",
      JSON.stringify(notifications)
    );

    setPreferenceMessage("Notification preferences saved successfully.");
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();

    setPasswordMessage("");
    setPasswordError("");

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError("Please fill in all password fields.");
      return;
    }

    if (newPassword.length < 6) {
      setPasswordError("Your new password must contain at least 6 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("New password and confirmation do not match.");
      return;
    }

    if (currentPassword === newPassword) {
      setPasswordError("Your new password must be different from your current password.");
      return;
    }

    const user = auth.currentUser;

    if (!user || !user.email) {
      setPasswordError("Please log in again before changing your password.");
      return;
    }

    setPasswordLoading(true);

    try {
      const credential = EmailAuthProvider.credential(
        user.email,
        currentPassword
      );

      await reauthenticateWithCredential(user, credential);
      await updatePassword(user, newPassword);

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");

      setPasswordMessage("Your password has been changed successfully.");
    } catch (error) {
      console.error("Password update error:", error);

      if (
        error.code === "auth/invalid-credential" ||
        error.code === "auth/wrong-password"
      ) {
        setPasswordError("Your current password is incorrect.");
      } else if (error.code === "auth/weak-password") {
        setPasswordError("Please choose a stronger password.");
      } else if (error.code === "auth/too-many-requests") {
        setPasswordError("Too many attempts. Please try again later.");
      } else if (error.code === "auth/network-request-failed") {
        setPasswordError("Network error. Please check your connection.");
      } else {
        setPasswordError(error.message || "Unable to change password.");
      }
    } finally {
      setPasswordLoading(false);
    }
  };

  if (loading) {
    return <div className="page-loading">Loading settings...</div>;
  }

  return (
    <div className="app-layout">
      <Sidebar />

      <main className="main-content">
        <Header
          userName={userData?.name || "User"}
          role={userData?.role || "User"}
        />

        <div className="page-container">
          <div className="page-heading">
            <div>
              <h1>Settings</h1>
              <p>Manage your account, preferences and security.</p>
            </div>
          </div>

          {/* Profile Information */}
          <div className="settings-section">
            <div className="settings-title">
              <div className="settings-heading-icon">
                <User size={20} />
              </div>
              <div>
                <h2>Profile Information</h2>
                <p>View your RENTTRACK account details.</p>
              </div>
            </div>

            <div className="settings-info">
              <div>
                <span>Full Name</span>
                <strong>{userData?.name || "Not available"}</strong>
              </div>

              <div>
                <span>Email Address</span>
                <strong>{userData?.email || "Not available"}</strong>
              </div>

              <div>
                <span>Account Role</span>
                <strong>
                  {userData?.role === "landlord" ? "Landlord" : "Tenant"}
                </strong>
              </div>
            </div>
          </div>

          {/* Notification Preferences */}
          <div className="settings-section">
            <div className="settings-title">
              <div className="settings-heading-icon">
                <Bell size={20} />
              </div>
              <div>
                <h2>Notification Preferences</h2>
                <p>Choose which updates you want to receive.</p>
              </div>
            </div>

            <div className="settings-options">
              <div className="settings-option">
                <div>
                  <strong>Rent Payment Reminders</strong>
                  <p>Receive reminders about upcoming rent payments.</p>
                </div>

                <label className="settings-switch">
                  <input
                    type="checkbox"
                    checked={notifications.rentReminders}
                    onChange={() => handleNotificationChange("rentReminders")}
                  />
                  <span className="settings-slider"></span>
                </label>
              </div>

              <div className="settings-option">
                <div>
                  <strong>Maintenance Updates</strong>
                  <p>Receive updates when maintenance requests change status.</p>
                </div>

                <label className="settings-switch">
                  <input
                    type="checkbox"
                    checked={notifications.maintenanceUpdates}
                    onChange={() => handleNotificationChange("maintenanceUpdates")}
                  />
                  <span className="settings-slider"></span>
                </label>
              </div>
            </div>

            <div className="settings-actions">
              <button
                type="button"
                className="settings-save-button"
                onClick={savePreferences}
              >
                <Save size={16} />
                Save Preferences
              </button>

              {preferenceMessage && (
                <span className="settings-success">
                  <CheckCircle size={16} />
                  {preferenceMessage}
                </span>
              )}
            </div>
          </div>

          {/* Password Management */}
          <div className="settings-section">
            <div className="settings-title">
              <div className="settings-heading-icon">
                <Lock size={20} />
              </div>
              <div>
                <h2>Change Password</h2>
                <p>Update your account password securely.</p>
              </div>
            </div>

            <form className="settings-password-form" onSubmit={handlePasswordChange}>
              <div className="settings-password-field">
                <label>Current Password</label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter current password"
                  autoComplete="current-password"
                />
              </div>

              <div className="settings-password-field">
                <label>New Password</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  autoComplete="new-password"
                />
              </div>

              <div className="settings-password-field">
                <label>Confirm New Password</label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  autoComplete="new-password"
                />
              </div>

              {passwordError && (
                <div className="settings-error">{passwordError}</div>
              )}

              {passwordMessage && (
                <div className="settings-success">
                  <CheckCircle size={16} />
                  {passwordMessage}
                </div>
              )}

              <button
                type="submit"
                className="settings-save-button"
                disabled={passwordLoading}
              >
                <Lock size={16} />
                {passwordLoading ? "Updating..." : "Update Password"}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}

export default Settings;
