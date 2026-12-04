
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const { db, auth } = require("./firebase-admin");

const app = express();

app.use(cors({
  origin: process.env.CLIENT_URL || "http://localhost:3000",
}));
app.use(express.json());

// ==========================================
// AUTHENTICATION MIDDLEWARE
// ==========================================

// Verify landlord authentication
const verifyLandlord = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];

    if (!token) {
      return res.status(401).json({
        message: "Authentication token required",
      });
    }

    const decodedToken = await auth.verifyIdToken(token);

    const userDoc = await db
      .collection("users")
      .doc(decodedToken.uid)
      .get();

    if (!userDoc.exists || userDoc.data().role !== "landlord") {
      return res.status(403).json({
        message: "Only landlords can perform this action",
      });
    }

    req.user = decodedToken;
    next();
  } catch (error) {
    console.error("Authentication error:", error);

    return res.status(401).json({
      message: "Invalid authentication token",
    });
  }
};

// Verify any authenticated user
const verifyAuthenticated = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];

    if (!token) {
      return res.status(401).json({
        message: "Authentication token required",
      });
    }

    const decodedToken = await auth.verifyIdToken(token);

    const userDoc = await db
      .collection("users")
      .doc(decodedToken.uid)
      .get();

    if (!userDoc.exists) {
      return res.status(404).json({
        message: "User profile not found",
      });
    }

    req.user = decodedToken;
    req.userData = userDoc.data();

    next();
  } catch (error) {
    console.error("Authentication error:", error);

    return res.status(401).json({
      message: "Invalid authentication token",
    });
  }
};

// Validate month format
const isValidMonth = (month) => {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month || "");
};

// ==========================================
// TEST ROUTE
// ==========================================

app.get("/", (req, res) => {
  res.send("RENTTRACK API is running!");
});

// ==========================================
// TENANT MANAGEMENT
// ==========================================

// Link an existing tenant to the landlord
app.post("/api/tenants/link", verifyLandlord, async (req, res) => {
  try {
    const email = req.body.email?.trim().toLowerCase();

    if (!email) {
      return res.status(400).json({
        message: "Tenant email is required",
      });
    }

    const tenantSnapshot = await db
      .collection("users")
      .where("email", "==", email)
      .where("role", "==", "tenant")
      .limit(1)
      .get();

    if (tenantSnapshot.empty) {
      return res.status(404).json({
        message: "No registered tenant found with this email",
      });
    }

    const tenantDoc = tenantSnapshot.docs[0];
    const tenantData = tenantDoc.data();

    if (tenantData.landlordId === req.user.uid) {
      return res.status(409).json({
        message: "This tenant is already linked to your account",
      });
    }

    if (tenantData.landlordId) {
      return res.status(409).json({
        message: "This tenant is already linked to another landlord",
      });
    }

    await tenantDoc.ref.update({
      landlordId: req.user.uid,
      linkedAt: new Date(),
    });

    return res.status(200).json({
      message: "Tenant linked successfully!",
      tenant: {
        id: tenantDoc.id,
        name: tenantData.name,
        email: tenantData.email,
      },
    });
  } catch (error) {
    console.error("Tenant linking error:", error);

    return res.status(500).json({
      message: "Could not link tenant. Please try again.",
    });
  }
});

// Assign a linked tenant to a property
app.post("/api/tenants/assign-property", verifyLandlord, async (req, res) => {
  try {
    const { tenantId, propertyId } = req.body;

    if (!tenantId || !propertyId) {
      return res.status(400).json({
        message: "Tenant ID and property ID are required",
      });
    }

    const tenantRef = db.collection("users").doc(tenantId);
    const tenantDoc = await tenantRef.get();

    if (!tenantDoc.exists) {
      return res.status(404).json({
        message: "Tenant not found",
      });
    }

    const tenantData = tenantDoc.data();

    if (
      tenantData.role !== "tenant" ||
      tenantData.landlordId !== req.user.uid
    ) {
      return res.status(403).json({
        message: "This tenant is not linked to your account",
      });
    }

    const propertyRef = db.collection("properties").doc(propertyId);
    const propertyDoc = await propertyRef.get();

    if (!propertyDoc.exists) {
      return res.status(404).json({
        message: "Property not found",
      });
    }

    const propertyData = propertyDoc.data();

    if (propertyData.landlordId !== req.user.uid) {
      return res.status(403).json({
        message: "You cannot assign tenants to another landlord's property",
      });
    }

    if (tenantData.propertyId === propertyId) {
      return res.status(409).json({
        message: "This tenant is already assigned to this property",
      });
    }

    if (tenantData.propertyId) {
      return res.status(409).json({
        message: "This tenant is already assigned to another property",
      });
    }

    await tenantRef.update({
      propertyId: propertyId,
      assignedAt: new Date(),
    });

    return res.status(200).json({
      message: "Tenant assigned to property successfully!",
    });
  } catch (error) {
    console.error("Property assignment error:", error);

    return res.status(500).json({
      message: "Could not assign tenant. Please try again.",
    });
  }
});

