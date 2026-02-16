import React, { useState, useEffect, useCallback } from 'react';
import './DirectorateDashboard.css';

const DirectorateDashboard = ({ user, activeTab, onLogout }) => {
  const [requests, setRequests] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState({ requests: false, complaints: false });
  const [error, setError] = useState('');
  const [stats, setStats] = useState({
    totalRequests: 0,
    pendingRequests: 0,
    completedRequests: 0,
    totalComplaints: 0,
    pendingComplaints: 0,
    resolvedComplaints: 0,
  });
  
  // Modal state for viewing complaint details
  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [showComplaintModal, setShowComplaintModal] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [complaintDetails, setComplaintDetails] = useState(null);

  // ============ FILTER STATES (ONLY SEARCH) ============
  // Requests filters
  const [requestFilters, setRequestFilters] = useState({
    search: ''
  });

  // Complaints filters
  const [complaintFilters, setComplaintFilters] = useState({
    search: ''
  });

  const API_BASE_URL = 'http://localhost:5001/api';

  // ============ FILTER FUNCTIONS (ONLY SEARCH) ============
  const filterRequests = (requestsList) => {
    return requestsList.filter(request => {
      // Only search filter
      if (requestFilters.search) {
        const searchLower = requestFilters.search.toLowerCase();
        const matchesSearch = 
          (request.formName?.toLowerCase().includes(searchLower)) ||
          (request.requesterName?.toLowerCase().includes(searchLower)) ||
          (request.requesterEmail?.toLowerCase().includes(searchLower)) ||
          (request.requesterDepartment?.toLowerCase().includes(searchLower));
        if (!matchesSearch) return false;
      }

      return true;
    });
  };

  const filterComplaints = (complaintsList) => {
    return complaintsList.filter(complaint => {
      // Only search filter
      if (complaintFilters.search) {
        const searchLower = complaintFilters.search.toLowerCase();
        const matchesSearch = 
          (complaint.title?.toLowerCase().includes(searchLower)) ||
          (complaint.description?.toLowerCase().includes(searchLower)) ||
          (complaint.requesterName?.toLowerCase().includes(searchLower)) ||
          (complaint.requesterEmail?.toLowerCase().includes(searchLower)) ||
          (complaint.referenceNumber?.toLowerCase().includes(searchLower));
        if (!matchesSearch) return false;
      }

      return true;
    });
  };

  // Reset filters
  const resetRequestFilters = () => {
    setRequestFilters({
      search: ''
    });
  };

  const resetComplaintFilters = () => {
    setComplaintFilters({
      search: ''
    });
  };

  // ============ FETCH COMPLAINT DETAILS ============
  const fetchComplaintDetails = async (complaintId) => {
    if (!complaintId) return;
    
    setModalLoading(true);
    try {
      console.log(`📋 Fetching details for complaint: ${complaintId}`);
      
      const response = await fetch(`${API_BASE_URL}/complaints/${complaintId}`);
      
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      
      const result = await response.json();
      console.log('📊 Complaint details:', result);
      
      if (result.success) {
        setComplaintDetails(result.data || result.complaint || result);
      } else {
        throw new Error(result.message || 'Failed to fetch complaint details');
      }
    } catch (error) {
      console.error('❌ Error fetching complaint details:', error);
      // If API fails, use the basic complaint data we already have
      const basicComplaint = complaints.find(c => c._id === complaintId);
      setComplaintDetails(basicComplaint || { error: 'Could not load details' });
    } finally {
      setModalLoading(false);
    }
  };

  // ============ OPEN COMPLAINT MODAL ============
  const openComplaintModal = (complaint) => {
    setSelectedComplaint(complaint);
    setComplaintDetails(null); // Clear previous details
    setShowComplaintModal(true);
    
    // Fetch detailed information
    if (complaint._id) {
      fetchComplaintDetails(complaint._id);
    }
  };

  // ============ CLOSE COMPLAINT MODAL ============
  const closeComplaintModal = () => {
    setShowComplaintModal(false);
    setSelectedComplaint(null);
    setComplaintDetails(null);
  };

  // ============ FETCH ALL COMPLAINTS IN THE SYSTEM ============
  const fetchComplaints = useCallback(async () => {
    if (!user) return;
    
    console.log(`🔍 [SUPERVISOR] Fetching ALL complaints in the system`);
    setLoading(prev => ({ ...prev, complaints: true }));
    setError('');

    try {
      // Test if backend is accessible
      const healthCheck = await fetch(`${API_BASE_URL}/health`);
      if (!healthCheck.ok) {
        throw new Error('Backend server is not responding');
      }

      // USE THE GENERIC COMPLAINTS ENDPOINT WITHOUT FILTERS
      console.log('🔄 Fetching ALL complaints from /api/complaints...');
      const response = await fetch(`${API_BASE_URL}/complaints?limit=200`);
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const result = await response.json();
      console.log('📊 Complaints response:', result);

      if (result.success) {
        let complaintsData = [];
        
        // Handle different response formats
        if (Array.isArray(result.data)) {
          complaintsData = result.data;
        } else if (result.data && Array.isArray(result.data.data)) {
          complaintsData = result.data.data;
        } else if (Array.isArray(result.complaints)) {
          complaintsData = result.complaints;
        } else if (result.data && Array.isArray(result.data.complaints)) {
          complaintsData = result.data.complaints;
        } else {
          console.warn('⚠️ Unexpected response format, using raw data:', result.data);
          complaintsData = Array.isArray(result.data) ? result.data : [];
        }

        console.log(`✅ Loaded ${complaintsData.length} complaints from ENTIRE SYSTEM`);
        
        // Show ALL complaints - NO FILTERING by department
        setComplaints(complaintsData);

        // Calculate statistics
        const totalComplaints = complaintsData.length;
        const pendingComplaints = complaintsData.filter(c => 
          c.status === 'pending' || c.status === 'in-progress'
        ).length;
        const resolvedComplaints = complaintsData.filter(c => 
          c.status === 'resolved' || c.status === 'closed'
        ).length;

        setStats(prev => ({
          ...prev,
          totalComplaints,
          pendingComplaints,
          resolvedComplaints
        }));

      } else {
        throw new Error(result.message || 'Failed to fetch complaints');
      }

    } catch (error) {
      console.error('❌ Error in fetchComplaints:', error);
      
      // Try fallback endpoints
      try {
        console.log('🔄 Trying fallback endpoint /complaints/department/IAS...');
        const fallbackResponse = await fetch(`${API_BASE_URL}/complaints/department/IAS?limit=50`);
        if (fallbackResponse.ok) {
          const fallbackResult = await fallbackResponse.json();
          if (fallbackResult.success && Array.isArray(fallbackResult.data)) {
            console.log('✅ Fallback successful');
            setComplaints(fallbackResult.data);
            return;
          }
        }
      } catch (fallbackError) {
        console.error('❌ Fallback also failed:', fallbackError);
      }

      setError(`Cannot fetch complaints: ${error.message}. Check if backend is running at ${API_BASE_URL}`);
    } finally {
      setLoading(prev => ({ ...prev, complaints: false }));
    }
  }, [user, API_BASE_URL]);

  // ============ FETCH REQUESTS ============
  const fetchRequests = useCallback(async () => {
    if (!user) return;
    
    console.log('📋 Fetching requests...');
    setLoading(prev => ({ ...prev, requests: true }));
    
    try {
      const response = await fetch(`${API_BASE_URL}/requests/my-queue`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: user._id,
          userRole: user.role,
          userDepartment: user.department,
          userSubdepartment: user.subdepartment,
          userEmail: user.email,
          tab: 'all-requests'
        })
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const result = await response.json();
      
      if (result.success) {
        setRequests(result.data || []);
        
        // Calculate stats
        const totalRequests = result.data?.length || 0;
        const pendingRequests = result.data?.filter(r => r.status === 'pending').length || 0;
        const completedRequests = result.data?.filter(r => r.status === 'completed').length || 0;
        
        setStats(prev => ({
          ...prev,
          totalRequests,
          pendingRequests,
          completedRequests
        }));
      }
      
    } catch (error) {
      console.error('❌ Error fetching requests:', error);
      setError(`Failed to fetch requests: ${error.message}`);
    } finally {
      setLoading(prev => ({ ...prev, requests: false }));
    }
  }, [user, API_BASE_URL]);

  // ============ RENDER FILTER COMPONENTS (ONLY SEARCH) ============
  const renderRequestFilters = () => {
    const filteredRequests = filterRequests(requests);

    return (
      <div className="filter-container">
        <div className="filter-header">
         
          <span className="filter-count">

              <label>Search:</label>
          </span>
        </div>
        
        <div className="filter-grid">
          {/* Only Search */}
          <div className="filter-group">
          
            <input
              type="text"
              placeholder="Search by name, email, department..."
              value={requestFilters.search}
              onChange={(e) => setRequestFilters(prev => ({ ...prev, search: e.target.value }))}
              className="filter-input"
            />
          </div>
           <div className="filter-actions">
          <button onClick={resetRequestFilters} className="btn-small btn-secondary">
            Clear 

          </button>
        </div>
        </div>

       
      </div>
    );
  };

  const renderComplaintFilters = () => {
    const filteredComplaints = filterComplaints(complaints);

    return (
      <div className="filter-container">
        <div className="filter-header">
        
          <span className="filter-count">
          <label>Search:</label>
          </span>
        </div>
        
        <div className="filter-grid">
          {/* Only Search */}
          <div className="filter-group">
           
            <input
              type="text"
              placeholder="Search by ref#, title, description, name..."
              value={complaintFilters.search}
              onChange={(e) => setComplaintFilters(prev => ({ ...prev, search: e.target.value }))}
              className="filter-input"
            />
          </div>
           <div className="filter-actions">
          <button onClick={resetComplaintFilters} className="btn-small btn-secondary">
            Clear
          </button>
        </div>
        </div>

       
      </div>
    );
  };

  // ============ QUICK TEST FUNCTIONS ============
  const testBackendConnection = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/health`);
      const data = await response.json();
      alert(`✅ Backend is running!\nDatabase: ${data.database}\nTime: ${new Date(data.time).toLocaleString()}`);
    } catch (error) {
      alert(`❌ Cannot connect to backend!\nMake sure the server is running at:\n${API_BASE_URL}`);
    }
  };

  // ============ USE EFFECTS ============
  useEffect(() => {
    if (!user) return;

    console.log(`🔄 Active tab changed to: ${activeTab}`);
    
    if (activeTab === 'dashboard') {
      fetchRequests();
    } else if (activeTab === 'all-requests') {
      fetchRequests();
    } else if (activeTab === 'Compliant History') {
      fetchComplaints();
    }
  }, [activeTab, user, fetchRequests, fetchComplaints]);

  // ============ RENDER FUNCTIONS ============
  const getStatusBadge = (status) => {
    const statusMap = {
      'pending': { text: '⏳ Pending', className: 'badge-pending' },
      'in-progress': { text: '🔄 In Progress', className: 'badge-progress' },
      'resolved': { text: '✅ Resolved', className: 'badge-resolved' },
      'closed': { text: '🏁 Closed', className: 'badge-closed' },
      'completed': { text: '✅ Completed', className: 'badge-completed' },
      'rejected': { text: '❌ Rejected', className: 'badge-rejected' }
    };
    
    if (status?.includes('under-')) return { text: '🔄 In Review', className: 'badge-review' };
    if (status?.includes('forwarded')) return { text: '📤 Forwarded', className: 'badge-forwarded' };
    
    return statusMap[status] || { text: status || 'Unknown', className: 'badge-unknown' };
  };

  const getPriorityBadge = (priority) => {
    const priorityMap = {
      'urgent': { text: '🚨 Urgent', className: 'badge-urgent' },
      'high': { text: '⚠️ High', className: 'badge-high' },
      'medium': { text: '📌 Medium', className: 'badge-medium' },
      'low': { text: '📋 Low', className: 'badge-low' }
    };
    return priorityMap[priority] || { text: priority || 'Medium', className: 'badge-medium' };
  };

  // ============ COMPLAINT DETAILS MODAL ============
  const renderComplaintModal = () => {
    if (!showComplaintModal || !selectedComplaint) return null;

    const status = getStatusBadge(selectedComplaint.status);
    const priority = getPriorityBadge(selectedComplaint.priority);
    const isYourDept = (selectedComplaint.assignedToDepartment || selectedComplaint.requesterDepartment) === user.department;

    return (
      <div className="modal-overlay" onClick={closeComplaintModal}>
        <div className="modal-content" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            <h2>📋 Complaint Details</h2>
            <button className="modal-close" onClick={closeComplaintModal}>
              ✕
            </button>
          </div>
          
          <div className="modal-body">
            {modalLoading ? (
              <div className="loading">Loading complaint details...</div>
            ) : (
              <>
                {/* Complaint Header */}
                <div className="complaint-header">
                  <strong>Complaint:</strong> {selectedComplaint.referenceNumber || 'N/A'}
                  <div className="complaint-status">
                    <span className={`badge ${status.className}`}>
                      {status.text}
                    </span>
                    <span className={`badge ${priority.className}`}>
                      {priority.text}
                    </span>
                  </div>
                </div>

                {/* Basic Information */}
                <div className="info-section">
                  <h3>📝 Basic Information</h3>
                  <div className="info-grid">
                    <div className="info-item">
                      <label>Title:</label>
                      <span>{selectedComplaint.title || 'Customer Complaint'}</span>
                    </div>
                    <div className="info-item">
                      <label>Created:</label>
                      <span>{new Date(selectedComplaint.createdAt).toLocaleString()}</span>
                    </div>
                    <div className="info-item">
                      <label>Last Updated:</label>
                      <span>{new Date(selectedComplaint.updatedAt || selectedComplaint.createdAt).toLocaleString()}</span>
                    </div>
                  </div>
                </div>

                {/* Requester Information */}
                <div className="info-section">
                  <h3>👤 Requester Information</h3>
                  <div className="info-grid">
                    <div className="info-item">
                      <label>Name:</label>
                      <span>{selectedComplaint.requesterName}</span>
                    </div>
                    <div className="info-item">
                      <label>Email:</label>
                      <span>{selectedComplaint.requesterEmail}</span>
                    </div>
                    <div className="info-item">
                      <label>Department:</label>
                      <span className={`dept-badge ${isYourDept ? 'dept-same' : 'dept-other'}`}>
                        {selectedComplaint.requesterDepartment}
                      </span>
                    </div>
                    <div className="info-item">
                      <label>Sub-department:</label>
                      <span>{selectedComplaint.requesterSubdepartment || 'N/A'}</span>
                    </div>
                  </div>
                </div>

                {/* Complaint Description */}
                <div className="info-section">
                  <h3>📄 Description</h3>
                  <div className="description-box">
                    {selectedComplaint.description || 'No description provided'}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    );
  };

  // ============ MAIN RENDER ============
  const renderDashboard = () => (
    <div className="dashboard-content">
      <div className="dashboard-header">
        <h2>👨‍💼 Directorate General Dashboard</h2>
      </div>

      {error && (
        <div className="error-box">
          ⚠️ {error}
          <div className="error-actions">
            <button onClick={testBackendConnection} className="btn-small">
              Check Backend
            </button>
            <button onClick={fetchRequests} className="btn-small">
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Statistics */}
      <div className="stats-container">
        <div className="stat-card">
          <div className="stat-icon">📋</div>
          <div className="stat-content">
            <h3>Total Requests</h3>
            <div className="stat-number">{stats.totalRequests}</div>
            <div className="stat-details">
              <span>✅ {stats.completedRequests} completed</span>
              <span>⏳ {stats.pendingRequests} pending</span>
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">📢</div>
          <div className="stat-content">
            <h3>Complaint History</h3>
            <div className="stat-number">{stats.totalComplaints}</div>
            <div className="stat-details">
              <span>✅ {stats.resolvedComplaints} resolved</span>
              <span>⏳ {stats.pendingComplaints} pending</span>
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">🏢</div>
          <h4>Departments</h4>
          <div className="stat-number-large">
            {[...new Set(complaints.map(c => c.assignedToDepartment || c.requesterDepartment))].length}
          </div>
        </div>
      </div>

      {/* Department Statistics */}
      {complaints.length > 0 && (
        <div className="card">
          <h3>🏢 Complaints by Department</h3>
          <div className="dept-stats">
            {(() => {
              const deptCounts = {};
              complaints.forEach(complaint => {
                const dept = complaint.assignedToDepartment || complaint.requesterDepartment || 'Unknown';
                deptCounts[dept] = (deptCounts[dept] || 0) + 1;
              });

              return Object.entries(deptCounts).map(([dept, count]) => (
                <div key={dept} className="dept-stat-item">
                  <span className="dept-name">{dept}</span>
                  <span className="dept-count">{count}</span>
                  <div className="dept-bar">
                    <div 
                      className="dept-bar-fill" 
                      style={{ width: `${(count / complaints.length) * 100}%` }}
                    ></div>
                  </div>
                </div>
              ));
            })()}
          </div>
        </div>
      )}

      {/* Recent Requests Only */}
      <div className="card">
        <div className="card-header">
          <h3>📋 Recent Requests</h3>
          <span className="badge">{requests.length} total</span>
        </div>
        
        {loading.requests ? (
          <div className="loading">Loading requests...</div>
        ) : requests.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📋</div>
            <h4>No Requests Found</h4>
            <p>There are no requests in your department yet.</p>
          </div>
        ) : (
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Form Name</th>
                  <th>Requester</th>
                  <th>Department</th>
                  <th>Date</th>
                  <th>Priority</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {requests.slice(0, 5).map(request => {
                  const status = getStatusBadge(request.status);
                  const priority = getPriorityBadge(request.priority);
                  
                  return (
                    <tr key={request._id}>
                      <td>{request.formName}</td>
                      <td>
                        <div>{request.requesterName}</div>
                        <small>{request.requesterEmail}</small>
                      </td>
                      <td>{request.requesterDepartment}</td>
                      <td>{new Date(request.createdAt).toLocaleDateString()}</td>
                      <td>
                        <span className={`badge ${priority.className}`}>
                          {priority.text}
                        </span>
                      </td>
                      <td>
                        <span className={`badge ${status.className}`}>
                          {status.text}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );

  const renderComplaintsTab = () => {
    const filteredComplaints = filterComplaints(complaints);
    
    return (
      <div className="dashboard-content">
        <div className="section-header">
          <h2>📢 Complaint History</h2>
        </div>
        
        {error && (
          <div className="error-box">
            <strong>Error:</strong> {error}
          </div>
        )}

        {/* Complaints Filters - Only Search */}
        {renderComplaintFilters()}

        {/* Complaints Table */}
        <div className="card">
          <div className="card-header">
            <h3>All Complaint History</h3>
            <div className="card-actions">
              <span className="text-muted">
                Showing {filteredComplaints.length} of {complaints.length} complaints from all departments
              </span>
              <button 
                onClick={() => filteredComplaints.length > 0 && window.print()} 
                className="btn-small btn-secondary"
                disabled={filteredComplaints.length === 0}
              >
                📄 Print Report
              </button>
            </div>
          </div>

          {loading.complaints ? (
            <div className="loading">Loading complaint history...</div>
          ) : filteredComplaints.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">📢</div>
              <h4>No Complaints Found</h4>
              <p>
                {complaints.length === 0 
                  ? 'The system has no complaint history yet.'
                  : 'No complaints match your search criteria.'}
              </p>
              {complaints.length > 0 && (
                <button onClick={resetComplaintFilters} className="btn-secondary">
                  Clear Search
                </button>
              )}
            </div>
          ) : (
            <div className="table-container">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Ref #</th>
                    <th>Description</th>
                    <th>Requester</th>
                    <th>Department</th>
                    <th>Sub-dept</th>
                    <th>Created</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredComplaints.map(complaint => {
                    const status = getStatusBadge(complaint.status);
                    const priority = getPriorityBadge(complaint.priority);
                    const isYourDept = (complaint.assignedToDepartment || complaint.requesterDepartment) === user.department;
                    
                    return (
                      <tr key={complaint._id} className={isYourDept ? 'row-your-dept' : ''}>
                        <td><code>{complaint.referenceNumber || 'N/A'}</code></td>
                        <td className="text-truncate">
                          {complaint.description?.substring(0, 80) || 'No description'}...
                        </td>
                        <td>
                          <div>{complaint.requesterName}</div>
                          <small className="text-muted">{complaint.requesterEmail}</small>
                        </td>
                        <td>
                          <span className={`dept-badge ${isYourDept ? 'dept-same' : 'dept-other'}`}>
                            {complaint.assignedToDepartment || complaint.requesterDepartment}
                            {isYourDept && <span className="dept-you">★</span>}
                          </span>
                        </td>
                        <td>
                          {complaint.assignedToSubdepartment || complaint.requesterSubdepartment || 'N/A'}
                        </td>
                        <td>
                          {new Date(complaint.createdAt).toLocaleDateString()}
                        </td>
                        <td>
                          <span className={`badge ${status.className}`}>
                            {status.text}
                          </span>
                        </td>
                        <td>
                          <button 
                            className="btn-small view-btn"
                            onClick={() => openComplaintModal(complaint)}
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderRequestsTab = () => {
    const filteredRequests = filterRequests(requests);
    
    return (
      <div className="dashboard-content">
        <div className="section-header">
          <h2>📋 All Requests</h2>
        </div>

        {/* Requests Filters - Only Search */}
        {renderRequestFilters()}

        <div className="card">
          <div className="card-header">
            <h3>Requests List</h3>
            <div className="card-actions">
              <span className="text-muted">
                Showing {filteredRequests.length} of {requests.length} requests
              </span>
            </div>
          </div>

          {loading.requests ? (
            <div className="loading">Loading requests...</div>
          ) : filteredRequests.length === 0 ? (
            <div className="empty-state">
              <h4>No Requests Found</h4>
              <p>
                {requests.length === 0 
                  ? 'There are no requests in the system.'
                  : 'No requests match your search criteria.'}
              </p>
              {requests.length > 0 && (
                <button onClick={resetRequestFilters} className="btn-secondary">
                  Clear Search
                </button>
              )}
            </div>
          ) : (
            <div className="table-container">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Form Name</th>
                    <th>Requester</th>
                    <th>Department</th>
                    <th>Date</th>
                    <th>Priority</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRequests.map(request => {
                    const status = getStatusBadge(request.status);
                    const priority = getPriorityBadge(request.priority);
                    
                    return (
                      <tr key={request._id}>
                        <td>{request.formName}</td>
                        <td>
                          <div>{request.requesterName}</div>
                          <small>{request.requesterEmail}</small>
                        </td>
                        <td>{request.requesterDepartment}</td>
                        <td>{new Date(request.createdAt).toLocaleDateString()}</td>
                        <td>
                          <span className={`badge ${priority.className}`}>
                            {priority.text}
                          </span>
                        </td>
                        <td>
                          <span className={`badge ${status.className}`}>
                            {status.text}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  };

  // Main render
  const renderContent = () => {
    if (!user) {
      return (
        <div className="dashboard-content">
          <div className="card">
            <div className="empty-state">
              <h2>Please Log In</h2>
              <p>You need to be logged in to access the dashboard.</p>
            </div>
          </div>
        </div>
      );
    }

    switch (activeTab) {
      case 'dashboard':
        return renderDashboard();
      case 'all-requests':
        return renderRequestsTab();
      case 'Compliant History':
        return renderComplaintsTab();
      default:
        return renderDashboard();
    }
  };

  return (
    <div className="supervisor-dashboard">
      {renderContent()}
      {renderComplaintModal()}
    </div>
  );
};

export default DirectorateDashboard;