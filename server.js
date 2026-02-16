// ============ 1. IMPORTS - PUT AT VERY TOP ============
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');              // ✅ ADD THIS (MISSING)
const fs = require('fs'); 
const os = require('os');                    // ✅ ADD THIS (MISSING)
const bcrypt = require('bcryptjs');
const helmet = require('helmet');
const mongoSanitize = require('express-mongo-sanitize');
const xss = require('xss-clean');
const hpp = require('hpp');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const csrf = require('csurf');
const { body, validationResult } = require('express-validator');
const fileUpload = require('express-fileupload'); // ✅ ADD THIS (MISSING)

const app = express();


// ============ SECURITY CONFIGURATION ============
const SECURITY_CONFIG = {
  // JWT Configuration
  jwtSecret: process.env.JWT_SECRET || crypto.randomBytes(64).toString('hex'),
  jwtExpiresIn: '8h',
  refreshTokenExpiresIn: '7d',
  
  // Password Policy
  passwordMinLength: 8,
  passwordRequireUppercase: true,
  passwordRequireLowercase: true,
  passwordRequireNumbers: true,
  passwordRequireSpecial: true,
  passwordHistoryCount: 5,
  passwordExpiryDays: 90,
  
  // Rate Limiting
  loginMaxAttempts: 5,
  loginWindowMs: 15 * 60 * 1000,
  apiMaxRequests: 100,
  apiWindowMs: 15 * 60 * 1000,
  
  // Session Configuration
  sessionSecret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  sessionMaxAge: 24 * 60 * 60 * 1000,
  
  // 2FA Configuration
  enable2FA: false,
  totpIssuer: 'INSA Workflow System',
  
  // IP Whitelist/Blacklist
  ipWhitelist: [],
  ipBlacklist: [],
  
  // Audit Logging
  auditLogRetentionDays: 90,
  
  // CORS Configuration
  corsOrigins: ['http://localhost:3000', 'http://localhost:5001'],
  corsMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS']
};
// ============ 🚨🚨🚨 SIZE LIMITS - MUST BE FIRST! 🚨🚨🚨 ============
app.use(express.json({ limit: '200mb' }));
app.use(express.urlencoded({ extended: true, limit: '200mb' }));
app.use(express.raw({ limit: '200mb' }));
app.use(express.text({ limit: '200mb' }));
// ============ CORS ============
app.use(cors());

// ✅ ALSO add this for raw body parsing if needed
app.use(express.raw({ type: 'application/vnd.custom-type', limit: '100mb' }));
app.use(express.text({ limit: '100mb' }));
// ============ CORS CONFIGURATION ============
const corsOptions = {
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);
    
    if (SECURITY_CONFIG.ipWhitelist.length > 0) {
      if (SECURITY_CONFIG.ipWhitelist.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    } else {
      if (SECURITY_CONFIG.corsOrigins.indexOf(origin) !== -1 || !origin) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    }
  },
  credentials: true,
  optionsSuccessStatus: 200,
  methods: SECURITY_CONFIG.corsMethods
};

app.use(cors(corsOptions));  // ✅ USE THIS ONE - DELETE THE OTHER app.use(cors())
// ============ HELMET - SECURE HEADERS ============
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
      imgSrc: ["'self'", "data:", "blob:"],
      connectSrc: ["'self'", ...SECURITY_CONFIG.corsOrigins]
    }
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  }
}));

// ============ DATA SANITIZATION ============
app.use(mongoSanitize({
  replaceWith: '_',
  onSanitize: ({ req, key }) => {
    console.warn(`⚠️ Potential NoSQL injection attempt blocked from ${req.ip}: ${key}`);
  }
}));

app.use(xss());
app.use(hpp());
// ============ RATE LIMITING - FIXED VERSION ============
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

// General API limiter
const apiLimiter = rateLimit({
  windowMs: SECURITY_CONFIG.apiWindowMs,
  max: SECURITY_CONFIG.apiMaxRequests,
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again later.',
    retryAfter: SECURITY_CONFIG.apiWindowMs / 1000
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    // ✅ FIXED: Use ipKeyGenerator helper for IPv6 support
    return ipKeyGenerator(req.ip);
  },
  // ✅ Disable validation if still having issues
  validate: {
    keyGeneratorIpFallback: false,
    ip: false
  }
});

// Strict login limiter
const loginLimiter = rateLimit({
  windowMs: SECURITY_CONFIG.loginWindowMs,
  max: SECURITY_CONFIG.loginMaxAttempts,
  message: {
    success: false,
    message: 'Too many login attempts, please try again after 15 minutes.',
    retryAfter: SECURITY_CONFIG.loginWindowMs / 1000
  },
  skipSuccessfulRequests: true,
  keyGenerator: (req) => {
    // For login, use email if available, otherwise IP with proper IPv6 handling
    if (req.body.email) {
      return req.body.email;
    }
    return ipKeyGenerator(req.ip);
  },
  // ✅ Disable validation for this specific error
  validate: {
    keyGeneratorIpFallback: false,
    ip: false
  }
});




// ============ CSRF PROTECTION ============
if (process.env.NODE_ENV === 'production') {
  const csrfProtection = csrf({
    cookie: {
      httpOnly: true,
      secure: true,
      sameSite: 'strict'
    }
  });
  
  app.use('/api/', csrfProtection);
  app.get('/api/csrf-token', (req, res) => {
    res.json({ success: true, csrfToken: req.csrfToken() });
  });
}
// ============ JWT TOKEN MANAGEMENT ============
const generateTokens = (user) => {
  const accessToken = jwt.sign(
    { 
      id: user._id,
      email: user.email,
      role: user.role,
      department: user.department,
      subdepartment: user.subdepartment
    },
    SECURITY_CONFIG.jwtSecret,
    { expiresIn: SECURITY_CONFIG.jwtExpiresIn }
  );
  
  const refreshToken = jwt.sign(
    { id: user._id },
    SECURITY_CONFIG.jwtSecret + user.password,
    { expiresIn: SECURITY_CONFIG.refreshTokenExpiresIn }
  );
  
  return { accessToken, refreshToken };
};

const verifyToken = (token, secret) => {
  try { return jwt.verify(token, secret); } 
  catch (error) { return null; }
};

// ============ PASSWORD MANAGEMENT ============
const hashPassword = async (password) => {
  const salt = await bcrypt.genSalt(12);
  return bcrypt.hash(password, salt);
};

const validatePasswordStrength = (password) => {
  const errors = [];
  if (password.length < SECURITY_CONFIG.passwordMinLength) {
    errors.push(`Password must be at least ${SECURITY_CONFIG.passwordMinLength} characters`);
  }
  if (SECURITY_CONFIG.passwordRequireUppercase && !/[A-Z]/.test(password)) {
    errors.push('Password must contain at least one uppercase letter');
  }
  if (SECURITY_CONFIG.passwordRequireLowercase && !/[a-z]/.test(password)) {
    errors.push('Password must contain at least one lowercase letter');
  }
  if (SECURITY_CONFIG.passwordRequireNumbers && !/\d/.test(password)) {
    errors.push('Password must contain at least one number');
  }
  if (SECURITY_CONFIG.passwordRequireSpecial && !/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
    errors.push('Password must contain at least one special character');
  }
  return { isValid: errors.length === 0, errors };
};

// ============ SANITIZE FUNCTION ============
const sanitizeSensitiveData = (data) => {
  if (!data) return data;
  const sanitized = { ...data };
  const sensitiveFields = ['password', 'token', 'refreshToken', 'authorization', 'csrfToken'];
  sensitiveFields.forEach(field => {
    if (sanitized[field]) sanitized[field] = '[REDACTED]';
  });
  return sanitized;
};
// ============ IP FILTERING ============
app.use((req, res, next) => {
  const clientIp = req.ip || req.connection.remoteAddress;
  
  if (SECURITY_CONFIG.ipBlacklist.length > 0) {
    if (SECURITY_CONFIG.ipBlacklist.includes(clientIp)) {
      console.warn(`🚫 Blocked blacklisted IP: ${clientIp}`);
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
  }
  
  if (SECURITY_CONFIG.ipWhitelist.length > 0) {
    if (!SECURITY_CONFIG.ipWhitelist.includes(clientIp)) {
      console.warn(`🚫 Blocked non-whitelisted IP: ${clientIp}`);
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
  }
  
  next();
});
// ============ FILE UPLOAD - ALSO INCREASE LIMIT ============
app.use(fileUpload({
  limits: { fileSize: 200 * 1024 * 1024 },  // Increase to 200MB
  limitHandler: (req, res) => {
    res.status(413).json({
      success: false,
      message: 'File too large. Maximum size is 200MB.',
      error: 'PAYLOAD_TOO_LARGE'
    });
  },
  abortOnLimit: true,
  useTempFiles: true,
   tempFileDir: os.tmpdir(), 
  parseNested: true,
  preserveExtension: true,
  safeFileNames: true
}));


console.log('✅ File upload middleware configured with 100MB limit');

// Test endpoint to verify uploads
app.post('/api/test-upload', (req, res) => {
  try {
    if (!req.files || Object.keys(req.files).length === 0) {
      return res.status(400).json({ success: false, message: 'No files were uploaded.' });
    }
    const file = req.files.attachments || req.files.file || Object.values(req.files)[0];
    console.log(`📤 Test upload: ${file.name} (${(file.size / 1024 / 1024).toFixed(2)}MB)`);
    res.json({ success: true, message: `File "${file.name}" uploaded successfully!`, size: `${(file.size / 1024 / 1024).toFixed(2)}MB` });
  } catch (error) {
    console.error('❌ Upload test error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});


// ✅ CRITICAL: Clear mongoose model cache to force fresh schema compilation
console.log('🧹 Clearing mongoose model cache...');
delete mongoose.connection.models['Request'];
delete mongoose.connection.models['User'];
delete mongoose.connection.models['Notification'];
delete mongoose.connection.models['Complaint']; // Added

if (mongoose.models.Request) delete mongoose.models.Request;
if (mongoose.models.User) delete mongoose.models.User;
if (mongoose.models.Notification) delete mongoose.models.Notification;
if (mongoose.models.Complaint) delete mongoose.models.Complaint; // Added
// ============ SESSION MANAGEMENT ============
// Move this INSIDE mongoose.connect().then()
// ============ UNIFIED MONGODB CONNECTION + SESSION ============
mongoose.connect('mongodb://127.0.0.1:27017/insa_system')
  .then(() => {
    console.log('✅ MongoDB Connected');

    // Now set up session middleware (using the existing connection)
    app.use(session({
      secret: SECURITY_CONFIG.sessionSecret,
      resave: false,
      saveUninitialized: false,
      store: MongoStore.create({
        client: mongoose.connection.getClient(),
        collectionName: 'sessions'
      }),
      cookie: {
        secure: process.env.NODE_ENV === 'production',
        httpOnly: true,
        maxAge: SECURITY_CONFIG.sessionMaxAge,
        sameSite: 'strict',
        domain: process.env.NODE_ENV === 'production' ? 'insa.gov.et' : 'localhost'   // removed leading dot
      },
      name: 'insa.sid'
    }));

    console.log('✅ Session store initialized');
  })
  .catch(err => {
    console.error('❌ MongoDB connection failed:', err);
    process.exit(1); // Exit if DB is unavailable – critical for session store
  });
// Welcome page
app.get('/', (req, res) => {
  res.send(`
    <html>
      <head>
        <style>
          body {
            font-family: Arial, sans-serif;
            padding: 30px;
            line-height: 1.6;
            background-color: #f5f5f5;
          }
          .container {
            max-width: 1200px;
            margin: 0 auto;
            background: white;
            padding: 30px;
            border-radius: 10px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
          }
          h1 {
            color: #2c3e50;
            border-bottom: 3px solid #3498db;
            padding-bottom: 10px;
          }
          h2, h3 {
            color: #34495e;
          }
          .status {
            background: #27ae60;
            color: white;
            padding: 5px 10px;
            border-radius: 4px;
            display: inline-block;
            margin-bottom: 20px;
          }
          ul {
            margin-left: 20px;
            margin-bottom: 20px;
          }
          li {
            margin-bottom: 10px;
            padding-left: 10px;
          }
          .card {
            background: #f8f9fa;
            border-left: 4px solid #3498db;
            padding: 15px;
            margin: 15px 0;
            border-radius: 4px;
          }
          .workflow-step {
            background: #e8f4fc;
            padding: 10px 15px;
            margin: 5px 0;
            border-radius: 5px;
            border-left: 4px solid #2ecc71;
          }
          .fix {
            background: #fff3cd;
            padding: 10px 15px;
            margin: 5px 0;
            border-radius: 5px;
            border-left: 4px solid #ffc107;
          }
          .endpoint {
            background: #e8f5e8;
            padding: 10px 15px;
            margin: 5px 0;
            border-radius: 5px;
            border-left: 4px solid #28a745;
            font-family: monospace;
          }
          .new-feature {
            background: #d4edda;
            padding: 10px 15px;
            margin: 5px 0;
            border-radius: 5px;
            border-left: 4px solid #28a745;
          }
        </style>
      </head>
      <body>
        <div class="container">
          <h1>🏢 INSA Workflow System Backend</h1>
          <div class="status">✅ Server is running!</div>
          
          <h2>🎯 UPDATED WORKFLOW SYSTEM - ASSIGN TO REQUESTER</h2>
          <div class="workflow-step">1. <strong>Requester (CGP)</strong> → submits request</div>
          <div class="workflow-step">2. <strong>CGP Approver</strong> → reviews → can approve/reject OR forward to AEAD</div>
          <div class="workflow-step">3. <strong>AEAD Approver</strong> → sees forwarded request in "Pending Approval" → clicks "Start Review"</div>
          <div class="workflow-step">4. <strong>AEAD Approver</strong> → sees forwarded form → can approve/reject OR assign to AEAD Requester</div>
          <div class="workflow-step">5. <strong>✅ NEW: Assign to Requester & Complete</strong> → Request marked as completed immediately</div>
          <div class="workflow-step">6. <strong>CGP Requester</strong> → gets notified of completion</div>
          
          <h2>🆕 NEW CUSTOMER COMPLAINT SYSTEM</h2>
          <div class="new-feature">✅ <strong>NEW: Customer Complaint System Added</strong></div>
          <div class="new-feature">✅ Complaints are submitted to the requester's sub-department</div>
          <div class="new-feature">✅ All 5 Head Departments can view complaints (IAS, DG, IWIS, ISS, DPIS)</div>
          <div class="new-feature">✅ Complaint tracking with status (pending, in-progress, resolved, closed)</div>
          <div class="new-feature">✅ Department heads can assign complaints to staff</div>
          <div class="new-feature">✅ Full complaint history and resolution tracking</div>
          
          <h2>🔧 NEW FEATURES ADDED</h2>
          <div class="fix">✅ ADDED: "Assign to Requester" functionality</div>
          <div class="fix">✅ ADDED: POST /api/requests/:id/assign-to-requester endpoint</div>
          <div class="fix">✅ ADDED: GET /api/users/requesters/:department/:subdepartment endpoint</div>
          <div class="fix">✅ ADDED: PUT /api/requests/:id/update endpoint for editing requests</div>
          <div class="fix">✅ ADDED: <strong>Customer Complaint System</strong> with full API endpoints</div>
          <div class="fix">✅ Request is marked as COMPLETED when assigned to requester</div>
          <div class="fix">✅ Notifications sent to both assigned requester and original requester</div>
          <div class="fix">✅ EDIT FUNCTIONALITY: Requesters can edit and resubmit their pending/returned requests</div>
          
          <h2>🏢 DEPARTMENT STRUCTURE</h2>
          <div class="card">
            <strong>IAS Department:</strong> CGP, AEAD, CACDD, CAC, GPSEC<br>
            <strong>DG Department:</strong> CAD, PLDC, BDPDC, OSC, OTSC, CEC<br>
            <strong>IWIS Department:</strong> CDD, CIC<br>
            <strong>ISS Department:</strong> CSD<br>
            <strong>DPIS Department:</strong> PRD, NPD, IC, AS
          </div>
          
          <h2>🔗 NEW API ENDPOINTS</h2>
          <div class="endpoint">POST /api/requests/:id/assign-to-requester - Assign request to requester & mark as completed</div>
          <div class="endpoint">GET /api/users/requesters/:department/:subdepartment - Get requesters from sub-department</div>
          <div class="endpoint">POST /api/requests/pending-for-subdepartment - Get pending & forwarded requests</div>
          <div class="endpoint">POST /api/requests/:id/activate - Activate forwarded request</div>
          <div class="endpoint">PUT /api/requests/:id/update - Update and resubmit a request (for editing)</div>
          
          <h2>🔗 NEW COMPLAINT API ENDPOINTS</h2>
          <div class="endpoint">POST /api/complaints/submit - Submit a new customer complaint</div>
          <div class="endpoint">GET /api/complaints/user/:userId - Get complaints for a user</div>
          <div class="endpoint">GET /api/complaints/department/:department - Get complaints for a department (Head Department view)</div>
          <div class="endpoint">GET /api/complaints/subdepartment/:department/:subdepartment - Get complaints for a sub-department</div>
          <div class="endpoint">PUT /api/complaints/:id/update-status - Update complaint status</div>
          <div class="endpoint">PUT /api/complaints/:id/assign - Assign complaint to staff</div>
          <div class="endpoint">POST /api/complaints/:id/add-comment - Add comment/resolution update</div>
          <div class="endpoint">GET /api/complaints/:id - Get complaint details</div>
          <div class="endpoint">GET /api/complaints/stats/:department - Get complaint statistics for department</div>
          
          <h2>📊 SERVER STATUS</h2>
          <div class="card">
            <strong>Port:</strong> 5001<br>
            <strong>Database:</strong> MongoDB connected<br>
            <strong>Time:</strong> ${new Date().toLocaleString()}<br>
            <strong>Workflow:</strong> Complete forward-to-assign-to-requester system operational<br>
            <strong>Edit Feature:</strong> ✅ Requesters can edit pending/returned requests<br>
            <strong>Complaint System:</strong> ✅ Fully operational with head department visibility
          </div>
        </div>
      </body>
    </html>
  `);
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    time: new Date().toISOString(),
    database: mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected',
    service: 'INSA Workflow System',
    version: '1.0.0'
  });
});

// ============ SCHEMAS ============
const userSchema = new mongoose.Schema({
  name: String,
  email: { type: String, unique: true },
  password: String,
  employeeId: String,
  role: { type: String, enum: ['requester', 'approver', 'admin', 'directorate_general', 'head', 'employee'] },
  department: String,
  subdepartment: String,
  isSubDeptHead: { type: Boolean, default: false },
  phone: String,
  notificationSettings: {
    emailNotifications: { type: Boolean, default: true },
    pushNotifications: { type: Boolean, default: true },
    desktopNotifications: { type: Boolean, default: true }
  },
  status: { type: String, enum: ['active', 'inactive', 'pending', 'on-leave'], default: 'active' },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});
// 🔐 Hash password before saving
userSchema.pre('save', async function(next) {
  // Only hash if the password has been modified (or is new)
  if (!this.isModified('password')) return next();

  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    return next();
  } catch (err) {
    return next(err);
  }
});

// Optional: Add a method to compare passwords
userSchema.methods.comparePassword = async function(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};
const notificationSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  userEmail: { type: String, required: true },
  type: { 
    type: String, 
    enum: [
      'request_submitted',
      'request_approved',
      'request_rejected',
      'request_returned',
      'request_completed',
      'request_forwarded',
      'request_activated',
      'request_assigned_to_requester',
      'complaint_submitted',
      'complaint_assigned',
      'complaint_status_updated',
      'complaint_resolved',
      'system_alert',
      'info'
    ],
    required: true 
  },
  title: { type: String, required: true },
  message: { type: String, required: true },
  requestId: { type: mongoose.Schema.Types.ObjectId, ref: 'Request' },
  complaintId: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint' },
  requestName: String,
  complaintTitle: String,
  requesterName: String,
  approverName: String,
  approverSubdepartment: String,
  targetSubdepartment: String,
  assignedRequesterName: String,
  assignedStaffName: String,
  status: { type: String, enum: ['unread', 'read', 'archived'], default: 'unread' },
  priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
  actionable: { type: Boolean, default: false },
  actionLink: String,
  metadata: Object,
  createdAt: { type: Date, default: Date.now },
  readAt: Date
});

const requestSchema = new mongoose.Schema({
  formId: String,
  formName: String,
  formType: String,
  
  requesterId: mongoose.Schema.Types.ObjectId,
  requesterName: String,
  requesterEmail: String,
  requesterDepartment: String,
  requesterSubdepartment: String,
  
  formData: Object,
  priority: { type: String, enum: ['low', 'medium', 'high', 'urgent'], default: 'medium' },
  
  currentDepartment: String,
  currentSubdepartment: String,
  assignedToSubdepartment: String,
  forwardedToSubdepartment: String,
  
  // For assignment to requester
  assignedToRequesterId: mongoose.Schema.Types.ObjectId,
  assignedToRequesterName: String,
  assignedToRequesterEmail: String,
  assignedToRequesterSubdepartment: String,
  assignedAt: Date,
  
  completionDetails: {
    completedBy: {
      id: String,
      name: String,
      role: String,
      department: String,
      subdepartment: String
    },
    completionNotes: String,
    completedAt: Date,
    attachments: [String]
  },
  
  status: { 
    type: String, 
    default: 'pending'
  },
  
  visibleToRequester: { type: Boolean, default: true },
  visibleToApprover: { type: Boolean, default: false },
  
  dashboardCategory: { 
    type: String, 
    enum: ['recent', 'pending', 'in-review', 'forwarded', 'completed', 'rejected', 'returned'],
    default: 'recent'
  },
  
  approvalHistory: [{
    department: String,   
    subdepartment: String,
    action: String,
    comment: String,
    decidedBy: {
      id: { type: String, required: true },
      name: String,
      role: String,
      department: String,
      subdepartment: String
    },
    targetSubdepartment: String,
    assignedToName: String,
    timestamp: { type: Date, default: Date.now }
  }],
  
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

// ============ NEW: COMPLAINT SCHEMA ============
const complaintSchema = new mongoose.Schema({
  // Complaint details
  title: { type: String, default: 'Customer Complaint' },
  description: { type: String, required: true },
  category: { type: String, default: 'general' },
  
  // Requester information
  requesterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  requesterName: { type: String, required: true },
  requesterEmail: { type: String, required: true },
  requesterEmployeeId: String,
  requesterDepartment: { type: String, required: true },
  requesterSubdepartment: { type: String, required: true },
  
  // Assignment information
  assignedToDepartment: { type: String, required: true }, // The department that handles the complaint
  assignedToSubdepartment: { type: String, required: true }, // The sub-department that handles the complaint
  assignedToUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  assignedToName: String,
  assignedToEmail: String,
  assignedAt: Date,
  
  // Resolution information
  status: { 
    type: String, 
    enum: ['pending', 'in-progress', 'resolved', 'closed', 'reopened'],
    default: 'pending' 
  },
  priority: { 
    type: String, 
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium' 
  },
  
  resolution: {
    resolvedBy: {
      id: mongoose.Schema.Types.ObjectId,
      name: String,
      role: String,
      department: String,
      subdepartment: String
    },
    resolutionNotes: String,
    resolvedAt: Date,
    attachments: [String]
  },
  
  // History and tracking
  history: [{
    action: { type: String, required: true },
    description: String,
    changedBy: {
      id: mongoose.Schema.Types.ObjectId,
      name: String,
      role: String,
      department: String,
      subdepartment: String
    },
    oldStatus: String,
    newStatus: String,
    timestamp: { type: Date, default: Date.now }
  }],
  
  comments: [{
    userId: mongoose.Schema.Types.ObjectId,
    userName: String,
    userRole: String,
    userDepartment: String,
    userSubdepartment: String,
    comment: String,
    isInternal: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now }
  }],
  
  // Visibility settings
  visibleToRequester: { type: Boolean, default: true },
  visibleToDepartment: { type: Boolean, default: true }, // Visible to the department head
  visibleToAllDepartments: { type: Boolean, default: true }, // Visible to all 5 head departments
  
  // Metadata
  referenceNumber: { type: String, unique: true },
  estimatedResolutionDate: Date,
  actualResolutionDate: Date,
  
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});
// ============ MODELS ============
const User = mongoose.model('User', userSchema);
const Request = mongoose.model('Request', requestSchema);
const Notification = mongoose.model('Notification', notificationSchema);
const Complaint = mongoose.model('Complaint', complaintSchema); // Added
// ============ AUDIT LOGGING SYSTEM ============
class AuditLogger {
  constructor() {
    this.logsDir = path.join(__dirname, 'security-logs');
    this.auditLogsDir = path.join(this.logsDir, 'audit');
    this.authLogsDir = path.join(this.logsDir, 'auth');
    this.apiLogsDir = path.join(this.logsDir, 'api');
    
    [this.logsDir, this.auditLogsDir, this.authLogsDir, this.apiLogsDir].forEach(dir => {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    });
  }
  
  async log(entry) {
    const timestamp = new Date().toISOString();
    const date = timestamp.split('T')[0];
    
    const logEntry = {
      ...entry,
      timestamp,
      serverId: require('os').hostname()
    };
    
    let logDir;
    if (entry.type === 'auth') logDir = this.authLogsDir;
    else if (entry.type === 'api') logDir = this.apiLogsDir;
    else logDir = this.auditLogsDir;
    
    const logFile = path.join(logDir, `security-${date}.log`);
    fs.appendFileSync(logFile, JSON.stringify(logEntry) + '\n');
    
    if (process.env.NODE_ENV !== 'production') {
      console.log(`🔒 [AUDIT] ${entry.action} - ${entry.user || 'anonymous'} - ${entry.status}`);
    }
  }
  
  async query(filters = {}) {
    const entries = [];
    const date = filters.date || new Date().toISOString().split('T')[0];
    
    const logFiles = [
      path.join(this.auditLogsDir, `security-${date}.log`),
      path.join(this.authLogsDir, `security-${date}.log`),
      path.join(this.apiLogsDir, `security-${date}.log`)
    ];
    
    for (const logFile of logFiles) {
      if (fs.existsSync(logFile)) {
        const lines = fs.readFileSync(logFile, 'utf8').split('\n').filter(Boolean);
        lines.forEach(line => {
          try {
            const entry = JSON.parse(line);
            let match = true;
            if (filters.user && entry.user !== filters.user) match = false;
            if (filters.action && !entry.action.includes(filters.action)) match = false;
            if (filters.status && entry.status !== filters.status) match = false;
            if (match) entries.push(entry);
          } catch (e) {}
        });
      }
    }
    
    return entries.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  }
}

const auditLogger = new AuditLogger();

// Audit middleware
const audit = (action) => {
  return async (req, res, next) => {
    const originalJson = res.json;
    res.json = function(data) {
      auditLogger.log({
        type: 'api',
        action,
        user: req.user?.email || 'anonymous',
        userId: req.user?._id,
        role: req.user?.role,
        ip: req.ip,
        method: req.method,
        path: req.path,
        status: data.success ? 'success' : 'failure',
        responseCode: res.statusCode,
        userAgent: req.get('user-agent'),
        requestBody: sanitizeSensitiveData(req.body),
        responseData: sanitizeSensitiveData(data),
        duration: Date.now() - req._startTime
      });
      return originalJson.call(this, data);
    };
    next();
  };
};
// ============ ENHANCED AUTHENTICATION ============
const securityUserSchema = new mongoose.Schema({
  passwordHistory: [{
    password: String,
    changedAt: { type: Date, default: Date.now }
  }],
  passwordChangedAt: Date,
  loginAttempts: { type: Number, default: 0 },
  lockUntil: Date,
  twoFactorSecret: String,
  twoFactorEnabled: { type: Boolean, default: false },
  trustedDevices: [{
    deviceId: String,
    userAgent: String,
    lastUsed: Date
  }],
  refreshTokens: [{
    token: String,
    expiresAt: Date,
    deviceInfo: String
  }],
  lastLogin: Date,
  lastLoginIp: String,
  accountRecoveryEmail: String,
  recoveryTokens: [{
    token: String,
    expiresAt: Date,
    used: { type: Boolean, default: false }
  }]
});

// Add security fields to existing User schema
Object.keys(securityUserSchema.paths).forEach(path => {
  if (!User.schema.paths[path]) {
    User.schema.add({ [path]: securityUserSchema.paths[path] });
  }
});
// ============ AUTHENTICATION MIDDLEWARE ============
async function authenticateToken(req, res, next) {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    if (!token) {
      auditLogger.log({ type: 'auth', action: 'AUTH_FAILED', ip: req.ip, status: 'failure', reason: 'No token provided' });
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    
    const decoded = jwt.verify(token, SECURITY_CONFIG.jwtSecret);
    const user = await User.findById(decoded.id);
    
    if (!user || user.status !== 'active') {
      return res.status(403).json({ success: false, message: 'User account is disabled or not found' });
    }
    
    if (user.passwordChangedAt) {
      const tokenIssuedAt = decoded.iat * 1000;
      if (user.passwordChangedAt.getTime() > tokenIssuedAt) {
        return res.status(401).json({ success: false, message: 'Password was changed. Please login again.' });
      }
    }
    
    req.user = decoded;
    req.userId = decoded.id;
    next();
  } catch (error) {
    auditLogger.log({ type: 'auth', action: 'TOKEN_INVALID', ip: req.ip, status: 'failure', reason: error.message });
    
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Token expired', code: 'TOKEN_EXPIRED' });
    }
    return res.status(403).json({ success: false, message: 'Invalid token' });
  }
}

// ============ ROLE-BASED ACCESS CONTROL ============
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    
    if (!roles.includes(req.user.role)) {
      auditLogger.log({
        type: 'auth',
        action: 'UNAUTHORIZED_ACCESS',
        userId: req.user.id,
        user: req.user.email,
        role: req.user.role,
        path: req.path,
        status: 'failure',
        reason: `Insufficient permissions. Required: ${roles.join(', ')}`
      });
      return res.status(403).json({ success: false, message: 'You do not have permission to access this resource' });
    }
    
    next();
  };
};