// ==========================================
// RENT PAYMENT MANAGEMENT
// ==========================================

// Get monthly rent payments and payment status
app.get("/api/rent-payments", verifyLandlord, async (req, res) => {
  try {
    const month = req.query.month;

    if (!isValidMonth(month)) {
      return res.status(400).json({
        message: "Please provide a valid month in YYYY-MM format.",
      });
    }

    const landlordId = req.user.uid;

    const tenantSnapshot = await db
      .collection("users")
      .where("role", "==", "tenant")
      .where("landlordId", "==", landlordId)
      .get();

    const paymentSnapshot = await db
      .collection("rentPayments")
      .where("landlordId", "==", landlordId)
      .get();

    const paymentMap = new Map();

    paymentSnapshot.docs.forEach((paymentDoc) => {
      const payment = paymentDoc.data();

      if (payment.month === month) {
        paymentMap.set(payment.tenantId, {
          id: paymentDoc.id,
          ...payment,
        });
      }
    });

    const rentRecords = await Promise.all(
      tenantSnapshot.docs.map(async (tenantDoc) => {
        const tenant = tenantDoc.data();

        if (!tenant.propertyId) {
          return null;
        }

        const propertyDoc = await db
          .collection("properties")
          .doc(tenant.propertyId)
          .get();

        if (!propertyDoc.exists) {
          return null;
        }

        const property = propertyDoc.data();

        if (property.landlordId !== landlordId) {
          return null;
        }

        const payment = paymentMap.get(tenantDoc.id);

        const dueDate = new Date(`${month}-05T23:59:59`);
        const today = new Date();

        let status = "Pending";

        if (payment) {
          status = "Paid";
        } else if (today > dueDate) {
          status = "Overdue";
        }

        const rentAmount = Number(property.rentAmount) || 0;

        return {
          tenantId: tenantDoc.id,
          tenantName: tenant.name,
          tenantEmail: tenant.email,
          propertyId: tenant.propertyId,
          propertyName: property.propertyName,
          rentAmount,
          amount: rentAmount,
          month,
          dueDate: `${month}-05`,
          status,
          payment: payment || null,
          paymentDate: payment?.paymentDate || null,
          paymentMethod: payment?.paymentMethod || null,
        };
      })
    );

    const records = rentRecords.filter(Boolean);

    return res.status(200).json({
      month,
      totalTenants: records.length,
      totalRent: records.reduce(
        (total, record) => total + record.rentAmount,
        0
      ),
      paidCount: records.filter((record) => record.status === "Paid").length,
      pendingCount: records.filter((record) => record.status === "Pending").length,
      overdueCount: records.filter((record) => record.status === "Overdue").length,
      records,
    });
  } catch (error) {
    console.error("Rent payment loading error:", error);

    return res.status(500).json({
      message: "Could not load rent payments.",
    });
  }
});

