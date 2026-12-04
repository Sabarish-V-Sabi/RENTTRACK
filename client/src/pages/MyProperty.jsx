
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase/config";

import Sidebar from "../components/Sidebar";
import Header from "../components/Header";

import {
  Building2,
  MapPin,
  IndianRupee,
  User,
  Mail,
  CalendarDays,
  BedDouble,
  Bath,
  Home,
  FileText,
} from "lucide-react";

const API_URL = "http://localhost:5000";

function MyProperty() {
  const navigate = useNavigate();

  const [userData, setUserData] = useState(null);
  const [propertyData, setPropertyData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        navigate("/login");
        return;
      }

      try {
        const token = await user.getIdToken();

        const response = await fetch(`${API_URL}/api/my-property`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Unable to load property details.");
        }

        setPropertyData(data);
        setUserData({
          name: user.displayName || user.email,
          role: "tenant",
        });
      } catch (err) {
        console.error("My Property error:", err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [navigate]);

  const handleLogout = async () => {
    await auth.signOut();
    navigate("/login");
  };

  const formatCurrency = (amount) =>
    `₹${Number(amount || 0).toLocaleString("en-IN")}`;

  const formatDate = (date) => {
    if (!date) return "Not available";

    return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  };

  if (loading) {
    return <div className="my-property-message">Loading your property...</div>;
  }

  if (!userData) {
    return <div className="my-property-message">Please log in again.</div>;
  }

  const property = propertyData?.property;
  const landlord = propertyData?.landlord;
  const lease = propertyData?.lease;

  return (
    <div className="app-layout">
      <Sidebar role="tenant" onLogout={handleLogout} />

      <main className="main-content my-property-page">
        <Header userName={userData.name} role="tenant" />

        <div className="my-property-content">
          <div className="my-property-heading">
            <div>
              <p className="welcome-label">TENANT PORTAL</p>
              <h1>My Property</h1>
              <p>View your assigned property and rental information.</p>
            </div>
          </div>

          {error ? (
            <div className="my-property-error">
              <Building2 size={24} />
              <div>
                <h3>Property details unavailable</h3>
                <p>{error}</p>
              </div>
            </div>
          ) : (
            <>
              <section className="my-property-main-card">
                <div className="my-property-card-icon">
                  <Building2 size={30} />
                </div>

                <div className="my-property-title">
                  <span>ASSIGNED PROPERTY</span>
                  <h2>{property?.propertyName || "My Property"}</h2>
                  <p>
                    <MapPin size={16} />
                    {[property?.address, property?.city]
                      .filter(Boolean)
                      .join(", ") || "Address not available"}
                  </p>
                </div>

                <div className="my-property-rent">
                  <span>MONTHLY RENT</span>
                  <h2>{formatCurrency(property?.rentAmount)}</h2>
                </div>
              </section>

              <div className="my-property-grid">
                <section className="my-property-info-card">
                  <div className="my-property-section-title">
                    <Home size={20} />
                    <h3>Property Information</h3>
                  </div>

                  <div className="my-property-info-row">
                    <span>Property Name</span>
                    <strong>{property?.propertyName || "Not available"}</strong>
                  </div>

                  <div className="my-property-info-row">
                    <span>Property Type</span>
                    <strong>{property?.propertyType || "Not available"}</strong>
                  </div>

                  <div className="my-property-info-row">
                    <span>Bedrooms</span>
                    <strong>
                      <BedDouble size={16} />
                      {property?.bedrooms ?? "—"}
                    </strong>
                  </div>

                  <div className="my-property-info-row">
                    <span>Bathrooms</span>
                    <strong>
                      <Bath size={16} />
                      {property?.bathrooms ?? "—"}
                    </strong>
                  </div>

                  <div className="my-property-info-row">
                    <span>Monthly Rent</span>
                    <strong>{formatCurrency(property?.rentAmount)}</strong>
                  </div>

                  <div className="my-property-info-row">
                    <span>Address</span>
                    <strong>
                      {[property?.address, property?.city]
                        .filter(Boolean)
                        .join(", ") || "Not available"}
                    </strong>
                  </div>
                </section>

                <section className="my-property-info-card">
                  <div className="my-property-section-title">
                    <User size={20} />
                    <h3>Landlord Information</h3>
                  </div>

                  <div className="my-property-landlord">
                    <div className="my-property-avatar">
                      <User size={25} />
                    </div>

                    <div>
                      <h4>{landlord?.name || "Landlord"}</h4>
                      <span>Property Owner</span>
                    </div>
                  </div>

                  <div className="my-property-info-row">
                    <span>Email Address</span>
                    <strong>
                      <Mail size={15} />
                      {landlord?.email || "Not available"}
                    </strong>
                  </div>
                </section>
              </div>

              <section className="my-property-info-card my-property-lease-card">
                <div className="my-property-section-title">
                  <FileText size={20} />
                  <h3>Lease Information</h3>
                </div>

                {lease ? (
                  <>
                    <div className="my-property-lease-grid">
                      <div>
                        <span>Lease Start Date</span>
                        <strong>{formatDate(lease.startDate)}</strong>
                      </div>

                      <div>
                        <span>Lease End Date</span>
                        <strong>{formatDate(lease.endDate)}</strong>
                      </div>

                      <div>
                        <span>Monthly Rent</span>
                        <strong>{formatCurrency(lease.monthlyRent)}</strong>
                      </div>

                      <div>
                        <span>Security Deposit</span>
                        <strong>{formatCurrency(lease.securityDeposit)}</strong>
                      </div>
                    </div>

                    <div className="my-property-lease-status">
                      <CalendarDays size={17} />
                      Lease Status:
                      <strong className={`lease-status-${lease.status?.toLowerCase()}`}>
                        {lease.status}
                      </strong>
                    </div>
                  </>
                ) : (
                  <p className="my-property-no-lease">
                    No lease information is currently available.
                  </p>
                )}
              </section>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

export default MyProperty;