// ============ END OF FILE UPLOAD CONFIGURATION ============

// ============ NOTIFICATION HELPER FUNCTIONS ============
async function createNotification(data) {
  try {
    const notification = await Notification.create(data);
    console.log(`🔔 Notification created: ${notification.title}`);
    return notification;
  } catch (error) {
    console.error('❌ Error creating notification:', error.message);
    return null;
  }
}

// ============ NEW: COMPLAINT NOTIFICATION FUNCTIONS ============
async function notifyOnComplaintSubmission(complaint, requester) {
  try {
    // Notify the requester
    await createNotification({
      userId: requester._id,
      userEmail: requester.email,
      type: 'complaint_submitted',
      title: 'Complaint Submitted Successfully',
      message: `Your complaint (${complaint.referenceNumber}) has been submitted successfully to ${complaint.assignedToSubdepartment} sub-department.`,
      complaintId: complaint._id,
      complaintTitle: complaint.title,
      priority: complaint.priority === 'urgent' || complaint.priority === 'high' ? 'high' : 'medium',
      actionable: true,
      actionLink: `/complaints/${complaint._id}`
    });
    
    console.log(`📧 Complaint submission notification sent to requester: ${requester.email}`);
    
    // Notify approvers in the assigned sub-department
    const approvers = await User.find({
      department: complaint.assignedToDepartment,
      subdepartment: complaint.assignedToSubdepartment,
      role: 'approver',
      status: 'active'
    });
    
    console.log(`🔔 Notifying ${approvers.length} approvers in ${complaint.assignedToSubdepartment} about new complaint`);
    
    const notificationPromises = approvers.map(async (approver) => {
      await createNotification({
        userId: approver._id,
        userEmail: approver.email,
        type: 'complaint_submitted',
        title: 'New Complaint in Your Sub-department',
        message: `New complaint (${complaint.referenceNumber}) submitted by ${complaint.requesterName} from ${complaint.requesterDepartment}/${complaint.requesterSubdepartment}`,
        complaintId: complaint._id,
        complaintTitle: complaint.title,
        requesterName: complaint.requesterName,
        priority: complaint.priority === 'urgent' || complaint.priority === 'high' ? 'high' : 'medium',
        actionable: true,
        actionLink: `/complaints/${complaint._id}`
      });
    });
    
    await Promise.all(notificationPromises);
    
    // Notify department heads (all 5 head departments)
    const departmentHeads = await User.find({
      subdepartment: 'HEAD',
      role: 'head',
      status: 'active'
    });
    
    console.log(`🔔 Notifying ${departmentHeads.length} department heads about new complaint`);
    
    const headNotificationPromises = departmentHeads.map(async (head) => {
      await createNotification({
        userId: head._id,
        userEmail: head.email,
        type: 'complaint_submitted',
        title: 'New Customer Complaint Submitted',
        message: `New complaint (${complaint.referenceNumber}) submitted in ${complaint.assignedToDepartment} department.`,
        complaintId: complaint._id,
        complaintTitle: complaint.title,
        priority: complaint.priority === 'urgent' || complaint.priority === 'high' ? 'high' : 'medium',
        actionable: true,
        actionLink: `/complaints/${complaint._id}`
      });
    });
    
    await Promise.all(headNotificationPromises);
    
  } catch (error) {
    console.error('❌ Error notifying on complaint submission:', error.message);
  }
}

async function notifyOnComplaintAssignment(complaint, assignedBy, assignedTo) {
  try {
    // Notify the assigned staff
    await createNotification({
      userId: assignedTo._id,
      userEmail: assignedTo.email,
      type: 'complaint_assigned',
      title: 'Complaint Assigned to You',
      message: `Complaint (${complaint.referenceNumber}) has been assigned to you by ${assignedBy.name}`,
      complaintId: complaint._id,
      complaintTitle: complaint.title,
      assignedStaffName: assignedBy.name,
      priority: complaint.priority === 'urgent' || complaint.priority === 'high' ? 'high' : 'medium',
      actionable: true,
      actionLink: `/complaints/${complaint._id}`
    });
    
    // Notify the original requester
    const requester = await User.findById(complaint.requesterId);
    if (requester) {
      await createNotification({
        userId: requester._id,
        userEmail: requester.email,
        type: 'complaint_assigned',
        title: 'Your Complaint Has Been Assigned',
        message: `Your complaint (${complaint.referenceNumber}) has been assigned to ${assignedTo.name} for resolution.`,
        complaintId: complaint._id,
        complaintTitle: complaint.title,
        assignedStaffName: assignedTo.name,
        priority: complaint.priority === 'urgent' || complaint.priority === 'high' ? 'high' : 'medium',
        actionable: true,
        actionLink: `/complaints/${complaint._id}`
      });
    }
    
    console.log(`📧 Complaint assignment notifications sent`);
    
  } catch (error) {
    console.error('❌ Error notifying on complaint assignment:', error.message);
  }
}

async function notifyOnComplaintStatusUpdate(complaint, updatedBy, oldStatus, newStatus) {
  try {
    // Notify the requester
    const requester = await User.findById(complaint.requesterId);
    if (requester) {
      await createNotification({
        userId: requester._id,
        userEmail: requester.email,
        type: 'complaint_status_updated',
        title: `Complaint Status Updated to ${newStatus}`,
        message: `Your complaint (${complaint.referenceNumber}) status has been updated from ${oldStatus} to ${newStatus} by ${updatedBy.name}.`,
        complaintId: complaint._id,
        complaintTitle: complaint.title,
        priority: 'medium',
        actionable: true,
        actionLink: `/complaints/${complaint._id}`
      });
    }
    
    // Notify assigned staff if different from updater
    if (complaint.assignedToUserId && complaint.assignedToUserId.toString() !== updatedBy._id.toString()) {
      const assignedStaff = await User.findById(complaint.assignedToUserId);
      if (assignedStaff) {
        await createNotification({
          userId: assignedStaff._id,
          userEmail: assignedStaff.email,
          type: 'complaint_status_updated',
          title: `Complaint Status Updated to ${newStatus}`,
          message: `Complaint (${complaint.referenceNumber}) status updated by ${updatedBy.name}.`,
          complaintId: complaint._id,
          complaintTitle: complaint.title,
          priority: 'medium',
          actionable: true,
          actionLink: `/complaints/${complaint._id}`
        });
      }
    }
    
    // If resolved, send special notification
    if (newStatus === 'resolved') {
      if (requester) {
        await createNotification({
          userId: requester._id,
          userEmail: requester.email,
          type: 'complaint_resolved',
          title: 'Complaint Resolved',
          message: `Your complaint (${complaint.referenceNumber}) has been resolved by ${updatedBy.name}.`,
          complaintId: complaint._id,
          complaintTitle: complaint.title,
          priority: 'medium',
          actionable: true,
          actionLink: `/complaints/${complaint._id}`
        });
      }
    }
    
    console.log(`📧 Complaint status update notifications sent`);
    
  } catch (error) {
    console.error('❌ Error notifying on complaint status update:', error.message);
  }
}

async function notifyRequesterOnStatusChange(request, action, decidedBy) {
  try {
    const requester = await User.findById(request.requesterId);
    if (!requester) {
      console.log(`❌ Requester not found for notification: ${request.requesterId}`);
      return;
    }

    let notificationType, title, message;
    
    switch (action) {
      case 'approved':
        notificationType = 'request_approved';
        title = 'Request Approved';
        message = `Your request "${request.formName}" has been approved by ${decidedBy.name} (${decidedBy.subdepartment})`;
        break;
        
      case 'rejected':
        notificationType = 'request_rejected';
        title = 'Request Rejected';
        message = `Your request "${request.formName}" has been rejected by ${decidedBy.name} (${decidedBy.subdepartment})`;
        break;
        
      case 'returned':
        notificationType = 'request_returned';
        title = 'Request Returned for Modification';
        message = `Your request "${request.formName}" has been returned by ${decidedBy.name} (${decidedBy.subdepartment}) for modifications`;
        break;
        
      case 'completed':
        notificationType = 'request_completed';
        title = 'Request Completed';
        message = `Your request "${request.formName}" has been completed by ${decidedBy.name} (${decidedBy.subdepartment})`;
        break;
        
      case 'forwarded':
        notificationType = 'request_forwarded';
        title = 'Request Forwarded';
        message = `Your request "${request.formName}" has been forwarded to ${request.forwardedToSubdepartment} sub-department`;
        break;
        
      case 'assigned_to_requester':
        notificationType = 'request_assigned_to_requester';
        title = 'Request Assigned to Requester';
        message = `Your request "${request.formName}" has been assigned to ${decidedBy.assignedToName || 'a requester'} from ${decidedBy.subdepartment} and marked as completed`;
        break;
        
      case 'activated':
        notificationType = 'request_activated';
        title = 'Request Under Review';
        message = `Your request "${request.formName}" is now being reviewed by ${decidedBy.subdepartment} sub-department`;
        break;
        
      case 'resubmitted':
        notificationType = 'info';
        title = 'Request Resubmitted';
        message = `Your request "${request.formName}" has been updated and resubmitted`;
        break;
        
      default:
        notificationType = 'info';
        title = 'Request Status Updated';
        message = `Your request "${request.formName}" status has been updated`;
    }
    
    await createNotification({
      userId: requester._id,
      userEmail: requester.email,
      type: notificationType,
      title: title,
      message: message,
      requestId: request._id,
      requestName: request.formName,
      approverName: decidedBy.name,
      approverSubdepartment: decidedBy.subdepartment,
      targetSubdepartment: request.forwardedToSubdepartment,
      assignedRequesterName: decidedBy.assignedToName,
      priority: request.priority === 'urgent' || request.priority === 'high' ? 'high' : 'medium',
      actionable: true,
      actionLink: `/requests/${request._id}`
    });
    
    console.log(`📧 Notification sent to requester: ${requester.email}`);
  } catch (error) {
    console.error('❌ Error notifying requester:', error.message);
  }
}

async function notifyRequesterOnAssignment(request, assignedBy, assignedRequester) {
  try {
    console.log(`🔔 Notifying requester ${assignedRequester.name} about assignment...`);
    
    await createNotification({
      userId: assignedRequester._id,
      userEmail: assignedRequester.email,
      type: 'request_assigned_to_requester',
      title: 'Request Assigned to You',
      message: `A request "${request.formName}" has been assigned to you by ${assignedBy.name} (${assignedBy.subdepartment}) and marked as completed`,
      requestId: request._id,
      requestName: request.formName,
      requesterName: request.requesterName,
      approverName: assignedBy.name,
      approverSubdepartment: assignedBy.subdepartment,
      priority: request.priority === 'urgent' || request.priority === 'high' ? 'high' : 'medium',
      actionable: true,
      actionLink: `/requests/${request._id}`,
      metadata: {
        assignedBy: assignedBy.name,
        department: request.requesterDepartment,
        subdepartment: request.requesterSubdepartment,
        priority: request.priority,
        completed: true
      }
    });
    
    console.log(`✅ Assignment notification sent to requester: ${assignedRequester.email}`);
  } catch (error) {
    console.error('❌ Error notifying requester:', error.message);
  }
}

async function notifyApproverOnNewRequest(request) {
  try {
    console.log(`🔔 Notifying approvers in ${request.requesterSubdepartment} about new request`);
    
    const approvers = await User.find({
      department: request.requesterDepartment,
      subdepartment: request.requesterSubdepartment,
      role: 'approver',
      status: 'active'
    });
    
    console.log(`   • Found ${approvers.length} approvers in ${request.requesterSubdepartment} sub-department`);
    
    if (!approvers || approvers.length === 0) {
      console.error(`❌ No approvers found in "${request.requesterSubdepartment}" sub-department!`);
      return;
    }
    
    const notificationPromises = approvers.map(async (approver) => {
      const notificationData = {
        userId: approver._id,
        userEmail: approver.email,
        type: 'request_submitted',
        title: 'New Request in Your Sub-department',
        message: `${request.requesterName} from ${request.requesterDepartment}/${request.requesterSubdepartment} submitted a new request: "${request.formName}"`,
        requestId: request._id,
        requestName: request.formName,
        requesterName: request.requesterName,
        priority: request.priority === 'urgent' || request.priority === 'high' ? 'high' : 'medium',
        actionable: true,
        actionLink: `/approver/pending/${request._id}`,
        metadata: {
          department: request.requesterDepartment,
          subdepartment: request.requesterSubdepartment,
          priority: request.priority,
          formType: request.formType
        }
      };
      
      const notification = await createNotification(notificationData);
      return notification;
    });
    
    await Promise.all(notificationPromises);
    console.log(`✅ Created notifications for ${request.requesterSubdepartment} sub-department approvers`);
    
  } catch (error) {
    console.error('❌ Error notifying approvers:', error.message);
  }
}

async function notifyTargetSubdepartmentOnForward(request, targetSubdepartment, forwardedBy) {
  try {
    console.log(`🔔 [NOTIFY-TARGET-SUBDEPT] Forwarding to: "${targetSubdepartment}"`);
    
    const targetApprovers = await User.find({
      department: forwardedBy.department,
      subdepartment: targetSubdepartment,
      role: 'approver',
      status: 'active'
    });
    
    console.log(`   • Found ${targetApprovers.length} approvers in ${targetSubdepartment} sub-department`);
    
    if (!targetApprovers || targetApprovers.length === 0) {
      console.error(`❌ No approvers found in "${targetSubdepartment}" sub-department!`);
      return;
    }
    
    const notificationPromises = targetApprovers.map(async (approver) => {
      const notificationData = {
        userId: approver._id,
        userEmail: approver.email,
        type: 'request_forwarded',
        title: 'Request Forwarded to Your Sub-department',
        message: `A request "${request.formName}" has been forwarded to ${targetSubdepartment} sub-department by ${forwardedBy.name} from ${forwardedBy.subdepartment}`,
        requestId: request._id,
        requestName: request.formName,
        requesterName: request.requesterName,
        targetSubdepartment: targetSubdepartment,
        priority: 'high',
        actionable: true,
        actionLink: `/approver/pending/${request._id}`,
        metadata: {
          fromSubdepartment: request.requesterSubdepartment,
          forwardedBy: forwardedBy.name,
          originalSubdepartment: forwardedBy.subdepartment
        }
      };
      
      const notification = await createNotification(notificationData);
      return notification;
    });
    
    await Promise.all(notificationPromises);
    console.log(`✅ Created notifications for ${targetSubdepartment} sub-department approvers`);
    
  } catch (error) {
    console.error('❌ Error in notifyTargetSubdepartmentOnForward:', error.message);
  }
}
// ✅ NEW: Notify department heads about new complaints
// ✅ FIXED: Notify ONLY the department head of the complaint's department
async function notifyHeadDepartmentsOnNewComplaint(complaint) {
  try {
    console.log(`🔔 [HEAD DEPT NOTIFY] Sending complaint notification to ${complaint.assignedToDepartment} department head`);
    
    // Get ONLY the department head of the complaint's department
    const departmentHead = await User.findOne({
      department: complaint.assignedToDepartment, // Only this department
      subdepartment: 'HEAD',
      role: 'head',
      status: 'active'
    });
    
    if (departmentHead) {
      console.log(`   Found department head: ${departmentHead.name} for ${complaint.assignedToDepartment}`);
      
      // Create notification for the specific department head
      await createNotification({
        userId: departmentHead._id,
        userEmail: departmentHead.email,
        type: 'complaint_submitted',
        title: 'New Customer Complaint Submitted',
        message: `New complaint (${complaint.referenceNumber}) submitted in ${complaint.assignedToDepartment} department, ${complaint.assignedToSubdepartment} sub-department.`,
        complaintId: complaint._id,
        complaintTitle: complaint.title || 'Customer Complaint',
        priority: complaint.priority === 'urgent' || complaint.priority === 'high' ? 'high' : 'medium',
        requesterName: complaint.requesterName,
        requesterEmail: complaint.requesterEmail,
        assignedToSubdepartment: complaint.assignedToSubdepartment,
        assignedToDepartment: complaint.assignedToDepartment, // Add this field
        actionable: true,
        actionLink: `/complaints/${complaint._id}`
      });
      
      console.log(`✅ Notification sent to ${departmentHead.name} (${complaint.assignedToDepartment} Head)`);
    } else {
      console.log(`❌ No department head found for ${complaint.assignedToDepartment} department`);
    }
    
  } catch (error) {
    console.error('❌ Error notifying department head:', error.message);
  }
}
// ✅ NEW: Notify department heads when complaint is resolved
// ✅ FIXED: Notify ONLY the department head whose complaint was resolved
async function notifyHeadDepartmentsOnComplaintResolved(complaint, resolvedBy) {
  try {
    console.log(`🔔 [HEAD DEPT RESOLVED] Notifying ${complaint.assignedToDepartment} head about resolved complaint ${complaint.referenceNumber}`);

    const departmentHead = await User.findOne({
      department: complaint.assignedToDepartment,
      subdepartment: 'HEAD',
      role: 'head',
      status: 'active'
    });

    if (departmentHead) {
      await createNotification({
        userId: departmentHead._id,
        userEmail: departmentHead.email,
        type: 'complaint_resolved',
        title: 'Complaint Resolved',
        message: `Complaint (${complaint.referenceNumber}) in ${complaint.assignedToDepartment}/${complaint.assignedToSubdepartment} has been resolved by ${resolvedBy.name}.`,
        complaintId: complaint._id,
        complaintTitle: complaint.title || 'Customer Complaint',
        priority: 'medium',
        actionable: true,
        actionLink: `/complaints/${complaint._id}`
      });

      console.log(`✅ Notification sent to ${departmentHead.name} (${complaint.assignedToDepartment} Head)`);
    } else {
      console.log(`❌ No department head found for ${complaint.assignedToDepartment}`);
    }
  } catch (error) {
    console.error('❌ Error notifying department head on resolution:', error.message);
  }
}