// Record a rent payment
app.post("/api/rent-payments", verifyLandlord, async (req, res) => {
  try {
    const { tenantId, month, paymentDate, paymentMethod } = req.body;

    if (!tenantId || !month || !paymentDate || !paymentMethod) {
      return res.status(400).json({
        message: "Tenant, month, payment date and payment method are required.",
      });
    }

    if (!isValidMonth(month)) {
      return res.status(400).json({
        message: "Invalid payment month.",
      });
    }

    const parsedPaymentDate = new Date(paymentDate);

    if (Number.isNaN(parsedPaymentDate.getTime())) {
      return res.status(400).json({
        message: "Invalid payment date.",
      });
    }

    // Ensure payment date belongs to the selected month
    if (paymentDate.slice(0, 7) !== month) {
      return res.status(400).json({
        message: "Payment date must belong to the selected month.",
      });
    }

    const allowedMethods = [
      "Cash",
      "UPI",
      "Bank Transfer",
      "Cheque",
      "Other",
    ];

    if (!allowedMethods.includes(paymentMethod)) {
      return res.status(400).json({
        message: "Invalid payment method.",
      });
    }

    const landlordId = req.user.uid;

    const tenantRef = db.collection("users").doc(tenantId);
    const tenantDoc = await tenantRef.get();

    if (!tenantDoc.exists) {
      return res.status(404).json({
        message: "Tenant not found.",
      });
    }

    const tenant = tenantDoc.data();

    if (
      tenant.role !== "tenant" ||
      tenant.landlordId !== landlordId ||
      !tenant.propertyId
    ) {
      return res.status(403).json({
        message: "This tenant is not assigned to one of your properties.",
      });
    }

    const propertyDoc = await db
      .collection("properties")
      .doc(tenant.propertyId)
      .get();

    if (!propertyDoc.exists) {
      return res.status(404).json({
        message: "Assigned property not found.",
      });
    }

    const property = propertyDoc.data();

    if (property.landlordId !== landlordId) {
      return res.status(403).json({
        message: "You cannot record rent for another landlord's property.",
      });
    }

    const rentAmount = Number(property.rentAmount);

    if (!Number.isFinite(rentAmount) || rentAmount <= 0) {
      return res.status(400).json({
        message: "The property's monthly rent amount is invalid.",
      });
    }

    const paymentId = `${tenantId}_${month}`;
    const paymentRef = db.collection("rentPayments").doc(paymentId);

    const existingPayment = await paymentRef.get();

    if (existingPayment.exists) {
      return res.status(409).json({
        message: "Rent has already been recorded as paid for this month.",
      });
    }

    const paymentData = {
      landlordId,
      tenantId,
      tenantName: tenant.name,
      tenantEmail: tenant.email,
      propertyId: tenant.propertyId,
      propertyName: property.propertyName,
      amount: rentAmount,
      month,
      paymentDate,
      paymentMethod,
      status: "Paid",
      createdAt: new Date(),
    };

    await paymentRef.set(paymentData);

    return res.status(201).json({
      message: "Rent payment recorded successfully!",
      payment: {
        id: paymentId,
        ...paymentData,
      },
    });
  } catch (error) {
    console.error("Rent payment recording error:", error);

    return res.status(500).json({
      message: "Could not record rent payment.",
    });
  }
});


// ==========================================
// TENANT RENT PAYMENT HISTORY
// ==========================================

app.get("/api/my-rent-payments", verifyAuthenticated, async (req, res) => {
  try {
    const tenantId = req.user.uid;
    const tenant = req.userData;

    if (tenant.role !== "tenant") {
      return res.status(403).json({
        message: "This page is available only to tenants.",
      });
    }

    if (!tenant.propertyId || !tenant.landlordId) {
      return res.status(404).json({
        message: "You are not assigned to a property yet.",
      });
    }

    const propertyDoc = await db
      .collection("properties")
      .doc(tenant.propertyId)
      .get();

    if (!propertyDoc.exists) {
      return res.status(404).json({
        message: "Assigned property not found.",
      });
    }

    const property = propertyDoc.data();

    if (property.landlordId !== tenant.landlordId) {
      return res.status(403).json({
        message: "Property assignment could not be verified.",
      });
    }

    const monthlyRent = Number(property.rentAmount) || 0;

    const today = new Date().toISOString().slice(0, 10);
    const currentMonth = today.slice(0, 7);

    const records = [];

    // Fetch the latest 12 months of payment records
    for (let i = 0; i < 12; i++) {
      const date = new Date();
      date.setUTCDate(1);
      date.setUTCMonth(date.getUTCMonth() - i);

      const month = date.toISOString().slice(0, 7);
      const dueDate = `${month}-05`;

      const paymentDoc = await db
        .collection("rentPayments")
        .doc(`${tenantId}_${month}`)
        .get();

      const payment = paymentDoc.exists
        ? paymentDoc.data()
        : null;

      let status = "Pending";

      if (payment) {
        status = "Paid";
      } else if (today > dueDate) {
        status = "Overdue";
      }

      records.push({
        month,
        propertyName: property.propertyName || "",
        amount: monthlyRent,
        dueDate,
        status,
        paymentDate: payment?.paymentDate || null,
        paymentMethod: payment?.paymentMethod || null,
      });
    }

    return res.status(200).json({
      monthlyRent,
      currentMonth,
      records,
    });
  } catch (error) {
    console.error("Tenant rent history error:", error);

    return res.status(500).json({
      message: "Unable to load your rent payment history.",
    });
  }
});


