import React, { useState, useEffect, useCallback } from 'react';
import FormViewer from './FormViewer';
import './ApproverDashboard.css';

const ApproverDashboard = ({ user, activeTab, onTabChange = () => {} }) => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [selectedComponent, setSelectedComponent] = useState(null);
  const [approvalComment, setApprovalComment] = useState('');
  const [showNotification, setShowNotification] = useState(false);
  const [notificationMessage, setNotificationMessage] = useState('');
  
  // Filter states
  const [searchTerm, setSearchTerm] = useState('');
  
  // Forward modal states
  const [showForwardModal, setShowForwardModal] = useState(false);
  const [selectedDepartment, setSelectedDepartment] = useState('');
  const [selectedSubdepartment, setSelectedSubdepartment] = useState('');
  
  // Assign to requester modal states - REMOVED from forwarded requests but keep for other functionality
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [selectedRequester, setSelectedRequester] = useState('');
  const [requesters, setRequesters] = useState([]);
  const [requestersLoading, setRequestersLoading] = useState(false);
  
  // Customer complaints states
  const [complaints, setComplaints] = useState([]);
  const [complaintsLoading, setComplaintsLoading] = useState(false);
  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [showComplaintModal, setShowComplaintModal] = useState(false);
  const [complaintAction, setComplaintAction] = useState('');
  const [complaintComment, setComplaintComment] = useState('');
  const [showAssignComplaintModal, setShowAssignComplaintModal] = useState(false);
  const [complaintStaff, setComplaintStaff] = useState([]);
  
  // ✅ NEW: Notification states
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationPolling, setNotificationPolling] = useState(null);
  const [showNotificationPanel, setShowNotificationPanel] = useState(false);
  const [notificationMarkingRead, setNotificationMarkingRead] = useState(false);
  const [notificationError, setNotificationError] = useState('');
  
  const API_BASE_URL = 'http://localhost:5001/api';

  // Department structure for filtering
  const departmentStructure = {
    'IAS': ['HEAD', 'CGP', 'AEAD', 'CACDD', 'CAC', 'GPSEC'],
    'DG': ['HEAD', 'CAD', 'PLDC', 'BDPDC', 'OSC', 'OTSC', 'CEC'],
    'IWIS': ['HEAD', 'CDD', 'CIC'],
    'ISS': ['HEAD', 'CSD'],
    'DPIS': ['HEAD', 'PRD', 'NPD', 'IC', 'AS']
  };

  useEffect(() => {
    return () => {
      document.body.classList.remove('form-full-page-mode');
      // Cleanup polling on unmount
      if (notificationPolling) {
        clearInterval(notificationPolling);
      }
    };
  }, [notificationPolling]);

  // Show notification
  const showTempNotification = useCallback((message, type = 'info') => {
    setNotificationMessage({ text: message, type });
    setShowNotification(true);
    setTimeout(() => {
      setShowNotification(false);
      setNotificationMessage('');
    }, 3000);
  }, []);
   const formatDate = (date) => {
    if (!date) return 'N/A';
    try {
      return new Date(date).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (error) {
      return 'Invalid Date';
    }
  };
  // ✅ NEW: Format notification time (relative time)
  const formatNotificationTime = (date) => {
    if (!date) return 'N/A';
    try {
      const now = new Date();
      const notificationDate = new Date(date);
      const diffMs = now - notificationDate;
      const diffMins = Math.floor(diffMs / 60000);
      const diffHours = Math.floor(diffMs / 3600000);
      const diffDays = Math.floor(diffMs / 86400000);
      
      if (diffMins < 1) {
        return 'just now';
      } else if (diffMins < 60) {
        return `${diffMins}m ago`;
      } else if (diffHours < 24) {
        return `${diffHours}h ago`;
      } else if (diffDays < 7) {
        return `${diffDays}d ago`;
      } else {
        return notificationDate.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric'
        });
      }
    } catch (e) {
      return 'N/A';
    }
  };
   // ✅ NEW: Notification priority badge
  const getNotificationPriorityBadge = (priority) => {
    const priorityConfig = {
      high: { class: 'anotification-priority-high', label: 'High', emoji: '🔴' },
      medium: { class: 'anotification-priority-medium', label: 'Medium', emoji: '🟡' },
      low: { class: 'anotification-priority-low', label: 'Low', emoji: '🟢' }
    };

    const config = priorityConfig[priority] || { class: 'notification-priority-medium', label: 'Medium', emoji: '🟡' };
    
    return (
      <span className={`anotification-priority-badge ${config.class}`}>
        {config.emoji} {config.label}
      </span>
    );
  };
  
  // Fetch requests
  const fetchMyQueue = useCallback(async () => {
    if (!user || !user.department || !user.subdepartment) {
      console.error('User department/subdepartment information missing');
      showTempNotification('You are not assigned to a specific department/sub-department', 'error');
      return;
    }

    setLoading(true);
    
    try {
      console.log(`🚀 APPROVER [${user.subdepartment}]: ${user.name} fetching requests...`);
      
      let endpoint = '';
      let requestBody = {};
      
      if (activeTab === 'pending-approval') {
        endpoint = `${API_BASE_URL}/requests/pending-for-subdepartment`;
        requestBody = {
          approverSubdepartment: user.subdepartment,
          approverDepartment: user.department,
          approverEmail: user.email
        };
      } else if (activeTab === 'all-requests') {
        endpoint = `${API_BASE_URL}/requests/all-for-subdepartment`;
        requestBody = {
          approverSubdepartment: user.subdepartment,
          approverDepartment: user.department,
          approverEmail: user.email
        };
      } else {
        endpoint = `${API_BASE_URL}/requests/dashboard-for-approver`;
        requestBody = {
          approverSubdepartment: user.subdepartment,
          approverDepartment: user.department,
          approverEmail: user.email
        };
      }
      
      console.log('Fetching from endpoint:', endpoint);
      console.log('Request body:', requestBody);
      
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody)
      });
      
      if (!response.ok) {
        console.error(`HTTP Error: ${response.status}`);
        const errorText = await response.text();
        console.error('Error response:', errorText);
        throw new Error('Failed to fetch requests');
      }
      
      const result = await response.json();
      
      if (result.success) {
        console.log(`✅ APPROVER [${user.subdepartment}]: Loaded ${result.data?.length || 0} requests`);
        setRequests(result.data || []);
      } else {
        console.error('API Error:', result.message);
        showTempNotification(result.message || 'Failed to load requests', 'error');
        setRequests([]);
      }
    } catch (error) {
      console.error('Error fetching requests:', error);
      showTempNotification('Cannot connect to server. Check if backend is running.', 'error');
      setRequests([]);
    } finally {
      setLoading(false);
    }
  }, [API_BASE_URL, user, activeTab, showTempNotification]);

   // Fetch customer complaints for the approver's sub-department
  const fetchComplaints = useCallback(async () => {
    if (!user || !user.department || !user.subdepartment) {
      console.error('User department/subdepartment information missing');
      return;
    }

    setComplaintsLoading(true);
    try {
      console.log(`📋 APPROVER [${user.subdepartment}]: Fetching customer complaints...`);
      
      const response = await fetch(`${API_BASE_URL}/complaints/subdepartment/${user.department}/${user.subdepartment}`);
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error(`HTTP Error: ${response.status} - ${errorText}`);
        throw new Error('Failed to fetch complaints');
      }
      
      const result = await response.json();
      
      if (result.success) {
        console.log(`✅ Loaded ${result.data?.length || 0} complaints for ${user.subdepartment}`);
        setComplaints(result.data || []);
      } else {
        console.error('API Error:', result.message);
        showTempNotification(result.message || 'Failed to load complaints', 'error');
        setComplaints([]);
      }
    } catch (error) {
      console.error('Error fetching complaints:', error);
      showTempNotification('Failed to load complaints. Please try again.', 'error');
      setComplaints([]);
    } finally {
      setComplaintsLoading(false);
    }
  }, [API_BASE_URL, user, showTempNotification]);
   // ✅ ADD THIS: Fetch single complaint by ID