// Department structure for validation
const departmentStructure = {
  'IAS': ['HEAD', 'CGP', 'AEAD', 'CACDD', 'CAC', 'GPSEC'],
  'DG': ['HEAD', 'CAD', 'PLDC', 'BDPDC', 'OSC', 'OTSC', 'CEC'],
  'IWIS': ['HEAD', 'CDD', 'CIC'],
  'ISS': ['HEAD', 'CSD'],
  'DPIS': ['HEAD', 'PRD', 'NPD', 'IC', 'AS']
};


// ============ HEALTH CHECK ============
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    time: new Date().toISOString(),
    database: mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected',
    service: 'INSA Workflow System',
    version: '1.0.0'
  });
});
// ============ NOTIFICATION API ENDPOINTS ============
app.get('/api/notifications/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const { limit = 50, status } = req.query;
    
    let query = { userId: userId };
    if (status && status !== 'all') query.status = status;
    
    const notifications = await Notification.find(query)
      .sort({ createdAt: -1 })
      .limit(parseInt(limit));
    
    const unreadCount = await Notification.countDocuments({ userId: userId, status: 'unread' });
    const totalCount = await Notification.countDocuments({ userId: userId });
    
    res.json({
      success: true,
      data: notifications,
      counts: { unread: unreadCount, total: totalCount }
    });
  } catch (error) {
    console.error('❌ Error fetching notifications:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get('/api/notifications/unread-count/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const count = await Notification.countDocuments({ userId: userId, status: 'unread' });
    res.json({ success: true, count: count });
  } catch (error) {
    console.error('❌ Error counting notifications:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

app.post('/api/notifications/mark-read', async (req, res) => {
  try {
    const { userId, notificationIds } = req.body;
    let query = { userId: userId };
    
    if (notificationIds && notificationIds.length > 0) {
      query._id = { $in: notificationIds.map(id => new mongoose.Types.ObjectId(id)) };
    }
    
    const result = await Notification.updateMany(
      query,
      { $set: { status: 'read', readAt: new Date() } }
    );
    
    res.json({
      success: true,
      message: `Marked ${result.modifiedCount} notifications as read`,
      modifiedCount: result.modifiedCount
    });
  } catch (error) {
    console.error('❌ Error marking notifications as read:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

app.post('/api/notifications/clear-all', async (req, res) => {
  try {
    const { userId } = req.body;
    const result = await Notification.deleteMany({ userId: userId });
    res.json({
      success: true,
      message: `Cleared ${result.deletedCount} notifications`,
      deletedCount: result.deletedCount
    });
  } catch (error) {
    console.error('❌ Error clearing notifications:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});
// 🚨 TEMPORARY – CHECK USER PASSWORD STATUS
app.get('/api/debug/user/:empId', async (req, res) => {
  try {
    const user = await User.findOne({ employeeId: req.params.empId });
    if (!user) return res.json({ exists: false });
    res.json({
      exists: true,
      employeeId: user.employeeId,
      name: user.name,
      role: user.role,
      passwordStartsWith$2b: user.password?.startsWith('$2b$') || false,
      passwordLength: user.password?.length || 0,
      status: user.status
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============ NEW: COMPLAINT API ENDPOINTS ============

// 1. Submit a new complaint - SIMPLIFIED WORKING VERSION
app.post('/api/complaints/submit', async (req, res) => {
  try {
    const { description, priority, user } = req.body;
    
    console.log('📝 Complaint submission from:', user?.email);
    console.log('📝 Request body:', req.body);
    
    // Validate required fields
    if (!description || !description.trim()) {
      return res.status(400).json({ 
        success: false, 
        message: 'Complaint description is required' 
      });
    }
    
    if (!user || !user.email) {
      return res.status(400).json({ 
        success: false, 
        message: 'User information is required' 
      });
    }
    
    // Get or create requester
    let requester = await User.findOne({ email: user.email });
    
    if (!requester) {
      console.log('👤 Creating new user for complaint submission');
      requester = await User.create({
        name: user.name || 'Anonymous',
        email: user.email,
        employeeId: user.employeeId || `EMP-${Date.now().toString().slice(-6)}`,
        role: 'requester',
        department: user.department || 'IAS',
        subdepartment: user.subdepartment || 'CGP',
        status: 'active',
        phone: user.phone || '',
        password: 'default123'
      });
    }
    
    // Validate requester has department and subdepartment
    const finalDepartment = requester.department || user.department || 'IAS';
    const finalSubdepartment = requester.subdepartment || user.subdepartment || 'CGP';
    
    console.log('📍 Complaint destination:', {
      department: finalDepartment,
      subdepartment: finalSubdepartment
    });
    
    // Create a simple complaint object - NO PRE-SAVE HOOK INITIALLY
    const complaintData = {
      title: 'Customer Complaint',
      description: description.trim(),
      category: 'general',
      priority: priority || 'medium',
      
      // Requester information
      requesterId: requester._id,
      requesterName: requester.name,
      requesterEmail: requester.email,
      requesterEmployeeId: requester.employeeId,
      requesterDepartment: finalDepartment,
      requesterSubdepartment: finalSubdepartment,
      
      // Assignment - goes to requester's sub-department
      assignedToDepartment: finalDepartment,
      assignedToSubdepartment: finalSubdepartment,
      
      // Initial status
      status: 'pending',
      
      // Initial history entry
      history: [{
        action: 'submitted',
        description: 'Complaint submitted by requester',
        changedBy: {
          id: requester._id,
          name: requester.name,
          role: requester.role,
          department: finalDepartment,
          subdepartment: finalSubdepartment
        },
        oldStatus: 'none',
        newStatus: 'pending'
      }],
      
      // Visibility - visible to all head departments
      visibleToRequester: true,
      visibleToDepartment: true,
      visibleToAllDepartments: true
    };
    
    // Generate reference number manually (avoiding pre-save hook issues)
    const date = new Date();
    const year = date.getFullYear().toString().slice(-2);
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    
    // Get count of complaints for today
    const startOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const count = await Complaint.countDocuments({
      createdAt: { $gte: startOfDay }
    });
    
    const sequence = (count + 1).toString().padStart(4, '0');
    complaintData.referenceNumber = `COMP-${year}${month}${day}-${sequence}`;
    

// Inside POST /api/complaints/submit, after saving the complaint:
const complaint = await Complaint.create(complaintData);

console.log(`✅ Complaint created: ${complaint.referenceNumber} for ${finalSubdepartment} sub-department`);

// ✅ FIXED: Notify ONLY the relevant department head
await notifyHeadDepartmentsOnNewComplaint(complaint);
    
    // Send notifications
    try {
      // Notify the requester
      await createNotification({
        userId: requester._id,
        userEmail: requester.email,
        type: 'complaint_submitted',
        title: 'Complaint Submitted Successfully',
        message: `Your complaint (${complaint.referenceNumber}) has been submitted successfully to ${finalSubdepartment} sub-department.`,
        complaintId: complaint._id,
        complaintTitle: complaint.title,
        priority: complaint.priority === 'urgent' || complaint.priority === 'high' ? 'high' : 'medium',
        actionable: true,
        actionLink: `/complaints/${complaint._id}`
      });
      
      console.log(`📧 Complaint submission notification sent to requester: ${requester.email}`);
    } catch (notifyError) {
      console.error('⚠️ Error sending notification:', notifyError.message);
      // Continue even if notification fails
    }
    
    res.json({
      success: true,
      message: `Complaint submitted successfully to ${finalSubdepartment} sub-department! Reference: ${complaint.referenceNumber}`,
      data: complaint,
      referenceNumber: complaint.referenceNumber
    });
    
  } catch (error) {
    console.error('❌ Error submitting complaint:', error);
    res.status(500).json({ 
      success: false, 
      message: error.message || 'Failed to submit complaint'
    });
  }
});

// 2. Get complaints for a specific user (their own complaints)
app.get('/api/complaints/user/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const { status, limit = 50, page = 1 } = req.query;
    
    let query = { requesterId: userId, visibleToRequester: true };
    
    if (status && status !== 'all') {
      query.status = status;
    }
    
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const complaints = await Complaint.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));
    
    const total = await Complaint.countDocuments(query);
    
    res.json({
      success: true,
      data: complaints,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit))
      }
    });
    
  } catch (error) {
    console.error('❌ Error fetching user complaints:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 3. Get complaints for a specific department (Head Department view)
app.get('/api/complaints/department/:department', async (req, res) => {
  try {
    const { department } = req.params;
    const { status, limit = 50, page = 1, subdepartment } = req.query;
    
    // Verify it's a valid department
    if (!departmentStructure[department]) {
      return res.status(400).json({
        success: false,
        message: `Invalid department. Must be one of: ${Object.keys(departmentStructure).join(', ')}`
      });
    }
    
    let query = { 
      assignedToDepartment: department,
      visibleToAllDepartments: true 
    };
    
    if (status && status !== 'all') {
      query.status = status;
    }
    
    if (subdepartment && subdepartment !== 'all') {
      query.assignedToSubdepartment = subdepartment;
    }
    
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const complaints = await Complaint.find(query)
      .sort({ createdAt: -1, priority: -1 })
      .skip(skip)
      .limit(parseInt(limit));
    
    const total = await Complaint.countDocuments(query);
    
    // Get department statistics
    const stats = await Complaint.aggregate([
      { $match: { assignedToDepartment: department, visibleToAllDepartments: true } },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);
    
    // Get sub-department statistics
    const subdeptStats = await Complaint.aggregate([
      { $match: { assignedToDepartment: department, visibleToAllDepartments: true } },
      { $group: { 
        _id: '$assignedToSubdepartment', 
        total: { $sum: 1 },
        pending: { 
          $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } 
        },
        inProgress: { 
          $sum: { $cond: [{ $eq: ['$status', 'in-progress'] }, 1, 0] } 
        },
        resolved: { 
          $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } 
        }
      }}
    ]);
    
    res.json({
      success: true,
      data: complaints,
      department: department,
      stats: {
        byStatus: stats.reduce((acc, curr) => {
          acc[curr._id] = curr.count;
          return acc;
        }, {}),
        bySubdepartment: subdeptStats,
        total
      },
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit))
      }
    });
    
  } catch (error) {
    console.error('❌ Error fetching department complaints:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 4. Get complaints for a specific sub-department
app.get('/api/complaints/subdepartment/:department/:subdepartment', async (req, res) => {
  try {
    const { department, subdepartment } = req.params;
    const { status, limit = 50, page = 1 } = req.query;
    
    let query = { 
      assignedToDepartment: department,
      assignedToSubdepartment: subdepartment
    };
    
    if (status && status !== 'all') {
      query.status = status;
    }
    
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const complaints = await Complaint.find(query)
      .sort({ createdAt: -1, priority: -1 })
      .skip(skip)
      .limit(parseInt(limit));
    
    const total = await Complaint.countDocuments(query);
    
    // Get statistics for this sub-department
    const stats = await Complaint.aggregate([
      { $match: { 
        assignedToDepartment: department,
        assignedToSubdepartment: subdepartment 
      }},
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);
    
    res.json({
      success: true,
      data: complaints,
      department: department,
      subdepartment: subdepartment,
      stats: stats.reduce((acc, curr) => {
        acc[curr._id] = curr.count;
        return acc;
      }, {}),
      total: total,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit))
      }
    });
    
  } catch (error) {
    console.error('❌ Error fetching sub-department complaints:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 5. Update complaint status
app.put('/api/complaints/:id/update-status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, updatedBy, notes } = req.body;
    
    console.log(`📝 Updating complaint ${id} status to ${status} by ${updatedBy?.name}`);
    
    const complaint = await Complaint.findById(id);
    if (!complaint) {
      return res.status(404).json({ success: false, message: 'Complaint not found' });
    }
    
    // Check permissions - only assigned staff or department head can update
    const isAssignedStaff = complaint.assignedToUserId && 
      complaint.assignedToUserId.toString() === updatedBy?._id?.toString();
    const isDepartmentHead = updatedBy?.role === 'head' && 
  updatedBy?.subdepartment === 'HEAD' && 
  updatedBy?.department === complaint.assignedToDepartment;
const isDirectorateGeneral = updatedBy?.role === 'directorate_general';
const isSubDeptHead = updatedBy?.isSubDeptHead && 
  updatedBy?.subdepartment === complaint.assignedToSubdepartment;

 if (!isAssignedStaff && !isDepartmentHead && !isDirectorateGeneral && !isSubDeptHead && updatedBy?.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to update this complaint status'
      });
    }
    
    const oldStatus = complaint.status;
    
    // Add to history
    complaint.history.push({
      action: 'status_update',
      description: notes || `Status changed from ${oldStatus} to ${status}`,
      changedBy: {
        id: updatedBy._id,
        name: updatedBy.name,
        role: updatedBy.role,
        department: updatedBy.department,
        subdepartment: updatedBy.subdepartment
      },
      oldStatus: oldStatus,
      newStatus: status
    });
    
    // Update status
    complaint.status = status;
    complaint.updatedAt = new Date();
    
    // If resolved, set resolution details
    if (status === 'resolved') {
      complaint.resolution = {
        resolvedBy: {
          id: updatedBy._id,
          name: updatedBy.name,
          role: updatedBy.role,
          department: updatedBy.department,
          subdepartment: updatedBy.subdepartment
        },
        resolutionNotes: notes || 'Complaint resolved',
        resolvedAt: new Date()
      };
      complaint.actualResolutionDate = new Date();
    }
    
    // Inside PUT /api/complaints/:id/update-status, after status update:
await complaint.save();

// Send notifications
await notifyOnComplaintStatusUpdate(complaint, updatedBy, oldStatus, status);

// ✅ ALSO notify department heads about status changes
if (status === 'resolved' || status === 'closed') {
  await notifyHeadDepartmentsOnComplaintResolved(complaint, updatedBy);
}
    
    res.json({
      success: true,
      message: `Complaint status updated to ${status}`,
      data: complaint
    });
    
  } catch (error) {
    console.error('❌ Error updating complaint status:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 6. Assign complaint to staff
app.put('/api/complaints/:id/assign', async (req, res) => {
  try {
    const { id } = req.params;
    const { assignedToUserId, assignedBy, notes } = req.body;
    
    console.log(`👤 Assigning complaint ${id} to user ${assignedToUserId} by ${assignedBy?.name}`);
    
    const complaint = await Complaint.findById(id);
    if (!complaint) {
      return res.status(404).json({ success: false, message: 'Complaint not found' });
    }
    
    // Check permissions - only department head or sub-department head can assign
 const isDepartmentHead = assignedBy?.role === 'head' && 
  assignedBy?.subdepartment === 'HEAD' && 
  assignedBy?.department === complaint.assignedToDepartment;
const isDirectorateGeneral = assignedBy?.role === 'directorate_general';
const isSubDeptHead = assignedBy?.isSubDeptHead && 
  assignedBy?.subdepartment === complaint.assignedToSubdepartment;
  
if (!isDepartmentHead && !isDirectorateGeneral && !isSubDeptHead && assignedBy?.role !== 'admin') {
  return res.status(403).json({
    success: false,
    message: 'Only department heads, directorate general, or sub-department heads can assign complaints'
  });
}

    
    // Get the staff to assign
    const assignedTo = await User.findById(assignedToUserId);
    if (!assignedTo) {
      return res.status(404).json({ success: false, message: 'Staff member not found' });
    }
    
    // Verify staff is in the same department/sub-department
    if (assignedTo.department !== complaint.assignedToDepartment || 
        assignedTo.subdepartment !== complaint.assignedToSubdepartment) {
      return res.status(400).json({
        success: false,
        message: 'Staff must be in the same department and sub-department as the complaint'
      });
    }
    
    const oldAssignee = complaint.assignedToName;
    
    // Update assignment
    complaint.assignedToUserId = assignedTo._id;
    complaint.assignedToName = assignedTo.name;
    complaint.assignedToEmail = assignedTo.email;
    complaint.assignedAt = new Date();
    complaint.status = 'in-progress';
    complaint.updatedAt = new Date();
    
    // Add to history
    complaint.history.push({
      action: 'assigned',
      description: notes || `Assigned from ${oldAssignee || 'unassigned'} to ${assignedTo.name}`,
      changedBy: {
        id: assignedBy._id,
        name: assignedBy.name,
        role: assignedBy.role,
        department: assignedBy.department,
        subdepartment: assignedBy.subdepartment
      },
      oldStatus: complaint.status,
      newStatus: 'in-progress'
    });
    
    await complaint.save();
    
    // Send notifications
    await notifyOnComplaintAssignment(complaint, assignedBy, assignedTo);
    
    res.json({
      success: true,
      message: `Complaint assigned to ${assignedTo.name}`,
      data: complaint
    });
    
  } catch (error) {
    console.error('❌ Error assigning complaint:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 7. Add comment to complaint
// In the POST /api/complaints/:id/add-comment endpoint, modify it to send notifications:
app.post('/api/complaints/:id/add-comment', async (req, res) => {
  try {
    const { id } = req.params;
    const { comment, userId, isInternal = false } = req.body;
    
    console.log(`💬 Adding comment to complaint ${id} by user ${userId}`);
    
    const complaint = await Complaint.findById(id);
    if (!complaint) {
      return res.status(404).json({ success: false, message: 'Complaint not found' });
    }
    
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    
    // Check permissions
const isRequester = complaint.requesterId.toString() === userId;
const isAssignedStaff = complaint.assignedToUserId && 
  complaint.assignedToUserId.toString() === userId;
const isDepartmentHead = user.role === 'head' && 
  user.subdepartment === 'HEAD' && 
  user.department === complaint.assignedToDepartment;
const isDirectorateGeneral = user.role === 'directorate_general';
const isSubDeptHead = user.isSubDeptHead && 
  user.subdepartment === complaint.assignedToSubdepartment;
    
if (!isRequester && !isAssignedStaff && !isDepartmentHead && !isDirectorateGeneral && !isSubDeptHead && user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to comment on this complaint'
      });
    }
    
    // Add comment
    complaint.comments.push({
      userId: user._id,
      userName: user.name,
      userRole: user.role,
      userDepartment: user.department,
      userSubdepartment: user.subdepartment,
      comment: comment,
      isInternal: isInternal
    });
    
    complaint.updatedAt = new Date();
    await complaint.save();
    
    // ✅ CRITICAL: SEND NOTIFICATION TO REQUESTER WHEN HEAD ADDS FEEDBACK
   // In the backend add-comment endpoint:
if (!isRequester && !isInternal) {
  console.log(`📢 Sending notification to requester about head department feedback`);
  
  await createNotification({
    userId: complaint.requesterId,
    userEmail: complaint.requesterEmail,
    type: 'info',
    title: 'Department Head Feedback Received',
    message: `${user.name} (${user.department} Head) has provided feedback on your complaint (${complaint.referenceNumber}).`,
    complaintId: complaint._id,
    complaintTitle: complaint.title || 'Customer Complaint',
    priority: complaint.priority === 'urgent' || complaint.priority === 'high' ? 'high' : 'medium',
    actionable: true,
    actionLink: `/complaints/${complaint._id}`,
    metadata: {
      feedbackFrom: user.name,
      feedbackFromRole: user.role,
      feedbackFromDepartment: user.department,
      complaintReference: complaint.referenceNumber,
      commentPreview: comment.length > 100 ? comment.substring(0, 100) + '...' : comment
    }
  });
  
  console.log(`✅ Notification sent to requester: ${complaint.requesterEmail}`);
}
    
    res.json({
      success: true,
      message: 'Comment added successfully',
      data: complaint
    });
    
  } catch (error) {
    console.error('❌ Error adding comment:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});
// 8. Get complaint details
app.get('/api/complaints/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const complaint = await Complaint.findById(id)
      .populate('requesterId', 'name email employeeId department subdepartment')
      .populate('assignedToUserId', 'name email role department subdepartment');
    
    if (!complaint) {
      return res.status(404).json({ success: false, message: 'Complaint not found' });
    }
    
    res.json({
      success: true,
      data: complaint
    });
    
  } catch (error) {
    console.error('❌ Error fetching complaint details:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 9. Get complaint statistics for a department
app.get('/api/complaints/stats/:department', async (req, res) => {
  try {
    const { department } = req.params;
    
    // Verify it's a valid department
    if (!departmentStructure[department]) {
      return res.status(400).json({
        success: false,
        message: `Invalid department. Must be one of: ${Object.keys(departmentStructure).join(', ')}`
      });
    }
    
    const totalComplaints = await Complaint.countDocuments({ 
      assignedToDepartment: department 
    });
    
    const complaintsByStatus = await Complaint.aggregate([
      { $match: { assignedToDepartment: department } },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);
    
    const complaintsBySubdepartment = await Complaint.aggregate([
      { $match: { assignedToDepartment: department } },
      { $group: { _id: '$assignedToSubdepartment', count: { $sum: 1 } } }
    ]);
    
    const complaintsByPriority = await Complaint.aggregate([
      { $match: { assignedToDepartment: department } },
      { $group: { _id: '$priority', count: { $sum: 1 } } }
    ]);
    
    // Monthly trend (last 6 months)
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
    
    const monthlyTrend = await Complaint.aggregate([
      { 
        $match: { 
          assignedToDepartment: department,
          createdAt: { $gte: sixMonthsAgo }
        } 
      },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);
    
    // Average resolution time
    const resolvedComplaints = await Complaint.find({
      assignedToDepartment: department,
      status: 'resolved',
      'resolution.resolvedAt': { $exists: true }
    });
    
    let totalResolutionTime = 0;
    let resolvedCount = 0;
    
    resolvedComplaints.forEach(complaint => {
      if (complaint.resolution.resolvedAt && complaint.createdAt) {
        const resolutionTime = complaint.resolution.resolvedAt - complaint.createdAt;
        totalResolutionTime += resolutionTime;
        resolvedCount++;
      }
    });
    
    const avgResolutionTime = resolvedCount > 0 ? totalResolutionTime / resolvedCount : 0;
    
    res.json({
      success: true,
      data: {
        department: department,
        total: totalComplaints,
        byStatus: complaintsByStatus.reduce((acc, curr) => {
          acc[curr._id] = curr.count;
          return acc;
        }, {}),
        bySubdepartment: complaintsBySubdepartment,
        byPriority: complaintsByPriority.reduce((acc, curr) => {
          acc[curr._id] = curr.count;
          return acc;
        }, {}),
        monthlyTrend: monthlyTrend.map(item => ({
          month: `${item._id.year}-${item._id.month.toString().padStart(2, '0')}`,
          count: item.count
        })),
        performance: {
          avgResolutionTime: Math.round(avgResolutionTime / (1000 * 60 * 60 * 24)), // Convert to days
          resolvedCount: resolvedCount,
          resolutionRate: totalComplaints > 0 ? (resolvedCount / totalComplaints * 100).toFixed(1) : 0
        }
      }
    });
    
  } catch (error) {
    console.error('❌ Error fetching complaint statistics:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 10. Get all complaints (admin view)
app.get('/api/complaints', async (req, res) => {
  try {
    const { department, subdepartment, status, priority, limit = 50, page = 1 } = req.query;
    
    let query = {};
    
    if (department && department !== 'all') {
      query.assignedToDepartment = department;
    }
    
    if (subdepartment && subdepartment !== 'all') {
      query.assignedToSubdepartment = subdepartment;
    }
    
    if (status && status !== 'all') {
      query.status = status;
    }
    
    if (priority && priority !== 'all') {
      query.priority = priority;
    }
    
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const complaints = await Complaint.find(query)
      .sort({ createdAt: -1, priority: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .populate('requesterId', 'name email')
      .populate('assignedToUserId', 'name email');
    
    const total = await Complaint.countDocuments(query);
    
    res.json({
      success: true,
      data: complaints,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit))
      }
    });
    
  } catch (error) {
    console.error('❌ Error fetching all complaints:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ============ FIXED: HEAD DEPARTMENT ENDPOINTS ============

// 1. Get all requests for a department (HEAD Department view) - FIXED
app.get('/api/head/requests/:department', async (req, res) => {
  try {
    const { department } = req.params;
    const { subdepartment, status, priority, limit = 100, page = 1 } = req.query;
    
    console.log(`👑 HEAD DEPARTMENT [${department}]: Fetching all requests from sub-departments`);
    
    // Verify it's a valid department
    if (!departmentStructure[department]) {
      return res.status(400).json({
        success: false,
        message: `Invalid department. Must be one of: ${Object.keys(departmentStructure).join(', ')}`
      });
    }
    
    // Get all sub-departments for this department (excluding HEAD)
    const subdepts = departmentStructure[department] || [];
    const departmentSubdepts = subdepts.filter(subdept => subdept !== 'HEAD');
    
    console.log(`   Sub-departments to fetch: ${departmentSubdepts.join(', ')}`);
    
    let query = { 
      requesterDepartment: department,
      requesterSubdepartment: { $in: departmentSubdepts }
    };
    
    if (subdepartment && subdepartment !== 'all') {
      query.requesterSubdepartment = subdepartment;
    }
    
    if (status && status !== 'all') {
      if (status === 'under-review') {
        query.status = { $regex: '^under-' };
      } else if (status === 'forwarded') {
        query.status = { $regex: '^forwarded-' };
      } else {
        query.status = status;
      }
    }
    
    if (priority && priority !== 'all') {
      query.priority = priority;
    }
    
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const requests = await Request.find(query)
      .sort({ createdAt: -1, priority: -1 })
      .skip(skip)
      .limit(parseInt(limit));
    
    const total = await Request.countDocuments(query);
    
    // Get department statistics
    const stats = await Request.aggregate([
      { $match: query },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);
    
    // Get sub-department statistics
    const subdeptStats = await Request.aggregate([
      { $match: query },
      { $group: { 
        _id: '$requesterSubdepartment', 
        total: { $sum: 1 },
        pending: { 
          $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } 
        },
        inReview: { 
          $sum: { $cond: [{ $regexMatch: { input: '$status', regex: /^under-/ } }, 1, 0] } 
        },
        completed: { 
          $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } 
        },
        rejected: { 
          $sum: { $cond: [{ $eq: ['$status', 'rejected'] }, 1, 0] } 
        },
        returned: { 
          $sum: { $cond: [{ $eq: ['$status', 'returned'] }, 1, 0] } 
        }
      }}
    ]);
    
    // Get priority statistics
    const priorityStats = await Request.aggregate([
      { $match: query },
      { $group: { _id: '$priority', count: { $sum: 1 } } }
    ]);
    
    // Get daily statistics for last 7 days
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    
    const dailyStats = await Request.aggregate([
      { 
        $match: { 
          ...query,
          createdAt: { $gte: weekAgo }
        } 
      },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
            day: { $dayOfMonth: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } }
    ]);
    
    res.json({
      success: true,
      data: requests,
      department: department,
      subdepartments: departmentSubdepts,
      stats: {
        byStatus: stats.reduce((acc, curr) => {
          acc[curr._id] = curr.count;
          return acc;
        }, {}),
        bySubdepartment: subdeptStats,
        byPriority: priorityStats.reduce((acc, curr) => {
          acc[curr._id] = curr.count;
          return acc;
        }, {}),
        dailyTrend: dailyStats.map(item => ({
          date: `${item._id.year}-${item._id.month.toString().padStart(2, '0')}-${item._id.day.toString().padStart(2, '0')}`,
          count: item.count
        })),
        total
      },
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit))
      }
    });
    
  } catch (error) {
    console.error('❌ Error fetching head department requests:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 2. Get department overview for HEAD - FIXED
app.get('/api/head/overview/:department', async (req, res) => {
  try {
    const { department } = req.params;
    
    console.log(`👑 HEAD DEPARTMENT [${department}]: Fetching overview`);
    
    // Get all sub-departments for this department (excluding HEAD)
    const subdepts = departmentStructure[department] || [];
    const departmentSubdepts = subdepts.filter(subdept => subdept !== 'HEAD');
    
    // Get total employees in all sub-departments
    const totalEmployees = await User.countDocuments({ 
      department: department,
      subdepartment: { $in: departmentSubdepts },
      status: 'active'
    });
    
    // Get active subdepartments count
    const activeSubdepts = departmentSubdepts.length;
    
    // Get total requests from all sub-departments
    const totalRequests = await Request.countDocuments({
      requesterDepartment: department,
      requesterSubdepartment: { $in: departmentSubdepts }
    });
    
    // Get pending requests
    const pendingRequests = await Request.countDocuments({
      requesterDepartment: department,
      requesterSubdepartment: { $in: departmentSubdepts },
      status: { $in: ['pending', 'under-review', 'forwarded'] }
    });
    
    // Get total complaints for all sub-departments
    const totalComplaints = await Complaint.countDocuments({
      assignedToDepartment: department,
      assignedToSubdepartment: { $in: departmentSubdepts }
    });
    
    // Get pending complaints
    const pendingComplaints = await Complaint.countDocuments({
      assignedToDepartment: department,
      assignedToSubdepartment: { $in: departmentSubdepts },
      status: { $in: ['pending', 'in-progress'] }
    });
    
    // Get recent activities (last 7 days)
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    
    const recentRequests = await Request.find({
      requesterDepartment: department,
      requesterSubdepartment: { $in: departmentSubdepts },
      createdAt: { $gte: weekAgo }
    })
    .sort({ createdAt: -1 })
    .limit(10);
    
    const recentComplaints = await Complaint.find({
      assignedToDepartment: department,
      assignedToSubdepartment: { $in: departmentSubdepts },
      createdAt: { $gte: weekAgo }
    })
    .sort({ createdAt: -1 })
    .limit(10);
    
    // Get department performance metrics
    const completedRequests = await Request.countDocuments({
      requesterDepartment: department,
      requesterSubdepartment: { $in: departmentSubdepts },
      status: 'completed'
    });
    
    const resolvedComplaints = await Complaint.countDocuments({
      assignedToDepartment: department,
      assignedToSubdepartment: { $in: departmentSubdepts },
      status: { $in: ['resolved', 'closed'] }
    });
    
    // Calculate average resolution time for requests
    const completedRequestData = await Request.find({
      requesterDepartment: department,
      requesterSubdepartment: { $in: departmentSubdepts },
      status: 'completed',
      'completionDetails.completedAt': { $exists: true }
    });
    
    let totalRequestTime = 0;
    let completedRequestCount = 0;
    
    completedRequestData.forEach(request => {
      if (request.completionDetails.completedAt && request.createdAt) {
        const completionTime = request.completionDetails.completedAt - request.createdAt;
        totalRequestTime += completionTime;
        completedRequestCount++;
      }
    });
    
    const avgRequestTime = completedRequestCount > 0 ? 
      Math.round(totalRequestTime / completedRequestCount / (1000 * 60 * 60 * 24) * 10) / 10 : 0;
    
    // Calculate average resolution time for complaints
    const resolvedComplaintData = await Complaint.find({
      assignedToDepartment: department,
      assignedToSubdepartment: { $in: departmentSubdepts },
      status: 'resolved',
      'resolution.resolvedAt': { $exists: true }
    });
    
    let totalComplaintTime = 0;
    let resolvedComplaintCount = 0;
    
    resolvedComplaintData.forEach(complaint => {
      if (complaint.resolution.resolvedAt && complaint.createdAt) {
        const resolutionTime = complaint.resolution.resolvedAt - complaint.createdAt;
        totalComplaintTime += resolutionTime;
        resolvedComplaintCount++;
      }
    });
    
    const avgComplaintTime = resolvedComplaintCount > 0 ? 
      Math.round(totalComplaintTime / resolvedComplaintCount / (1000 * 60 * 60 * 24) * 10) / 10 : 0;
    
    const performance = {
      requestCompletionRate: totalRequests > 0 ? 
        Math.round((completedRequests / totalRequests) * 100) : 0,
      complaintResolutionRate: totalComplaints > 0 ? 
        Math.round((resolvedComplaints / totalComplaints) * 100) : 0,
      avgRequestTime: avgRequestTime > 0 ? `${avgRequestTime} days` : 'No data',
      avgComplaintTime: avgComplaintTime > 0 ? `${avgComplaintTime} days` : 'No data'
    };
    
    // Get sub-department breakdown
    const subdeptBreakdown = await Promise.all(
      departmentSubdepts.map(async (subdept) => {
        const subdeptRequests = await Request.countDocuments({
          requesterDepartment: department,
          requesterSubdepartment: subdept
        });
        
        const subdeptComplaints = await Complaint.countDocuments({
          assignedToDepartment: department,
          assignedToSubdepartment: subdept
        });
        
        const subdeptEmployees = await User.countDocuments({
          department: department,
          subdepartment: subdept,
          status: 'active'
        });
        
        return {
          subdepartment: subdept,
          requests: subdeptRequests,
          complaints: subdeptComplaints,
          employees: subdeptEmployees
        };
      })
    );
    
    res.json({
      success: true,
      data: {
        department: department,
        overview: {
          totalEmployees,
          activeSubdepartments: activeSubdepts,
          totalRequests,
          pendingRequests,
          totalComplaints,
          pendingComplaints
        },
        performance,
        subdeptBreakdown,
        recentActivities: {
          requests: recentRequests,
          complaints: recentComplaints
        },
        subdepartments: departmentSubdepts
      }
    });
    
  } catch (error) {
    console.error('❌ Error fetching head department overview:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 3. Get sub-department details for HEAD - FIXED
app.get('/api/head/subdepartment/:department/:subdepartment', async (req, res) => {
  try {
    const { department, subdepartment } = req.params;
    
    console.log(`👑 HEAD DEPARTMENT: Fetching ${subdepartment} details`);
    
    // Verify subdepartment belongs to this department
    const subdepts = departmentStructure[department] || [];
    if (!subdepts.includes(subdepartment) || subdepartment === 'HEAD') {
      return res.status(400).json({
        success: false,
        message: `Sub-department ${subdepartment} does not belong to ${department} department`
      });
    }
    
    // Get sub-department employees
    const employees = await User.find({
      department: department,
      subdepartment: subdepartment,
      status: 'active'
    }).select('-password');
    
    // Get sub-department head
    const subdeptHead = await User.findOne({
      department: department,
      subdepartment: subdepartment,
      isSubDeptHead: true,
      status: 'active'
    }).select('-password');
    
    // Get sub-department requests
    const requests = await Request.find({
      requesterDepartment: department,
      requesterSubdepartment: subdepartment
    })
    .sort({ createdAt: -1 })
    .limit(50);
    
    // Get sub-department complaints
    const complaints = await Complaint.find({
      assignedToDepartment: department,
      assignedToSubdepartment: subdepartment
    })
    .sort({ createdAt: -1 })
    .limit(50);
    
    // Get statistics
    const requestStats = await Request.aggregate([
      { $match: { 
        requesterDepartment: department,
        requesterSubdepartment: subdepartment 
      }},
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);
    
    const complaintStats = await Complaint.aggregate([
      { $match: { 
        assignedToDepartment: department,
        assignedToSubdepartment: subdepartment 
      }},
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);
    
    // Get approvers in this sub-department
    const approvers = await User.find({
      department: department,
      subdepartment: subdepartment,
      role: 'approver',
      status: 'active'
    }).select('-password');
    
    // Get requesters in this sub-department
    const requesters = await User.find({
      department: department,
      subdepartment: subdepartment,
      role: 'requester',
      status: 'active'
    }).select('-password');
    
    // Get monthly trend
    const monthAgo = new Date();
    monthAgo.setMonth(monthAgo.getMonth() - 1);
    
    const monthlyTrend = await Request.aggregate([
      { 
        $match: { 
          requesterDepartment: department,
          requesterSubdepartment: subdepartment,
          createdAt: { $gte: monthAgo }
        } 
      },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
            day: { $dayOfMonth: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } }
    ]);
    
    res.json({
      success: true,
      data: {
        subdepartment: subdepartment,
        employees: employees,
        subdeptHead: subdeptHead,
        approvers: approvers,
        requesters: requesters,
        requests: requests,
        complaints: complaints,
        stats: {
          requests: requestStats.reduce((acc, curr) => {
            acc[curr._id] = curr.count;
            return acc;
          }, {}),
          complaints: complaintStats.reduce((acc, curr) => {
            acc[curr._id] = curr.count;
            return acc;
          }, {}),
          totalEmployees: employees.length,
          totalRequests: requests.length,
          totalComplaints: complaints.length
        },
        monthlyTrend: monthlyTrend.map(item => ({
          date: `${item._id.year}-${item._id.month.toString().padStart(2, '0')}-${item._id.day.toString().padStart(2, '0')}`,
          count: item.count
        }))
      }
    });
    
  } catch (error) {
    console.error('❌ Error fetching sub-department details:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 4. Get head department complaint statistics - NEW
app.get('/api/head/complaints/stats/:department', async (req, res) => {
  try {
    const { department } = req.params;
    
    console.log(`👑 HEAD DEPARTMENT [${department}]: Fetching complaint statistics`);
    
    // Get all sub-departments for this department (excluding HEAD)
    const subdepts = departmentStructure[department] || [];
    const departmentSubdepts = subdepts.filter(subdept => subdept !== 'HEAD');
    
    // Get complaint statistics by sub-department
    const complaintsBySubdept = await Complaint.aggregate([
      { 
        $match: { 
          assignedToDepartment: department,
          assignedToSubdepartment: { $in: departmentSubdepts }
        } 
      },
      { 
        $group: { 
          _id: '$assignedToSubdepartment', 
          total: { $sum: 1 },
          pending: { 
            $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } 
          },
          inProgress: { 
            $sum: { $cond: [{ $eq: ['$status', 'in-progress'] }, 1, 0] } 
          },
          resolved: { 
            $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } 
          },
          closed: { 
            $sum: { $cond: [{ $eq: ['$status', 'closed'] }, 1, 0] } 
          }
        }
      },
      { $sort: { total: -1 } }
    ]);
    
    // Get complaint statistics by priority
    const complaintsByPriority = await Complaint.aggregate([
      { 
        $match: { 
          assignedToDepartment: department,
          assignedToSubdepartment: { $in: departmentSubdepts }
        } 
      },
      { 
        $group: { 
          _id: '$priority', 
          count: { $sum: 1 }
        }
      }
    ]);
    
    // Get complaint statistics by status
    const complaintsByStatus = await Complaint.aggregate([
      { 
        $match: { 
          assignedToDepartment: department,
          assignedToSubdepartment: { $in: departmentSubdepts }
        } 
      },
      { 
        $group: { 
          _id: '$status', 
          count: { $sum: 1 }
        }
      }
    ]);
    
    // Get monthly trend
    const monthAgo = new Date();
    monthAgo.setMonth(monthAgo.getMonth() - 6); // Last 6 months
    
    const monthlyTrend = await Complaint.aggregate([
      { 
        $match: { 
          assignedToDepartment: department,
          assignedToSubdepartment: { $in: departmentSubdepts },
          createdAt: { $gte: monthAgo }
        } 
      },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);
    
    res.json({
      success: true,
      data: {
        department: department,
        bySubdepartment: complaintsBySubdept,
        byPriority: complaintsByPriority.reduce((acc, curr) => {
          acc[curr._id] = curr.count;
          return acc;
        }, {}),
        byStatus: complaintsByStatus.reduce((acc, curr) => {
          acc[curr._id] = curr.count;
          return acc;
        }, {}),
        monthlyTrend: monthlyTrend.map(item => ({
          month: `${item._id.year}-${item._id.month.toString().padStart(2, '0')}`,
          count: item.count
        })),
        totalComplaints: complaintsBySubdept.reduce((sum, item) => sum + item.total, 0)
      }
    });
    
  } catch (error) {
    console.error('❌ Error fetching head department complaint statistics:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ============ FIXED: HEAD DEPARTMENT ENDPOINTS ============

// 1. Get all requests for a department (HEAD Department view) - ENHANCED
app.get('/api/head/all-requests/:department', async (req, res) => {
  try {
    const { department } = req.params;
    const { subdepartment, status, priority, limit = 200, page = 1, search } = req.query;
    
    console.log(`👑 HEAD DEPARTMENT [${department}]: Fetching ALL requests`);
    
    // Verify it's a valid department
    if (!departmentStructure[department]) {
      return res.status(400).json({
        success: false,
        message: `Invalid department. Must be one of: ${Object.keys(departmentStructure).join(', ')}`
      });
    }
    
    // Get all sub-departments for this department (excluding HEAD)
    const subdepts = departmentStructure[department] || [];
    const departmentSubdepts = subdepts.filter(subdept => subdept !== 'HEAD');
    
    console.log(`   Sub-departments to fetch: ${departmentSubdepts.join(', ')}`);
    
    let query = { 
      $or: [
        { requesterDepartment: department },
        { currentDepartment: department },
        { forwardedToSubdepartment: { $in: departmentSubdepts } }
      ]
    };
    
    // Specific sub-department filter
    if (subdepartment && subdepartment !== 'all') {
      query = { 
        $or: [
          { requesterSubdepartment: subdepartment },
          { currentSubdepartment: subdepartment },
          { forwardedToSubdepartment: subdepartment }
        ]
      };
    }
    
    // Status filter
    if (status && status !== 'all') {
      if (status === 'under-review') {
        query.status = { $regex: '^under-' };
      } else if (status === 'forwarded') {
        query.status = { $regex: '^forwarded-' };
      } else {
        query.status = status;
      }
    }
    
    // Priority filter
    if (priority && priority !== 'all') {
      query.priority = priority;
    }
    
    // Search filter
    if (search && search.trim() !== '') {
      const searchRegex = new RegExp(search, 'i');
      query.$or = [
        { formName: searchRegex },
        { requesterName: searchRegex },
        { 'formData.formTitle': searchRegex },
        { 'formData.projectName': searchRegex },
        { 'formData.description': searchRegex }
      ];
    }
    
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    // Get requests with pagination
    const requests = await Request.find(query)
      .sort({ createdAt: -1, priority: -1 })
      .skip(skip)
      .limit(parseInt(limit));
    
    const total = await Request.countDocuments(query);
    
    // Get comprehensive statistics
    const stats = await Request.aggregate([
      { $match: query },
      { $group: { 
        _id: '$status', 
        count: { $sum: 1 },
        avgPriority: { $avg: { $switch: {
          branches: [
            { case: { $eq: ['$priority', 'urgent'] }, then: 4 },
            { case: { $eq: ['$priority', 'high'] }, then: 3 },
            { case: { $eq: ['$priority', 'medium'] }, then: 2 },
            { case: { $eq: ['$priority', 'low'] }, then: 1 }
          ],
          default: 2
        }}}
      }}
    ]);
    
    // Get sub-department breakdown
    const subdeptStats = await Request.aggregate([
      { $match: query },
      { $group: { 
        _id: '$requesterSubdepartment', 
        total: { $sum: 1 },
        pending: { 
          $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } 
        },
        inReview: { 
          $sum: { $cond: [{ $regexMatch: { input: '$status', regex: /^under-/ } }, 1, 0] } 
        },
        completed: { 
          $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } 
        },
        rejected: { 
          $sum: { $cond: [{ $eq: ['$status', 'rejected'] }, 1, 0] } 
        },
        returned: { 
          $sum: { $cond: [{ $eq: ['$status', 'returned'] }, 1, 0] } 
        },
        forwarded: { 
          $sum: { $cond: [{ $regexMatch: { input: '$status', regex: /^forwarded-/ } }, 1, 0] } 
        }
      }}
    ]);
    
    // Get monthly trend
    const monthAgo = new Date();
    monthAgo.setMonth(monthAgo.getMonth() - 3);
    
    const monthlyTrend = await Request.aggregate([
      { 
        $match: { 
          ...query,
          createdAt: { $gte: monthAgo }
        } 
      },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);
    
    res.json({
      success: true,
      data: requests,
      department: department,
      subdepartments: departmentSubdepts,
      stats: {
        byStatus: stats.reduce((acc, curr) => {
          acc[curr._id] = { count: curr.count, avgPriority: curr.avgPriority };
          return acc;
        }, {}),
        bySubdepartment: subdeptStats,
        total: total,
        summary: {
          pending: stats.filter(s => s._id === 'pending').reduce((sum, s) => sum + s.count, 0),
          inReview: stats.filter(s => s._id?.includes('under-')).reduce((sum, s) => sum + s.count, 0),
          completed: stats.filter(s => s._id === 'completed').reduce((sum, s) => sum + s.count, 0),
          forwarded: stats.filter(s => s._id?.includes('forwarded')).reduce((sum, s) => sum + s.count, 0)
        }
      },
      trends: {
        monthly: monthlyTrend.map(item => ({
          month: `${item._id.year}-${item._id.month.toString().padStart(2, '0')}`,
          count: item.count
        })),
        lastUpdated: new Date()
      },
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit))
      }
    });
    
  } catch (error) {
    console.error('❌ Error fetching head department all requests:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 2. Get all complaints for a department (HEAD Department view) - ENHANCED
app.get('/api/head/all-complaints/:department', async (req, res) => {
  try {
    const { department } = req.params;
    const { subdepartment, status, priority, limit = 200, page = 1, search } = req.query;
    
    console.log(`👑 HEAD DEPARTMENT [${department}]: Fetching ALL complaints`);
    
    // Verify it's a valid department
    if (!departmentStructure[department]) {
      return res.status(400).json({
        success: false,
        message: `Invalid department. Must be one of: ${Object.keys(departmentStructure).join(', ')}`
      });
    }
    
    // Get all sub-departments for this department (excluding HEAD)
    const subdepts = departmentStructure[department] || [];
    const departmentSubdepts = subdepts.filter(subdept => subdept !== 'HEAD');
    
    let query = { 
      assignedToDepartment: department,
      visibleToAllDepartments: true 
    };
    
    // Specific sub-department filter
    if (subdepartment && subdepartment !== 'all') {
      query.assignedToSubdepartment = subdepartment;
    }
    
    // Status filter
    if (status && status !== 'all') {
      query.status = status;
    }
    
    // Priority filter
    if (priority && priority !== 'all') {
      query.priority = priority;
    }
    
    // Search filter
    if (search && search.trim() !== '') {
      const searchRegex = new RegExp(search, 'i');
      query.$or = [
        { title: searchRegex },
        { description: searchRegex },
        { requesterName: searchRegex },
        { referenceNumber: searchRegex },
        { 'comments.comment': searchRegex }
      ];
    }
    
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    // Get complaints with pagination
    const complaints = await Complaint.find(query)
      .sort({ createdAt: -1, priority: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .populate('requesterId', 'name email department subdepartment')
      .populate('assignedToUserId', 'name email role');
    
    const total = await Complaint.countDocuments(query);
    
    // Get comprehensive statistics
    const stats = await Complaint.aggregate([
      { $match: query },
      { $group: { 
        _id: '$status', 
        count: { $sum: 1 },
        avgResolutionTime: { $avg: { $cond: [
          { $and: [
            { $ne: ['$resolution.resolvedAt', null] },
            { $ne: ['$createdAt', null] }
          ]},
          { $divide: [
            { $subtract: ['$resolution.resolvedAt', '$createdAt'] },
            1000 * 60 * 60 * 24 // Convert to days
          ]},
          null
        ]}}
      }}
    ]);
    
    // Get sub-department breakdown
    const subdeptStats = await Complaint.aggregate([
      { $match: query },
      { $group: { 
        _id: '$assignedToSubdepartment', 
        total: { $sum: 1 },
        pending: { 
          $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } 
        },
        inProgress: { 
          $sum: { $cond: [{ $eq: ['$status', 'in-progress'] }, 1, 0] } 
        },
        resolved: { 
          $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } 
        },
        closed: { 
          $sum: { $cond: [{ $eq: ['$status', 'closed'] }, 1, 0] } 
        }
      }}
    ]);
    
    // Get priority breakdown
    const priorityStats = await Complaint.aggregate([
      { $match: query },
      { $group: { 
        _id: '$priority', 
        count: { $sum: 1 },
        avgResolutionTime: { $avg: { $cond: [
          { $and: [
            { $ne: ['$resolution.resolvedAt', null] },
            { $ne: ['$createdAt', null] }
          ]},
          { $divide: [
            { $subtract: ['$resolution.resolvedAt', '$createdAt'] },
            1000 * 60 * 60 * 24
          ]},
          null
        ]}}
      }}
    ]);
    
    // Get monthly trend
    const monthAgo = new Date();
    monthAgo.setMonth(monthAgo.getMonth() - 6);
    
    const monthlyTrend = await Complaint.aggregate([
      { 
        $match: { 
          ...query,
          createdAt: { $gte: monthAgo }
        } 
      },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);
    
    // Calculate average resolution time
    const resolvedComplaints = await Complaint.find({
      ...query,
      status: 'resolved',
      'resolution.resolvedAt': { $exists: true }
    });
    
    let totalResolutionTime = 0;
    let resolvedCount = 0;
    
    resolvedComplaints.forEach(complaint => {
      if (complaint.resolution.resolvedAt && complaint.createdAt) {
        const resolutionTime = complaint.resolution.resolvedAt - complaint.createdAt;
        totalResolutionTime += resolutionTime;
        resolvedCount++;
      }
    });
    
    const avgResolutionTime = resolvedCount > 0 ? 
      Math.round(totalResolutionTime / resolvedCount / (1000 * 60 * 60 * 24) * 10) / 10 : 0;
    
    res.json({
      success: true,
      data: complaints,
      department: department,
      subdepartments: departmentSubdepts,
      stats: {
        byStatus: stats.reduce((acc, curr) => {
          acc[curr._id] = { 
            count: curr.count, 
            avgResolutionTime: curr.avgResolutionTime ? Math.round(curr.avgResolutionTime * 10) / 10 : null 
          };
          return acc;
        }, {}),
        bySubdepartment: subdeptStats,
        byPriority: priorityStats.reduce((acc, curr) => {
          acc[curr._id] = { 
            count: curr.count, 
            avgResolutionTime: curr.avgResolutionTime ? Math.round(curr.avgResolutionTime * 10) / 10 : null 
          };
          return acc;
        }, {}),
        total: total,
        summary: {
          pending: stats.filter(s => s._id === 'pending').reduce((sum, s) => sum + s.count, 0),
          inProgress: stats.filter(s => s._id === 'in-progress').reduce((sum, s) => sum + s.count, 0),
          resolved: stats.filter(s => s._id === 'resolved').reduce((sum, s) => sum + s.count, 0),
          urgent: priorityStats.filter(p => p._id === 'urgent').reduce((sum, p) => sum + p.count, 0)
        },
        performance: {
          avgResolutionTime: avgResolutionTime,
          resolutionRate: total > 0 ? Math.round((resolvedCount / total) * 100) : 0,
          resolvedCount: resolvedCount
        }
      },
      trends: {
        monthly: monthlyTrend.map(item => ({
          month: `${item._id.year}-${item._id.month.toString().padStart(2, '0')}`,
          count: item.count
        })),
        lastUpdated: new Date()
      },
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit))
      }
    });
    
  } catch (error) {
    console.error('❌ Error fetching head department all complaints:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 3. Get combined overview for head department
app.get('/api/head/combined-overview/:department', async (req, res) => {
  try {
    const { department } = req.params;
    
    console.log(`👑 HEAD DEPARTMENT [${department}]: Fetching combined overview`);
    
    // Get all sub-departments for this department (excluding HEAD)
    const subdepts = departmentStructure[department] || [];
    const departmentSubdepts = subdepts.filter(subdept => subdept !== 'HEAD');
    
    // Get total requests
    const totalRequests = await Request.countDocuments({
      $or: [
        { requesterDepartment: department },
        { currentDepartment: department },
        { forwardedToSubdepartment: { $in: departmentSubdepts } }
      ]
    });
    
    // Get total complaints
    const totalComplaints = await Complaint.countDocuments({
      assignedToDepartment: department,
      visibleToAllDepartments: true
    });
    
    // Get active employees
    const totalEmployees = await User.countDocuments({
      department: department,
      subdepartment: { $in: departmentSubdepts },
      status: 'active'
    });
    
    // Get pending requests
    const pendingRequests = await Request.countDocuments({
      $or: [
        { requesterDepartment: department, status: 'pending' },
        { currentDepartment: department, status: { $regex: '^under-' } },
        { forwardedToSubdepartment: { $in: departmentSubdepts }, status: { $regex: '^forwarded-' } }
      ]
    });
    
    // Get pending complaints
    const pendingComplaints = await Complaint.countDocuments({
      assignedToDepartment: department,
      status: { $in: ['pending', 'in-progress'] },
      visibleToAllDepartments: true
    });
    
    // Get recent requests (last 7 days)
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    
    const recentRequests = await Request.find({
      $or: [
        { requesterDepartment: department },
        { currentDepartment: department },
        { forwardedToSubdepartment: { $in: departmentSubdepts } }
      ],
      createdAt: { $gte: weekAgo }
    })
    .sort({ createdAt: -1 })
    .limit(10);
    
    // Get recent complaints (last 7 days)
    const recentComplaints = await Complaint.find({
      assignedToDepartment: department,
      visibleToAllDepartments: true,
      createdAt: { $gte: weekAgo }
    })
    .sort({ createdAt: -1 })
    .limit(10);
    
    // Get request completion rate
    const completedRequests = await Request.countDocuments({
      $or: [
        { requesterDepartment: department, status: 'completed' },
        { currentDepartment: department, status: 'completed' }
      ]
    });
    
    // Get complaint resolution rate
    const resolvedComplaints = await Complaint.countDocuments({
      assignedToDepartment: department,
      status: { $in: ['resolved', 'closed'] },
      visibleToAllDepartments: true
    });
    
    // Get sub-department breakdown
    const subdeptRequests = await Request.aggregate([
      { 
        $match: { 
          requesterDepartment: department,
          requesterSubdepartment: { $in: departmentSubdepts }
        } 
      },
      { $group: { _id: '$requesterSubdepartment', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);
    
    const subdeptComplaints = await Complaint.aggregate([
      { 
        $match: { 
          assignedToDepartment: department,
          assignedToSubdepartment: { $in: departmentSubdepts }
        } 
      },
      { $group: { _id: '$assignedToSubdepartment', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);
    
    res.json({
      success: true,
      data: {
        department: department,
        overview: {
          totalEmployees,
          activeSubdepartments: departmentSubdepts.length,
          totalRequests,
          pendingRequests,
          totalComplaints,
          pendingComplaints,
          requestCompletionRate: totalRequests > 0 ? Math.round((completedRequests / totalRequests) * 100) : 0,
          complaintResolutionRate: totalComplaints > 0 ? Math.round((resolvedComplaints / totalComplaints) * 100) : 0
        },
        recentActivities: {
          requests: recentRequests,
          complaints: recentComplaints
        },
        subdepartments: {
          list: departmentSubdepts,
          requestDistribution: subdeptRequests,
          complaintDistribution: subdeptComplaints
        },
        performance: {
          requestCompletionRate: totalRequests > 0 ? Math.round((completedRequests / totalRequests) * 100) : 0,
          complaintResolutionRate: totalComplaints > 0 ? Math.round((resolvedComplaints / totalComplaints) * 100) : 0,
          avgDailyRequests: Math.round(totalRequests / 30), // Assuming 30 days
          avgDailyComplaints: Math.round(totalComplaints / 30)
        }
      }
    });
    
  } catch (error) {
    console.error('❌ Error fetching combined overview:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ============ SAMPLE DATA INITIALIZATION ============
async function initData() {
  try {
    const count = await User.countDocuments();
    
    if (count === 0) {
      console.log('📝 Creating initial admin user...');
      
      const adminUser = {
        name: 'Admin',
        email: 'admin@insa.gov.et',
        password: 'Admin1234',
        employeeId: 'AD001',
        role: 'admin',
        department: 'IAS',
        subdepartment: null,
        status: 'active',
        notificationSettings: {
          emailNotifications: true,
          pushNotifications: true,
          desktopNotifications: true
        }
      };
      
      await User.create(adminUser);
      console.log('✅ Admin user created');
      
      // Create approver for each sub-department
      const approvers = [
        // IAS Department
        { name: 'CGP Approver', email: 'cgp.approver@insa.gov.et', password: '123', employeeId: 'APP001', role: 'approver', department: 'IAS', subdepartment: 'CGP' },
        { name: 'AEAD Approver', email: 'aead.approver@insa.gov.et', password: '123', employeeId: 'APP002', role: 'approver', department: 'IAS', subdepartment: 'AEAD' },
        { name: 'CAD Approver', email: 'cad.approver@insa.gov.et', password: '123', employeeId: 'APP003', role: 'approver', department: 'DG', subdepartment: 'CAD' },
        // ... (rest of your approvers)
      ];
      
      await User.insertMany(approvers);
      console.log(`✅ Created ${approvers.length} approvers for all sub-departments`);
      
      // Create requesters for each sub-department
      const requesters = [
        // AEAD Requesters
        { name: 'AEAD Requester 1', email: 'aead.requester1@insa.gov.et', password: '123', employeeId: 'REQ001', role: 'requester', department: 'IAS', subdepartment: 'AEAD', status: 'active' },
        { name: 'AEAD Requester 2', email: 'aead.requester2@insa.gov.et', password: '123', employeeId: 'REQ002', role: 'requester', department: 'IAS', subdepartment: 'AEAD', status: 'active' },
        // ... (rest of your requesters)
      ];
      
      await User.insertMany(requesters);
      console.log(`✅ Created ${requesters.length} requesters for sub-departments`);
      
      // Create a test requester
      const testRequester = {
        name: 'Test Requester',
        email: 'requester@insa.gov.et',
        password: '123',
        employeeId: 'TEST001',
        role: 'requester',
        department: 'IAS',
        subdepartment: 'CGP',
        status: 'active'
      };
      
      await User.create(testRequester);
      console.log('✅ Test requester created');
      
      // Create department heads for all 5 departments
      const departmentHeads = [
        { name: 'IAS Directorate', email: 'ias.directorate@insa.gov.et', password: '123', employeeId: 'IAS-DIR', role: 'head', department: 'IAS', subdepartment: 'HEAD', status: 'active' },
        { name: 'DG Directorate', email: 'dg.directorate@insa.gov.et', password: '123', employeeId: 'DG-DIR', role: 'head', department: 'DG', subdepartment: 'HEAD', status: 'active' },
        { name: 'IWIS Directorate', email: 'iwis.directorate@insa.gov.et', password: '123', employeeId: 'IWIS-DIR', role: 'head', department: 'IWIS', subdepartment: 'HEAD', status: 'active' },
        { name: 'ISS Directorate', email: 'iss.directorate@insa.gov.et', password: '123', employeeId: 'ISS-DIR', role: 'head', department: 'ISS', subdepartment: 'HEAD', status: 'active' },
        { name: 'DPIS Directorate', email: 'dpis.directorate@insa.gov.et', password: '123', employeeId: 'DPIS-DIR', role: 'head', department: 'DPIS', subdepartment: 'HEAD', status: 'active' },
      ];
      
      await User.insertMany(departmentHeads);
      console.log(`✅ Created ${departmentHeads.length} department heads`);
      
      // ✅ NEW: Create Directorate General User
      const directorateGeneralUser = {
        name: 'Directorate General - All Departments',
        email: 'directorate.general@insa.gov.et',
        password: 'DG12345',
        employeeId: 'DG-001',
        role: 'directorate_general',
        department: 'IAS',
        subdepartment: 'HEAD',
        isSubDeptHead: false,
        status: 'active',
        notificationSettings: {
          emailNotifications: true,
          pushNotifications: true,
          desktopNotifications: true
        }
      };
      
      await User.create(directorateGeneralUser);
      console.log('✅ Directorate General user created');
      
    } else {
      console.log(`📊 Found ${count} existing users`);
    }
    
  } catch (error) {
    console.log('Note:', error.message);
  }
}
initData(); 

// ============ TEST ENDPOINT ============
app.get('/api/test', (req, res) => {
  res.json({ 
    success: true, 
    message: 'API is working!',
    timestamp: new Date().toISOString()
  });
});

// ============ USER MANAGEMENT ENDPOINTS ============
app.get('/api/users', async (req, res) => {
  try {
    const users = await User.find().select('-password');
    res.json({ success: true, data: users });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});
app.post('/api/users', async (req, res) => {
  try {
    const userData = req.body;
    
    console.log('📝 Creating new user with data:', userData);
    
    const existingUser = await User.findOne({ 
      $or: [{ email: userData.email }, { employeeId: userData.employeeId }]
    });
    
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'User with this email or employee ID already exists'
      });
    }
    
    // ✅ FIXED: Department is NOT required for directorate_general role
    const requiredFields = ['name', 'email', 'employeeId', 'role', 'status'];
    
    // Only require department for non-directorate_general roles
    if (userData.role !== 'directorate_general' && !userData.department) {
      return res.status(400).json({
        success: false,
        message: 'department is required for this role'
      });
    }
    
    // Validate required fields (excluding department for directorate_general)
    for (const field of requiredFields) {
      if (!userData[field]) {
        return res.status(400).json({
          success: false,
          message: `${field} is required`
        });
      }
    }
    
    // Rest of your validation code...
    if (userData.subdepartment === 'HEAD') {
      const allowedRoles = ['head', 'directorate_general', 'admin'];
      if (!allowedRoles.includes(userData.role)) {
        return res.status(400).json({
          success: false,
          message: `Users in HEAD sub-department must have one of these roles: ${allowedRoles.join(', ')}`
        });
      }
    }
    
    if (userData.isSubDeptHead && userData.subdepartment && userData.subdepartment !== 'HEAD') {
      if (!['directorate_general', 'head', 'admin'].includes(userData.role)) {
        return res.status(400).json({
          success: false,
          message: 'Only Directorate General, Head, or Admin can be Sub-department Head'
        });
      }
      
      const existingSubDeptHead = await User.findOne({
        department: userData.department,
        subdepartment: userData.subdepartment,
        isSubDeptHead: true,
        status: 'active',
        _id: { $ne: userData._id }
      });
      
      if (existingSubDeptHead) {
        return res.status(400).json({
          success: false,
          message: `Sub-department "${userData.subdepartment}" already has a head: ${existingSubDeptHead.name}`,
          existingHead: existingSubDeptHead
        });
      }
    }
    
    // ✅ ALSO FIX: For directorate_general, don't validate department head check
    if (userData.subdepartment === 'HEAD' && userData.role !== 'directorate_general') {
      const existingDeptHead = await User.findOne({
        department: userData.department,
        subdepartment: 'HEAD',
        role: 'head',
        status: 'active',
        _id: { $ne: userData._id }
      });
      
      if (existingDeptHead) {
        return res.status(400).json({
          success: false,
          message: `Department "${userData.department}" already has a head: ${existingDeptHead.name}`,
          existingHead: existingDeptHead
        });
      }
    }
    
    if (!userData.notificationSettings) {
      userData.notificationSettings = {
        emailNotifications: true,
        pushNotifications: true,
        desktopNotifications: true
      };
    }
    
    // ✅ FIX: Ensure directorate_general has proper empty values
    if (userData.role === 'directorate_general') {
      userData.department = '';
      userData.subdepartment = '';
      userData.isSubDeptHead = false;
    }
    
    const user = await User.create(userData);
    
    console.log(`✅ User created: ${user.name} (${user.email})`);
    
    await createNotification({
      userId: user._id,
      userEmail: user.email,
      type: 'system_alert',
      title: 'Welcome to INSA Workflow System',
      message: `Welcome ${user.name}! Your account has been created with role: ${user.role}`,
      priority: 'medium',
      actionable: false
    });
    
    res.json({
      success: true,
      message: 'User created successfully',
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        employeeId: user.employeeId,
        department: user.department,
        subdepartment: user.subdepartment,
        role: user.role,
        status: user.status,
        isSubDeptHead: user.isSubDeptHead,
        phone: user.phone,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    console.error('❌ Error creating user:', error);
    res.status(500).json({ 
      success: false, 
      message: error.message || 'Failed to create user' 
    });
  }
});

// ============ USER UPDATE – SECURE VERSION ============
app.put('/api/users/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const userData = req.body;

    console.log('📝 Updating user:', id);

    // 1. Get the user document – do NOT use findByIdAndUpdate
    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // -----------------------------------------------------------------
    // 2. VALIDATIONS – same as before, but now operate on 'user' doc
    // -----------------------------------------------------------------

    // Email uniqueness (if changed)
    if (userData.email && userData.email !== user.email) {
      const emailExists = await User.findOne({
        email: userData.email,
        _id: { $ne: id }
      });
      if (emailExists) {
        return res.status(400).json({
          success: false,
          message: 'Another user already has this email'
        });
      }
    }

    // Employee ID uniqueness (if changed)
    if (userData.employeeId && userData.employeeId !== user.employeeId) {
      const idExists = await User.findOne({
        employeeId: userData.employeeId,
        _id: { $ne: id }
      });
      if (idExists) {
        return res.status(400).json({
          success: false,
          message: 'Another user already has this employee ID'
        });
      }
    }

    // HEAD sub‑department role check
    if (userData.subdepartment === 'HEAD' && userData.role !== 'head') {
      return res.status(400).json({
        success: false,
        message: 'Users in HEAD sub-department must have "Head" role'
      });
    }

    // Sub‑department head uniqueness (if being set as head)
    if (userData.isSubDeptHead && userData.subdepartment && userData.subdepartment !== 'HEAD') {
      // Allowed roles – update according to your schema
      const allowedRoles = ['directorate_general', 'head', 'admin']; // 'supervisor' is not in your schema
      if (!allowedRoles.includes(userData.role)) {
        return res.status(400).json({
          success: false,
          message: 'Only Directorate General, Head, or Admin can be Sub-department Head'
        });
      }

      const existingSubDeptHead = await User.findOne({
        department: userData.department || user.department,
        subdepartment: userData.subdepartment,
        isSubDeptHead: true,
        status: 'active',
        _id: { $ne: id }
      });

      if (existingSubDeptHead) {
        return res.status(400).json({
          success: false,
          message: `Sub-department "${userData.subdepartment}" already has a head: ${existingSubDeptHead.name}`,
          existingHead: existingSubDeptHead
        });
      }
    }

    // Department head uniqueness (if setting user as department head)
    if (userData.subdepartment === 'HEAD' && userData.role === 'head') {
      const existingDeptHead = await User.findOne({
        department: userData.department || user.department,
        subdepartment: 'HEAD',
        role: 'head',
        status: 'active',
        _id: { $ne: id }
      });

      if (existingDeptHead) {
        return res.status(400).json({
          success: false,
          message: `Department "${userData.department || user.department}" already has a head: ${existingDeptHead.name}`,
          existingHead: existingDeptHead
        });
      }
    }

    // -----------------------------------------------------------------
    // 3. APPLY UPDATES – only fields that are present in userData
    //    This triggers the pre('save') hook for password hashing.
    // -----------------------------------------------------------------
    const updatableFields = [
      'name', 'email', 'employeeId', 'role', 'department', 'subdepartment',
      'isSubDeptHead', 'phone', 'status', 'notificationSettings', 'password'
    ];

    updatableFields.forEach(field => {
      if (userData[field] !== undefined) {
        // Special handling for directorate_general: clear department/subdepartment
        if (field === 'role' && userData[field] === 'directorate_general') {
          user.department = '';
          user.subdepartment = '';
          user.isSubDeptHead = false;
        }
        // Otherwise assign the value
        user[field] = userData[field];
      }
    });

    // Always update the timestamp
    user.updatedAt = new Date();

    // 4. SAVE – triggers pre('save') middleware, hashing password if changed
    await user.save();

    // 5. Return user data WITHOUT password
    const userResponse = user.toObject();
    delete userResponse.password;
    delete userResponse.passwordHistory;   // if you store it, don't expose
    delete userResponse.refreshTokens;     // sensitive
    delete userResponse.recoveryTokens;    // sensitive
    delete userResponse.twoFactorSecret;   // sensitive

    console.log(`✅ User updated: ${user.name}`);

    // Optional: send notification
    await createNotification({
      userId: user._id,
      userEmail: user.email,
      type: 'system_alert',
      title: 'Profile Updated',
      message: `Your profile has been updated. Role: ${user.role}, Status: ${user.status}`,
      priority: 'low',
      actionable: false
    });

    res.json({
      success: true,
      message: 'User updated successfully',
      data: userResponse
    });

  } catch (error) {
    console.error('❌ Error updating user:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to update user'
    });
  }
});

app.delete('/api/users/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const userToDelete = await User.findById(id);
    
    if (!userToDelete) {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }
    
    const activeRequests = await Request.countDocuments({
      $or: [
        { requesterId: id, status: { $nin: ['completed', 'rejected', 'cancelled'] } },
        { 'approvalHistory.decidedBy.id': String(id) }
      ]
    });
    
    if (activeRequests > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete user with ${activeRequests} active requests or approvals. Please reassign requests first.`
      });
    }
    
    await User.findByIdAndDelete(id);
    await Notification.deleteMany({ userId: id });
    
    console.log(`🗑️ User deleted: ${userToDelete.name} (${userToDelete.email})`);
    
    res.json({
      success: true,
      message: 'User deleted successfully'
    });
  } catch (error) {
    console.error('❌ Error deleting user:', error);
    res.status(500).json({ 
      success: false, 
      message: error.message || 'Failed to delete user' 
    });
  }
});

app.get('/api/users/:email', async (req, res) => {
  try {
    const { email } = req.params;
    const user = await User.findOne({ email: email }).select('-password');
    
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    
    const unreadCount = await Notification.countDocuments({ 
      userId: user._id, 
      status: 'unread' 
    });
    
    res.json({
      success: true,
      data: {
        ...user.toObject(),
        unreadNotificationCount: unreadCount
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get('/api/users/role/:role', async (req, res) => {
  try {
    const { role } = req.params;
    const users = await User.find({ role: role }).select('-password');
    res.json({ success: true, data: users });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ============ DIRECTORATE GENERAL ENDPOINTS ============

// 1. Get overview of ALL departments (Directorate General view)
app.get('/api/directorate-general/overview', async (req, res) => {
  try {
    console.log('🏛️ DIRECTORATE GENERAL: Fetching overview of ALL departments');
    
    const departments = ['IAS', 'DG', 'IWIS', 'ISS', 'DPIS'];
    let overview = {
      totalDepartments: departments.length,
      totalEmployees: 0,
      totalRequests: 0,
      totalComplaints: 0,
      pendingRequests: 0,
      pendingComplaints: 0,
      completedRequests: 0,
      resolvedComplaints: 0,
      departments: []
    };
    
    // Get data for each department
    for (const dept of departments) {
      const deptData = await getDepartmentOverview(dept);
      overview.departments.push({
        department: dept,
        ...deptData
      });
      
      // Aggregate totals
      overview.totalEmployees += deptData.totalEmployees || 0;
      overview.totalRequests += deptData.totalRequests || 0;
      overview.totalComplaints += deptData.totalComplaints || 0;
      overview.pendingRequests += deptData.pendingRequests || 0;
      overview.pendingComplaints += deptData.pendingComplaints || 0;
      overview.completedRequests += deptData.completedRequests || 0;
      overview.resolvedComplaints += deptData.resolvedComplaints || 0;
    }
    
    // Get recent activities across all departments
    const recentRequests = await Request.find()
      .sort({ createdAt: -1 })
      .limit(20);
    
    const recentComplaints = await Complaint.find()
      .sort({ createdAt: -1 })
      .limit(20);
    
    res.json({
      success: true,
      data: {
        overview,
        recentActivities: {
          requests: recentRequests,
          complaints: recentComplaints
        },
        performance: {
          requestCompletionRate: overview.totalRequests > 0 ? 
            Math.round((overview.completedRequests / overview.totalRequests) * 100) : 0,
          complaintResolutionRate: overview.totalComplaints > 0 ? 
            Math.round((overview.resolvedComplaints / overview.totalComplaints) * 100) : 0,
          avgRequestCompletionTime: 'Calculate from completed requests',
          avgComplaintResolutionTime: 'Calculate from resolved complaints'
        }
      }
    });
    
  } catch (error) {
    console.error('❌ Error fetching directorate general overview:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Helper function
async function getDepartmentOverview(department) {
  const subdepts = departmentStructure[department] || [];
  const departmentSubdepts = subdepts.filter(subdept => subdept !== 'HEAD');
  
  const totalEmployees = await User.countDocuments({ 
    department: department,
    subdepartment: { $in: departmentSubdepts },
    status: 'active'
  });
  
  const totalRequests = await Request.countDocuments({
    requesterDepartment: department,
    requesterSubdepartment: { $in: departmentSubdepts }
  });
  
  const pendingRequests = await Request.countDocuments({
    requesterDepartment: department,
    requesterSubdepartment: { $in: departmentSubdepts },
    status: { $in: ['pending', 'under-review', 'forwarded'] }
  });
  
  const completedRequests = await Request.countDocuments({
    requesterDepartment: department,
    requesterSubdepartment: { $in: departmentSubdepts },
    status: 'completed'
  });
  
  const totalComplaints = await Complaint.countDocuments({
    assignedToDepartment: department,
    assignedToSubdepartment: { $in: departmentSubdepts }
  });
  
  const pendingComplaints = await Complaint.countDocuments({
    assignedToDepartment: department,
    assignedToSubdepartment: { $in: departmentSubdepts },
    status: { $in: ['pending', 'in-progress'] }
  });
  
  const resolvedComplaints = await Complaint.countDocuments({
    assignedToDepartment: department,
    assignedToSubdepartment: { $in: departmentSubdepts },
    status: { $in: ['resolved', 'closed'] }
  });
  
  return {
    totalEmployees,
    totalRequests,
    pendingRequests,
    completedRequests,
    totalComplaints,
    pendingComplaints,
    resolvedComplaints
  };
}

// 2. Get ALL requests across all departments
app.get('/api/directorate-general/all-requests', async (req, res) => {
  try {
    console.log('🏛️ DIRECTORATE GENERAL: Fetching ALL requests across all departments');
    
    const { status, priority, limit = 200, page = 1, search } = req.query;
    
    let query = {};
    
    // Status filter
    if (status && status !== 'all') {
      if (status === 'under-review') {
        query.status = { $regex: '^under-' };
      } else if (status === 'forwarded') {
        query.status = { $regex: '^forwarded-' };
      } else {
        query.status = status;
      }
    }
    
    // Priority filter
    if (priority && priority !== 'all') {
      query.priority = priority;
    }
    
    // Search filter
    if (search && search.trim() !== '') {
      const searchRegex = new RegExp(search, 'i');
      query.$or = [
        { formName: searchRegex },
        { requesterName: searchRegex },
        { 'formData.formTitle': searchRegex },
        { 'formData.projectName': searchRegex },
        { 'formData.description': searchRegex }
      ];
    }
    
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    // Get requests with pagination
    const requests = await Request.find(query)
      .sort({ createdAt: -1, priority: -1 })
      .skip(skip)
      .limit(parseInt(limit));
    
    const total = await Request.countDocuments(query);
    
    // Get statistics by department
    const departmentStats = await Request.aggregate([
      { $match: query },
      { $group: { 
        _id: '$requesterDepartment', 
        total: { $sum: 1 },
        pending: { 
          $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } 
        },
        inReview: { 
          $sum: { $cond: [{ $regexMatch: { input: '$status', regex: /^under-/ } }, 1, 0] } 
        },
        completed: { 
          $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } 
        },
        rejected: { 
          $sum: { $cond: [{ $eq: ['$status', 'rejected'] }, 1, 0] } 
        },
        returned: { 
          $sum: { $cond: [{ $eq: ['$status', 'returned'] }, 1, 0] } 
        }
      }}
    ]);
    
    res.json({
      success: true,
      data: requests,
      stats: {
        byDepartment: departmentStats,
        total: total,
        summary: {
          pending: departmentStats.reduce((sum, dept) => sum + dept.pending, 0),
          inReview: departmentStats.reduce((sum, dept) => sum + dept.inReview, 0),
          completed: departmentStats.reduce((sum, dept) => sum + dept.completed, 0)
        }
      },
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit))
      }
    });
    
  } catch (error) {
    console.error('❌ Error fetching directorate general all requests:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 3. Get ALL complaints across all departments
app.get('/api/directorate-general/all-complaints', async (req, res) => {
  try {
    console.log('🏛️ DIRECTORATE GENERAL: Fetching ALL complaints across all departments');
    
    const { status, priority, limit = 200, page = 1, search } = req.query;
    
    let query = { visibleToAllDepartments: true };
    
    // Status filter
    if (status && status !== 'all') {
      query.status = status;
    }
    
    // Priority filter
    if (priority && priority !== 'all') {
      query.priority = priority;
    }
    
    // Search filter
    if (search && search.trim() !== '') {
      const searchRegex = new RegExp(search, 'i');
      query.$or = [
        { title: searchRegex },
        { description: searchRegex },
        { requesterName: searchRegex },
        { referenceNumber: searchRegex }
      ];
    }
    
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    // Get complaints with pagination
    const complaints = await Complaint.find(query)
      .sort({ createdAt: -1, priority: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .populate('requesterId', 'name email department subdepartment')
      .populate('assignedToUserId', 'name email role');
    
    const total = await Complaint.countDocuments(query);
    
    // Get statistics by department
    const departmentStats = await Complaint.aggregate([
      { $match: query },
      { $group: { 
        _id: '$assignedToDepartment', 
        total: { $sum: 1 },
        pending: { 
          $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } 
        },
        inProgress: { 
          $sum: { $cond: [{ $eq: ['$status', 'in-progress'] }, 1, 0] } 
        },
        resolved: { 
          $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } 
        },
        closed: { 
          $sum: { $cond: [{ $eq: ['$status', 'closed'] }, 1, 0] } 
        }
      }}
    ]);
    
    res.json({
      success: true,
      data: complaints,
      stats: {
        byDepartment: departmentStats,
        total: total,
        summary: {
          pending: departmentStats.reduce((sum, dept) => sum + dept.pending, 0),
          inProgress: departmentStats.reduce((sum, dept) => sum + dept.inProgress, 0),
          resolved: departmentStats.reduce((sum, dept) => sum + dept.resolved, 0)
        }
      },
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit))
      }
    });
    
  } catch (error) {
    console.error('❌ Error fetching directorate general all complaints:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 4. Get performance metrics for all departments
app.get('/api/directorate-general/performance', async (req, res) => {
  try {
    console.log('🏛️ DIRECTORATE GENERAL: Fetching performance metrics');
    
    const departments = ['IAS', 'DG', 'IWIS', 'ISS', 'DPIS'];
    const performanceData = [];
    
    for (const dept of departments) {
      const deptStats = await getDepartmentPerformance(dept);
      performanceData.push({
        department: dept,
        ...deptStats
      });
    }
    
    res.json({
      success: true,
      data: performanceData
    });
    
  } catch (error) {
    console.error('❌ Error fetching directorate general performance:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

async function getDepartmentPerformance(department) {
  const subdepts = departmentStructure[department] || [];
  const departmentSubdepts = subdepts.filter(subdept => subdept !== 'HEAD');
  
  // Request performance
  const completedRequests = await Request.find({
    requesterDepartment: department,
    requesterSubdepartment: { $in: departmentSubdepts },
    status: 'completed',
    'completionDetails.completedAt': { $exists: true }
  });
  
  let totalRequestTime = 0;
  let completedRequestCount = 0;
  
  completedRequests.forEach(request => {
    if (request.completionDetails.completedAt && request.createdAt) {
      const completionTime = request.completionDetails.completedAt - request.createdAt;
      totalRequestTime += completionTime;
      completedRequestCount++;
    }
  });
  
  const avgRequestTime = completedRequestCount > 0 ? 
    Math.round(totalRequestTime / completedRequestCount / (1000 * 60 * 60 * 24) * 10) / 10 : 0;
  
  // Complaint performance
  const resolvedComplaints = await Complaint.find({
    assignedToDepartment: department,
    assignedToSubdepartment: { $in: departmentSubdepts },
    status: 'resolved',
    'resolution.resolvedAt': { $exists: true }
  });
  
  let totalComplaintTime = 0;
  let resolvedComplaintCount = 0;
  
  resolvedComplaints.forEach(complaint => {
    if (complaint.resolution.resolvedAt && complaint.createdAt) {
      const resolutionTime = complaint.resolution.resolvedAt - complaint.createdAt;
      totalComplaintTime += resolutionTime;
      resolvedComplaintCount++;
    }
  });
  
  const avgComplaintTime = resolvedComplaintCount > 0 ? 
    Math.round(totalComplaintTime / resolvedComplaintCount / (1000 * 60 * 60 * 24) * 10) / 10 : 0;
  
  const totalRequests = await Request.countDocuments({
    requesterDepartment: department,
    requesterSubdepartment: { $in: departmentSubdepts }
  });
  
  const totalComplaints = await Complaint.countDocuments({
    assignedToDepartment: department,
    assignedToSubdepartment: { $in: departmentSubdepts }
  });
  
  return {
    requestCompletionRate: totalRequests > 0 ? 
      Math.round((completedRequestCount / totalRequests) * 100) : 0,
    complaintResolutionRate: totalComplaints > 0 ? 
      Math.round((resolvedComplaintCount / totalComplaints) * 100) : 0,
    avgRequestTime: avgRequestTime,
    avgComplaintTime: avgComplaintTime,
    totalRequests: totalRequests,
    totalComplaints: totalComplaints,
    completedRequests: completedRequestCount,
    resolvedComplaints: resolvedComplaintCount
  };
}
// ✅ NEW: Get requesters from specific department and subdepartment
app.get('/api/users/requesters/:department/:subdepartment', async (req, res) => {
  try {
    const { department, subdepartment } = req.params;
    
    console.log(`👤 Fetching requesters for ${department}/${subdepartment}`);
    
    const requesters = await User.find({
      department: department,
      subdepartment: subdepartment,
      role: 'requester',
      status: 'active'
    }).select('-password');
    
    console.log(`✅ Found ${requesters.length} requesters in ${subdepartment} sub-department`);
    
    // Debug: Log requester details
    if (requesters.length === 0) {
      console.log(`⚠️ No requesters found. Checking database...`);
      const allUsers = await User.find({
        department: department,
        subdepartment: subdepartment
      }).select('name role status');
      console.log(`   All users in ${subdepartment}:`, allUsers.map(u => ({ name: u.name, role: u.role, status: u.status })));
    } else {
      requesters.forEach(req => {
        console.log(`   - ${req.name} (${req.employeeId}) - ${req.email}`);
      });
    }
    
    res.json({
      success: true,
      data: requesters,
      count: requesters.length,
      message: requesters.length > 0 ? 
        `Found ${requesters.length} requesters in ${subdepartment}` :
        `No requesters found in ${subdepartment} sub-department. Please add requesters first.`
    });
  } catch (error) {
    console.error('❌ Error fetching requesters:', error);
    res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
});

app.get('/api/users/department/:department', async (req, res) => {
  try {
    const { department } = req.params;
    const users = await User.find({ department: department }).select('-password');
    
    const deptHead = await User.findOne({
      department: department,
      subdepartment: 'HEAD',
      role: 'head',
      status: 'active'
    }).select('-password');
    
    const subDeptHeads = await User.find({
      department: department,
      isSubDeptHead: true,
      status: 'active',
      subdepartment: { $ne: 'HEAD' }
    }).select('-password');
    
    const usersBySubdept = {};
    const subdepts = [...new Set(users.map(u => u.subdepartment).filter(s => s))];
    
    for (const subdept of subdepts) {
      usersBySubdept[subdept] = users.filter(u => u.subdepartment === subdept);
    }
    
    res.json({
      success: true,
      data: users,
      deptHead: deptHead,
      subDeptHeads: subDeptHeads,
      usersBySubdept: usersBySubdept,
      stats: {
        total: users.length,
        active: users.filter(u => u.status === 'active').length,
        inactive: users.filter(u => u.status === 'inactive').length,
        pending: users.filter(u => u.status === 'pending').length,
        onLeave: users.filter(u => u.status === 'on-leave').length
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get('/api/users/department-heads', async (req, res) => {
  try {
    const deptHeads = await User.find({
      subdepartment: 'HEAD',
      role: 'head',
      status: 'active'
    }).select('-password');
    
    res.json({ success: true, data: deptHeads });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.post('/api/users/filter', async (req, res) => {
  try {
    const { department, role, subdepartment, status } = req.body;
    let query = {};
    
    if (department) query.department = department;
    if (role) query.role = role;
    if (subdepartment) query.subdepartment = subdepartment;
    if (status) query.status = status;
    
    const users = await User.find(query).select('-password');
    res.json({ success: true, data: users, count: users.length });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get('/api/users/search/advanced', async (req, res) => {
  try {
    const { query, department, role, status, hasSubdeptHead } = req.query;
    let searchQuery = {};
    
    if (query) {
      searchQuery.$or = [
        { name: { $regex: query, $options: 'i' } },
        { email: { $regex: query, $options: 'i' } },
        { employeeId: { $regex: query, $options: 'i' } },
        { department: { $regex: query, $options: 'i' } },
        { subdepartment: { $regex: query, $options: 'i' } }
      ];
    }
    
    if (department && department !== 'all') searchQuery.department = department;
    if (role && role !== 'all') searchQuery.role = role;
    if (status && status !== 'all') searchQuery.status = status;
    
    if (hasSubdeptHead === 'true') searchQuery.isSubDeptHead = true;
    else if (hasSubdeptHead === 'false') searchQuery.isSubDeptHead = false;
    
    const users = await User.find(searchQuery)
      .select('-password')
      .sort({ createdAt: -1 })
      .limit(100);
    
    res.json({ success: true, data: users, count: users.length });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get('/api/users/stats/overview', async (req, res) => {
  try {
    const totalUsers = await User.countDocuments();
    const activeUsers = await User.countDocuments({ status: 'active' });
    const inactiveUsers = await User.countDocuments({ status: 'inactive' });
    const pendingUsers = await User.countDocuments({ status: 'pending' });
    const onLeaveUsers = await User.countDocuments({ status: 'on-leave' });
    
    const roleCounts = await User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]);
    const deptCounts = await User.aggregate([{ $group: { _id: '$department', count: { $sum: 1 } } }]);
    
    const subDeptHeadsCount = await User.countDocuments({ 
      isSubDeptHead: true,
      status: 'active'
    });
    
    const deptHeadsCount = await User.countDocuments({
      subdepartment: 'HEAD',
      role: 'head',
      status: 'active'
    });
    
    res.json({
      success: true,
      data: {
        totalUsers,
        activeUsers,
        inactiveUsers,
        pendingUsers,
        onLeaveUsers,
        roleDistribution: roleCounts,
        departmentDistribution: deptCounts,
        subDeptHeadsCount,
        deptHeadsCount,
        statsByStatus: {
          active: activeUsers,
          inactive: inactiveUsers,
          pending: pendingUsers,
          onLeave: onLeaveUsers
        }
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get('/api/users/id/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const user = await User.findById(id).select('-password');
    
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    
    const unreadCount = await Notification.countDocuments({ 
      userId: user._id, 
      status: 'unread' 
    });
    
    res.json({
      success: true,
      data: {
        ...user.toObject(),
        unreadNotificationCount: unreadCount
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get('/api/users/check-head/:department/:subdepartment', async (req, res) => {
  try {
    const { department, subdepartment } = req.params;
    
    let query;
    if (subdepartment === 'HEAD') {
      query = {
        department: department,
        subdepartment: 'HEAD',
        role: 'head',
        status: 'active'
      };
    } else {
      query = {
        department: department,
        subdepartment: subdepartment,
        isSubDeptHead: true,
        status: 'active'
      };
    }
    
    const existingHead = await User.findOne(query).select('name email role employeeId');
    res.json({ success: true, hasHead: !!existingHead, existingHead: existingHead });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get('/api/users/subdept-heads/:department', async (req, res) => {
  try {
    const { department } = req.params;
    const subDeptHeads = await User.find({
      department: department,
      isSubDeptHead: true,
      status: 'active',
      subdepartment: { $ne: 'HEAD' }
    }).select('-password');
    
    res.json({ success: true, data: subDeptHeads });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});
// ============ LOGIN ENDPOINT - FULLY FIXED ============
app.post('/api/auth/login', 
  loginLimiter,
  [
    body('identifier').notEmpty(),
    body('password').notEmpty()
  ], 
  async (req, res) => {
    try {
      const { identifier, password } = req.body;

      console.log(`🔐 Login attempt with: ${identifier}`);

      if (!identifier || !password) {
        return res.json({
          success: false,
          message: 'Please provide Employee ID/Email and Password'
        });
      }

      // Build query based on identifier type
      let query = {};
      if (identifier.includes('@')) {
        query.email = identifier.toLowerCase();
      } else {
        query.employeeId = identifier.toUpperCase();
      }

      const user = await User.findOne(query);

      if (!user) {
        console.log(`❌ User not found: ${identifier}`);
        return res.json({
          success: false,
          message: 'Invalid Employee ID/Email or Password'
        });
      }

      // ✅ CORRECT PASSWORD COMPARISON
      const isValid = await bcrypt.compare(password, user.password);
      if (!isValid) {
        console.log(`❌ Wrong password for: ${identifier}`);
        return res.json({
          success: false,
          message: 'Invalid Employee ID/Email or Password'
        });
      }

      // Check account status
      if (user.status !== 'active') {
        return res.json({
          success: false,
          message: `Account is ${user.status}. Please contact administrator.`
        });
      }

      // Get unread notification count
      const unreadCount = await Notification.countDocuments({
        userId: user._id,
        status: 'unread'
      });

      console.log(`✅ Login successful: ${user.name} (${user.role})`);

      // Prepare user data (exclude password)
      const userData = {
        _id: user._id,
        id: user._id,
        name: user.name,
        email: user.email,
        employeeId: user.employeeId,
        role: user.role,
        department: user.department || '',
        subdepartment: user.subdepartment || '',
        isSubDeptHead: user.isSubDeptHead || false,
        phone: user.phone || '',
        status: user.status,
        notificationSettings: user.notificationSettings || {
          emailNotifications: true,
          pushNotifications: true,
          desktopNotifications: true
        },
        unreadNotificationCount: unreadCount,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt
      };

      // Add department size for heads
      if (user.role === 'head' && user.department) {
        const deptSize = await User.countDocuments({
          department: user.department,
          status: 'active'
        });
        userData.departmentSize = deptSize;
      }

      res.json({
        success: true,
        user: userData
      });

    } catch (error) {
      console.error('❌ Login error:', error.message);
      res.status(500).json({
        success: false,
        message: 'Server error during login. Please try again.'
      });
    }
  }
);

// ============ 13. TOKEN REFRESH ENDPOINT ============
app.post('/api/auth/refresh-token', async (req, res) => {
  try {
    const { refreshToken } = req.body;
    
    if (!refreshToken) {
      return res.status(401).json({
        success: false,
        message: 'Refresh token required'
      });
    }
    
    // Find user with this refresh token
    const user = await User.findOne({
      'refreshTokens.token': refreshToken,
      'refreshTokens.expiresAt': { $gt: new Date() }
    });
    
    if (!user) {
      auditLogger.log({
        type: 'auth',
        action: 'REFRESH_FAILED',
        status: 'failure',
        reason: 'Invalid or expired refresh token'
      });
      
      return res.status(401).json({
        success: false,
        message: 'Invalid refresh token'
      });
    }
    
    // Generate new tokens
    const { accessToken, refreshToken: newRefreshToken } = generateTokens(user);
    
    // Remove old refresh token and add new one
    user.refreshTokens = user.refreshTokens.filter(t => t.token !== refreshToken);
    user.refreshTokens.push({
      token: newRefreshToken,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      deviceInfo: req.get('user-agent')
    });
    
    await user.save();
    
    auditLogger.log({
      type: 'auth',
      action: 'TOKEN_REFRESHED',
      userId: user._id,
      user: user.email,
      status: 'success'
    });
    
    res.json({
      success: true,
      token: accessToken,
      refreshToken: newRefreshToken
    });
    
  } catch (error) {
    console.error('❌ Refresh token error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to refresh token'
    });
  }
});

// ============ 14. PASSWORD MANAGEMENT ENDPOINTS ============
app.post('/api/auth/change-password',
  authenticateToken,
  [
    body('currentPassword').notEmpty(),
    body('newPassword').isLength({ min: SECURITY_CONFIG.passwordMinLength })
  ],
  async (req, res) => {
    try {
      const { currentPassword, newPassword } = req.body;
      const userId = req.user.id;
      
      const user = await User.findById(userId);
      
      // Verify current password
      const isValid = await bcrypt.compare(currentPassword, user.password);
      if (!isValid) {
        return res.status(401).json({
          success: false,
          message: 'Current password is incorrect'
        });
      }
      
      // Validate password strength
      const validation = validatePasswordStrength(newPassword);
      if (!validation.isValid) {
        return res.status(400).json({
          success: false,
          message: 'Password does not meet security requirements',
          errors: validation.errors
        });
      }
      
      // Check password history
      if (user.passwordHistory) {
        for (const history of user.passwordHistory) {
          const match = await bcrypt.compare(newPassword, history.password);
          if (match) {
            return res.status(400).json({
              success: false,
              message: 'Cannot reuse any of your last 5 passwords'
            });
          }
        }
      }
      
      // Hash new password
      const hashedPassword = await hashPassword(newPassword);
      
      // Update password history
      if (!user.passwordHistory) user.passwordHistory = [];
      user.passwordHistory.push({
        password: user.password, // Store old password
        changedAt: new Date()
      });
      
      // Keep only last N passwords
      if (user.passwordHistory.length > SECURITY_CONFIG.passwordHistoryCount) {
        user.passwordHistory = user.passwordHistory.slice(-SECURITY_CONFIG.passwordHistoryCount);
      }
      
      // Update password
      user.password = hashedPassword;
      user.passwordChangedAt = new Date();
      
      // Invalidate all refresh tokens
      user.refreshTokens = [];
      
      await user.save();
      
      auditLogger.log({
        type: 'auth',
        action: 'PASSWORD_CHANGED',
        userId: user._id,
        user: user.email,
        status: 'success'
      });
      
      res.json({
        success: true,
        message: 'Password changed successfully. Please login again.'
      });
      
    } catch (error) {
      console.error('❌ Password change error:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to change password'
      });
    }
});

// ============ 16. AUTHENTICATION MIDDLEWARE ============
async function authenticateToken(req, res, next) {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    if (!token) {
      auditLogger.log({
        type: 'auth',
        action: 'AUTH_FAILED',
        ip: req.ip,
        status: 'failure',
        reason: 'No token provided'
      });
      
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }
    
    const decoded = jwt.verify(token, SECURITY_CONFIG.jwtSecret);
    
    // Check if user still exists
    const user = await User.findById(decoded.id);
    if (!user || user.status !== 'active') {
      return res.status(403).json({
        success: false,
        message: 'User account is disabled or not found'
      });
    }
    
    // Check if password was changed after token was issued
    if (user.passwordChangedAt) {
      const tokenIssuedAt = decoded.iat * 1000;
      if (user.passwordChangedAt.getTime() > tokenIssuedAt) {
        return res.status(401).json({
          success: false,
          message: 'Password was changed. Please login again.'
        });
      }
    }
    
    req.user = decoded;
    req.userId = decoded.id;
    
    next();
    
  } catch (error) {
    auditLogger.log({
      type: 'auth',
      action: 'TOKEN_INVALID',
      ip: req.ip,
      status: 'failure',
      reason: error.message
    });
    
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token expired',
        code: 'TOKEN_EXPIRED'
      });
    }
    
    return res.status(403).json({
      success: false,
      message: 'Invalid token'
    });
  }
}

// ============ 🔥 NEW: EDIT/UPDATE REQUEST ENDPOINT 🔥 ============
app.put('/api/requests/:id/update', async (req, res) => {
  try {
    const { id } = req.params;
    const { 
      formData, 
      formName, 
      priority, 
      updatedBy, 
      action, 
      status,
      currentSubdepartment,
      formId,
      requesterName,
      requesterEmail,
      requesterSubdepartment,
      requesterDepartment
    } = req.body;
    
    console.log(`✏️ [UPDATE REQUEST] Request ${id} by ${updatedBy?.name} (${updatedBy?.email})`);
    console.log(`   - Action: ${action}`);
    console.log(`   - Updated by email: ${updatedBy?.email}`);
    console.log(`   - Updated by role: ${updatedBy?.role}`);
    
    // Find the request
    const request = await Request.findById(id);
    if (!request) {
      return res.status(404).json({ 
        success: false, 
        message: 'Request not found' 
      });
    }
    
    console.log(`📋 Current request details:`);
    console.log(`   - Form: ${request.formName}`);
    console.log(`   - Status: ${request.status}`);
    console.log(`   - Requester: ${request.requesterName} (${request.requesterEmail})`);
    
    // Normalize emails for comparison (lowercase)
    const requestEmail = request.requesterEmail?.toLowerCase().trim();
    const updatedByEmail = updatedBy?.email?.toLowerCase().trim();
    
    console.log(`   - Normalized emails:`);
    console.log(`     Request: ${requestEmail}`);
    console.log(`     Updated by: ${updatedByEmail}`);
    
    // Check permissions - only the original requester or approver can update
    const isRequester = requestEmail === updatedByEmail;
    const isApprover = updatedBy?.role === 'approver';
    
    console.log(`   - Is original requester: ${isRequester}`);
    console.log(`   - Is approver: ${isApprover}`);
    
    // Check if user can edit this request
    if (!isRequester && !isApprover) {
      console.log(`❌ Permission denied: User is not the original requester or an approver`);
      console.log(`   - Expected email: ${request.requesterEmail}`);
      console.log(`   - Got email: ${updatedBy?.email}`);
      return res.status(403).json({ 
        success: false, 
        message: 'You do not have permission to edit this request. Only the original requester or approver can edit.' 
      });
    }
    
    // Check if request can be edited (only pending, returned, or under-review statuses)
    const editableStatuses = ['pending', 'returned'];
    const isUnderReview = request.status?.includes('under-');
    
    if (!editableStatuses.includes(request.status) && !isUnderReview) {
      console.log(`❌ Cannot edit: Request status is ${request.status}`);
      return res.status(400).json({ 
        success: false, 
        message: `Cannot edit request with status: ${request.status}. Only pending, returned, or under-review requests can be edited.` 
      });
    }
    
    // If resubmitting, reset status to pending
    const newStatus = (action === 'resubmit' || action === 'update') ? 
      (status || 'pending') : 
      request.status;
    
    // Create approval history entry for the update
    const updateEntry = {
      department: updatedBy.department,
      subdepartment: updatedBy.subdepartment,
      action: action || 'updated',
      comment: action === 'resubmit' ? 
        `Request updated and resubmitted by ${updatedBy.name}` : 
        `Request updated by ${updatedBy.name}`,
      decidedBy: {
        id: String(updatedBy.id || updatedBy._id),
        name: updatedBy.name,
        role: updatedBy.role,
        department: updatedBy.department,
        subdepartment: updatedBy.subdepartment,
        email: updatedBy.email // Add email to decidedBy for tracking
      },
      timestamp: new Date()
    };
    
    // Update request fields
    if (formData) request.formData = formData;
    if (formName) request.formName = formName;
    if (priority) request.priority = priority;
    if (formId) request.formId = formId;
    if (requesterName) request.requesterName = requesterName;
    if (requesterEmail) request.requesterEmail = requesterEmail;
    if (requesterSubdepartment) request.requesterSubdepartment = requesterSubdepartment;
    if (requesterDepartment) request.requesterDepartment = requesterDepartment;
    
    request.status = newStatus;
    request.currentSubdepartment = currentSubdepartment || request.requesterSubdepartment;
    request.updatedAt = new Date();
    request.visibleToApprover = true;
    request.dashboardCategory = newStatus === 'pending' ? 'pending' : request.dashboardCategory;
    
    // Add to approval history
    request.approvalHistory.push(updateEntry);
    
    // Save the updated request
    await request.save({ validateBeforeSave: false });
    
    console.log(`✅ Request updated successfully`);
    console.log(`   - New status: ${request.status}`);
    console.log(`   - Updated by: ${updatedBy.name} (${updatedBy.email})`);
    
    // Notify the requester that their request was updated
    await notifyRequesterOnStatusChange(request, 'resubmitted', updatedBy);
    
    // If request was resubmitted, notify approvers
    if (action === 'resubmit') {
      await notifyApproverOnNewRequest(request);
      console.log(`📢 Notified approvers in ${request.currentSubdepartment} about resubmitted request`);
    }
    
    res.json({
      success: true,
      message: action === 'resubmit' ? 
        'Request updated and resubmitted successfully' : 
        'Request updated successfully',
      data: request
    });
    
  } catch (error) {
    console.error('❌ Error updating request:', error);
    res.status(500).json({ 
      success: false, 
      message: error.message || 'Failed to update request'
    });
  }
});

// ============ 🔥 NEW: ASSIGN TO REQUESTER ENDPOINT 🔥 ============
app.post('/api/requests/:id/assign-to-requester', async (req, res) => {
  try {
    const { id } = req.params;
    const { requesterId, assignedBy, comment } = req.body;
    
    console.log(`👤 [ASSIGN TO REQUESTER] Request ${id} to requester ${requesterId} by ${assignedBy?.name}`);
    console.log(`   - Assigned by sub-department: ${assignedBy?.subdepartment}`);
    console.log(`   - Requester ID: ${requesterId}`);
    console.log(`   - Comment: ${comment}`);
    
    // Validate required fields
    if (!requesterId || !assignedBy) {
      return res.status(400).json({
        success: false,
        message: 'Requester ID and assignedBy information are required'
      });
    }
    
    const request = await Request.findById(id);
    if (!request) {
      return res.status(404).json({ 
        success: false, 
        message: 'Request not found' 
      });
    }
    
    console.log(`📋 Request details:`);
    console.log(`   - Form: ${request.formName}`);
    console.log(`   - Current status: ${request.status}`);
    console.log(`   - Current sub-department: ${request.currentSubdepartment}`);
    console.log(`   - Assigned by sub-department: ${assignedBy.subdepartment}`);
    
    // Check if request is under review by the assignedBy sub-department
    const isUnderReview = request.status === `under-${assignedBy.subdepartment.toLowerCase()}-review`;
    
    if (!isUnderReview) {
      console.log(`❌ Cannot assign: Request is not under review by ${assignedBy.subdepartment}`);
      console.log(`   - Request status: ${request.status}`);
      console.log(`   - Expected status: under-${assignedBy.subdepartment.toLowerCase()}-review`);
      
      return res.status(403).json({
        success: false,
        message: `You cannot assign this request. It must be under review by your sub-department (${assignedBy.subdepartment}). Current status: ${request.status}`
      });
    }
    
    // Check if the approver has permission (request should be under their sub-department review)
    if (request.currentSubdepartment !== assignedBy.subdepartment) {
      console.log(`❌ Cannot assign: Request under different sub-department`);
      console.log(`   - Request sub-department: ${request.currentSubdepartment}`);
      console.log(`   - Approver sub-department: ${assignedBy.subdepartment}`);
      
      return res.status(403).json({
        success: false,
        message: `You cannot assign this request. It is currently under ${request.currentSubdepartment} sub-department review.`
      });
    }
    
    // Get requester details
    const requester = await User.findById(requesterId);
    if (!requester) {
      return res.status(404).json({ 
        success: false, 
        message: 'Requester not found' 
      });
    }
    
    console.log(`👤 Requester details:`);
    console.log(`   - Name: ${requester.name}`);
    console.log(`   - Role: ${requester.role}`);
    console.log(`   - Sub-department: ${requester.subdepartment}`);
    console.log(`   - Assigned by sub-department: ${assignedBy.subdepartment}`);
    
    // Check if user has correct role
    if (requester.role !== 'requester') {
      return res.status(400).json({
        success: false,
        message: 'User is not a requester. Only users with "requester" role can be assigned work.'
      });
    }
    
    // Check if requester is in the same sub-department
    if (requester.subdepartment !== assignedBy.subdepartment) {
      console.log(`❌ Requester is in different sub-department`);
      console.log(`   - Requester sub-department: ${requester.subdepartment}`);
      console.log(`   - Assigned by sub-department: ${assignedBy.subdepartment}`);
      
      return res.status(400).json({
        success: false,
        message: `Requester must be in ${assignedBy.subdepartment} sub-department. This requester is in ${requester.subdepartment}.`
      });
    }
    
    console.log(`📝 Marking request as 'completed' and assigning to ${requester.name}...`);
    
    // Create approval history entry for assignment
    const assignmentEntry = {
      department: assignedBy.department,
      subdepartment: assignedBy.subdepartment,
      action: 'assigned_to_requester',
      comment: comment || `Assigned to ${requester.name} from ${requester.subdepartment}`,
      decidedBy: {
        id: String(assignedBy.id || assignedBy._id),
        name: assignedBy.name,
        role: assignedBy.role,
        department: assignedBy.department,
        subdepartment: assignedBy.subdepartment
      },
      assignedToName: requester.name,
      timestamp: new Date()
    };
    
    // Update request status to COMPLETED
    request.status = 'completed';
    request.currentSubdepartment = null; // Request is completed, no longer in any sub-department
    request.forwardedToSubdepartment = null;
    request.assignedToSubdepartment = null;
    request.assignedToRequesterId = requester._id;
    request.assignedToRequesterName = requester.name;
    request.assignedToRequesterEmail = requester.email;
    request.assignedToRequesterSubdepartment = requester.subdepartment;
    request.assignedAt = new Date();
    request.visibleToApprover = false;
    request.dashboardCategory = 'completed';
    
    // Set completion details
    request.completionDetails = {
      completedBy: {
        id: String(requester._id),
        name: requester.name,
        role: requester.role,
        department: requester.department,
        subdepartment: requester.subdepartment
      },
      completionNotes: comment || `Completed by ${requester.name} as assigned by ${assignedBy.name}`,
      completedAt: new Date(),
      attachments: []
    };
    
    request.approvalHistory.push(assignmentEntry);
    request.updatedAt = new Date();
    
    await request.save({ validateBeforeSave: false });
    
    console.log(`✅ Request marked as COMPLETED and assigned to ${requester.name}`);
    
    // Notify the assigned requester
    await notifyRequesterOnAssignment(request, assignedBy, requester);
    
    // Notify the original requester that request is completed
    await notifyRequesterOnStatusChange(request, 'assigned_to_requester', {
      name: assignedBy.name,
      subdepartment: assignedBy.subdepartment,
      department: assignedBy.department,
      assignedToName: requester.name
    });
    
    console.log(`📢 Notifications sent to both requesters`);
    
    res.json({
      success: true,
      message: `Request assigned to ${requester.name} and marked as COMPLETED`,
      data: request,
      note: 'Request is immediately marked as completed upon assignment to requester'
    });
    
  } catch (error) {
    console.error('❌ Error assigning request to requester:', error);
    res.status(500).json({ 
      success: false, 
      message: error.message || 'Failed to assign request to requester'
    });
  }
});

// ============ 🔥 CRITICAL FIX: APPROVER ENDPOINTS 🔥 ============

// ✅ FIXED: Get pending requests INCLUDING FORWARDED REQUESTS
app.post('/api/requests/pending-for-subdepartment', async (req, res) => {
  try {
    const { approverSubdepartment, approverDepartment } = req.body;
    
    console.log(`🔍 APPROVER [${approverSubdepartment}]: Fetching pending requests`);
    
    if (!approverSubdepartment) {
      return res.status(400).json({ 
        success: false, 
        message: 'Approver sub-department is required' 
      });
    }
    
    const pendingRequests = await Request.find({
      $or: [
        {
          requesterSubdepartment: approverSubdepartment,
          status: 'pending'
        },
        {
          forwardedToSubdepartment: approverSubdepartment,
          status: { $regex: `^forwarded-to-${approverSubdepartment.toLowerCase()}` }
        }
      ],
      visibleToApprover: true
    }).sort({ createdAt: -1, priority: -1 });
    
    console.log(`✅ Found ${pendingRequests.length} pending/forwarded requests for ${approverSubdepartment}`);
    
    res.json({
      success: true,
      data: pendingRequests,
      count: pendingRequests.length,
      subdepartment: approverSubdepartment
    });
  } catch (error) {
    console.error('❌ Error fetching pending requests:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ✅ FIXED: Get all requests for approver's view (read-only) INCLUDING FORWARDED
app.post('/api/requests/all-for-subdepartment', async (req, res) => {
  try {
    const { approverSubdepartment, approverDepartment, includeForwarded = true } = req.body;
    
    console.log(`🔍 APPROVER [${approverSubdepartment}]: Fetching ALL requests (read-only view) with forwarded: ${includeForwarded}`);
    
    if (!approverSubdepartment) {
      return res.status(400).json({ 
        success: false, 
        message: 'Approver sub-department is required' 
      });
    }
    
    let query = {
      $or: [
        { requesterSubdepartment: approverSubdepartment },
        { currentSubdepartment: approverSubdepartment }
      ]
    };
    
    if (includeForwarded) {
      query.$or.push({ forwardedToSubdepartment: approverSubdepartment });
    }
    
    const allRequests = await Request.find(query)
      .sort({ createdAt: -1, priority: -1 });
    
    console.log(`✅ Found ${allRequests.length} total requests for ${approverSubdepartment} (read-only view)`);
    
    res.json({
      success: true,
      data: allRequests,
      count: allRequests.length,
      subdepartment: approverSubdepartment,
      isReadOnlyView: true,
      includesForwarded: includeForwarded
    });
  } catch (error) {
    console.error('❌ Error fetching all requests:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ✅ Get dashboard data for approver
app.post('/api/requests/dashboard-for-approver', async (req, res) => {
  try {
    const { approverSubdepartment, approverDepartment } = req.body;
    
    console.log(`🔍 APPROVER [${approverSubdepartment}]: Fetching dashboard data`);
    
    if (!approverSubdepartment) {
      return res.status(400).json({ 
        success: false, 
        message: 'Approver sub-department is required' 
      });
    }
    
    const pendingRequests = await Request.find({
      $or: [
        {
          requesterSubdepartment: approverSubdepartment,
          status: 'pending'
        },
        {
          forwardedToSubdepartment: approverSubdepartment,
          status: { $regex: `^forwarded-to-${approverSubdepartment.toLowerCase()}` }
        }
      ],
      visibleToApprover: true
    }).sort({ createdAt: -1 }).limit(10);
    
    const underReviewRequests = await Request.find({
      currentSubdepartment: approverSubdepartment,
      status: { $regex: `^under-${approverSubdepartment.toLowerCase()}-review` },
      visibleToApprover: true
    }).sort({ updatedAt: -1 }).limit(10);
    
    const completedRequests = await Request.find({
      $or: [
        { requesterSubdepartment: approverSubdepartment, status: 'completed' },
        { forwardedToSubdepartment: approverSubdepartment, status: 'completed' }
      ],
      visibleToApprover: true
    }).sort({ updatedAt: -1 }).limit(10);
    
    const forwardedToMeRequests = await Request.find({
      forwardedToSubdepartment: approverSubdepartment,
      status: { $regex: `^forwarded-to-${approverSubdepartment.toLowerCase()}` },
      visibleToApprover: true
    }).sort({ updatedAt: -1 }).limit(10);
    
    const totalRequests = await Request.countDocuments({ 
      $or: [
        { requesterSubdepartment: approverSubdepartment },
        { forwardedToSubdepartment: approverSubdepartment }
      ]
    });
    
    const pendingCount = await Request.countDocuments({ 
      $or: [
        {
          requesterSubdepartment: approverSubdepartment,
          status: 'pending'
        },
        {
          forwardedToSubdepartment: approverSubdepartment,
          status: { $regex: `^forwarded-to-${approverSubdepartment.toLowerCase()}` }
        }
      ]
    });
    
    const reviewCount = await Request.countDocuments({ 
      currentSubdepartment: approverSubdepartment,
      status: { $regex: `^under-${approverSubdepartment.toLowerCase()}-review` }
    });
    
    const completedCount = await Request.countDocuments({ 
      $or: [
        { requesterSubdepartment: approverSubdepartment, status: 'completed' },
        { forwardedToSubdepartment: approverSubdepartment, status: 'completed' }
      ]
    });
    
    const forwardedToMeCount = await Request.countDocuments({
      forwardedToSubdepartment: approverSubdepartment,
      status: { $regex: `^forwarded-to-${approverSubdepartment.toLowerCase()}` }
    });
    
    const dashboardData = {
      pending: pendingRequests,
      underReview: underReviewRequests,
      completed: completedRequests,
      forwardedToMe: forwardedToMeRequests,
      stats: {
        total: totalRequests,
        pending: pendingCount,
        inReview: reviewCount,
        completed: completedCount,
        forwardedToMe: forwardedToMeCount
      }
    };
    
    res.json({
      success: true,
      data: pendingRequests.concat(underReviewRequests, completedRequests, forwardedToMeRequests),
      dashboard: dashboardData,
      subdepartment: approverSubdepartment
    });
  } catch (error) {
    console.error('❌ Error fetching dashboard data:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get('/api/users/approvers/subdepartment/:department/:subdepartment', async (req, res) => {
  try {
    const { department, subdepartment } = req.params;
    
    const approvers = await User.find({
      department: department,
      subdepartment: subdepartment,
      role: 'approver',
      status: 'active'
    }).select('-password');
    
    res.json({
      success: true,
      data: approvers,
      count: approvers.length
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.post('/api/requests/approver-stats', async (req, res) => {
  try {
    const { approverSubdepartment, approverDepartment } = req.body;
    
    if (!approverSubdepartment) {
      return res.status(400).json({
        success: false,
        message: 'Approver sub-department is required'
      });
    }
    
    const totalRequests = await Request.countDocuments({
      $or: [
        { requesterSubdepartment: approverSubdepartment },
        { forwardedToSubdepartment: approverSubdepartment }
      ]
    });
    
    const pendingRequests = await Request.countDocuments({ 
      $or: [
        {
          requesterSubdepartment: approverSubdepartment,
          status: 'pending'
        },
        {
          forwardedToSubdepartment: approverSubdepartment,
          status: { $regex: `^forwarded-to-${approverSubdepartment.toLowerCase()}` }
        }
      ]
    });
    
    const inReviewRequests = await Request.countDocuments({
      currentSubdepartment: approverSubdepartment,
      status: { $regex: `^under-${approverSubdepartment.toLowerCase()}-review` }
    });
    
    const completedRequests = await Request.countDocuments({
      $or: [
        { requesterSubdepartment: approverSubdepartment, status: 'completed' },
        { forwardedToSubdepartment: approverSubdepartment, status: 'completed' }
      ]
    });
    
    const rejectedRequests = await Request.countDocuments({
      requesterSubdepartment: approverSubdepartment,
      status: 'rejected'
    });
    
    const forwardedToMe = await Request.countDocuments({
      forwardedToSubdepartment: approverSubdepartment,
      status: { $regex: `^forwarded-to-${approverSubdepartment.toLowerCase()}` }
    });
    
    const forwardedFromMe = await Request.countDocuments({
      requesterSubdepartment: approverSubdepartment,
      status: { $regex: '^forwarded-to-' }
    });
    
    res.json({
      success: true,
      data: {
        subdepartment: approverSubdepartment,
        stats: {
          total: totalRequests,
          pending: pendingRequests,
          inReview: inReviewRequests,
          completed: completedRequests,
          rejected: rejectedRequests,
          forwardedToMe: forwardedToMe,
          forwardedFromMe: forwardedFromMe
        },
        percentages: {
          pending: totalRequests > 0 ? ((pendingRequests / totalRequests) * 100).toFixed(1) : 0,
          inReview: totalRequests > 0 ? ((inReviewRequests / totalRequests) * 100).toFixed(1) : 0,
          completed: totalRequests > 0 ? ((completedRequests / totalRequests) * 100).toFixed(1) : 0
        }
      }
    });
  } catch (error) {
    console.error('Error fetching approver stats:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ============ REQUEST MANAGEMENT ENDPOINTS ============

app.post('/api/requests', async (req, res) => {
  try {
    const { formId, formName, formType, formData, priority, user } = req.body;
    
    console.log('📥 Form submission from:', user.email);
    
    const requester = await User.findOne({ email: user.email });
    if (!requester) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    
    const finalSubdepartment = user.subdepartment || requester.subdepartment || '';
    
    console.log('📝 Final sub-department to save:', finalSubdepartment);
    
    const request = await Request.create({
      formId,
      formName,
      formType,
      formData,
      priority: priority || 'medium',
      requesterId: requester._id,
      requesterName: requester.name,
      requesterEmail: requester.email,
      requesterDepartment: requester.department,
      requesterSubdepartment: finalSubdepartment,
      currentDepartment: requester.department,
      currentSubdepartment: finalSubdepartment,
      
      status: 'pending',
      dashboardCategory: 'pending',
      
      visibleToRequester: true,
      visibleToApprover: true,
      
      approvalHistory: [{
        department: requester.department,
        subdepartment: finalSubdepartment,
        action: 'submitted',
        comment: 'Request submitted',
        decidedBy: {
          id: String(requester._id),
          name: requester.name,
          role: requester.role,
          department: requester.department,
          subdepartment: finalSubdepartment
        },
        timestamp: new Date()
      }]
    });
    
    console.log(`✅ Request created in DB: ${request._id} for sub-department: ${finalSubdepartment}`);
    
    await createNotification({
      userId: requester._id,
      userEmail: requester.email,
      type: 'request_submitted',
      title: 'Request Submitted Successfully',
      message: `Your request "${request.formName}" has been submitted successfully to ${finalSubdepartment} sub-department.`,
      requestId: request._id,
      requestName: request.formName,
      priority: request.priority === 'urgent' || request.priority === 'high' ? 'high' : 'medium',
      actionable: true,
      actionLink: `/requests/${request._id}`
    });
    
    await notifyApproverOnNewRequest(request);
    
    res.json({ 
      success: true, 
      message: `Request submitted successfully to ${finalSubdepartment} sub-department!`,
      data: request
    });
    
  } catch (error) {
    console.error('❌ Error creating request:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
});

app.post('/api/requests/my-queue', async (req, res) => {
  try {
    const { userId, userRole, userDepartment, userSubdepartment, userEmail, tab = 'dashboard' } = req.body;
    
    console.log(`📋 ${userRole} ${userEmail} (${userSubdepartment}) loading ${tab}...`);
    
    let query = {};
    
    if (userRole === 'requester') {
      const user = await User.findOne({ email: userEmail });
      if (!user) {
        return res.json({ success: false, message: 'User not found', data: [] });
      }
      
      query.requesterId = user._id;
      query.visibleToRequester = true;
      
      if (tab === 'pending') query.status = 'pending';
      else if (tab === 'in-review') query.status = { $regex: `^under-` };
      else if (tab === 'forwarded') query.status = { $regex: '^forwarded-' };
      else if (tab === 'completed') query.status = 'completed';
      else if (tab === 'rejected') query.status = 'rejected';
      else if (tab === 'returned') query.status = 'returned';
      
    } else if (userRole === 'approver') {
      if (!userSubdepartment) {
        return res.status(400).json({
          success: false,
          message: 'Approver sub-department is required'
        });
      }
      
      if (tab === 'pending-approval') {
        query = {
          $or: [
            {
              requesterSubdepartment: userSubdepartment,
              status: 'pending'
            },
            {
              forwardedToSubdepartment: userSubdepartment,
              status: { $regex: `^forwarded-to-${userSubdepartment.toLowerCase()}` }
            }
          ],
          visibleToApprover: true
        };
      } else if (tab === 'dashboard') {
        query = {
          $or: [
            { requesterSubdepartment: userSubdepartment },
            { currentSubdepartment: userSubdepartment },
            { forwardedToSubdepartment: userSubdepartment }
          ],
          visibleToApprover: true
        };
      } else if (tab === 'all-requests') {
        query = {
          $or: [
            { requesterSubdepartment: userSubdepartment },
            { currentSubdepartment: userSubdepartment },
            { forwardedToSubdepartment: userSubdepartment }
          ],
          visibleToApprover: true
        };
      }
    }
    
    const requests = await Request.find(query)
      .sort({ createdAt: -1, priority: -1 })
      .limit(100);
    
    console.log(`✅ Loaded ${requests.length} requests for ${userSubdepartment} ${userRole}`);
    
    res.json({
      success: true,
      data: requests,
      count: requests.length
    });
    
  } catch (error) {
    console.error('❌ Error fetching queue:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ============ ACTIVATE REQUEST ENDPOINT ============
app.post('/api/requests/:id/activate', async (req, res) => {
  try {
    const { id } = req.params;
    const { approver } = req.body;
    
    console.log(`🔓 [ACTIVATE] Attempt by ${approver.name} (${approver.subdepartment}) for request ${id}`);
    
    const request = await Request.findById(id);
    if (!request) {
      return res.status(404).json({ 
        success: false, 
        message: 'Request not found' 
      });
    }
    
    console.log(`✅ [ACTIVATE] Found request: ${request.formName}`);
    console.log(`   - Request from: ${request.requesterSubdepartment}`);
    console.log(`   - Forwarded to: ${request.forwardedToSubdepartment}`);
    console.log(`   - Current status: ${request.status}`);
    console.log(`   - Approver sub-department: ${approver.subdepartment}`);
    
    const isForwardedToApprover = request.forwardedToSubdepartment === approver.subdepartment;
    const isFromOwnSubdepartment = request.requesterSubdepartment === approver.subdepartment;
    
    console.log(`   - isForwardedToApprover: ${isForwardedToApprover}`);
    console.log(`   - isFromOwnSubdepartment: ${isFromOwnSubdepartment}`);
    
    const canActivate = isFromOwnSubdepartment || isForwardedToApprover;
    
    if (!canActivate) {
      console.log(`❌ Cannot activate: Request not for this sub-department`);
      return res.status(403).json({ 
        success: false, 
        message: `You cannot activate this request. It belongs to ${request.requesterSubdepartment} and was forwarded to ${request.forwardedToSubdepartment || 'none'}` 
      });
    }
    
    if (request.status.includes('under-review')) {
      return res.status(400).json({
        success: false,
        message: 'Request is already under review'
      });
    }
    
    const reviewStatus = `under-${approver.subdepartment.toLowerCase()}-review`;
    console.log(`   Setting status to: ${reviewStatus}`);
    
    const approvalEntry = {
      department: approver.department,
      subdepartment: approver.subdepartment,
      action: 'activated',
      comment: isForwardedToApprover ? 
        `Forwarded request from ${request.requesterSubdepartment} activated for review` : 
        'Request activated for review',
      decidedBy: {
        id: String(approver.id || 'unknown'),
        name: approver.name,
        role: approver.role,
        department: approver.department,
        subdepartment: approver.subdepartment
      },
      timestamp: new Date()
    };
    
    await notifyRequesterOnStatusChange(request, 'activated', approver);
    
    request.status = reviewStatus;
    request.currentDepartment = approver.department;
    request.currentSubdepartment = approver.subdepartment;
    request.visibleToApprover = true;
    request.dashboardCategory = 'in-review';
    request.approvalHistory.push(approvalEntry);
    request.updatedAt = new Date();
    
    await request.save({ validateBeforeSave: false });
    
    console.log(`✅ Request activated for ${approver.subdepartment} review`);
    
    const updatedRequest = await Request.findById(id);
    
    res.json({
      success: true,
      message: `Request activated for ${approver.subdepartment} review`,
      data: updatedRequest
    });
    
  } catch (error) {
    console.error('❌ Error activating request:', error.message);
    res.status(500).json({ 
      success: false, 
      message: `Activation failed: ${error.message}`
    });
  }
});

// ============ REQUEST DECISION ENDPOINT ============
app.post('/api/requests/:id/decide', async (req, res) => {
  try {
    const { id } = req.params;
    const { action, comment, decidedBy, targetDepartment, targetSubdepartment } = req.body;
    
    console.log(`🎯 Decision attempt by ${decidedBy.name} (${decidedBy.subdepartment}) - Action: ${action}`);
    
    const request = await Request.findById(id);
    if (!request) {
      return res.status(404).json({ success: false, message: 'Request not found' });
    }
    
    console.log(`📋 Request: ${request.formName}, Status: ${request.status}, Current Sub-department: ${request.currentSubdepartment}`);
    
    const isUnderUserReview = request.status === `under-${decidedBy.subdepartment.toLowerCase()}-review`;
    const canDecide = isUnderUserReview;
    
    if (!canDecide) {
      return res.status(403).json({
        success: false,
        message: `You cannot decide on this request. Current status: ${request.status}, Current sub-department: ${request.currentSubdepartment}, Your sub-department: ${decidedBy.subdepartment}`
      });
    }
    
    const approvalData = {
      department: decidedBy.department,
      subdepartment: decidedBy.subdepartment,
      action: action,
      comment: comment || '',
      decidedBy: {
        id: String(decidedBy.id),
        name: decidedBy.name,
        role: decidedBy.role,
        department: decidedBy.department,
        subdepartment: decidedBy.subdepartment
      },
      targetDepartment: targetDepartment || null,
      targetSubdepartment: targetSubdepartment || null,
      timestamp: new Date()
    };
    
    request.approvalHistory.push(approvalData);
    
    if (action === 'reject' || action === 'cancel') {
      const status = action === 'cancel' ? 'cancelled' : 'rejected';
      request.status = status;
      request.currentSubdepartment = null;
      request.forwardedToSubdepartment = null;
      request.assignedToSubdepartment = null;
      request.visibleToApprover = false;
      request.dashboardCategory = status;
      
      await notifyRequesterOnStatusChange(request, 'rejected', decidedBy);
      
    } else if (action === 'return') {
      request.status = 'returned';
      request.currentSubdepartment = request.requesterSubdepartment;
      request.forwardedToSubdepartment = null;
      request.assignedToSubdepartment = null;
      request.visibleToApprover = false;
      request.dashboardCategory = 'returned';
      
      await notifyRequesterOnStatusChange(request, 'returned', decidedBy);
      
    } else if (action === 'forward') {
      if (targetSubdepartment) {
        const validSubdepartments = departmentStructure[decidedBy.department];
        if (!validSubdepartments || !validSubdepartments.includes(targetSubdepartment)) {
          return res.status(400).json({
            success: false,
            message: `Invalid target sub-department. Must be one of: ${validSubdepartments?.join(', ') || 'None'}`
          });
        }
        
        if (targetSubdepartment === decidedBy.subdepartment) {
          return res.status(400).json({
            success: false,
            message: 'Cannot forward request to your own sub-department.'
          });
        }
        
        const forwardStatus = `forwarded-to-${targetSubdepartment.toLowerCase()}`;
        
        request.status = forwardStatus;
        request.currentDepartment = decidedBy.department;
        request.currentSubdepartment = targetSubdepartment;
        request.forwardedToSubdepartment = targetSubdepartment;
        request.assignedToSubdepartment = targetSubdepartment;
        request.visibleToApprover = true;
        request.dashboardCategory = 'forwarded';
        
        console.log(`📤 Forwarding request to ${targetSubdepartment}`);
        
        await notifyRequesterOnStatusChange(request, 'forwarded', decidedBy);
        await notifyTargetSubdepartmentOnForward(request, targetSubdepartment, decidedBy);
        
      } else {
        return res.json({ 
          success: false, 
          message: 'Target sub-department required for forwarding' 
        });
      }
    } else if (action === 'complete' || action === 'approve') {
      request.status = 'completed';
      request.currentSubdepartment = null;
      request.forwardedToSubdepartment = null;
      request.assignedToSubdepartment = null;
      request.visibleToApprover = false;
      request.dashboardCategory = 'completed';
      
      await notifyRequesterOnStatusChange(request, 'completed', decidedBy);
    }
    
    request.updatedAt = new Date();
    await request.save({ validateBeforeSave: false });
    
    let message = '';
    if (action === 'reject') {
      message = `Request rejected successfully by ${decidedBy.subdepartment}`;
    } else if (action === 'cancel') {
      message = `Request cancelled successfully`;
    } else if (action === 'return') {
      message = `Request returned to requester for modifications`;
    } else if (action === 'forward') {
      message = `Request forwarded to ${targetSubdepartment} sub-department`;
    } else if (action === 'complete') {
      message = `Request completed by ${decidedBy.subdepartment} sub-department`;
    } else if (action === 'approve') {
      message = `Request approved by ${decidedBy.subdepartment} sub-department`;
    }
    
    console.log(`✅ Decision successful: ${message}`);
    
    res.json({
      success: true,
      message: message,
      data: request
    });
    
  } catch (error) {
    console.error('Error deciding:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ============ DASHBOARD STATISTICS ============
app.post('/api/stats/dashboard', async (req, res) => {
  try {
    const { userEmail } = req.body;
    const user = await User.findOne({ email: userEmail });
    
    if (!user) {
      return res.json({ success: false, message: 'User not found' });
    }
    
    let allRequests = [];
    let stats = {};
    
    if (user.role === 'requester') {
      allRequests = await Request.find({ 
        requesterId: user._id,
        visibleToRequester: true 
      });
      
      stats = {
        total: allRequests.length,
        pending: allRequests.filter(r => r.status === 'pending').length,
        inReview: allRequests.filter(r => r.status.includes('under-')).length,
        forwarded: allRequests.filter(r => r.status.includes('forwarded-')).length,
        completed: allRequests.filter(r => r.status === 'completed').length,
        rejected: allRequests.filter(r => r.status === 'rejected').length,
        returned: allRequests.filter(r => r.status === 'returned').length,
        recentCount: Math.min(10, allRequests.length),
      };
    }
    
    const unreadNotificationCount = await Notification.countDocuments({ 
      userId: user._id, 
      status: 'unread' 
    });
    
    stats.unreadNotifications = unreadNotificationCount;
    
    const recentRequests = await Request.find({ 
      requesterId: user._id,
      visibleToRequester: true 
    }).sort({ createdAt: -1 }).limit(10);
    
    res.json({
      success: true,
      data: {
        stats,
        recentRequests,
        user: {
          name: user.name,
          department: user.department,
          subdepartment: user.subdepartment,
          role: user.role
        }
      }
    });
    
  } catch (error) {
    console.error('Error fetching stats:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ✅ TEST: Simple complaint endpoint for debugging
app.post('/api/complaints/submit-test', async (req, res) => {
  try {
    console.log('📝 TEST: Complaint submission received:', req.body);
    
    // Create a simple complaint response
    const testComplaint = {
      _id: new mongoose.Types.ObjectId(),
      referenceNumber: `COMP-TEST-${Date.now()}`,
      description: req.body.description,
      priority: req.body.priority,
      status: 'pending',
      requesterName: req.body.user?.name || 'Test User',
      requesterEmail: req.body.user?.email || 'test@insa.gov.et',
      requesterDepartment: req.body.user?.department || 'IAS',
      requesterSubdepartment: req.body.user?.subdepartment || 'CGP',
      assignedToDepartment: req.body.user?.department || 'IAS',
      assignedToSubdepartment: req.body.user?.subdepartment || 'CGP',
      createdAt: new Date(),
      updatedAt: new Date()
    };
    
    console.log('✅ TEST: Complaint created:', testComplaint.referenceNumber);
    
    res.json({
      success: true,
      message: `Test complaint submitted successfully to ${req.body.user?.subdepartment} sub-department!`,
      data: testComplaint,
      referenceNumber: testComplaint.referenceNumber
    });
    
  } catch (error) {
    console.error('❌ TEST: Error in complaint submission:', error);
    res.status(500).json({ 
      success: false, 
      message: error.message || 'Failed to submit complaint'
    });
  }
});

// ============ 18. SECURITY HEADERS ENDPOINT ============
app.get('/api/security/headers', (req, res) => {
  res.json({
    success: true,
    headers: {
      'Content-Security-Policy': 'Enabled',
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'X-XSS-Protection': '1; mode=block',
      'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
      'Referrer-Policy': 'strict-origin-when-cross-origin'
    }
  });
});

// ============ 19. SECURITY STATUS ENDPOINT ============
app.get('/api/security/status', authenticateToken, authorize('admin'), async (req, res) => {
  try {
    const totalUsers = await User.countDocuments();
    const activeUsers = await User.countDocuments({ status: 'active' });
    const lockedUsers = await User.countDocuments({ lockUntil: { $gt: new Date() } });
    const usersWith2FA = await User.countDocuments({ twoFactorEnabled: true });
    
    // Get recent security events
    const recentEvents = await auditLogger.query({
      date: new Date().toISOString().split('T')[0]
    });
    
    const failedLogins = recentEvents.filter(e => 
      e.action === 'LOGIN_FAILED' || e.action === 'AUTH_FAILED'
    ).length;
    
    const successfulLogins = recentEvents.filter(e => 
      e.action === 'LOGIN_SUCCESS'
    ).length;
    
    res.json({
      success: true,
      data: {
        status: 'active',
        protection: {
          helmet: true,
          rateLimiting: true,
          sanitization: true,
          csrf: process.env.NODE_ENV === 'production',
          xss: true,
          hpp: true
        },
        users: {
          total: totalUsers,
          active: activeUsers,
          locked: lockedUsers,
          twoFactorEnabled: usersWith2FA
        },
        sessions: {
          active: await mongoose.connection.collection('sessions').countDocuments()
        },
        today: {
          successfulLogins,
          failedLogins,
          totalEvents: recentEvents.length
        },
        config: {
          jwtExpiry: SECURITY_CONFIG.jwtExpiresIn,
          passwordMinLength: SECURITY_CONFIG.passwordMinLength,
          passwordExpiryDays: SECURITY_CONFIG.passwordExpiryDays,
          loginMaxAttempts: SECURITY_CONFIG.loginMaxAttempts,
          sessionMaxAge: `${SECURITY_CONFIG.sessionMaxAge / 3600000} hours`
        }
      }
    });
    
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// ============ ADDITIONAL ENDPOINTS ============
app.get('/api/departments', (req, res) => {
  res.json({
    success: true,
    data: departmentStructure
  });
});

app.get('/api/users/approvers', async (req, res) => {
  try {
    const approvers = await User.find({ role: 'approver' }).select('-password');
    res.json({ success: true, data: approvers });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get('/api/users/search/:query', async (req, res) => {
  try {
    const { query } = req.params;
    const users = await User.find({
      $or: [
        { name: { $regex: query, $options: 'i' } },
        { email: { $regex: query, $options: 'i' } },
        { employeeId: { $regex: query, $options: 'i' } },
        { department: { $regex: query, $options: 'i' } },
        { subdepartment: { $regex: query, $options: 'i' } }
      ]
    }).select('-password').limit(50);
    
    res.json({ success: true, data: users });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get('/api/requests/subdepartment/:department/:subdepartment', async (req, res) => {
  try {
    const { department, subdepartment } = req.params;
    
    const requests = await Request.find({
      requesterDepartment: department,
      requesterSubdepartment: subdepartment
    }).sort({ createdAt: -1 });
    
    res.json({
      success: true,
      data: requests,
      count: requests.length,
      department: department,
      subdepartment: subdepartment
    });
  } catch (error) {
    console.error('Error fetching sub-department requests:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});
// ✅ GET notifications for a specific department head
app.get('/api/notifications/department-head/:department', async (req, res) => {
  try {
    const { department } = req.params;
    const { limit = 50, status } = req.query;

    const deptHead = await User.findOne({
      department,
      subdepartment: 'HEAD',
      role: 'head',
      status: 'active'
    });

    if (!deptHead) {
      return res.status(404).json({ success: false, message: 'Department head not found' });
    }

    let query = { userId: deptHead._id };
    if (status && status !== 'all') query.status = status;

    const notifications = await Notification.find(query)
      .sort({ createdAt: -1 })
      .limit(parseInt(limit));

    const unreadCount = await Notification.countDocuments({
      userId: deptHead._id,
      status: 'unread'
    });

    res.json({
      success: true,
      data: notifications,
      department,
      counts: { unread: unreadCount, total: notifications.length }
    });
  } catch (error) {
    console.error('❌ Error fetching department head notifications:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});
// Add to your Express backend:
app.get('/api/requests/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid ID format' });
    }
    const request = await Request.findById(id);
    if (!request) {
      return res.status(404).json({ success: false, message: 'Request not found' });
    }
    res.json({ success: true, data: request });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});
// 🚨 TEMPORARY – CREATE DEFAULT ADMIN (RUN ONCE, THEN DELETE)
app.post('/api/admin/create-default-admin', async (req, res) => {
  try {
    // Check if any admin already exists
    const existingAdmin = await User.findOne({ role: 'admin' });
    if (existingAdmin) {
      return res.json({
        success: true,
        message: 'Admin already exists',
        admin: {
          name: existingAdmin.name,
          email: existingAdmin.email,
          employeeId: existingAdmin.employeeId
        }
      });
    }

    // Create a new admin with secure hashed password (pre('save') will hash it)
    const admin = await User.create({
      name: 'System Administrator',
      email: 'admin@insa.gov.et',
      employeeId: 'ADMIN001',
      role: 'admin',
      department: 'IAS',
      subdepartment: null,
      password: 'Admin@123',      // Will be automatically hashed
      status: 'active',
      notificationSettings: {
        emailNotifications: true,
        pushNotifications: true,
        desktopNotifications: true
      }
    });

    console.log('✅ Default admin created successfully');
    res.json({
      success: true,
      message: '✅ Default admin created',
      credentials: {
        employeeId: 'ADMIN001',
        password: 'Admin@123',
        email: 'admin@insa.gov.et'
      }
    });

  } catch (error) {
    console.error('❌ Error creating default admin:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});
// 🚨 TEMPORARY – RESET ADMIN PASSWORD
app.post('/api/admin/reset-admin-password', async (req, res) => {
  try {
    const admin = await User.findOne({ employeeId: 'AD001' });
    if (!admin) {
      return res.status(404).json({ success: false, message: 'Admin not found' });
    }
    
    admin.password = 'Admin@123';   // Will be auto-hashed by pre('save')
    await admin.save();
    
    res.json({
      success: true,
      message: '✅ Admin password reset',
      credentials: {
        employeeId: 'AD001',
        password: 'Admin@123',
        email: admin.email
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});
// ============ START SERVER ============
const PORT = 5001;
app.listen(PORT, () => {
  console.log(`\n🚀 Server running on http://localhost:${PORT}`);
  console.log(`\n🎯 NEW WORKFLOW IMPLEMENTED - ASSIGN TO REQUESTER:`);
  console.log('   1. CGP Requester → submits request to CGP sub-department');
  console.log('   2. CGP Approver → sees in "Pending Approval" → can approve/reject OR forward to AEAD');
  console.log('   3. AEAD Approver → sees forwarded request in "Pending Approval" → clicks "Start Review"');
  console.log('   4. AEAD Approver → sees forwarded form → can approve/reject OR assign to AEAD Requester');
  console.log('   5. 🔥 **ASSIGN TO REQUESTER & COMPLETE** - Request marked as "completed" immediately');
  console.log('   6. Both original requester and assigned requester get notifications');
  
  console.log(`\n🆕 NEW CUSTOMER COMPLAINT SYSTEM:`);
  console.log('   ✅ **Complaint System Fully Integrated**');
  console.log('   ✅ Complaints go to requester\'s sub-department automatically');
  console.log('   ✅ All 5 Head Departments can view complaints');
  console.log('   ✅ Department heads can assign complaints to staff');
  console.log('   ✅ Full complaint tracking with status updates');
  console.log('   ✅ Automatic reference number generation');
  console.log('   ✅ Notifications to all stakeholders');
  
  console.log(`\n🔧 NEW FEATURES:`);
  console.log('   ✅ **ADDED: "Assign to Requester" functionality**');
  console.log('   ✅ **ADDED: POST /api/requests/:id/assign-to-requester endpoint**');
  console.log('   ✅ **ADDED: GET /api/users/requesters/:department/:subdepartment endpoint**');
  console.log('   ✅ **ADDED: PUT /api/requests/:id/update endpoint for editing requests**');
  console.log('   ✅ **ADDED: Customer Complaint System with 10+ API endpoints**');
  console.log('   ✅ Request marked as "completed" immediately when assigned to requester');
  console.log('   ✅ Assigned requester gets notification about the assignment');
  console.log('   ✅ Original requester gets notification that work is completed');
  console.log('   ✅ **REQUEST EDIT FUNCTIONALITY ADDED**');
  console.log('   ✅ Requesters can edit pending, returned, and under-review requests');
  console.log('   ✅ Edit endpoint validates permissions and request status');
  console.log('   ✅ Notifications sent when requests are resubmitted');
  console.log('   ✅ Forwarded requests appear in target sub-department\'s "Pending Approval"');
  console.log('   ✅ "All Requests" tab shows BOTH submitted and forwarded requests');
  console.log('   ✅ "Start Review" opens forwarded form with original comments');
  console.log('   ✅ Assign to Requester shows only current sub-department requesters');
  console.log('   ✅ Proper permission checks for all actions');
  
  console.log(`\n🏢 DEPARTMENT STRUCTURE:`);
  console.log('   • IAS: CGP, AEAD, CACDD, CAC, GPSEC');
  console.log('   • DG: CAD, PLDC, BDPDC, OSC, OTSC, CEC');
  console.log('   • IWIS: CDD, CIC');
  console.log('   • ISS: CSD');
  console.log('   • DPIS: PRD, NPD, IC, AS');
  
  console.log(`\n📝 TEST THE COMPLAINT WORKFLOW:`);
  console.log('   1. Login as requester@insa.gov.et / 123 (CGP Requester)');
  console.log('   2. Submit a complaint (goes to CGP sub-department)');
  console.log('   3. Login as ias.head@insa.gov.et / 123 (IAS Department Head)');
  console.log('   4. View all complaints in IAS department');
  console.log('   5. Assign complaint to staff');
  console.log('   6. Track complaint resolution');
  
  console.log(`\n🔗 NEW COMPLAINT API ENDPOINTS:`);
  console.log('   • POST /api/complaints/submit - Submit a new complaint');
  console.log('   • GET /api/complaints/user/:userId - Get complaints for a user');
  console.log('   • GET /api/complaints/department/:department - Get complaints for a department');
  console.log('   • GET /api/complaints/subdepartment/:department/:subdepartment - Get complaints for sub-department');
  console.log('   • PUT /api/complaints/:id/update-status - Update complaint status');
  console.log('   • PUT /api/complaints/:id/assign - Assign complaint to staff');
  console.log('   • POST /api/complaints/:id/add-comment - Add comment/resolution update');
  console.log('   • GET /api/complaints/:id - Get complaint details');
  console.log('   • GET /api/complaints/stats/:department - Get complaint statistics');
  
  console.log(`\n✅ SERVER IS FULLY OPERATIONAL WITH EDIT, ASSIGN-TO-REQUESTER & COMPLAINT WORKFLOWS!`);
});