// ==========================================
// LEASE MANAGEMENT
// ==========================================

// Create a lease (landlord)
app.post("/api/leases", verifyLandlord, async (req, res) => {
  try {
    const {
      tenantId,
      startDate,
      endDate,
      monthlyRent,
      securityDeposit,
    } = req.body;

    if (
      !tenantId ||
      !startDate ||
      !endDate ||
      monthlyRent === undefined ||
      securityDeposit === undefined
    ) {
      return res.status(400).json({
        message: "All lease details are required",
      });
    }

    
    const validDate = (date) => {
  if (typeof date !== "string") return false;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }

  const [year, month, day] = date.split("-").map(Number);

  const parsedDate = new Date(Date.UTC(year, month - 1, day));

  return (
    parsedDate.getUTCFullYear() === year &&
    parsedDate.getUTCMonth() === month - 1 &&
    parsedDate.getUTCDate() === day
  );
};  

    if (!validDate(startDate) || !validDate(endDate)) {
      return res.status(400).json({
        message: "Please provide valid lease dates",
      });
    }

    if (endDate <= startDate) {
      return res.status(400).json({
        message: "Lease end date must be after the start date",
      });
    }

    const rent = Number(monthlyRent);
    const deposit = Number(securityDeposit);

    if (!Number.isFinite(rent) || rent <= 0) {
      return res.status(400).json({
        message: "Monthly rent must be greater than zero",
      });
    }

    if (!Number.isFinite(deposit) || deposit < 0) {
      return res.status(400).json({
        message: "Security deposit cannot be negative",
      });
    }

    const landlordId = req.user.uid;

    const tenantRef = db.collection("users").doc(tenantId);
    const tenantDoc = await tenantRef.get();

    if (!tenantDoc.exists) {
      return res.status(404).json({
        message: "Tenant not found",
      });
    }

    const tenant = tenantDoc.data();

    if (
      tenant.role !== "tenant" ||
      tenant.landlordId !== landlordId ||
      !tenant.propertyId
    ) {
      return res.status(403).json({
        message: "Tenant must be linked and assigned to your property",
      });
    }

    const propertyDoc = await db
      .collection("properties")
      .doc(tenant.propertyId)
      .get();

    if (
      !propertyDoc.exists ||
      propertyDoc.data().landlordId !== landlordId
    ) {
      return res.status(403).json({
        message: "Tenant property could not be verified",
      });
    }

    // Prevent overlapping leases for the same tenant
    const existingLeases = await db
      .collection("leases")
      .where("tenantId", "==", tenantId)
      .get();

    const overlappingLease = existingLeases.docs.some((leaseDoc) => {
      const lease = leaseDoc.data();

      return startDate <= lease.endDate && endDate >= lease.startDate;
    });

    if (overlappingLease) {
      return res.status(409).json({
        message: "This tenant already has a lease during those dates",
      });
    }

    const leaseData = {
      landlordId,
      tenantId,
      tenantName: tenant.name,
      tenantEmail: tenant.email,
      propertyId: tenant.propertyId,
      propertyName: propertyDoc.data().propertyName,
      startDate,
      endDate,
      monthlyRent: rent,
      securityDeposit: deposit,
      createdAt: new Date(),
    };

    const leaseRef = await db.collection("leases").add(leaseData);

    return res.status(201).json({
      message: "Lease created successfully!",
      lease: {
        id: leaseRef.id,
        ...leaseData,
      },
    });
  } catch (error) {
    console.error("Lease creation error:", error);

    return res.status(500).json({
      message: "Could not create lease",
    });
  }
});


