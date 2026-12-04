
import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  getDocs,
  query,
  where,
  doc,
  getDoc,
} from "firebase/firestore";
import { auth, db } from "../firebase/config";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";
import { UserPlus, Users, Mail, Building2 } from "lucide-react";

function Tenants() {
  const [userData, setUserData] = useState(null);
  const [tenants, setTenants] = useState([]);
  const [properties, setProperties] = useState([]);
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [assigningTenant, setAssigningTenant] = useState("");
  const [selectedProperties, setSelectedProperties] = useState({});
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Load tenants linked to this landlord
  const loadTenants = async (landlordId) => {
    const tenantQuery = query(
      collection(db, "users"),
      where("role", "==", "tenant"),
      where("landlordId", "==", landlordId)
    );

    const snapshot = await getDocs(tenantQuery);

    setTenants(
      snapshot.docs.map((tenantDoc) => ({
        id: tenantDoc.id,
        ...tenantDoc.data(),
      }))
    );
  };

  // Load landlord properties
  const loadProperties = async (landlordId) => {
    const propertyQuery = query(
      collection(db, "properties"),
      where("landlordId", "==", landlordId)
    );

    const snapshot = await getDocs(propertyQuery);

    setProperties(
      snapshot.docs.map((propertyDoc) => ({
        id: propertyDoc.id,
        ...propertyDoc.data(),
      }))
    );
  };

  // Check authentication and load data
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        window.location.href = "/login";
        return;
      }

      try {
        setLoading(true);
        setError("");

        const userDoc = await getDoc(doc(db, "users", user.uid));
        const profile = userDoc.exists() ? userDoc.data() : null;

        if (!profile || profile.role !== "landlord") {
          window.location.href = "/dashboard";
          return;
        }

        setUserData({
          name: profile.name || user.email,
          uid: user.uid,
        });

        await Promise.all([
          loadTenants(user.uid),
          loadProperties(user.uid),
        ]);
      } catch (err) {
        console.error("Error loading tenant data:", err);
        setError("Could not load tenants or properties. Please refresh the page.");
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  // Link an existing tenant
  const handleLinkTenant = async (e) => {
    e.preventDefault();

    if (!email.trim()) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const currentUser = auth.currentUser;

      if (!currentUser) {
        throw new Error("Please log in again.");
      }

      const token = await currentUser.getIdToken();

      const response = await fetch(
        "http://localhost:5000/api/tenants/link",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not link tenant.");
      }

      setSuccess(data.message);
      setEmail("");

      await loadTenants(currentUser.uid);
    } catch (err) {
      console.error("Tenant linking error:", err);
      setError(err.message || "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  // Assign property to tenant
  const handleAssignProperty = async (tenantId) => {
    const propertyId = selectedProperties[tenantId];

    if (!propertyId) {
      setError("Please select a property first.");
      return;
    }

    setAssigningTenant(tenantId);
    setError("");
    setSuccess("");

    try {
      const currentUser = auth.currentUser;

      if (!currentUser) {
        throw new Error("Please log in again.");
      }

      const token = await currentUser.getIdToken();

      const response = await fetch(
        "http://localhost:5000/api/tenants/assign-property",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            tenantId,
            propertyId,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not assign property.");
      }

      setSuccess(data.message);

      await loadTenants(currentUser.uid);
    } catch (err) {
      console.error("Property assignment error:", err);
      setError(err.message || "Something went wrong.");
    } finally {
      setAssigningTenant("");
    }
  };

  if (loading) {
    return <p>Loading tenants...</p>;
  }

  return (
    <div className="dashboard-layout">
      <Sidebar role="landlord" />

      <main className="dashboard-main">
        <Header userName={userData?.name} />

        <div className="dashboard-content">
          <div className="page-container">
            <div className="page-heading">
              <div>
                <h1>Tenants</h1>
                <p>Manage and connect your rental tenants</p>
              </div>
            </div>

            {error && (
              <p style={{
                color: "#c0392b",
                background: "#fff1ef",
                padding: "12px",
                borderRadius: "8px",
                marginBottom: "15px",
              }}>
                {error}
              </p>
            )}

            {success && (
              <p style={{
                color: "#21845b",
                background: "#edf8f0",
                padding: "12px",
                borderRadius: "8px",
                marginBottom: "15px",
              }}>
                {success}
              </p>
            )}

            {/* Link Tenant */}
            <div className="dashboard-panel" style={{ marginBottom: "25px" }}>
              <h2>
                <UserPlus size={20} style={{ marginRight: "8px", verticalAlign: "middle" }} />
                Link Existing Tenant
              </h2>

              <p>
                Enter the registered email address of the tenant you want
                to connect to your account.
              </p>

              <form
                onSubmit={handleLinkTenant}
                style={{
                  display: "flex",
                  gap: "12px",
                  marginTop: "18px",
                  flexWrap: "wrap",
                }}
              >
                <input
                  type="email"
                  placeholder="Enter tenant email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  style={{
                    flex: 1,
                    minWidth: "220px",
                    padding: "12px",
                    border: "1px solid #dce5df",
                    borderRadius: "8px",
                  }}
                />

                <button
                  type="submit"
                  className="primary-button"
                  disabled={saving}
                >
                  {saving ? "Linking..." : "Link Tenant"}
                </button>
              </form>
            </div>

            {/* Registered Tenants */}
            <div className="dashboard-panel">
              <h2>
                <Users size={20} style={{ marginRight: "8px", verticalAlign: "middle" }} />
                Registered Tenants ({tenants.length})
              </h2>

              {tenants.length === 0 ? (
                <p style={{ marginTop: "15px" }}>
                  No tenants linked yet. Enter a registered tenant's email above to link them.
                </p>
              ) : (
                <div style={{ marginTop: "20px" }}>
                  {tenants.map((tenant) => {
                    const assignedProperty = properties.find(
                      (property) => property.id === tenant.propertyId
                    );

                    return (
                      <div
                        key={tenant.id}
                        style={{
                          padding: "18px",
                          border: "1px solid #e5ebe6",
                          borderRadius: "10px",
                          marginBottom: "15px",
                          background: "#ffffff",
                        }}
                      >
                        <h3 style={{ marginBottom: "8px" }}>
                          {tenant.name}
                        </h3>

                        <p style={{ marginBottom: "15px" }}>
                          <Mail
                            size={15}
                            style={{
                              display: "inline",
                              marginRight: "6px",
                              verticalAlign: "middle",
                            }}
                          />
                          {tenant.email}
                        </p>

                        <div style={{
                          padding: "14px",
                          background: "#f7faf8",
                          borderRadius: "8px",
                        }}>
                          <p style={{
                            fontWeight: "600",
                            marginBottom: "10px",
                          }}>
                            <Building2
                              size={16}
                              style={{
                                display: "inline",
                                marginRight: "6px",
                                verticalAlign: "middle",
                              }}
                            />
                            Property Assignment
                          </p>

                          {assignedProperty ? (
                            <p style={{
                              color: "#21845b",
                              marginBottom: "12px",
                            }}>
                              Assigned: {assignedProperty.propertyName}
                            </p>
                          ) : (
                            <p style={{
                              color: "#777",
                              marginBottom: "12px",
                            }}>
                              No property assigned yet.
                            </p>
                          )}

                          {properties.length === 0 ? (
                            <p style={{ color: "#c0392b" }}>
                              Add a property before assigning one to this tenant.
                            </p>
                          ) : tenant.propertyId ? (
                            <p style={{ color: "#777" }}>
                              This tenant already has a property assigned.
                            </p>
                          ) : (
                            <div style={{
                              display: "flex",
                              gap: "10px",
                              flexWrap: "wrap",
                            }}>
                              <select
                                value={selectedProperties[tenant.id] || ""}
                                onChange={(e) =>
                                  setSelectedProperties((previous) => ({
                                    ...previous,
                                    [tenant.id]: e.target.value,
                                  }))
                                }
                                style={{
                                  flex: 1,
                                  minWidth: "200px",
                                  padding: "11px",
                                  border: "1px solid #dce5df",
                                  borderRadius: "8px",
                                  background: "#ffffff",
                                }}
                              >
                                <option value="">Select a property</option>

                                {properties.map((property) => (
                                  <option key={property.id} value={property.id}>
                                    {property.propertyName}
                                  </option>
                                ))}
                              </select>

                              <button
                                type="button"
                                className="primary-button"
                                disabled={assigningTenant === tenant.id}
                                onClick={() => handleAssignProperty(tenant.id)}
                              >
                                {assigningTenant === tenant.id
                                  ? "Assigning..."
                                  : "Assign Property"}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default Tenants;