const fetchComplaintById = useCallback(async (complaintId) => {
  try {
    const response = await fetch(`${API_BASE_URL}/complaints/${complaintId}`);
    
    if (!response.ok) throw new Error('Failed to fetch complaint');
    
    const result = await response.json();
    
    if (result.success && result.data) {
      return result.data;
    }
    return null;
  } catch (error) {
    console.error('Error fetching complaint:', error);
    return null;
  }
}, [API_BASE_URL]);

  // ✅ ADD THIS: Fetch single request by ID
  const fetchRequestById = useCallback(async (requestId) => {
    try {
      const response = await fetch(`${API_BASE_URL}/requests/${requestId}`);
      
      if (!response.ok) throw new Error('Failed to fetch request');
      
      const result = await response.json();
      
      if (result.success && result.data) {
        return result.data;
      }
      return null;
    } catch (error) {
      console.error('Error fetching request:', error);
      return null;
    }
  }, [API_BASE_URL]);
 // Fetch requesters
  const fetchRequesters = useCallback(async () => {
    if (!user || !user.department || !user.subdepartment) {
      console.error('Cannot fetch requesters: user department/subdepartment missing');
      return;
    }
    
    setRequestersLoading(true);
    try {
      console.log(`👥 [${user.subdepartment}] Fetching requesters for ${user.department}/${user.subdepartment}`);
      
      // Try the new endpoint first
      const response = await fetch(`${API_BASE_URL}/users/requesters/${user.department}/${user.subdepartment}`);
      
      if (!response.ok) {
        console.error(`HTTP Error: ${response.status} - Trying fallback method...`);
        // Fallback to department endpoint
        const fallbackResponse = await fetch(`${API_BASE_URL}/users/department/${user.department}`);
        
        if (!fallbackResponse.ok) {
          throw new Error('Failed to fetch users');
        }
        
        const fallbackResult = await fallbackResponse.json();
        
        if (fallbackResult.success) {
          // Filter users to get only requesters from the current sub-department
          const subDeptUsers = fallbackResult.data?.filter(u => 
            u.subdepartment === user.subdepartment
          ) || [];
          
          // Get requesters (users with 'requester' role)
          const requesterUsers = subDeptUsers.filter(u => u.role === 'requester');
          
          console.log(`✅ [${user.subdepartment}] Loaded ${requesterUsers.length} requesters using fallback method`);
          
          setRequesters(requesterUsers);
        } else {
          throw new Error(fallbackResult.message || 'Failed to fetch users');
        }
      } else {
        const result = await response.json();
        
        if (result.success) {
          console.log(`✅ [${user.subdepartment}] Loaded ${result.data?.length || 0} requesters`);
          setRequesters(result.data || []);
        } else {
          console.error('API Error fetching requesters:', result.message);
          setRequesters([]);
          showTempNotification(`No requesters found in ${user.subdepartment} sub-department`, 'warning');
        }
      }
    } catch (error) {
      console.error('❌ Error fetching requesters:', error);
      setRequesters([]);
      showTempNotification('Failed to load requesters. Please try again.', 'error');
    } finally {
      setRequestersLoading(false);
    }
  }, [API_BASE_URL, user, showTempNotification]);
   // Fetch staff for assigning complaints
  const fetchStaffForComplaints = useCallback(async () => {
    if (!user || !user.department || !user.subdepartment) {
      return;
    }

    try {
      console.log(`👥 Fetching staff for ${user.subdepartment} sub-department`);
      
      const response = await fetch(`${API_BASE_URL}/users/department/${user.department}`);
      
      if (!response.ok) {
        throw new Error('Failed to fetch users');
      }
      
      const result = await response.json();
      
      if (result.success) {
        // Filter users from the same sub-department with requester role or approver role
        const staff = result.data?.filter(u => 
          u.subdepartment === user.subdepartment && 
          (u.role === 'requester' || u.role === 'approver') &&
          u.status === 'active'
        ) || [];
        
        console.log(`✅ Found ${staff.length} staff members in ${user.subdepartment}`);
        setComplaintStaff(staff);
      } else {
        console.error('API Error:', result.message);
        setComplaintStaff([]);
      }
    } catch (error) {
      console.error('Error fetching staff:', error);
      setComplaintStaff([]);
    }
  }, [API_BASE_URL, user]);

  // ✅ NEW: Load notifications from backend
  const loadNotifications = useCallback(async () => {
    try {
      setNotificationsLoading(true);
      setNotificationError('');
      console.log(`📢 Loading notifications for approver: ${user.email}`);
      
      // Use userId for notifications endpoint
      const response = await fetch(`${API_BASE_URL}/notifications/${user.id}`);
      const result = await response.json();
      
      if (result.success) {
        setNotifications(result.data || []);
        // Calculate unread count
        const unread = result.data.filter(n => n.status === 'unread').length;
        setUnreadCount(unread);
        console.log(`✅ Loaded ${result.data.length} notifications (${unread} unread) for approver`);
      } else {
        console.warn('Failed to load notifications:', result.message);
        setNotificationError(result.message || 'Failed to load notifications');
      }
    } catch (error) {
      console.error('Error loading notifications:', error);
      setNotificationError('Network error. Please check connection.');
    } finally {
      setNotificationsLoading(false);
    }
  }, [user?.id, user?.email, API_BASE_URL]);

  // ✅ NEW: Mark notifications as read
  const markNotificationsAsRead = useCallback(async (notificationIds = []) => {
    try {
      setNotificationMarkingRead(true);
      
      const response = await fetch(`${API_BASE_URL}/notifications/mark-read`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: user.id,
          notificationIds: notificationIds
        })
      });
      
      const result = await response.json();
      
      if (result.success) {
        console.log(`✅ Marked ${result.modifiedCount} notifications as read`);
        
        // Update local state
        if (notificationIds.length > 0) {
          // Mark specific notifications as read
          setNotifications(prev => prev.map(notification => {
            if (notificationIds.includes(notification._id)) {
              return { ...notification, status: 'read', readAt: new Date() };
            }
            return notification;
          }));
        } else {
          // Mark all as read
          setNotifications(prev => prev.map(notification => ({
            ...notification,
            status: 'read',
            readAt: new Date()
          })));
        }
        
        // Update unread count
        const updatedUnread = notificationIds.length > 0 
          ? notifications.filter(n => n.status === 'unread' && !notificationIds.includes(n._id)).length
          : 0;
        setUnreadCount(updatedUnread);
        
        // Show success message
        if (result.modifiedCount > 0) {
          showTempNotification(`${result.modifiedCount} notification(s) marked as read`, 'success');
        }
      } else {
        console.warn('Failed to mark notifications as read:', result.message);
        showTempNotification('Failed to mark notifications as read', 'error');
      }
    } catch (error) {
      console.error('Error marking notifications as read:', error);
      showTempNotification('Failed to update notifications', 'error');
    } finally {
      setNotificationMarkingRead(false);
    }
  }, [user?.id, notifications, showTempNotification, API_BASE_URL]);

  // ✅ NEW: Clear all notifications
  const clearAllNotifications = useCallback(async () => {
    if (!window.confirm('Are you sure you want to clear all notifications?')) return;
    
    try {
      const response = await fetch(`${API_BASE_URL}/notifications/clear-all`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: user.id
        })
      });
      
      const result = await response.json();
      
      if (result.success) {
        console.log(`✅ Cleared ${result.deletedCount} notifications`);
        setNotifications([]);
        setUnreadCount(0);
        showTempNotification('All notifications cleared', 'success');
      } else {
        console.warn('Failed to clear notifications:', result.message);
        showTempNotification('Failed to clear notifications', 'error');
      }
    } catch (error) {
      console.error('Error clearing notifications:', error);
      showTempNotification('Failed to clear notifications', 'error');
    }
  }, [user?.id, showTempNotification, API_BASE_URL]);

  // ✅ NEW: Setup polling for notifications
  const setupNotificationPolling = useCallback(() => {
    // Clear existing interval
    if (notificationPolling) {
      clearInterval(notificationPolling);
    }
    
    // Load notifications immediately
    loadNotifications();
    
    // Set up polling every 30 seconds
    const interval = setInterval(() => {
      console.log('🔄 Polling for new notifications...');
      loadNotifications();
    }, 30000); // 30 seconds
    
    setNotificationPolling(interval);
    
    return interval;
  }, [loadNotifications]);

  // ✅ NEW: Notification icon click handler
  const handleNotificationIconClick = () => {
    setShowNotificationPanel(!showNotificationPanel);
    if (!showNotificationPanel) {
      loadNotifications();
    }
  };
  const canApproveRequest = (request) => {
    if (!request || !user) return false;
    
    if (user.role !== 'approver') return false;
    
    const isFromOwnSubdepartment = request.requesterSubdepartment === user.subdepartment;
    const isCurrentlyInSubdepartment = request.currentSubdepartment === user.subdepartment;
    const isForwardedToMe = request.status === `forwarded-to-${user.subdepartment.toLowerCase()}`;
    const isUnderMyReview = request.status === `under-${user.subdepartment.toLowerCase()}-review`;
    
    // Check if approver can take action
    if (isForwardedToMe) {
      return true;
    }
    
    if (isUnderMyReview) {
      return true;
    }
    
    // For pending requests from their own sub-department
    if (isFromOwnSubdepartment && request.status === 'pending') {
      return true;
    }
    
    return false;
  };

 

  // ✅ NEW: Notification Icon Component
  const NotificationIcon = () => (
    <div className="anotification-icon-wrapper" onClick={handleNotificationIconClick}>
      <div className="anotification-icon-bell">
        🔔
        {unreadCount > 0 && (
          <span className="anotification-badge">{unreadCount}</span>
        )}
      </div>
    </div>
  );



 

  // ✅ NEW: Notification Panel Component
  const renderNotificationPanel = () => {
    if (!showNotificationPanel) return null;

    return (
      <div className="anotification-panel-overlay" onClick={() => setShowNotificationPanel(false)}>
        <div className="anotification-panel" onClick={(e) => e.stopPropagation()}>
          <div className="anotification-panel-header">
            <h3>
              🔔 Approver Notifications 
              {unreadCount > 0 && (
                <span className="aunread-badge">{unreadCount}</span>
              )}
            </h3>
            <div className="anotification-panel-actions">
              <button 
                className="abtn-icon"
                onClick={clearAllNotifications}
                disabled={notifications.length === 0 || notificationMarkingRead}
                title="Clear all notifications"
              >
                🗑️ Clear All
              </button>
              <button 
                className="abtn-icon"
                onClick={() => markNotificationsAsRead()}
                disabled={unreadCount === 0 || notificationMarkingRead}
                title="Mark all as read"
              >
                📝 Mark All Read
              </button>
              <button 
                className="abtn-icon close-btn"
                onClick={() => setShowNotificationPanel(false)}
                title="Close panel"
              >
                ✕
              </button>
            </div>
          </div>
          
          {notificationError && (
            <div className="anotification-error">
              ⚠️ {notificationError}
            </div>
          )}
          
          <div className="anotification-list">
            {notificationsLoading ? (
              <div className="anotifications-loading">
                <div className="aloading-spinner"></div>
                <p>Loading notifications...</p>
              </div>
            ) : notifications.length === 0 ? (
              <div className="ano-notifications">
                <div className="aempty-icon">📭</div>
                <h4>No notifications</h4>
                <p>You're all caught up!</p>
              </div>
            ) : (
              notifications.map(notification => (
                <div 
                  key={notification._id}
                  className={`anotification-item ${notification.status === 'unread' ? 'unread' : 'read'}`}
                  onClick={() => handleNotificationClick(notification)}
                >
                  <div className="anotification-icon">
                    {notification.type === 'request_submitted' && '📨'}
                    {notification.type === 'request_approved' && '✅'}
                    {notification.type === 'request_rejected' && '❌'}
                    {notification.type === 'request_returned' && '↩️'}
                    {notification.type === 'request_completed' && '🎉'}
                    {notification.type === 'request_forwarded' && '📤'}
                    {notification.type === 'complaint_submitted' && '📋'}
                    {notification.type === 'complaint_assigned' && '👤'}
                    {notification.type === 'complaint_resolved' && '✅'}
                    {notification.type === 'system_alert' && '⚠️'}
                    {!['request_submitted', 'request_approved', 'request_rejected', 'request_returned', 'request_completed', 'request_forwarded', 'complaint_submitted', 'complaint_assigned', 'complaint_resolved', 'system_alert'].includes(notification.type) && '🔔'}
                  </div>
                  
                  <div className="anotification-content">
                    <div className="anotification-header">
                      <h4 className="anotification-title">{notification.title}</h4>
                      {getNotificationPriorityBadge(notification.priority)}
                      <span className="anotification-time">
                        {formatNotificationTime(notification.createdAt)}
                      </span>
                    </div>
                    
                    <p className="anotification-message">{notification.message}</p>
                    
                    {notification.requestName && (
                      <div className="anotification-context">
                        <span className="acontext-label">Request:</span>
                        <span className="acontext-value">{notification.requestName}</span>
                      </div>
                    )}
                    
                    {notification.complaintTitle && (
                      <div className="anotification-context">
                        <span className="acontext-label">Complaint:</span>
                        <span className="acontext-value">{notification.complaintTitle}</span>
                      </div>
                    )}
                    
                    {notification.requesterName && (
                      <div className="anotification-context">
                        <span className="acontext-label">Requester:</span>
                        <span className="acontext-value">{notification.requesterName}</span>
                      </div>
                    )}
                    


{notification.actionLink && (
  <div className="anotification-actions">
    <span 
      className="aaction-link-hint"
      onClick={(e) => {
        e.stopPropagation();
        handleNotificationClick(notification);
      }}
    >
      Click to view details →
    </span>
  </div>
)}
                  </div>
                  
                  {notification.status === 'unread' && (
                    <div className="anotification-unread-indicator"></div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  };

  // ✅ NEW: Render Notifications Tab
  const renderNotificationsTab = () => (
    <div className="adashboard-content">
      <div className="anotifications-header">
        <h2>🔔 Approver Notifications</h2>
       
      </div>

      <div className="ainsa-card">
        <div className="anotification-controls">
          <button 
            onClick={loadNotifications}
            className="ainsa-btn secondary"
            disabled={notificationsLoading}
          >
            {notificationsLoading ? '🔄 Refreshing...' : '↻ Refresh'}
          </button>
          
          {notifications.length > 0 && (
            <div className="anotification-bulk-actions">
              <button 
                onClick={() => markNotificationsAsRead()}
                className="ainsa-btn secondary"
                disabled={unreadCount === 0 || notificationMarkingRead}
              >
                {notificationMarkingRead ? '📝 Marking...' : '📝 Mark All Read'}
              </button>
              <button 
                onClick={clearAllNotifications}
                className="ainsa-btn danger"
                disabled={notifications.length === 0}
              >
                🗑️ Clear All
              </button>
            </div>
          )}
        </div>

        {notificationError && (
          <div className="aerror-message notification-error-message">
            ⚠️ {notificationError}
            <button onClick={loadNotifications} className="retry-btn">
              Retry
            </button>
          </div>
        )}

        {notificationsLoading ? (
          <div className="aloading-state">
            <div className="aloading-spinner"></div>
            <p>Loading notifications...</p>
          </div>
        ) : notifications.length === 0 ? (
          <div className="aempty-state">
            <div className="aempty-icon">📭</div>
            <h3>No notifications</h3>
            <p>You're all caught up! New notifications will appear here automatically.</p>
          </div>
        ) : (
          <div className="anotifications-list-detailed">
            {notifications.map(notification => (
              <div 
                key={notification._id}
                className={`anotification-detailed-item ${notification.status === 'unread' ? 'unread' : 'read'}`}
                onClick={() => handleNotificationClick(notification)}
              >
                <div className="anotification-detailed-icon">
                  {notification.type === 'request_submitted' && '📨'}
                  {notification.type === 'request_approved' && '✅'}
                  {notification.type === 'request_rejected' && '❌'}
                  {notification.type === 'request_returned' && '↩️'}
                  {notification.type === 'request_completed' && '🎉'}
                  {notification.type === 'request_forwarded' && '📤'}
                  {notification.type === 'complaint_submitted' && '📋'}
                  {notification.type === 'complaint_assigned' && '👤'}
                  {notification.type === 'complaint_resolved' && '✅'}
                  {notification.type === 'system_alert' && '⚠️'}
                  {!['request_submitted', 'request_approved', 'request_rejected', 'request_returned', 'request_completed', 'request_forwarded', 'complaint_submitted', 'complaint_assigned', 'complaint_resolved', 'system_alert'].includes(notification.type) && '🔔'}
                </div>
                
                <div className="anotification-detailed-content">
                  <div className="anotification-detailed-header">
                    <h4>{notification.title}</h4>
                    <div className="anotification-detailed-meta">
                      {getNotificationPriorityBadge(notification.priority)}
                      <span className="anotification-detailed-time">
                        {formatDate(notification.createdAt)}
                      </span>
                      {notification.status === 'unread' && (
                        <span className="unread-label">NEW</span>
                      )}
                    </div>
                  </div>
                  
                  <p className="anotification-detailed-message">{notification.message}</p>
                  
                  <div className="anotification-detailed-context">
                    {notification.requestName && (
                      <div className="acontext-item">
                        <span className="acontext-label">Request:</span>
                        <span className="acontext-value">{notification.requestName}</span>
                      </div>
                    )}
                    
                    {notification.complaintTitle && (
                      <div className="acontext-item">
                        <span className="acontext-label">Complaint:</span>
                        <span className="acontext-value">{notification.complaintTitle}</span>
                      </div>
                    )}
                    
                    {notification.requesterName && (
                      <div className="acontext-item">
                        <span className="acontext-label">From:</span>
                        <span className="acontext-value">{notification.requesterName}</span>
                      </div>
                    )}
                    
                    {notification.approverSubdepartment && (
                      <div className="acontext-item">
                        <span className="acontext-label">Department:</span>
                        <span className="acontext-value">{notification.approverSubdepartment}</span>
                      </div>
                    )}
                  </div>
                  
               
{notification.actionLink && (
  <div className="anotification-detailed-actions">
    <span 
      className="aaction-link"
      onClick={(e) => {
        e.stopPropagation();
        handleNotificationClick(notification);
      }}
    >
      Click to view details →
    </span>
  </div>
)}
                </div>
                
                <div className="anotification-detailed-actions-side">
                  {notification.status === 'unread' && (
                    <button 
                      className="abtn-icon mark-read-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        markNotificationsAsRead([notification._id]);
                      }}
                      title="Mark as read"
                    >
                      ✓
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        
        {notifications.length > 0 && (
          <div className="anotification-stats">
            <p className="astats-text">
              Showing {notifications.length} notifications ({unreadCount} unread)
            </p>
            <p className="astats-note">
              Notifications automatically refresh every 30 seconds
            </p>
          </div>
        )}
      </div>
    </div>
  );


 
 
  // Get status badge for complaints
  const getComplaintStatusBadge = (status) => {
    const statusConfig = {
      pending: { class: 'status-pending', label: 'Pending', emoji: '⏳' },
      'in-progress': { class: 'status-in-review', label: 'In Progress', emoji: '🔄' },
      resolved: { class: 'status-completed', label: 'Resolved', emoji: '✅' },
      closed: { class: 'status-closed', label: 'Closed', emoji: '🔒' },
      reopened: { class: 'status-reopened', label: 'Reopened', emoji: '↩️' }
    };
    
    const config = statusConfig[status] || { 
      class: 'status-default', 
      label: status || 'Unknown', 
      emoji: '📋' 
    };
    
    return (
      <span className={`astatus-badge ${config.class}`}>
        {config.emoji} {config.label}
      </span>
    );
  };

  // Get priority badge for complaints
  const getComplaintPriorityBadge = (priority) => {
    const priorityConfig = {
      urgent: { class: 'priority-urgent', label: 'Urgent', emoji: '🔴' },
      high: { class: 'priority-high', label: 'High', emoji: '🟠' },
      medium: { class: 'priority-medium', label: 'Medium', emoji: '🟡' },
      low: { class: 'priority-low', label: 'Low', emoji: '🟢' }
    };
    const config = priorityConfig[priority] || priorityConfig['medium'];
    return (
      <span className={`apriority-badge ${config.class}`}>
        {config.emoji} {config.label}
      </span>
    );
  };

  // Handle view complaint details
  const handleViewComplaint = (complaint) => {
    setSelectedComplaint(complaint);
    setShowComplaintModal(true);
  };

  // Handle update complaint status
  const handleUpdateComplaintStatus = async (complaintId, status) => {
    if (!user) {
      showTempNotification('User information missing', 'error');
      return;
    }

    setComplaintsLoading(true);
    try {
      console.log(`🔄 Updating complaint ${complaintId} status to ${status}`);
      
      const response = await fetch(`${API_BASE_URL}/complaints/${complaintId}/update-status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: status,
          updatedBy: {
            _id: user.id,
            name: user.name,
            role: user.role,
            department: user.department,
            subdepartment: user.subdepartment
          },
          notes: complaintComment || `Status updated to ${status} by ${user.name}`
        })
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error(`HTTP Error: ${response.status} - ${errorText}`);
        throw new Error('Failed to update complaint status');
      }
      
      const result = await response.json();
      
      if (result.success) {
        showTempNotification(`Complaint status updated to ${status}`, 'success');
        await fetchComplaints();
        setShowComplaintModal(false);
        setComplaintComment('');
        setComplaintAction('');
      } else {
        showTempNotification(result.message || 'Failed to update complaint status', 'error');
      }
    } catch (error) {
      console.error('Error updating complaint status:', error);
      showTempNotification('Failed to update complaint status. Please try again.', 'error');
    } finally {
      setComplaintsLoading(false);
    }
  };

  // Handle assign complaint to staff
  const handleAssignComplaint = async (complaintId, staffId) => {
    if (!user) {
      showTempNotification('User information missing', 'error');
      return;
    }

    setComplaintsLoading(true);
    try {
      console.log(`👤 Assigning complaint ${complaintId} to staff ${staffId}`);
      
      const response = await fetch(`${API_BASE_URL}/complaints/${complaintId}/assign`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assignedToUserId: staffId,
          assignedBy: {
            _id: user.id,
            name: user.name,
            role: user.role,
            department: user.department,
            subdepartment: user.subdepartment
          },
          notes: complaintComment || `Assigned by ${user.name}`
        })
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error(`HTTP Error: ${response.status} - ${errorText}`);
        throw new Error('Failed to assign complaint');
      }
      
      const result = await response.json();
      
      if (result.success) {
        showTempNotification('Complaint assigned successfully', 'success');
        await fetchComplaints();
        setShowAssignComplaintModal(false);
        setShowComplaintModal(false);
        setComplaintComment('');
      } else {
        showTempNotification(result.message || 'Failed to assign complaint', 'error');
      }
    } catch (error) {
      console.error('Error assigning complaint:', error);
      showTempNotification('Failed to assign complaint. Please try again.', 'error');
    } finally {
      setComplaintsLoading(false);
    }
  };

 

  // ✅ UPDATED: Load data on component mount and tab change
  useEffect(() => {
    if (user && user.role === 'approver') {
      console.log('useEffect: Fetching data for user:', user);
      
      if (activeTab === 'notifications') {
        // Setup polling when notifications tab is active
        const interval = setupNotificationPolling();
        return () => clearInterval(interval);
      } else if (activeTab === 'customer-complaint') {
        fetchComplaints();
      } else {
        fetchMyQueue();
        // Setup polling for notifications in other tabs too
        const interval = setupNotificationPolling();
        return () => clearInterval(interval);
      }
    }
  }, [activeTab, fetchMyQueue, fetchComplaints, user, setupNotificationPolling]);

  // Check if approver can approve a specific request

  // Check if approver can view a request
  const canViewRequest = (request) => {
    if (!request || !user) return false;
    
    const isFromOwnSubdepartment = request.requesterSubdepartment === user.subdepartment;
    const isCurrentlyInSubdepartment = request.currentSubdepartment === user.subdepartment;
    const isForwardedToMe = request.status === `forwarded-to-${user.subdepartment.toLowerCase()}`;
    const isInMyApprovalHistory = request.approvalHistory?.some(entry => 
      entry.decidedBy?.subdepartment === user.subdepartment
    );
    
    return isFromOwnSubdepartment || isCurrentlyInSubdepartment || isForwardedToMe || isInMyApprovalHistory;
  };

  // Handle approve request
  const handleApprove = useCallback(async (requestId) => {
    if (!user || !user.subdepartment) {
      showTempNotification('Error: Approver information missing', 'error');
      return;
    }
    
    setLoading(true);
    try {
      console.log(`✅ APPROVER [${user.subdepartment}]: Attempting to approve request ${requestId}`);
      
      const request = requests.find(r => r._id === requestId);
      if (!request) {
        showTempNotification('Request not found', 'error');
        setLoading(false);
        return;
      }
      
      // Check if approver can approve this request
      if (!canApproveRequest(request)) {
        showTempNotification(`You cannot approve this request. It belongs to ${request.requesterSubdepartment} sub-department.`, 'error');
        setLoading(false);
        return;
      }
      
      const isForwardedToMe = request.status === `forwarded-to-${user.subdepartment.toLowerCase()}`;
      
      // Handle forwarded or pending requests - activate first
      if (isForwardedToMe || request.status === 'pending') {
        console.log(`${isForwardedToMe ? 'Forwarded' : 'Pending'} request detected, activating first...`);
        
        // First activate the request
        await handleActivateRequest(requestId);
        
        // Then check if we should approve it immediately
        const updatedRequest = requests.find(r => r._id === requestId) || request;
        const isNowUnderReview = updatedRequest.status === `under-${user.subdepartment.toLowerCase()}-review`;
        
        if (isNowUnderReview) {
          console.log(`✅ Request now under review, proceeding with approval...`);
          
          const response = await fetch(`${API_BASE_URL}/requests/${requestId}/decide`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'complete',
              comment: approvalComment || `Approved by ${user.name} from ${user.subdepartment}`,
              decidedBy: {
                id: user.id,
                name: user.name,
                role: user.role,
                department: user.department,
                subdepartment: user.subdepartment
              }
            })
          });
          
          if (!response.ok) {
            const errorText = await response.text();
            console.error(`❌ Approval failed: ${errorText}`);
            throw new Error(`Failed to approve request: ${errorText}`);
          }
          
          const result = await response.json();
          
          if (result.success) {
            console.log(`✅ Request ${requestId} marked as completed`);
            showTempNotification(result.message || 'Request approved and marked as completed!', 'success');
            await fetchMyQueue();
            setApprovalComment('');
            handleBackFromCustomComponent();
          } else {
            showTempNotification(result.message || 'Failed to approve', 'error');
          }
        }
        
        setLoading(false);
        return;
      }
      
      // For requests already under review, approve directly
      console.log(`🎯 Request already under review, marking as completed...`);
      
      const response = await fetch(`${API_BASE_URL}/requests/${requestId}/decide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'complete',
          comment: approvalComment || `Approved by ${user.name} from ${user.subdepartment}`,
          decidedBy: {
            id: user.id,
            name: user.name,
            role: user.role,
            department: user.department,
            subdepartment: user.subdepartment
          }
        })
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error(`❌ Approval failed: ${errorText}`);
        throw new Error(`Failed to approve request: ${errorText}`);
      }
      
      const result = await response.json();
      
      if (result.success) {
        console.log(`✅ Request ${requestId} marked as completed`);
        showTempNotification(result.message || 'Request approved and marked as completed!', 'success');
        await fetchMyQueue();
        setApprovalComment('');
        handleBackFromCustomComponent();
      } else {
        showTempNotification(result.message || 'Failed to approve', 'error');
      }
    } catch (error) {
      console.error('Error approving:', error);
      showTempNotification(`Approval failed: ${error.message}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [API_BASE_URL, requests, user, approvalComment, fetchMyQueue, showTempNotification]);

  // Handle reject
  const handleReject = useCallback(async (requestId) => {
    if (!window.confirm('Are you sure you want to reject this request?')) return;
    
    if (!user || !user.subdepartment) {
      showTempNotification('Error: Approver information missing', 'error');
      return;
    }
    
    setLoading(true);
    try {
      console.log(`❌ APPROVER [${user.subdepartment}]: Attempting to reject request ${requestId}`);
      
      const request = requests.find(r => r._id === requestId);
      if (!request) {
        showTempNotification('Request not found', 'error');
        setLoading(false);
        return;
      }
      
      if (!canApproveRequest(request)) {
        showTempNotification(`You cannot reject this request. It belongs to ${request.requesterSubdepartment} sub-department.`, 'error');
        setLoading(false);
        return;
      }
      
      const response = await fetch(`${API_BASE_URL}/requests/${requestId}/decide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reject',
          comment: approvalComment || 'Request rejected by approver',
          decidedBy: {
            id: user.id,
            name: user.name,
            role: user.role,
            department: user.department,
            subdepartment: user.subdepartment
          }
        })
      });
      
      if (!response.ok) throw new Error('Failed to submit decision');
      
      const result = await response.json();
      
      if (result.success) {
        showTempNotification(result.message, 'success');
        await fetchMyQueue();
        setApprovalComment('');
        handleBackFromCustomComponent();
      } else {
        showTempNotification(result.message || 'Failed to reject', 'error');
      }
    } catch (error) {
      console.error('Error rejecting:', error);
      showTempNotification('Network error. Please try again.', 'error');
    } finally {
      setLoading(false);
    }
  }, [API_BASE_URL, user, approvalComment, fetchMyQueue, showTempNotification]);

  // Handle return to requester
  const handleReturnToRequester = useCallback(async (requestId) => {
    if (!window.confirm('Are you sure you want to return this request to the requester for changes?')) return;
    
    if (!user || !user.subdepartment) {
      showTempNotification('Error: Approver information missing', 'error');
      return;
    }
    
    setLoading(true);
    try {
      console.log(`↩️ APPROVER [${user.subdepartment}]: Returning request ${requestId} to requester`);
      
      const request = requests.find(r => r._id === requestId);
      if (!request) {
        showTempNotification('Request not found', 'error');
        setLoading(false);
        return;
      }
      
      if (!canApproveRequest(request)) {
        showTempNotification(`You cannot return this request. It belongs to ${request.requesterSubdepartment} sub-department.`, 'error');
        setLoading(false);
        return;
      }
      
      const response = await fetch(`${API_BASE_URL}/requests/${requestId}/decide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'return',
          comment: approvalComment || 'Returned to requester for changes',
          decidedBy: {
            id: user.id,
            name: user.name,
            role: user.role,
            department: user.department,
            subdepartment: user.subdepartment
          }
        })
      });
      
      if (!response.ok) throw new Error('Failed to submit decision');
      
      const result = await response.json();
      
      if (result.success) {
        showTempNotification(result.message, 'success');
        await fetchMyQueue();
        setApprovalComment('');
        handleBackFromCustomComponent();
      } else {
        showTempNotification(result.message || 'Failed to return request', 'error');
      }
    } catch (error) {
      console.error('Error returning request:', error);
      showTempNotification('Network error. Please try again.', 'error');
    } finally {
      setLoading(false);
    }
  }, [API_BASE_URL, user, approvalComment, fetchMyQueue, showTempNotification]);

  // Handle activate request
  const handleActivateRequest = useCallback(async (requestId) => {
    setLoading(true);
    try {
      console.log(`🔓 APPROVER [${user.subdepartment}]: Activating request ${requestId}`);
      
      const request = requests.find(r => r._id === requestId);
      if (!request) {
        showTempNotification('Request not found', 'error');
        setLoading(false);
        return;
      }
      
      // Check if it's a forwarded request to this sub-department
      const isForwardedToMe = request.status === `forwarded-to-${user.subdepartment.toLowerCase()}`;
      
      // Check if approver can activate this request
      if (request.requesterSubdepartment !== user.subdepartment && !isForwardedToMe) {
        showTempNotification(`You cannot activate this request. It belongs to ${request.requesterSubdepartment} sub-department.`, 'error');
        setLoading(false);
        return;
      }
      
      const response = await fetch(`${API_BASE_URL}/requests/${requestId}/activate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          approver: {
            id: String(user.id),
            name: user.name,
            role: user.role,
            department: user.department,
            subdepartment: user.subdepartment
          }
        })
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error(`❌ Activation failed: ${errorText}`);
        throw new Error(`Failed to activate request: ${errorText}`);
      }
      
      const result = await response.json();
      
      if (result.success) {
        showTempNotification(result.message, 'success');
        await fetchMyQueue();
        
        // Fetch the updated request and open it in FormViewer
        try {
          const response = await fetch(`${API_BASE_URL}/requests/${requestId}`);
          if (!response.ok) throw new Error('Failed to fetch updated request');
          
          const data = await response.json();
          const updatedRequest = data.data;
          
          console.log('Updated request after activation:', updatedRequest);
          
          // Now open the form viewer with the updated request
          handleViewForm(updatedRequest, false);
        } catch (fetchError) {
          console.error('Error fetching updated request:', fetchError);
          // If we can't fetch the updated request, try to use the one from the activation response
          if (result.data) {
            handleViewForm(result.data, false);
          } else {
            showTempNotification('Request activated but could not load details', 'warning');
            handleBackFromCustomComponent();
          }
        }
      } else {
        showTempNotification(result.message || 'Failed to activate', 'error');
      }
    } catch (error) {
      console.error('Error activating request:', error);
      showTempNotification(`Activation failed: ${error.message}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [API_BASE_URL, user, fetchMyQueue, showTempNotification]);

  // Handle forward request - ONLY FOR OWN SUBDEPARTMENT REQUESTS
  const handleForwardRequest = useCallback(async (requestId, targetDepartment, targetSubdepartment, comment = '') => {
    if (!user || !user.subdepartment) {
      showTempNotification('Error: Approver information missing', 'error');
      return;
    }
    
    if (!targetSubdepartment) {
      showTempNotification('Please select a sub-department to forward to', 'error');
      return;
    }
    
    if (targetSubdepartment === user.subdepartment) {
      showTempNotification('Cannot forward to your own sub-department', 'error');
      return;
    }
    
    setLoading(true);
    try {
      console.log(`📤 APPROVER [${user.subdepartment}]: Forwarding to ${targetSubdepartment}`);
      
      const response = await fetch(`${API_BASE_URL}/requests/${requestId}/decide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'forward',
          comment: comment,
          targetDepartment: targetDepartment,
          targetSubdepartment: targetSubdepartment,
          decidedBy: {
            id: user.id,
            name: user.name,
            role: user.role,
            department: user.department,
            subdepartment: user.subdepartment
          }
        })
      });
      
      if (!response.ok) throw new Error('Failed to forward request');
      
      const result = await response.json();
      
      if (result.success) {
        showTempNotification(`Request forwarded to ${targetSubdepartment}`, 'success');
        await fetchMyQueue();
        setShowForwardModal(false);
        setSelectedDepartment('');
        setSelectedSubdepartment('');
        setApprovalComment('');
        handleBackFromCustomComponent();
      } else {
        showTempNotification(result.message || 'Failed to forward', 'error');
      }
    } catch (error) {
      console.error('Error forwarding request:', error);
      showTempNotification('Network error. Please try again.', 'error');
    } finally {
      setLoading(false);
    }
  }, [API_BASE_URL, user, fetchMyQueue, showTempNotification]);

  // Handle assign to requester - KEPT for other functionality but will NOT be shown on forwarded requests
  const handleAssignToRequester = useCallback(async (requestId, requesterId) => {
    if (!user || !user.subdepartment) {
      showTempNotification('Error: Approver information missing', 'error');
      return;
    }
    
    if (!requesterId) {
      showTempNotification('Please select a requester to assign to', 'error');
      return;
    }
    
    // Find the selected requester details
    const selectedRequesterDetails = requesters.find(r => r._id === requesterId);
    if (!selectedRequesterDetails) {
      showTempNotification('Selected requester not found', 'error');
      return;
    }
    
    setLoading(true);
    try {
      console.log(`👥 APPROVER [${user.subdepartment}]: Assigning request ${requestId} to requester ${requesterId} (${selectedRequesterDetails.name})`);
      
      const response = await fetch(`${API_BASE_URL}/requests/${requestId}/assign-to-requester`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requesterId: requesterId,
          assignedBy: {
            id: user.id,
            name: user.name,
            role: user.role,
            department: user.department,
            subdepartment: user.subdepartment
          },
          comment: approvalComment || `Assigned to requester ${selectedRequesterDetails.name} by ${user.name} from ${user.subdepartment}`
        })
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error(`❌ Assignment failed: ${errorText}`);
        throw new Error(`Failed to assign request: ${errorText}`);
      }
      
      const result = await response.json();
      
      if (result.success) {
        console.log(`✅ Request assigned to requester ${selectedRequesterDetails.name} and marked as completed`);
        
        showTempNotification(`Request assigned to ${selectedRequesterDetails.name} and marked as completed! Both requesters will be notified.`, 'success');
        await fetchMyQueue();
        setShowAssignModal(false);
        setSelectedRequester('');
        setApprovalComment('');
        handleBackFromCustomComponent();
      } else {
        showTempNotification(result.message || 'Failed to assign request to requester', 'error');
      }
    } catch (error) {
      console.error('Error assigning request to requester:', error);
      showTempNotification(`Assignment failed: ${error.message}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [API_BASE_URL, user, approvalComment, fetchMyQueue, showTempNotification, requesters]);

 

  // Get available sub-departments to forward to
  const getAvailableSubdepartments = () => {
    if (!user || !user.department || !departmentStructure[user.department]) {
      return [];
    }
    
    return departmentStructure[user.department].filter(subdept => 
      subdept !== 'HEAD' && subdept !== user.subdepartment
    );
  };

  // Check if request is forwarded from another sub-department
  const isForwardedFromOtherSubdepartment = (request) => {
    if (!request || !user) return false;
    
    const isForwarded = request.status === `forwarded-to-${user.subdepartment.toLowerCase()}` || 
                       request.status === `under-${user.subdepartment.toLowerCase()}-review`;
    
    const isFromOtherSubdepartment = request.requesterSubdepartment !== user.subdepartment;
    
    return isForwarded && isFromOtherSubdepartment;
  };

  // Get status badge for requests
  const getStatusBadge = (status) => {
    const statusConfig = {
      pending: { class: 'status-pending', label: 'Pending', emoji: '⏳' },
      'under-review': { class: 'status-in-review', label: 'Under Review', emoji: '🔍' },
      'under-subdepartment-review': { class: 'status-in-review', label: 'Under Review', emoji: '🔍' },
      completed: { class: 'status-completed', label: 'Completed', emoji: '✅' },
      rejected: { class: 'status-rejected', label: 'Rejected', emoji: '❌' },
      cancelled: { class: 'status-cancelled', label: 'Cancelled', emoji: '🚫' }
    };

    let config = statusConfig[status];
    
    if (status && status.startsWith('forwarded-to-')) {
      const target = status.replace('forwarded-to-', '').toUpperCase();
      config = { 
        class: 'status-forwarded', 
        label: `Forwarded to ${target}`, 
        emoji: '📤'
      };
    }
    
    config = config || { 
      class: 'status-default', 
      label: status || 'Unknown', 
      emoji: '📋'
    };
    
    return (
      <span className={`status-badge ${config.class}`}>
        {config.emoji} {config.label}
      </span>
    );
  };

  // Get priority badge for requests
  const getPriorityBadge = (priority) => {
    const priorityConfig = {
      urgent: { class: 'priority-urgent', label: 'Urgent', emoji: '🔴' },
      high: { class: 'priority-high', label: 'High', emoji: '🟠' },
      medium: { class: 'priority-medium', label: 'Medium', emoji: '🟡' },
      low: { class: 'priority-low', label: 'Low', emoji: '🟢' }
    };
    const config = priorityConfig[priority] || priorityConfig['medium'];
    return (
      <span className={`priority-badge ${config.class}`}>
        {config.emoji} {config.label}
      </span>
    );
  };

 

  // Handle request action with permission check
  const handleRequestAction = (request, e) => {
    e.stopPropagation();
    
    // Check if approver can act on this request
    if (!canApproveRequest(request)) {
      showTempNotification(`You cannot act on this request. It belongs to ${request.requesterSubdepartment} sub-department.`, 'error');
      return;
    }
    
    setSelectedRequest(request);
    
    // Check if it's a forwarded request
    const isForwardedToMe = request.status === `forwarded-to-${user.subdepartment.toLowerCase()}`;
    
    console.log(`handleRequestAction: ${request._id}, status: ${request.status}, isForwardedToMe: ${isForwardedToMe}`);
    
    // For pending or forwarded requests, activate first
    if (request.status === 'pending' || isForwardedToMe) {
      console.log('Calling handleActivateRequest...');
      handleActivateRequest(request._id);
    } else {
      // For requests already under review, open directly in FormViewer
      console.log('Calling handleViewForm directly...');
      handleViewForm(request, false);
    }
  };

  // Handle view form
  const handleViewForm = (request, editable = false) => {
    console.log('handleViewForm called with request:', request);
    
    // Check if approver can view this request
    if (!canViewRequest(request)) {
      showTempNotification(`You cannot view this request. It belongs to ${request.requesterSubdepartment} sub-department.`, 'error');
      return;
    }
    
    document.body.classList.add('form-full-page-mode');
    setSelectedRequest(request);
    
    // Always fetch requesters when opening any form that the approver can act on
    if (canApproveRequest(request)) {
      console.log(`📋 Opening form, fetching requesters for ${user.subdepartment}...`);
      fetchRequesters();
    }
    
    // Create a new component with the action buttons
    const FormViewerWithActions = ({ formId, formData, user, readOnly, onBack }) => {
      // Check if this is a forwarded form from another sub-department
      const isForwardedForm = isForwardedFromOtherSubdepartment(request);
      
      // Create wrapper functions that properly call the handlers
      const handleComplete = () => {
        if (canApproveRequest(request)) {
          handleApprove(request._id);
        } else {
          showTempNotification(`You cannot approve this request. It belongs to ${request.requesterSubdepartment} sub-department.`, 'error');
        }
      };
      
      const handleRejectClick = () => {
        if (canApproveRequest(request)) {
          handleReject(request._id);
        } else {
          showTempNotification(`You cannot reject this request. It belongs to ${request.requesterSubdepartment} sub-department.`, 'error');
        }
      };
      
      const handleReturnClick = () => {
        if (canApproveRequest(request)) {
          handleReturnToRequester(request._id);
        } else {
          showTempNotification(`You cannot return this request. It belongs to ${request.requesterSubdepartment} sub-department.`, 'error');
        }
      };
      
      const handleForward = () => {
        console.log('Forward button clicked, setting showForwardModal to true');
        setShowForwardModal(true);
      };
      
      return (
        <div style={{ position: 'arelative', width: '100%' }}>
          <FormViewer 
            formId={formId}
            formData={formData}
            user={user}
            readOnly={readOnly}
            onBack={onBack}
            editable={editable}
            requestId={request._id}
            requestStatus={request.status}
          />
          
          {/* Action buttons - Only show if approver can act on this request */}
          {!editable && canApproveRequest(request) && (
            <div className="aform-action-container">
              <div className="aaction-comment-section">
             
              </div>
              
              <div className="aaction-buttons-row">
                {/* ✅ Show forward button ONLY for requests from OWN sub-department (NOT forwarded) */}
                {request.status === `under-${user.subdepartment.toLowerCase()}-review` && 
                 !isForwardedForm && (
                  <button
                    onClick={handleForward}
                    className="aaction-button btn-forward"
                    disabled={loading}
                  >
                    <span className="aaction-button-icon">📤</span>
                    <span>{loading ? 'Processing...' : 'Forward'}</span>
                  </button>
                )}
                
                <button
                  onClick={handleComplete}
                  className="aaction-button btn-approve"
                  disabled={loading}
                >
                  <span className="aaction-button-icon">✅</span>
                  <span>{loading ? 'Processing...' : 'Approve & Complete'}</span>
                </button>
                
                <button
                  onClick={handleRejectClick}
                  className="aaction-button btn-reject"
                  disabled={loading}
                >
                  <span className="aaction-button-icon">❌</span>
                  <span>{loading ? 'Processing...' : 'Reject'}</span>
                </button>
                
                <button
                  onClick={handleReturnClick}
                  className="aaction-button btn-return"
                  disabled={loading}
                >
                  <span className="aaction-button-icon">↩️</span>
                  <span>{loading ? 'Processing...' : 'Return'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      );
    };
    
    setSelectedComponent({
      component: FormViewerWithActions,
      config: {
        formId: request.formId || request.formType,
        formData: request.formData || {},
        user: user,
        readOnly: !editable,
        onBack: handleBackFromCustomComponent
      },
      user: user
    });
  };

  // Handle back from custom component
  const handleBackFromCustomComponent = () => {
    setSelectedComponent(null);
    document.body.classList.remove('form-full-page-mode');
    fetchMyQueue();
    // Refresh notifications when returning
    loadNotifications();
  };
 // ✅ NEW: Notification item click handler

 const handleNotificationClick = useCallback(async (notification) => {
  // Mark notification as read
  markNotificationsAsRead([notification._id]);

  try {
    // --- CASE 1: Complaint notification ---
    if (notification.type?.includes('complaint') || notification.complaintId) {
      const complaint = await fetchComplaintById(notification.complaintId || notification.relatedId);
      if (complaint) {
        onTabChange('customer-complaint'); // ✅ use prop, not window
        setTimeout(() => {
          setSelectedComplaint(complaint);
          setShowComplaintModal(true);
          if (complaint.status === 'pending' && !complaint.assignedToUserId) {
            fetchStaffForComplaints();
          }
          showTempNotification(`Viewing complaint: ${complaint.referenceNumber}`, 'info');
        }, 100);
      }
    }
    // --- CASE 2: Request notification ---
    else if (notification.type?.includes('request') || notification.requestId) {
      const request = await fetchRequestById(notification.requestId || notification.relatedId);
      if (request) {
        onTabChange('pending-approval'); // ✅ use prop
        setTimeout(() => {
          const isForwardedToMe = request.status === `forwarded-to-${user.subdepartment?.toLowerCase()}`;
          if (request.status === 'pending' || isForwardedToMe) {
            handleActivateRequest(request._id);
          } else {
            handleViewForm(request, false);
          }
        }, 100);
      }
    }
    // --- CASE 3: Direct action link ---
    else if (notification.actionLink) {
      window.location.href = notification.actionLink;
    }
    // --- CASE 4: Fallback ---
    else {
      alert(`Notification: ${notification.title}\n\n${notification.message}\n\nSent: ${formatDate(notification.createdAt)}`);
    }
  } catch (error) {
    console.error('❌ Error handling notification click:', error);
    showTempNotification('Failed to load notification details', 'error');
  }
}, [
  user,
  onTabChange,
  markNotificationsAsRead,
  fetchComplaintById,
  fetchRequestById,
  fetchStaffForComplaints,
  handleActivateRequest,
  handleViewForm,
  showTempNotification,
  formatDate 
]);
  // Modal assignment handler - KEPT but won't be used since button is removed
  const handleAssignFromModal = () => {
    if (!selectedRequester) {
      showTempNotification('Please select a requester to assign to', 'error');
      return;
    }
    
    if (!selectedRequest) {
      showTempNotification('No request selected', 'error');
      return;
    }
    
    console.log('Assigning from modal:', {
      requestId: selectedRequest._id,
      requesterId: selectedRequester,
      requesterName: requesters.find(r => r._id === selectedRequester)?.name
    });
    
    // Call the assignment function
    handleAssignToRequester(selectedRequest._id, selectedRequester);
  };

  // ✅ Filter requests based on search
  const getFilteredRequests = () => {
    if (!requests.length) return [];
    
    return requests.filter(request => {
      if (!canViewRequest(request)) return false;
      
      if (searchTerm) {
        const term = searchTerm.toLowerCase();
        return (
          request._id?.toLowerCase().includes(term) ||
          request.formName?.toLowerCase().includes(term) ||
          request.requesterName?.toLowerCase().includes(term) ||
          request.formType?.toLowerCase().includes(term)
        );
      }
      
      return true;
    });
  };

  // Render customer complaints content
  const renderComplaintsContent = () => {
    return (
      <div className="adashboard-content">
        <h2>📋 Customer Complaints - {user.subdepartment}</h2>
      
        
        <div className="ainsa-card">
          {complaintsLoading ? (
            <p>Loading complaints...</p>
          ) : complaints.length === 0 ? (
            <p>No customer complaints found for {user.subdepartment} sub-department.</p>
          ) : (
            <div className="arequests-table">
              <table>
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Description</th>
                    <th>Requester</th>
                    <th>Status</th>
                    <th>Submitted</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {complaints.map(complaint => (
                    <tr key={complaint._id}>
                      <td>
                        <strong>{complaint.referenceNumber}</strong><br/>
                        <small>ID: #{complaint._id?.substr(-6)}</small>
                      </td>
                      <td>
                        <div className="acomplaint-description">
                          {complaint.description && complaint.description.length > 100 
                            ? `${complaint.description.substring(0, 100)}...` 
                            : complaint.description || 'No description'}
                        </div>
                      </td>
                      <td>
                        {complaint.requesterName || 'Unknown'}<br/>
                        <small>{complaint.requesterDepartment || 'Unknown'}/{complaint.requesterSubdepartment || 'Unknown'}</small>
                      </td>
                      <td>{getComplaintStatusBadge(complaint.status)}</td>
                      <td>{formatDate(complaint.createdAt)}</td>
                      <td>
                        <button 
                          className="abtn-view"
                          onClick={() => handleViewComplaint(complaint)}
                        >
                          View Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  };

  // ✅ UPDATED: Render main content
  const renderContent = () => {
    const filteredRequests = getFilteredRequests();
    
    switch(activeTab) {
      case 'notifications':
        return renderNotificationsTab();

      case 'customer-complaint':
        return renderComplaintsContent();

      case 'dashboard':
        return (
          <div className="adashboard-content">
            <h2>📊 Approver Dashboard - {user.subdepartment}</h2>
           
            
            <div className="astats-grid">
              <div className="ainsa-card stat-card total">
                <div className="astat-icon">📊</div>
                <div className="astat-content">
                  <h3>Total Requests</h3>
                  <p className="astat-number">{requests.length}</p>
                </div>
              </div>
              
              <div className="ainsa-card stat-card pending">
                <div className="astat-icon">⏳</div>
                <div className="astat-content">
                  <h3>Pending/Forwarded</h3>
                  <p className="astat-number">
                    {requests.filter(r => r.status === 'pending' || r.status?.startsWith('forwarded-to-')).length}
                  </p>
                </div>
              </div>
              
              <div className="ainsa-card stat-card in-review">
                <div className="astat-icon">🔍</div>
                <div className="astat-content">
                  <h3>Under Review</h3>
                  <p className="astat-number">
                    {requests.filter(r => r.status?.includes('under-')).length}
                  </p>
                </div>
              </div>
              
              <div className="ainsa-card stat-card completed">
                <div className="astat-icon">✅</div>
                <div className="astat-content">
                  <h3>Completed</h3>
                  <p className="astat-number">
                    {requests.filter(r => r.status === 'completed').length}
                  </p>
                </div>
              </div>
            </div>
            
            <div className="ainsa-card">
              <h3>📋 Recent Requests</h3>
              {loading ? (
                <p>Loading...</p>
              ) : filteredRequests.length === 0 ? (
                <p>No requests found.</p>
              ) : (
                <div className="arequests-list">
                  {filteredRequests.slice(0, 5).map(request => (
                    <div key={request._id} className="request-card">
                      <div className="arequest-header">
                        <span className="arequest-title">{request.formName}</span>
                        <span className="arequest-id">#{request._id?.substr(-6)}</span>
                      </div>
                      <div className="arequest-details">
                        <span className="arequester">{request.requesterName}</span>
                        <span className="astatus">{getStatusBadge(request.status)}</span>
                        <span className="apriority">{getPriorityBadge(request.priority)}</span>
                        <span className="adate">{formatDate(request.createdAt)}</span>
                      </div>           
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );

      case 'pending-approval':
        // Filter for pending OR forwarded requests
        const pendingRequests = requests.filter(request => 
          (request.status === 'pending' && 
           request.requesterSubdepartment === user.subdepartment) ||
          request.status === `forwarded-to-${user.subdepartment.toLowerCase()}`
        );
        
        return (
          <div className="adashboard-content">
            <h2>⏳ Pending Approval - {user.subdepartment}</h2>
          
            <div className="ainsa-card">
              {loading ? (
                <p>Loading...</p>
              ) : pendingRequests.length === 0 ? (
                <p>No pending or forwarded requests for {user.subdepartment} sub-department.</p>
              ) : (
                <div className="arequests-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Request</th>
                        <th>Requester / From</th>
                        <th>Status</th>
                        <th>Submitted</th>
                        <th>Priority</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pendingRequests.map(request => (
                        <tr key={request._id}>
                          <td>
                            <strong>{request.formName}</strong><br/>
                            <small>ID: #{request._id?.substr(-6)}</small>
                          </td>
                          <td>
                            {request.requesterName}<br/>
                            <small>From: {request.requesterSubdepartment}</small>
                          </td>
                          <td>{getStatusBadge(request.status)}</td>
                          <td>{formatDate(request.createdAt)}</td>
                          <td>{getPriorityBadge(request.priority)}</td>
                          <td>
                            <button 
                              className="btn-action"
                              onClick={(e) => handleRequestAction(request, e)}
                            >
                              {request.status === 'pending' ? 'Start Review' : 'Take Over'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        );

      case 'all-requests':
        return (
          <div className="adashboard-content">
            <h2>📋 All Requests - {user.subdepartment}</h2>
           
            
            <div className="ainsa-card">
              {loading ? (
                <p>Loading...</p>
              ) : filteredRequests.length === 0 ? (
                <p>No requests found.</p>
              ) : (
                <div className="arequests-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Request</th>
                        <th>Requester</th>
                        <th>Status</th>
                        <th>Priority</th>
                        <th>Submitted</th>
                        <th>Last Updated</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRequests.map(request => (
                        <tr key={request._id}>
                          <td>
                            <strong>{request.formName}</strong><br/>
                            <small>ID: #{request._id?.substr(-6)}</small>
                          </td>
                          <td>{request.requesterName}</td>
                          <td>{getStatusBadge(request.status)}</td>
                          <td>{getPriorityBadge(request.priority)}</td>
                          <td>{formatDate(request.createdAt)}</td>
                          <td>{formatDate(request.updatedAt)}</td>
                          <td>
                            {canApproveRequest(request) ? (
                              <button 
                                className="btn-action"
                                onClick={(e) => handleRequestAction(request, e)}
                              >
                                {request.status === 'pending' || request.status?.startsWith('forwarded-to-') ? 'Start Review' : 'View'}
                              </button>
                            ) : (
                              <button 
                                className="btn-view"
                                onClick={(e) => handleViewForm(request, false)}
                              >
                                View Only
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        );

      default:
        return (
          <div className="adashboard-content">
            <h2>Approver Dashboard - {user.subdepartment}</h2>
            <p>Welcome, {user.name}!</p>
          </div>
        );
    }
  };

  // If a custom component is selected (FormViewer), render it as FULL PAGE
  if (selectedComponent) {
    document.body.classList.add('form-full-page-mode');
    
    const CustomComponent = selectedComponent.component;
    return (
      <div className="aform-full-page-container">
        <CustomComponent 
          {...selectedComponent.config}
          user={selectedComponent.user}
          onBack={() => {
            document.body.classList.remove('form-full-page-mode');
            handleBackFromCustomComponent();
          }}
        />
        
        {/* ✅ Forward Modal - Only shown for OWN sub-department requests */}
        {showForwardModal && selectedRequest && (
          <div className="amodal-overlay" onClick={() => setShowForwardModal(false)}>
            <div className="amodal-content forward-modal" onClick={(e) => e.stopPropagation()}>
              <div className="amodal-header">
                <h2>📤 Forward Request to Another Sub-department</h2>
                <button 
                  className="amodal-close"
                  onClick={() => {
                    setShowForwardModal(false);
                    setSelectedDepartment('');
                    setSelectedSubdepartment('');
                    setApprovalComment('');
                  }}
                >
                  ×
                </button>
              </div>
              
              <div className="amodal-body">
                <div className="aforward-instructions">
                  <p>Select a sub-department to forward this request to:</p>
                  <p className="arequest-info">
                    <strong>Request:</strong> {selectedRequest.formName}<br />
                    <strong>From:</strong> {selectedRequest.requesterName} ({selectedRequest.requesterSubdepartment})<br />
                    <strong>Current Status:</strong> {getStatusBadge(selectedRequest.status)}
                  </p>
                </div>
                
                <div className="aforward-selection">
                  <div className="aform-group">
                    <label htmlFor="aforwardSubdepartment">Forward to Sub-department:</label>
                    <select
                      id="forwardSubdepartment"
                      value={selectedSubdepartment}
                      onChange={(e) => setSelectedSubdepartment(e.target.value)}
                      className="aform-control"
                      required
                    >
                      <option value="">-- Select Sub-department --</option>
                      {getAvailableSubdepartments().map(subdept => (
                        <option key={subdept} value={subdept}>
                          {subdept}
                        </option>
                      ))}
                    </select>
                    {getAvailableSubdepartments().length === 0 && (
                      <p className="warning-message">
                        ⚠️ No other sub-departments available in {user.department}. 
                        You cannot forward this request.
                      </p>
                    )}
                  </div>
                </div>
                
                <div className="aforward-comment-section">
                  <label htmlFor="aforwardComment">Add forwarding comment/instructions:</label>
                  <textarea
                    id="forwardComment"
                    value={approvalComment}
                    onChange={(e) => setApprovalComment(e.target.value)}
                    placeholder="Explain why you're forwarding this request and any instructions for the receiving sub-department..."
                    rows="4"
                    className="aform-control"
                  />
                </div>
                
                <div className="aforward-action-buttons">
                  <button 
                    className="abtn-cancel"
                    onClick={() => {
                      setShowForwardModal(false);
                      setSelectedDepartment('');
                      setSelectedSubdepartment('');
                      setApprovalComment('');
                    }}
                    disabled={loading}
                  >
                    Cancel
                  </button>
                  <button 
                    className="abtn-forward"
                    onClick={() => {
                      if (!selectedSubdepartment) {
                        showTempNotification('Please select a sub-department to forward to', 'error');
                        return;
                      }
                      handleForwardRequest(
                        selectedRequest._id,
                        user.department,
                        selectedSubdepartment,
                        approvalComment
                      );
                    }}
                    disabled={loading || !selectedSubdepartment || getAvailableSubdepartments().length === 0}
                  >
                    {loading ? '🔄 Forwarding...' : '📤 Forward Request'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="aapprover-dashboard">
      {/* ✅ NEW: Notification Panel */}
      {renderNotificationPanel()}
      
      {showNotification && notificationMessage && (
        <div className={`anotification ${notificationMessage.type}`}>
          {notificationMessage.text}
        </div>
      )}
      
      {renderContent()}
      
      {/* Complaint Details Modal */}
      {showComplaintModal && selectedComplaint && (
        <div className="amodal-overlay" onClick={() => setShowComplaintModal(false)}>
          <div className="amodal-content complaint-modal" onClick={(e) => e.stopPropagation()}>
            <div className="amodal-header">
              <h2>📋 Complaint Details</h2>
              <button 
                className="amodal-close"
                onClick={() => {
                  setShowComplaintModal(false);
                  setSelectedComplaint(null);
                  setComplaintAction('');
                  setComplaintComment('');
                }}
              >
                ×
              </button>
            </div>
            
            <div className="amodal-body">
              <div className="acomplaint-details-section">
                <div className="acomplaint-header">
                  <h3>{selectedComplaint.referenceNumber}</h3>
                  <div className="acomplaint-status-row">
                    {getComplaintStatusBadge(selectedComplaint.status)}
                  </div>
                </div>
                
                <div className="acomplaint-info-grid">
                  <div className="ainfo-item">
                    <label>Requester:</label>
                    <span>{selectedComplaint.requesterName || 'Unknown'}</span>
                  </div>
                  <div className="ainfo-item">
                    <label>Department:</label>
                    <span>{selectedComplaint.requesterDepartment || 'Unknown'}/{selectedComplaint.requesterSubdepartment || 'Unknown'}</span>
                  </div>
                  <div className="ainfo-item">
                    <label>Submitted:</label>
                    <span>{formatDate(selectedComplaint.createdAt)}</span>
                  </div>
                </div>
                
                <div className="acomplaint-description-section">
                  <label>Description:</label>
                  <div className="acomplaint-description-text">
                    {selectedComplaint.description || 'No description provided'}
                  </div>
                </div>
              </div>
              
        
            </div>
          </div>
        </div>
      )}
      
      {/* Assign Complaint Modal */}
      {showAssignComplaintModal && selectedComplaint && (
        <div className="amodal-overlay" onClick={() => setShowAssignComplaintModal(false)}>
          <div className="amodal-content assign-complaint-modal" onClick={(e) => e.stopPropagation()}>
            <div className="amodal-header">
              <h2>👤 Assign Complaint to Staff</h2>
              <button 
                className="amodal-close"
                onClick={() => setShowAssignComplaintModal(false)}
              >
                ×
              </button>
            </div>
            
            <div className="amodal-body">
              <div className="aassign-instructions">
                <p>Select a staff member from <strong>{user.subdepartment}</strong> to assign this complaint:</p>
                <p className="acomplaint-info">
                  Complaint: <strong>{selectedComplaint.referenceNumber}</strong><br />
                  From: <strong>{selectedComplaint.requesterName || 'Unknown'}</strong>
                </p>
              </div>
              
              <div className="astaff-selection">
                {complaintStaff.length === 0 ? (
                  <div className="ano-staff">
                    <p>❌ No active staff found in {user.subdepartment} sub-department.</p>
                    <p className="note">Please add active users with 'requester' or 'approver' role to {user.subdepartment}.</p>
                  </div>
                ) : (
                  <>
                    <p className="astaff-count">
                      Found {complaintStaff.length} staff member{complaintStaff.length !== 1 ? 's' : ''}:
                    </p>
                    {complaintStaff.map(staff => (
                      <div 
                        key={staff._id}
                        className={`astaff-option ${complaintAction === staff._id ? 'selected' : ''}`}
                        onClick={() => setComplaintAction(staff._id)}
                      >
                        <div className="astaff-icon">
                          {staff.role === 'approver' ? '👔' : '👤'}
                        </div>
                        <div className="astaff-info">
                          <h4>{staff.name}</h4>
                          <p>{staff.email} • ID: {staff.employeeId}</p>
                          <p className="astaff-role">Role: {staff.role}</p>
                        </div>
                        {complaintAction === staff._id && (
                          <div className="aselected-check">✓</div>
                        )}
                      </div>
                    ))}
                  </>
                )}
              </div>
              
              <div className="aassign-comment-section">
                <label htmlFor="aassignComplaintComment">Add assignment notes (optional):</label>
                <textarea
                  id="assignComplaintComment"
                  value={complaintComment}
                  onChange={(e) => setComplaintComment(e.target.value)}
                  placeholder="Add instructions for the assigned staff..."
                  rows="3"
                />
              </div>
              
              <div className="aassign-action-buttons">
                <button 
                  className="abtn-cancel"
                  onClick={() => {
                    setShowAssignComplaintModal(false);
                    setComplaintAction('');
                    setComplaintComment('');
                  }}
                  disabled={complaintsLoading}
                >
                  Cancel
                </button>
                <button 
                  className="abtn-assign"
                  onClick={() => {
                    if (!complaintAction) {
                      showTempNotification('Please select a staff member to assign to', 'error');
                      return;
                    }
                    handleAssignComplaint(selectedComplaint._id, complaintAction);
                  }}
                  disabled={complaintsLoading || !complaintAction || complaintStaff.length === 0}
                >
                  {complaintsLoading ? '🔄 Assigning...' : `👤 Assign to Staff`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ApproverDashboard;