// Get leases (landlord or tenant)
app.get("/api/leases", verifyAuthenticated, async (req, res) => {
  try {
    const userId = req.user.uid;
    const role = req.userData.role;

    let snapshot;

    if (role === "landlord") {
      snapshot = await db
        .collection("leases")
        .where("landlordId", "==", userId)
        .get();
    } else if (role === "tenant") {
      snapshot = await db
        .collection("leases")
        .where("tenantId", "==", userId)
        .get();
    } else {
      return res.status(403).json({
        message: "Unauthorized user role",
      });
    }

    const today = new Date().toISOString().slice(0, 10);

    const leases = snapshot.docs.map((doc) => {
      const lease = doc.data();

      let status = "Active";

      if (lease.endDate < today) {
        status = "Expired";
      } else {
        const daysRemaining = Math.ceil(
          (new Date(`${lease.endDate}T00:00:00`) -
            new Date(`${today}T00:00:00`)) /
            (1000 * 60 * 60 * 24)
        );

        if (daysRemaining <= 30) {
          status = "Expiring";
        }
      }

      return {
        id: doc.id,
        ...lease,
        status,
      };
    });

    leases.sort((a, b) => b.startDate.localeCompare(a.startDate));

    return res.status(200).json({
      leases,
    });
  } catch (error) {
    console.error("Lease loading error:", error);

    return res.status(500).json({
      message: "Could not load leases",
    });
  }
});


// ==========================================
// MY PROPERTY (TENANT)
// ==========================================

app.get("/api/my-property", verifyAuthenticated, async (req, res) => {
  try {
    const tenant = req.userData;
    const tenantId = req.user.uid;

    if (tenant.role !== "tenant") {
      return res.status(403).json({
        message: "This page is available only to tenants.",
      });
    }

    if (!tenant.landlordId || !tenant.propertyId) {
      return res.status(404).json({
        message: "You are not assigned to a property yet.",
      });
    }

    // Get assigned property
    const propertyDoc = await db
      .collection("properties")
      .doc(tenant.propertyId)
      .get();

    if (!propertyDoc.exists) {
      return res.status(404).json({
        message: "Assigned property not found.",
      });
    }

    const property = propertyDoc.data();

    if (property.landlordId !== tenant.landlordId) {
      return res.status(403).json({
        message: "Property assignment could not be verified.",
      });
    }

    // Get landlord details
    const landlordDoc = await db
      .collection("users")
      .doc(tenant.landlordId)
      .get();

    if (!landlordDoc.exists) {
      return res.status(404).json({
        message: "Landlord details not found.",
      });
    }

    const landlord = landlordDoc.data();

    // Get this tenant's lease for the assigned property
    const leaseSnapshot = await db
      .collection("leases")
      .where("tenantId", "==", tenantId)
      .where("propertyId", "==", tenant.propertyId)
      .get();

    const today = new Date().toISOString().slice(0, 10);

    const leases = leaseSnapshot.docs.map((leaseDoc) => {
      const lease = leaseDoc.data();

      let status = "Active";

      if (lease.endDate < today) {
        status = "Expired";
      } else {
        const daysRemaining = Math.ceil(
          (new Date(`${lease.endDate}T00:00:00`) -
            new Date(`${today}T00:00:00`)) /
            (1000 * 60 * 60 * 24)
        );

        if (daysRemaining <= 30) {
          status = "Expiring";
        }
      }

      return {
        id: leaseDoc.id,
        ...lease,
        status,
      };
    });

    leases.sort((a, b) => b.startDate.localeCompare(a.startDate));

    return res.status(200).json({
      property: {
        id: propertyDoc.id,
        propertyName: property.propertyName,
        propertyType: property.propertyType,
        address: property.address,
        city: property.city,
        rentAmount: Number(property.rentAmount) || 0,
        bedrooms: property.bedrooms ?? 0,
        bathrooms: property.bathrooms ?? 0,
      },
      landlord: {
        name: landlord.name || "",
        email: landlord.email || "",
      },
      lease: leases[0] || null,
    });
  } catch (error) {
    console.error("My property loading error:", error);

    return res.status(500).json({
      message: "Could not load your property details.",
    });
  }
});

// ==========================================
// MAINTENANCE MANAGEMENT
// ==========================================

