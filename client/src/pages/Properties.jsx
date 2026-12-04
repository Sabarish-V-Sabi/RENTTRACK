
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  Plus,
  Search,
  Building2,
  X,
  MapPin,
  IndianRupee,
  Pencil,
  Trash2,
  Users,
  Mail,
} from "lucide-react";

import {
  collection,
  addDoc,
  getDocs,
  query,
  where,
  serverTimestamp,
  doc,
  getDoc,
  updateDoc,
  deleteDoc,
} from "firebase/firestore";

import { onAuthStateChanged, signOut } from "firebase/auth";
import { auth, db } from "../firebase/config";

import Sidebar from "../components/Sidebar";
import Header from "../components/Header";

const emptyForm = {
  propertyName: "",
  propertyType: "",
  address: "",
  city: "",
  rentAmount: "",
  bedrooms: "",
  bathrooms: "",
};

function Properties() {
  const navigate = useNavigate();

  const [userData, setUserData] = useState(null);
  const [properties, setProperties] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [formData, setFormData] = useState(emptyForm);

  // Load properties and assigned tenants
  const loadPropertyData = async (landlordId) => {
    const propertyQuery = query(
      collection(db, "properties"),
      where("landlordId", "==", landlordId)
    );

    const tenantQuery = query(
      collection(db, "users"),
      where("role", "==", "tenant"),
      where("landlordId", "==", landlordId)
    );

    const [propertySnapshot, tenantSnapshot] = await Promise.all([
      getDocs(propertyQuery),
      getDocs(tenantQuery),
    ]);

    setProperties(
      propertySnapshot.docs.map((document) => ({
        id: document.id,
        ...document.data(),
      }))
    );

    setTenants(
      tenantSnapshot.docs.map((document) => ({
        id: document.id,
        ...document.data(),
      }))
    );
  };

  // Authentication and data loading
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        navigate("/login");
        return;
      }

      try {
        setLoading(true);
        setError("");

        const userDoc = await getDoc(doc(db, "users", user.uid));

        if (!userDoc.exists() || userDoc.data().role !== "landlord") {
          await signOut(auth);
          navigate("/login");
          return;
        }

        setUserData(userDoc.data());

        await loadPropertyData(user.uid);
      } catch (err) {
        console.error("Error loading properties:", err);
        setError(err.message || "Unable to load properties.");
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [navigate]);

  // Form input changes
  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  // Add or update property
  const handleSaveProperty = async (e) => {
    e.preventDefault();

    const user = auth.currentUser;

    if (!user) {
      navigate("/login");
      return;
    }

    if (
      !formData.propertyName.trim() ||
      !formData.propertyType ||
      !formData.address.trim() ||
      !formData.city.trim() ||
      !formData.rentAmount ||
      Number(formData.rentAmount) <= 0
    ) {
      setError("Please fill in all required fields with valid values.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const propertyData = {
        ...formData,
        propertyName: formData.propertyName.trim(),
        address: formData.address.trim(),
        city: formData.city.trim(),
        rentAmount: Number(formData.rentAmount),
        bedrooms: Number(formData.bedrooms || 0),
        bathrooms: Number(formData.bathrooms || 0),
      };

      if (editingId) {
        const propertyRef = doc(db, "properties", editingId);

        await updateDoc(propertyRef, propertyData);

        setProperties((previous) =>
          previous.map((property) =>
            property.id === editingId
              ? { ...property, ...propertyData }
              : property
          )
        );

        setSuccess("Property updated successfully!");
      } else {
        const newProperty = {
          ...propertyData,
          landlordId: user.uid,
          status: "Available",
          createdAt: serverTimestamp(),
        };

        const docRef = await addDoc(
          collection(db, "properties"),
          newProperty
        );

        setProperties((previous) => [
          ...previous,
          {
            id: docRef.id,
            ...propertyData,
            landlordId: user.uid,
            status: "Available",
          },
        ]);

        setSuccess("Property saved successfully!");
      }

      setFormData(emptyForm);
      setEditingId(null);
      setShowForm(false);
    } catch (err) {
      console.error("Property save error:", err);
      setError(err.message || "Could not save property. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  // Edit property
  const handleEdit = (property) => {
    setFormData({
      propertyName: property.propertyName || "",
      propertyType: property.propertyType || "",
      address: property.address || "",
      city: property.city || "",
      rentAmount: String(property.rentAmount ?? ""),
      bedrooms: String(property.bedrooms ?? ""),
      bathrooms: String(property.bathrooms ?? ""),
    });

    setEditingId(property.id);
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  // Delete property
  const handleDelete = async (property) => {
    const assignedTenants = tenants.filter(
      (tenant) => tenant.propertyId === property.id
    );

    if (assignedTenants.length > 0) {
      setError("This property has assigned tenants. Reassign them before deleting the property.");
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to delete "${property.propertyName}"? This action cannot be undone.`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      await deleteDoc(doc(db, "properties", property.id));

      setProperties((previous) =>
        previous.filter((item) => item.id !== property.id)
      );

      setSuccess("Property deleted successfully!");
    } catch (err) {
      console.error("Property delete error:", err);
      setError(err.message || "Could not delete property.");
    }
  };

  // Close form
  const handleCloseForm = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData(emptyForm);
    setError("");
  };

  // Logout
  const handleLogout = async () => {
    await signOut(auth);
    navigate("/login");
  };

  // Search
  const filteredProperties = properties.filter((property) =>
    `${property.propertyName} ${property.city} ${property.address}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  if (loading) {
    return <h2 style={{ padding: "40px" }}>Loading properties...</h2>;
  }

  if (!userData) return null;

  return (
    <div className="dashboard-layout">
      <Sidebar role="landlord" onLogout={handleLogout} />

      <main className="dashboard-main">
        <Header userName={userData.name} role="landlord" />

        <div className="page-container">
          <div className="page-heading">
            <div>
              <p className="welcome-label">PROPERTY MANAGEMENT</p>
              <h1>My Properties</h1>
              <p>Manage your rental properties in one place.</p>
            </div>

            <button
              className="primary-button"
              onClick={() => {
                setFormData(emptyForm);
                setEditingId(null);
                setError("");
                setSuccess("");
                setShowForm(true);
              }}
            >
              <Plus size={18} />
              Add Property
            </button>
          </div>

          {error && <p className="property-error">{error}</p>}

          {success && (
            <p style={{ color: "#21845b", marginBottom: "15px" }}>
              {success}
            </p>
          )}

          <div className="property-toolbar">
            <div className="property-search">
              <Search size={18} />
              <input
                type="text"
                placeholder="Search properties..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          {filteredProperties.length === 0 ? (
            <div className="empty-properties">
              <div className="empty-icon">
                <Building2 size={32} />
              </div>

              <h2>No properties found</h2>

              <p>
                {search
                  ? "Try searching with another name or city."
                  : "Start by adding your first rental property."}
              </p>

              {!search && (
                <button
                  className="primary-button"
                  onClick={() => setShowForm(true)}
                >
                  <Plus size={18} />
                  Add Your First Property
                </button>
              )}
            </div>
          ) : (
            <div className="properties-grid">
              {filteredProperties.map((property) => {
                const assignedTenants = tenants.filter(
                  (tenant) => tenant.propertyId === property.id
                );

                const isOccupied = assignedTenants.length > 0;

                return (
                  <div className="property-card" key={property.id}>
                    <div className="property-card-icon">
                      <Building2 size={24} />
                    </div>

                    <span
                      className="property-status"
                      style={{
                        background: isOccupied ? "#e8f5ed" : "#f0f2f1",
                        color: isOccupied ? "#21845b" : "#68736c",
                      }}
                    >
                      {isOccupied ? "Occupied" : "Available"}
                    </span>

                    <h2>{property.propertyName}</h2>

                    <p className="property-type">
                      {property.propertyType}
                    </p>

                    <p className="property-address">
                      <MapPin size={16} />
                      {property.address}, {property.city}
                    </p>

                    <div className="property-rent">
                      <IndianRupee size={18} />
                      {Number(property.rentAmount).toLocaleString("en-IN")}
                      <span>/ month</span>
                    </div>

                    <p className="property-details">
                      {property.bedrooms} Bedrooms · {property.bathrooms} Bathrooms
                    </p>

                    {/* Assigned tenant details */}
                    <div
                      style={{
                        marginTop: "16px",
                        padding: "14px",
                        background: "#f7faf8",
                        borderRadius: "9px",
                        border: "1px solid #e5ebe6",
                      }}
                    >
                      <h4
                        style={{
                          marginBottom: "10px",
                          display: "flex",
                          alignItems: "center",
                          gap: "7px",
                        }}
                      >
                        <Users size={17} />
                        {isOccupied ? "Assigned Tenant(s)" : "Tenant Details"}
                      </h4>

                      {isOccupied ? (
                        assignedTenants.map((tenant) => (
                          <div
                            key={tenant.id}
                            style={{ marginBottom: "10px" }}
                          >
                            <p style={{ fontWeight: "600", marginBottom: "5px" }}>
                              {tenant.name}
                            </p>

                            <p
                              style={{
                                fontSize: "13px",
                                color: "#68736c",
                                display: "flex",
                                alignItems: "center",
                                gap: "6px",
                              }}
                            >
                              <Mail size={14} />
                              {tenant.email}
                            </p>
                          </div>
                        ))
                      ) : (
                        <p style={{ color: "#89938d", fontSize: "14px" }}>
                          No tenant assigned yet.
                        </p>
                      )}
                    </div>

                    <div className="property-card-actions">
                      <button
                        className="property-edit-button"
                        onClick={() => handleEdit(property)}
                      >
                        <Pencil size={15} />
                        Edit
                      </button>

                      <button
                        className="property-delete-button"
                        onClick={() => handleDelete(property)}
                      >
                        <Trash2 size={15} />
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {showForm && (
          <div className="property-modal-overlay">
            <div className="property-modal">
              <div className="property-modal-header">
                <div>
                  <h2>
                    {editingId ? "Edit Property" : "Add New Property"}
                  </h2>
                  <p>Enter your property details below.</p>
                </div>

                <button
                  className="modal-close"
                  type="button"
                  onClick={handleCloseForm}
                >
                  <X size={20} />
                </button>
              </div>

              {error && <p className="property-error">{error}</p>}

              <form onSubmit={handleSaveProperty}>
                <div className="property-form-grid">
                  <div className="property-form-group">
                    <label>Property Name *</label>
                    <input
                      name="propertyName"
                      value={formData.propertyName}
                      onChange={handleChange}
                      placeholder="e.g. Green Valley Apartments"
                      required
                    />
                  </div>

                  <div className="property-form-group">
                    <label>Property Type *</label>
                    <select
                      name="propertyType"
                      value={formData.propertyType}
                      onChange={handleChange}
                      required
                    >
                      <option value="">Select type</option>
                      <option>Apartment</option>
                      <option>House</option>
                      <option>Villa</option>
                      <option>Commercial</option>
                    </select>
                  </div>

                  <div className="property-form-group full-width">
                    <label>Full Address *</label>
                    <input
                      name="address"
                      value={formData.address}
                      onChange={handleChange}
                      placeholder="Enter full address"
                      required
                    />
                  </div>

                  <div className="property-form-group">
                    <label>City *</label>
                    <input
                      name="city"
                      value={formData.city}
                      onChange={handleChange}
                      placeholder="Enter city"
                      required
                    />
                  </div>

                  <div className="property-form-group">
                    <label>Monthly Rent (₹) *</label>
                    <input
                      name="rentAmount"
                      type="number"
                      min="1"
                      value={formData.rentAmount}
                      onChange={handleChange}
                      placeholder="e.g. 15000"
                      required
                    />
                  </div>

                  <div className="property-form-group">
                    <label>Bedrooms</label>
                    <input
                      name="bedrooms"
                      type="number"
                      min="0"
                      value={formData.bedrooms}
                      onChange={handleChange}
                      placeholder="e.g. 2"
                    />
                  </div>

                  <div className="property-form-group">
                    <label>Bathrooms</label>
                    <input
                      name="bathrooms"
                      type="number"
                      min="0"
                      value={formData.bathrooms}
                      onChange={handleChange}
                      placeholder="e.g. 2"
                    />
                  </div>
                </div>

                <div className="property-form-actions">
                  <button
                    type="button"
                    className="cancel-button"
                    onClick={handleCloseForm}
                    disabled={saving}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="primary-button"
                    disabled={saving}
                  >
                    {saving
                      ? "Saving..."
                      : editingId
                      ? "Update Property"
                      : "Save Property"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default Properties;