// Submit a maintenance request (tenant)
app.post("/api/maintenance", verifyAuthenticated, async (req, res) => {
  try {
    const { category, description, priority } = req.body;

    if (req.userData.role !== "tenant") {
      return res.status(403).json({
        message: "Only tenants can submit maintenance requests",
      });
    }

    if (
      typeof category !== "string" ||
      typeof description !== "string" ||
      !category.trim() ||
      !description.trim()
    ) {
      return res.status(400).json({
        message: "Category and description are required",
      });
    }

    if (description.trim().length > 1000) {
      return res.status(400).json({
        message: "Description cannot exceed 1000 characters",
      });
    }

    const tenant = req.userData;

    if (!tenant.landlordId || !tenant.propertyId) {
      return res.status(400).json({
        message: "You must be linked to a landlord and property first",
      });
    }

    const propertyDoc = await db
      .collection("properties")
      .doc(tenant.propertyId)
      .get();

    if (
      !propertyDoc.exists ||
      propertyDoc.data().landlordId !== tenant.landlordId
    ) {
      return res.status(403).json({
        message: "Your assigned property could not be verified",
      });
    }

    const allowedPriorities = ["Low", "Medium", "High"];
    const selectedPriority = priority || "Medium";

    if (!allowedPriorities.includes(selectedPriority)) {
      return res.status(400).json({
        message: "Invalid priority",
      });
    }

    const requestData = {
      tenantId: req.user.uid,
      tenantName: tenant.name,
      tenantEmail: tenant.email,
      landlordId: tenant.landlordId,
      propertyId: tenant.propertyId,
      propertyName: propertyDoc.data().propertyName,
      category: category.trim(),
      description: description.trim(),
      priority: selectedPriority,
      status: "Pending",
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const requestRef = await db
      .collection("maintenanceRequests")
      .add(requestData);

    return res.status(201).json({
      message: "Maintenance request submitted successfully!",
      request: {
        id: requestRef.id,
        ...requestData,
      },
    });
  } catch (error) {
    console.error("Maintenance submission error:", error);

    return res.status(500).json({
      message: "Could not submit maintenance request",
    });
  }
});

// Get maintenance requests (landlord or tenant)
app.get("/api/maintenance", verifyAuthenticated, async (req, res) => {
  try {
    const userId = req.user.uid;
    const role = req.userData.role;

    let snapshot;

    if (role === "landlord") {
      snapshot = await db
        .collection("maintenanceRequests")
        .where("landlordId", "==", userId)
        .get();
    } else if (role === "tenant") {
      snapshot = await db
        .collection("maintenanceRequests")
        .where("tenantId", "==", userId)
        .get();
    } else {
      return res.status(403).json({
        message: "Unauthorized user role",
      });
    }

    const requests = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));

    requests.sort((a, b) => {
      const dateA = a.createdAt?.toDate
        ? a.createdAt.toDate()
        : new Date(a.createdAt);

      const dateB = b.createdAt?.toDate
        ? b.createdAt.toDate()
        : new Date(b.createdAt);

      return dateB - dateA;
    });

    return res.status(200).json({
      requests,
    });
  } catch (error) {
    console.error("Maintenance loading error:", error);

    return res.status(500).json({
      message: "Could not load maintenance requests",
    });
  }
});

// Update maintenance request status (landlord)
app.patch(
  "/api/maintenance/:requestId",
  verifyLandlord,
  async (req, res) => {
    try {
      const { status } = req.body;

      const allowedStatuses = [
        "Pending",
        "In Progress",
        "Completed",
      ];

      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
          message: "Invalid maintenance status",
        });
      }

      const requestRef = db
        .collection("maintenanceRequests")
        .doc(req.params.requestId);

      const requestDoc = await requestRef.get();

      if (!requestDoc.exists) {
        return res.status(404).json({
          message: "Maintenance request not found",
        });
      }

      const requestData = requestDoc.data();

      if (requestData.landlordId !== req.user.uid) {
        return res.status(403).json({
          message: "You cannot update another landlord's request",
        });
      }

      await requestRef.update({
        status,
        updatedAt: new Date(),
      });

      return res.status(200).json({
        message: "Maintenance status updated successfully!",
      });
    } catch (error) {
      console.error("Maintenance update error:", error);

      return res.status(500).json({
        message: "Could not update maintenance status",
      });
    }
  }
);

// ==========================================
// START SERVER
// ==========================================

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`RENTTRACK server running on port ${PORT}`);
});
