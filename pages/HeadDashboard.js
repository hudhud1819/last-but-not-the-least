import React, { useState, useEffect, useCallback } from 'react';
import './HeadDashboard.css'; // CSS file must also use the new hd-* class names

const HeadDashboard = ({ user, activeTab, onTabChange }) => {
  // ============ STATE (unchanged) ============
  const [departmentData, setDepartmentData] = useState({
    totalEmployees: 0,
    activeSubdepartments: 0,
    pendingRequests: 0,
    pendingComplaints: 0,
    totalRequests: 0,
    totalComplaints: 0,
    performance: {
      requestCompletionRate: 0,
      complaintResolutionRate: 0,
      avgRequestTime: '0 days',
      avgComplaintTime: '0 days'
    }
  });

  const [allRequests, setAllRequests] = useState([]);
  const [allComplaints, setAllComplaints] = useState([]);
  const [subdepartments, setSubdepartments] = useState([]);
  const [activeSubdepartment, setActiveSubdepartment] = useState('all');
  const [filters, setFilters] = useState({
    requests: { status: 'all', priority: 'all', search: '' },
    complaints: { status: 'all', priority: 'all', search: '' },
    notifications: { status: 'all' }
  });
  const [loading, setLoading] = useState({
    overview: false,
    requests: false,
    complaints: false,
    notifications: false
  });
  const [pagination, setPagination] = useState({
    requests: { page: 1, limit: 50, total: 0, pages: 1 },
    complaints: { page: 1, limit: 50, total: 0, pages: 1 },
    notifications: { page: 1, limit: 50, total: 0, pages: 1 }
  });

  // Modals
  const [feedbackModal, setFeedbackModal] = useState({
    isOpen: false,
    complaint: null,
    feedback: '',
    loading: false,
    error: ''
  });
  const [detailsModal, setDetailsModal] = useState({
    isOpen: false,
    complaint: null,
    selectedStatus: ''
  });
  const [assignModal, setAssignModal] = useState({
    isOpen: false,
    complaint: null,
    staffMembers: [],
    selectedStaff: null,
    loading: false,
    error: ''
  });
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: null,
    onCancel: null
  });

  // Notifications
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsPolling, setNotificationsPolling] = useState(null);
  const [pendingComplaintId, setPendingComplaintId] = useState(null);
  const [updatingStatus, setUpdatingStatus] = useState({});

  const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5001';

  // ============ AUTH & UTILITIES ============
  const getAuthHeaders = () => {
    const token = localStorage.getItem('token');
    return {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` })
    };
  };

  const authFetch = async (url, options = {}) => {
    const response = await fetch(url, {
      ...options,
      headers: { ...getAuthHeaders(), ...options.headers }
    });

    if (response.status === 401 || response.status === 403) {
      showTemporaryNotification('Authentication required. Please log in again.', 'error');
      setTimeout(() => (window.location.href = '/login'), 2000);
      throw new Error('Authentication failed');
    }
    return response;
  };

  const showTemporaryNotification = (message, type = 'info') => {
    const existing = document.querySelectorAll('.hd-temp-notification');
    existing.forEach(el => el.parentNode?.removeChild(el));

    const notification = document.createElement('div');
    notification.className = `hd-temp-notification ${type}`;
    notification.textContent = message;
    notification.style.cssText = `
      position: fixed; top: 20px; right: 20px; padding: 12px 20px;
      background: ${type === 'error' ? '#f44336' : type === 'success' ? '#4caf50' : '#2196f3'};
      color: white; border-radius: 4px; z-index: 9999;
      box-shadow: 0 2px 5px rgba(0,0,0,0.2); animation: hd-slideIn 0.3s ease;
    `;
    document.body.appendChild(notification);

    if (!document.querySelector('#hd-notification-animations')) {
      const style = document.createElement('style');
      style.id = 'hd-notification-animations';
      style.textContent = `
        @keyframes hd-slideIn { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
        @keyframes hd-slideOut { from { transform: translateX(0); opacity: 1; } to { transform: translateX(100%); opacity: 0; } }
      `;
      document.head.appendChild(style);
    }

    setTimeout(() => {
      notification.style.animation = 'hd-slideOut 0.3s ease';
      setTimeout(() => notification.parentNode?.removeChild(notification), 300);
    }, 3000);
  };

  // ============ NOTIFICATIONS – CORRECTED (USES REAL BACKEND) ============
  const fetchDepartmentNotifications = useCallback(async () => {
    const headDepartment = user?.department;
    if (!headDepartment) {
      console.log('❌ Cannot fetch notifications: Department missing');
      return;
    }

    setLoading(prev => ({ ...prev, notifications: true }));

    try {
      const url = `${API_BASE_URL}/api/notifications/department-head/${headDepartment}?limit=100&status=all`;
      console.log(`🔔 Fetching real notifications for ${headDepartment} department head:`, url);

      const response = await authFetch(url);

      if (!response.ok) {
        let errorMsg = `HTTP ${response.status}`;
        try {
          const errorData = await response.json();
          errorMsg = errorData.message || errorMsg;
        } catch { /* ignore */ }
        throw new Error(errorMsg);
      }

      const data = await response.json();

      if (data.success) {
        setNotifications(data.data);
        setUnreadCount(data.counts?.unread || 0);
        console.log(`✅ Loaded ${data.data.length} real notifications for ${headDepartment}`);
      } else {
        throw new Error(data.message || 'Failed to load notifications');
      }
    } catch (error) {
      console.error('❌ Error fetching department head notifications:', error);
      showTemporaryNotification(error.message, 'error');
      setNotifications([]);
      setUnreadCount(0);
    } finally {
      setLoading(prev => ({ ...prev, notifications: false }));
    }
  }, [user?.department, API_BASE_URL]);

  // Mark notifications as read – calls backend
  const markNotificationsAsRead = async (notificationIds) => {
    if (!user?._id || notificationIds.length === 0) return;

    try {
      const response = await authFetch(`${API_BASE_URL}/api/notifications/mark-read`, {
        method: 'POST',
        body: JSON.stringify({
          userId: user._id,
          notificationIds
        })
      });

      const data = await response.json();
      if (!data.success) throw new Error(data.message);

      // Optimistic local update
      setNotifications(prev =>
        prev.map(n =>
          notificationIds.includes(n._id)
            ? { ...n, status: 'read', readAt: new Date().toISOString() }
            : n
        )
      );
      setUnreadCount(prev => Math.max(0, prev - notificationIds.length));

      showTemporaryNotification(`${notificationIds.length} notification(s) marked as read`, 'success');
    } catch (error) {
      console.error('Error marking notifications as read:', error);
      showTemporaryNotification('Failed to mark notifications as read', 'error');
    }
  };

  // Mark single notification as read
  const markAsRead = (notificationId) => {
    markNotificationsAsRead([notificationId]);
  };

  // Mark all as read
  const markAllAsRead = () => {
    const unreadIds = notifications.filter(n => n.status === 'unread').map(n => n._id);
    if (unreadIds.length > 0) {
      showConfirmation(
        'Mark All as Read',
        `Are you sure you want to mark all ${unreadIds.length} notifications as read?`,
        () => markNotificationsAsRead(unreadIds)
      );
    } else {
      showTemporaryNotification('No unread notifications', 'info');
    }
  };

  // Clear all notifications – calls backend
  const clearAllNotifications = () => {
    if (notifications.length === 0) return;

    showConfirmation(
      'Clear All Notifications',
      'Are you sure you want to clear all notifications? This action cannot be undone.',
      async () => {
        try {
          const response = await authFetch(`${API_BASE_URL}/api/notifications/clear-all`, {
            method: 'POST',
            body: JSON.stringify({ userId: user._id })
          });
          const data = await response.json();
          if (!data.success) throw new Error(data.message);

          setNotifications([]);
          setUnreadCount(0);
          showTemporaryNotification('All notifications cleared', 'success');
        } catch (error) {
          console.error('Error clearing notifications:', error);
          showTemporaryNotification('Failed to clear notifications', 'error');
        }
      }
    );
  };

  // Setup polling
  const setupNotificationPolling = useCallback(() => {
    if (notificationsPolling) clearInterval(notificationsPolling);
    fetchDepartmentNotifications().catch(console.error);
    const interval = setInterval(() => {
      if (user?.department) fetchDepartmentNotifications().catch(console.error);
    }, 30000);
    setNotificationsPolling(interval);
    return interval;
  }, [user?.department, fetchDepartmentNotifications]);

  // ============ NOTIFICATION CLICK – mark read + open complaint ============
  const handleNotificationClick = async (notification) => {
    console.log('📋 Notification clicked:', notification);

    // Mark as read on server if unread
    if (notification.status === 'unread') {
      await markNotificationsAsRead([notification._id]);
    }

    // Local flag for UI hint (not used for unread state)
    localStorage.setItem(`complaint_viewed_${notification.complaintId}`, 'true');

    if (notification.complaintId) {
      const complaintId = notification.complaintId;
      try {
        showTemporaryNotification('Loading complaint details...', 'info');
        const existing = allComplaints.find(c => c._id === complaintId);
        if (existing) {
          if (existing.assignedToDepartment !== user.department) {
            showTemporaryNotification('This complaint is not from your department', 'warning');
            return;
          }
          setDetailsModal({ isOpen: true, complaint: existing, selectedStatus: existing.status || '' });
        } else {
          const response = await authFetch(`${API_BASE_URL}/api/complaints/${complaintId}`);
          const data = await response.json();
          if (data.success) {
            if (data.data.assignedToDepartment !== user.department) {
              showTemporaryNotification('This complaint is not from your department', 'warning');
              return;
            }
            setDetailsModal({ isOpen: true, complaint: data.data, selectedStatus: data.data.status || '' });
          } else {
            showTemporaryNotification('Failed to load complaint details', 'error');
          }
        }
        // Switch to complaints tab
        if (activeTab !== 'customer-complaint') {
          if (onTabChange) onTabChange('customer-complaint');
          else window.dispatchEvent(new CustomEvent('tabChange', { detail: { tab: 'customer-complaint' } }));
        }
      } catch (error) {
        console.error('Error opening complaint:', error);
        showTemporaryNotification('Error loading complaint details', 'error');
      }
    }
  };

  // ============ DEPARTMENT STRUCTURE ============
  const fetchDepartmentStructure = async () => {
    try {
      const response = await authFetch(`${API_BASE_URL}/api/departments`);
      const data = await response.json();
      if (data.success && data.data[user.department]) {
        const deptSubdepts = data.data[user.department].filter(subdept => subdept !== 'HEAD');
        setSubdepartments(deptSubdepts);
      }
    } catch (error) {
      console.error('Error fetching department structure:', error);
    }
  };

  // ============ OVERVIEW ============
  const fetchOverviewData = async () => {
    setLoading(prev => ({ ...prev, overview: true }));
    try {
      const response = await authFetch(`${API_BASE_URL}/api/head/overview/${user.department}`);
      const data = await response.json();
      if (data.success) {
        setDepartmentData({
          totalEmployees: data.data?.overview?.totalEmployees || 0,
          activeSubdepartments: data.data?.overview?.activeSubdepartments || 0,
          pendingRequests: data.data?.overview?.pendingRequests || 0,
          pendingComplaints: data.data?.overview?.pendingComplaints || 0,
          totalRequests: data.data?.overview?.totalRequests || 0,
          totalComplaints: data.data?.overview?.totalComplaints || 0,
          performance: data.data?.performance || {
            requestCompletionRate: 0,
            complaintResolutionRate: 0,
            avgRequestTime: '0 days',
            avgComplaintTime: '0 days'
          }
        });
      }
    } catch (error) {
      console.error('Error fetching overview:', error);
    } finally {
      setLoading(prev => ({ ...prev, overview: false }));
    }
  };

  // ============ REQUESTS ============
  const fetchAllRequests = async () => {
    setLoading(prev => ({ ...prev, requests: true }));
    try {
      const params = new URLSearchParams({
        limit: pagination.requests.limit,
        page: pagination.requests.page,
        department: user.department
      });
      if (activeSubdepartment !== 'all') params.append('subdepartment', activeSubdepartment);
      if (filters.requests.status !== 'all') params.append('status', filters.requests.status);
      if (filters.requests.priority !== 'all') params.append('priority', filters.requests.priority);
      if (filters.requests.search) params.append('search', filters.requests.search);

      const url = `${API_BASE_URL}/api/head/requests/${user.department}?${params.toString()}`;
      const response = await authFetch(url);
      const data = await response.json();
      if (data.success) {
        const filteredRequests = (data.data || []).filter(r => r.requesterDepartment === user.department);
        setAllRequests(filteredRequests);
        setPagination(prev => ({
          ...prev,
          requests: {
            page: data.pagination?.page || 1,
            limit: data.pagination?.limit || 50,
            total: filteredRequests.length,
            pages: data.pagination?.pages || 1
          }
        }));
        console.log(`✅ Loaded ${filteredRequests.length} department requests for ${user.department}`);
      }
    } catch (error) {
      console.error('Error fetching requests:', error);
      showTemporaryNotification('Failed to load department requests', 'error');
    } finally {
      setLoading(prev => ({ ...prev, requests: false }));
    }
  };

  // ============ COMPLAINTS ============
  const fetchAllComplaints = async () => {
    setLoading(prev => ({ ...prev, complaints: true }));
    try {
      const params = new URLSearchParams({
        limit: pagination.complaints.limit,
        page: pagination.complaints.page,
        department: user.department
      });
      if (activeSubdepartment !== 'all') params.append('subdepartment', activeSubdepartment);
      if (filters.complaints.status !== 'all') params.append('status', filters.complaints.status);
      if (filters.complaints.search) params.append('search', filters.complaints.search);

      const url = `${API_BASE_URL}/api/complaints/department/${user.department}?${params.toString()}`;
      console.log(`📋 Fetching complaints for ${user.department}: ${url}`);

      const response = await authFetch(url);
      const data = await response.json();
      if (data.success) {
        const filteredComplaints = (data.data || []).filter(c => c.assignedToDepartment === user.department);
        setAllComplaints(filteredComplaints);
        setPagination(prev => ({
          ...prev,
          complaints: {
            page: data.pagination?.page || 1,
            limit: data.pagination?.limit || 50,
            total: filteredComplaints.length,
            pages: data.pagination?.pages || 1
          }
        }));
        console.log(`✅ Loaded ${filteredComplaints.length} complaints for ${user.department} department`);
        // Refresh notifications when complaints are loaded
        fetchDepartmentNotifications();
      }
    } catch (error) {
      console.error('Error fetching department complaints:', error);
      showTemporaryNotification('Failed to load department complaints', 'error');
    } finally {
      setLoading(prev => ({ ...prev, complaints: false }));
    }
  };

  // ============ FEEDBACK MODAL ============
  const openFeedbackModal = (complaint) => {
    setFeedbackModal({ isOpen: true, complaint, feedback: '', loading: false, error: '' });
  };

  const closeFeedbackModal = () => {
    setFeedbackModal({ isOpen: false, complaint: null, feedback: '', loading: false, error: '' });
  };

  const submitFeedback = async () => {
    if (!feedbackModal.feedback.trim()) {
      setFeedbackModal(prev => ({ ...prev, error: 'Feedback cannot be empty' }));
      return;
    }

    setFeedbackModal(prev => ({ ...prev, loading: true, error: '' }));

    try {
      const response = await authFetch(`${API_BASE_URL}/api/complaints/${feedbackModal.complaint._id}/add-comment`, {
        method: 'POST',
        body: JSON.stringify({
          comment: feedbackModal.feedback,
          userId: user._id,
          isInternal: false
        })
      });

      const data = await response.json();

      if (data.success) {
        fetchAllComplaints();
        fetchDepartmentNotifications();
        closeFeedbackModal();
        showTemporaryNotification(`Feedback sent to ${feedbackModal.complaint.requesterName} successfully!`, 'success');
      } else {
        setFeedbackModal(prev => ({ ...prev, error: data.message || 'Failed to submit feedback' }));
      }
    } catch (error) {
      setFeedbackModal(prev => ({ ...prev, error: 'Error submitting feedback: ' + error.message }));
    } finally {
      setFeedbackModal(prev => ({ ...prev, loading: false }));
    }
  };

  // ============ CONFIRMATION ============
  const showConfirmation = (title, message, onConfirm, onCancel) => {
    setConfirmModal({
      isOpen: true,
      title,
      message,
      onConfirm: onConfirm || (() => {}),
      onCancel: onCancel || (() => {})
    });
  };

  const closeConfirmation = () => {
    setConfirmModal({ isOpen: false, title: '', message: '', onConfirm: null, onCancel: null });
  };

  const handleConfirm = () => {
    if (confirmModal.onConfirm) confirmModal.onConfirm();
    closeConfirmation();
  };

  // ============ COMPLAINT STATUS UPDATE ============
  const updateComplaintStatus = async (complaintId, newStatus) => {
    if (!complaintId || !newStatus) {
      console.log('❌ Missing complaintId or newStatus');
      showTemporaryNotification('Please select a valid status', 'error');
      return false;
    }

    console.log(`🔄 Department Head updating complaint ${complaintId} to ${newStatus}`);

    setUpdatingStatus(prev => ({ ...prev, [complaintId]: true }));

    const currentComplaint = allComplaints.find(comp => comp._id === complaintId);
    if (!currentComplaint) {
      showTemporaryNotification('Complaint not found in department list', 'error');
      setUpdatingStatus(prev => ({ ...prev, [complaintId]: false }));
      return false;
    }

    if (currentComplaint.assignedToDepartment !== user.department) {
      showTemporaryNotification('You can only update complaints in your department', 'error');
      setUpdatingStatus(prev => ({ ...prev, [complaintId]: false }));
      return false;
    }

    // Optimistic UI update
    const updatedComplaints = allComplaints.map(comp =>
      comp._id === complaintId
        ? {
            ...comp,
            status: newStatus,
            updatedAt: new Date().toISOString(),
            updatedBy: {
              _id: user._id,
              name: user.name,
              role: user.role,
              department: user.department,
              subdepartment: user.subdepartment
            }
          }
        : comp
    );

    setAllComplaints(updatedComplaints);

    if (detailsModal.isOpen && detailsModal.complaint?._id === complaintId) {
      setDetailsModal(prev => ({
        ...prev,
        complaint: {
          ...prev.complaint,
          status: newStatus,
          updatedAt: new Date().toISOString(),
          updatedBy: {
            _id: user._id,
            name: user.name,
            role: user.role,
            department: user.department,
            subdepartment: user.subdepartment
          }
        },
        selectedStatus: newStatus
      }));
    }

    try {
      const response = await authFetch(`${API_BASE_URL}/api/complaints/${complaintId}/update-status`, {
        method: 'PUT',
        body: JSON.stringify({
          status: newStatus,
          updatedBy: {
            _id: user._id,
            name: user.name,
            role: user.role,
            department: user.department,
            subdepartment: user.subdepartment
          },
          notes: `Status changed to ${newStatus} by department head ${user.name}`,
          addComment: true,
          comment: `Status updated to ${newStatus} by department head.`
        })
      });

      const data = await response.json();

      if (data.success) {
        setAllComplaints(prev =>
          prev.map(comp =>
            comp._id === complaintId
              ? { ...comp, ...data.data, status: data.data.status || newStatus }
              : comp
          )
        );

        if (detailsModal.isOpen && detailsModal.complaint?._id === complaintId) {
          setDetailsModal(prev => ({
            ...prev,
            complaint: {
              ...prev.complaint,
              ...data.data,
              status: data.data.status || newStatus
            }
          }));
        }

        fetchDepartmentNotifications();
        showTemporaryNotification(`✅ Status updated to ${newStatus}`, 'success');
        setTimeout(() => fetchAllComplaints(), 500);
        return true;
      } else {
        console.log(`❌ Server error: ${data.message}`);
        showTemporaryNotification(`Update may not have been saved: ${data.message}`, 'warning');
        return false;
      }
    } catch (error) {
      console.error('❌ Network error in updateComplaintStatus:', error);
      showTemporaryNotification(`Update made locally but may not be saved: ${error.message}`, 'warning');
      return false;
    } finally {
      setUpdatingStatus(prev => ({ ...prev, [complaintId]: false }));
    }
  };

  const handleStatusChangeInModal = async (e) => {
    const newStatus = e.target.value;
    console.log(`📝 Status change request: ${newStatus} for complaint ${detailsModal.complaint?._id}`);

    if (!newStatus || !detailsModal.complaint) {
      showTemporaryNotification('Please select a status', 'error');
      return;
    }

    if (newStatus === detailsModal.complaint.status) {
      console.log(`ℹ️ Status unchanged: ${newStatus}`);
      return;
    }

    setDetailsModal(prev => ({ ...prev, selectedStatus: newStatus }));
    await updateComplaintStatus(detailsModal.complaint._id, newStatus);
  };

  // ============ ASSIGN MODAL ============
  const openAssignModal = async (complaint) => {
    try {
      setAssignModal(prev => ({ ...prev, loading: true }));
      const response = await authFetch(`${API_BASE_URL}/api/users/department/${user.department}`);
      const data = await response.json();

      if (data.success) {
        const staffMembers = data.data.filter(person =>
          person.role === 'employee' || person.role === 'requester'
        );
        setAssignModal({
          isOpen: true,
          complaint,
          staffMembers,
          selectedStaff: null,
          loading: false,
          error: staffMembers.length === 0 ? 'No staff members found in this department' : ''
        });
      } else {
        setAssignModal({
          isOpen: true,
          complaint,
          staffMembers: [],
          selectedStaff: null,
          loading: false,
          error: data.message || 'Failed to load staff members'
        });
      }
    } catch (error) {
      setAssignModal({
        isOpen: true,
        complaint,
        staffMembers: [],
        selectedStaff: null,
        loading: false,
        error: 'Error loading staff members: ' + error.message
      });
    }
  };

  const closeAssignModal = () => {
    setAssignModal({
      isOpen: false,
      complaint: null,
      staffMembers: [],
      selectedStaff: null,
      loading: false,
      error: ''
    });
  };

  const assignComplaint = async () => {
    if (!assignModal.selectedStaff) {
      setAssignModal(prev => ({ ...prev, error: 'Please select a staff member' }));
      return;
    }

    setAssignModal(prev => ({ ...prev, loading: true, error: '' }));

    try {
      const assignResponse = await authFetch(`${API_BASE_URL}/api/complaints/${assignModal.complaint._id}/assign`, {
        method: 'PUT',
        body: JSON.stringify({
          assignedToUserId: assignModal.selectedStaff._id,
          assignedBy: {
            _id: user._id,
            name: user.name,
            role: user.role,
            department: user.department,
            subdepartment: user.subdepartment
          },
          notes: 'Assigned by department head'
        })
      });

      const assignData = await assignResponse.json();

      if (assignData.success) {
        fetchAllComplaints();
        fetchDepartmentNotifications();
        closeAssignModal();
        showTemporaryNotification(`Complaint assigned to ${assignModal.selectedStaff.name}`, 'success');
      } else {
        setAssignModal(prev => ({
          ...prev,
          error: 'Failed to assign: ' + assignData.message,
          loading: false
        }));
      }
    } catch (error) {
      setAssignModal(prev => ({
        ...prev,
        error: 'Error assigning complaint: ' + error.message,
        loading: false
      }));
    }
  };

  // ============ DETAILS MODAL ============
  const openDetailsModal = async (complaint) => {
    try {
      const response = await authFetch(`${API_BASE_URL}/api/complaints/${complaint._id}`);
      const data = await response.json();
      if (data.success) {
        setDetailsModal({
          isOpen: true,
          complaint: data.data,
          selectedStatus: data.data.status || ''
        });
      }
    } catch (error) {
      console.error('Error fetching complaint details:', error);
      setDetailsModal({
        isOpen: true,
        complaint,
        selectedStatus: complaint.status || ''
      });
    }
  };

  const closeDetailsModal = () => {
    setDetailsModal({ isOpen: false, complaint: null, selectedStatus: '' });
  };

  // ============ FILTER & PAGINATION ============
  const handleFilterChange = (type, filterType, value) => {
    setFilters(prev => ({
      ...prev,
      [type]: { ...prev[type], [filterType]: value }
    }));
    if (filterType === 'search') {
      setPagination(prev => ({ ...prev, [type]: { ...prev[type], page: 1 } }));
    }
    if (activeTab === 'notifications' && type === 'notifications') {
      fetchDepartmentNotifications();
    }
  };

  const handlePageChange = (type, newPage) => {
    setPagination(prev => ({ ...prev, [type]: { ...prev[type], page: newPage } }));
    if (type === 'requests') fetchAllRequests();
    else if (type === 'complaints') fetchAllComplaints();
    else if (type === 'notifications') fetchDepartmentNotifications();
  };

  // ============ UI HELPERS (UPDATED WITH PREFIXES) ============
  const getStatusBadge = (status, type = 'request') => {
    const baseClass = 'hd-status-indicator';
    if (!status) return <span className={`${baseClass} hd-unknown`}>Unknown</span>;
    if (type === 'request') {
      switch (status.toLowerCase()) {
        case 'pending': return <span className={`${baseClass} hd-pending`}>⏳ Pending</span>;
        case 'completed': return <span className={`${baseClass} hd-completed`}>✅ Completed</span>;
        case 'rejected': return <span className={`${baseClass} hd-rejected`}>❌ Rejected</span>;
        case 'returned': return <span className={`${baseClass} hd-returned`}>↩️ Returned</span>;
        case 'forwarded': return <span className={`${baseClass} hd-forwarded`}>📤 Forwarded</span>;
        default:
          if (status.includes('under-')) return <span className={`${baseClass} hd-under-review`}>🔍 Under Review</span>;
          return <span className={`${baseClass} hd-unknown`}>{status}</span>;
      }
    } else {
      switch (status.toLowerCase()) {
        case 'pending': return <span className={`${baseClass} hd-pending`}>⏳ Pending</span>;
        case 'in-progress': return <span className={`${baseClass} hd-in-progress`}>🔧 In Progress</span>;
        case 'resolved': return <span className={`${baseClass} hd-resolved`}>✅ Resolved</span>;
        case 'closed': return <span className={`${baseClass} hd-closed`}>🔒 Closed</span>;
        default: return <span className={`${baseClass} hd-unknown`}>{status}</span>;
      }
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', {
        month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'
      });
    } catch { return 'Invalid Date'; }
  };

  const timeAgo = (dateString) => {
    if (!dateString) return 'Unknown';
    try {
      const date = new Date(dateString);
      const now = new Date();
      const seconds = Math.floor((now - date) / 1000);
      let interval = Math.floor(seconds / 31536000);
      if (interval >= 1) return `${interval}y ago`;
      interval = Math.floor(seconds / 2592000);
      if (interval >= 1) return `${interval}mo ago`;
      interval = Math.floor(seconds / 86400);
      if (interval >= 1) return `${interval}d ago`;
      interval = Math.floor(seconds / 3600);
      if (interval >= 1) return `${interval}h ago`;
      interval = Math.floor(seconds / 60);
      if (interval >= 1) return `${interval}m ago`;
      return 'Just now';
    } catch { return 'Invalid Date'; }
  };

  // ============ NOTIFICATION HELPERS (UPDATED) ============
  const getNotificationPriorityColor = (priority) => {
    const colors = { 
      urgent: 'hd-priority-urgent', 
      high: 'hd-priority-high', 
      medium: 'hd-priority-medium', 
      low: 'hd-priority-low' 
    };
    return colors[priority] || 'hd-priority-normal';
  };

  const getNotificationIcon = (type) => {
    const iconMap = {
      complaint_submitted: '📝',
      complaint_assigned: '👤',
      complaint_status_updated: '🔄',
      complaint_resolved: '✅',
      complaint_closed: '🔒',
      complaint: '📋'
    };
    return iconMap[type] || '📋';
  };

  const getNotificationTypeLabel = (type) => {
    const typeMap = {
      complaint_submitted: 'New Complaint',
      complaint_assigned: 'Complaint Assigned',
      complaint_status_updated: 'Status Updated',
      complaint_resolved: 'Complaint Resolved',
      complaint_closed: 'Complaint Closed',
      complaint: 'Complaint'
    };
    return typeMap[type] || type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  };

  // ============ RENDER NOTIFICATIONS ============
  const renderNotifications = () => (
    <div className="hd-dept-content">
      <div className="hd-notifications-filter-row">
        <div className="hd-notifications-header">
          <h2>🔔 {user.department} Department Notifications</h2>
          <p className="hd-dept-greeting">
            Showing notifications for your {user.department} department
            {unreadCount > 0 && (
              <span className="hd-unread-count-badge">
                {unreadCount} unread {unreadCount !== 1 ? 'notifications' : 'notification'}
              </span>
            )}
          </p>
        </div>
        <div className="hd-filter-group">
          <button
            className="hd-dept-action-btn"
            onClick={markAllAsRead}
            disabled={unreadCount === 0 || loading.notifications}
          >
            ✅ Mark All Read
          </button>
          <button
            className="hd-dept-action-btn hd-clear-btn"
            onClick={clearAllNotifications}
            disabled={notifications.length === 0 || loading.notifications}
          >
            🗑️ Clear All
          </button>
        </div>
        <button
          className="hd-dept-refresh-btn"
          onClick={fetchDepartmentNotifications}
          disabled={loading.notifications}
        >
          {loading.notifications ? 'Loading...' : '↻ Refresh'}
        </button>
      </div>

      <div className="hd-dept-table-container">
        {loading.notifications ? (
          <div className="hd-loading-state">
            <p>Loading notifications for {user.department} department...</p>
          </div>
        ) : notifications.length === 0 ? (
          <div className="hd-empty-state">
            <p>No notifications found for {user.department} department</p>
            <p className="hd-empty-state-sub">You're all caught up!</p>
          </div>
        ) : (
          <div className="hd-notifications-list">
            {notifications.map(notification => (
              <div
                key={notification._id}
                className={`hd-notification-card ${notification.status === 'unread' ? 'hd-unread' : 'hd-read'} ${getNotificationPriorityColor(notification.priority)}`}
                onClick={() => handleNotificationClick(notification)}
                title="Click to view complaint details"
              >
                <div className="hd-notification-icon">{getNotificationIcon(notification.type)}</div>
                <div className="hd-notification-content">
                  <div className="hd-notification-header">
                    <h4 className="hd-notification-title">
                      {notification.title}
                      {notification.status === 'unread' && <span className="hd-unread-indicator">●</span>}
                    </h4>
                    <span className="hd-notification-time">{timeAgo(notification.createdAt)}</span>
                  </div>
                  <p className="hd-notification-message">
                    <strong>{user.department} Department:</strong> {notification.message}
                  </p>
                  <div className="hd-notification-footer">
                    <span className="hd-notification-type">{getNotificationTypeLabel(notification.type)}</span>
                    {notification.assignedToSubdepartment && (
                      <span className="hd-notification-subdepartment">🏢 {notification.assignedToSubdepartment}</span>
                    )}
                    <span className="hd-notification-department">🏛️ {user.department}</span>
                    <button
                      className="hd-mark-read-btn"
                      onClick={(e) => { e.stopPropagation(); markAsRead(notification._id); }}
                      disabled={notification.status === 'read'}
                    >
                      {notification.status === 'unread' ? 'Mark as Read' : '✓ Read'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  // ============ RENDER DASHBOARD ============
  const renderDashboard = () => (
    <div className="hd-dept-content">
      <div className="hd-dept-header">
        <h2>🎖️ {user.department} Department Head Dashboard</h2>
        {unreadCount > 0 && (
          <div className="hd-new-notification-alert-banner">
            🔔 You have {unreadCount} new notification{unreadCount !== 1 ? 's' : ''} in {user.department} department
          </div>
        )}
      </div>

      <div className="hd-dept-stats-grid">
        <div className="hd-dept-stat-box">
          <div className="hd-dept-stat-icon">👥</div>
          <div className="hd-dept-stat-details">
            <div className="hd-dept-stat-number">{departmentData.totalEmployees}</div>
            <div className="hd-dept-stat-title">Active Employees</div>
            <div className="hd-dept-stat-subtitle">Across {departmentData.activeSubdepartments} sub-departments</div>
          </div>
        </div>
        <div className="hd-dept-stat-box">
          <div className="hd-dept-stat-icon">📄</div>
          <div className="hd-dept-stat-details">
            <div className="hd-dept-stat-number">{departmentData.totalRequests}</div>
            <div className="hd-dept-stat-title">Total Requests</div>
            <div className="hd-dept-stat-subtitle">{departmentData.pendingRequests} pending</div>
          </div>
        </div>
        <div className="hd-dept-stat-box">
          <div className="hd-dept-stat-icon">📋</div>
          <div className="hd-dept-stat-details">
            <div className="hd-dept-stat-number">{departmentData.totalComplaints}</div>
            <div className="hd-dept-stat-title">Customer Complaints</div>
            <div className="hd-dept-stat-subtitle">{departmentData.pendingComplaints} pending</div>
          </div>
        </div>
        <div className="hd-dept-stat-box">
          <div className="hd-dept-stat-icon">📊</div>
          <div className="hd-dept-stat-details">
            <div className="hd-dept-stat-number">{departmentData.performance.requestCompletionRate}%</div>
            <div className="hd-dept-stat-title">Completion Rate</div>
            <div className="hd-dept-stat-subtitle">{departmentData.performance.complaintResolutionRate}% complaints resolved</div>
          </div>
        </div>
      </div>

      {unreadCount > 0 && (
        <div className="hd-notification-preview">
          <div className="hd-notification-preview-header">
            <h4>🔔 Recent Department Notifications ({unreadCount})</h4>
            <button
              className="hd-view-all-btn"
              onClick={() => {
                if (onTabChange) onTabChange('notifications');
                else window.dispatchEvent(new CustomEvent('tabChange', { detail: { tab: 'notifications' } }));
              }}
            >
              View All
            </button>
          </div>
          <div className="hd-notification-preview-list">
            {notifications.filter(n => n.status === 'unread').slice(0, 3).map(notification => (
              <div
                key={notification._id}
                className="hd-notification-preview-item"
                onClick={async (e) => { e.preventDefault(); e.stopPropagation(); await handleNotificationClick(notification); }}
                title="Click to view complaint details"
              >
                <div className="hd-preview-icon">{getNotificationIcon(notification.type)}</div>
                <div className="hd-preview-content">
                  <div className="hd-preview-title">
                    {notification.title}
                    <span className="hd-preview-unread-dot"></span>
                  </div>
                  <div className="hd-preview-message">
                    {notification.message.length > 60 ? notification.message.substring(0, 60) + '...' : notification.message}
                  </div>
                  <div className="hd-preview-time">{timeAgo(notification.createdAt)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="hd-dept-subdepartments">
        <h3>🏢 Sub-departments Overview</h3>
        <div className="hd-subdept-grid">
          {subdepartments.map(subdept => (
            <div key={subdept} className="hd-subdept-card">
              <div className="hd-subdept-header">
                <h4>{subdept}</h4>
                <span className="hd-subdept-badge">
                  {allRequests.filter(req => req.requesterSubdepartment === subdept).length} requests
                </span>
              </div>
              <div className="hd-subdept-stats">
                <div className="hd-subdept-stat">
                  <div className="hd-subdept-stat-label">Complaints</div>
                  <div className="hd-subdept-stat-number">
                    {allComplaints.filter(comp => comp.assignedToSubdepartment === subdept).length}
                  </div>
                </div>
                <div className="hd-subdept-stat">
                  <div className="hd-subdept-stat-label">Unresolved</div>
                  <div className="hd-subdept-stat-number hd-unresolved">
                    {allComplaints.filter(comp =>
                      comp.assignedToSubdepartment === subdept &&
                      (comp.status === 'pending' || comp.status === 'in-progress')
                    ).length}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  // ============ RENDER REQUESTS ============
  const renderRequests = () => (
    <div className="hd-dept-content">
      <div className="hd-dept-header">
        <h2>📄 {user.department} Department Requests</h2>
      </div>

      <div className="hd-dept-filters">
        <div className="hd-filter-group">
          <label>Sub-department:</label>
          <select className="hd-filter-control" value={activeSubdepartment} onChange={(e) => setActiveSubdepartment(e.target.value)}>
            <option value="all">All Sub-departments</option>
            {subdepartments.map(subdept => <option key={subdept} value={subdept}>{subdept}</option>)}
          </select>
        </div>
        <div className="hd-filter-group">
          <label>Status:</label>
          <select className="hd-filter-control" value={filters.requests.status} onChange={(e) => handleFilterChange('requests', 'status', e.target.value)}>
            <option value="all">All Status</option>
            <option value="pending">Pending</option>
            <option value="under-review">Under Review</option>
            <option value="completed">Completed</option>
            <option value="rejected">Rejected</option>
            <option value="forwarded">Forwarded</option>
          </select>
        </div>
        <button className="hd-dept-refresh-btn" onClick={fetchAllRequests} disabled={loading.requests}>
          {loading.requests ? 'Loading...' : '↻ Refresh'}
        </button>
      </div>

      <div className="hd-dept-table-container">
        {loading.requests ? (
          <div className="hd-loading-state"><p>Loading requests...</p></div>
        ) : allRequests.length === 0 ? (
          <div className="hd-empty-state">
            <p>No requests found for {activeSubdepartment === 'all' ? user.department : activeSubdepartment}</p>
          </div>
        ) : (
         <table className="hd-dept-data-table" style={{ width: 900 }}>

            <thead>
              <tr>
                <th>Request ID</th>
                <th>Form Name</th>
                <th>Requester</th>
                <th>Sub-dept</th>
                <th>Date Submitted</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {allRequests.map(request => (
                <tr key={request._id}>
                  <td className="hd-data-cell-id">{(request._id || '').toString().slice(-6)}</td>
                  <td className="hd-data-cell-name"><strong>{request.formName || 'Untitled Request'}</strong></td>
                  <td className="hd-data-cell-requester">
                    <div>{request.requesterName || 'Unknown'}</div>
                    <div className="hd-data-cell-email">{request.requesterEmail || ''}</div>
                  </td>
                  <td className="hd-data-cell-subdept"><span className="hd-subdept-label">{request.requesterSubdepartment || 'Unknown'}</span></td>
                  <td className="hd-data-cell-date">
                    <div>{formatDate(request.createdAt)}</div>
                    <div className="hd-data-cell-time">{timeAgo(request.createdAt)}</div>
                  </td>
                  <td className="hd-data-cell-status">{getStatusBadge(request.status, 'request')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );

  // ============ RENDER COMPLAINTS ============
  const renderComplaints = () => (
    <div className="hd-dept-content">
      <div className="hd-dept-header">
        <h2>📋 {user.department} Department Customer Complaints</h2>
        <p className="hd-dept-greeting">
          Viewing complaints from {activeSubdepartment === 'all' ? 'all sub-departments' : activeSubdepartment}
        </p>
      </div>

      <div className="hd-dept-filters">
        <div className="hd-filter-group">
          <label>Sub-department:</label>
          <select className="hd-filter-control" value={activeSubdepartment} onChange={(e) => setActiveSubdepartment(e.target.value)}>
            <option value="all">All Sub-departments</option>
            {subdepartments.map(subdept => <option key={subdept} value={subdept}>{subdept}</option>)}
          </select>
        </div>
        <div className="hd-filter-group">
          <label>Status:</label>
          <select className="hd-filter-control" value={filters.complaints.status} onChange={(e) => handleFilterChange('complaints', 'status', e.target.value)}>
            <option value="all">All Status</option>
            <option value="pending">Pending</option>
            <option value="in-progress">In Progress</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>
        </div>
        <button className="hd-dept-refresh-btn" onClick={fetchAllComplaints} disabled={loading.complaints}>
          {loading.complaints ? 'Loading...' : '↻ Refresh'}
        </button>
      </div>

      <div className="hd-dept-table-container">
        {loading.complaints ? (
          <div className="hd-loading-state"><p>Loading complaints...</p></div>
        ) : allComplaints.length === 0 ? (
          <div className="hd-empty-state">
            <p>No complaints found for {activeSubdepartment === 'all' ? user.department : activeSubdepartment}</p>
          </div>
        ) : (
          <table className="hd-dept-data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Title</th>
                <th>Requester</th>
                <th>Sub-dept</th>
                <th>Date Submitted</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {allComplaints.map(complaint => (
                <tr key={complaint._id} data-complaint-id={complaint._id} className="hd-complaint-row">
                  <td className="hd-data-cell-id">
                    <strong>{complaint.referenceNumber || (complaint._id || '').toString().slice(-6)}</strong>
                  </td>
                  <td className="hd-data-cell-title">
                    <div className="hd-complaint-title">{complaint.title || 'Customer Complaint'}</div>
                    <div className="hd-complaint-description-preview">
                      {complaint.description && complaint.description.length > 50
                        ? complaint.description.substring(0, 50) + '...'
                        : complaint.description}
                    </div>
                  </td>
                  <td className="hd-data-cell-requester">
                    <div>{complaint.requesterName || 'Unknown'}</div>
                    <div className="hd-data-cell-email">{complaint.requesterEmail || ''}</div>
                  </td>
                  <td className="hd-data-cell-subdept">
                    <span className="hd-subdept-label">{complaint.assignedToSubdepartment || 'Unknown'}</span>
                  </td>
                  <td className="hd-data-cell-date">
                    <div>{formatDate(complaint.createdAt)}</div>
                    <div className="hd-data-cell-time">{timeAgo(complaint.createdAt)}</div>
                  </td>
                  <td className="hd-data-cell-status">
                    {getStatusBadge(complaint.status, 'complaint')}
                    {updatingStatus[complaint._id] && <span className="hd-updating-indicator">🔄</span>}
                  </td>
                  <td className="hd-data-cell-actions">
                    <div className="hd-action-buttons">
                      <div className="hd-btn-group">
                        <button className="hd-icon-btn hd-view-icon" onClick={() => openDetailsModal(complaint)} title="View Details" disabled={updatingStatus[complaint._id]}>📝</button>
                        <select
                          className="hd-quick-status-dropdown"
                          value={complaint.status || ''}
                          onChange={(e) => updateComplaintStatus(complaint._id, e.target.value)}
                          disabled={updatingStatus[complaint._id]}
                          title="Change status immediately"
                        >
                          <option value="pending">⏳ Pending</option>
                          <option value="in-progress">🔧 In Progress</option>
                          <option value="resolved">✅ Resolved</option>
                          <option value="closed">🔒 Closed</option>
                        </select>
                      </div>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );

  // ============ RENDER CONTENT ============
  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard': return renderDashboard();
      case 'department-requests': return renderRequests();
      case 'customer-complaint': return renderComplaints();
      case 'notifications': return renderNotifications();
      default: return renderDashboard();
    }
  };

  // ============ EFFECTS ============
  useEffect(() => {
    if (user?.department) {
      console.log(`🏢 Head Dashboard initialized for ${user.department} department`);
      fetchDepartmentStructure();
      fetchOverviewData();
      fetchAllRequests();
      fetchAllComplaints();
      setupNotificationPolling();
    }
    return () => {
      if (notificationsPolling) clearInterval(notificationsPolling);
    };
  }, [user]);

  useEffect(() => {
    if (activeTab === 'department-requests') fetchAllRequests();
    else if (activeTab === 'customer-complaint') fetchAllComplaints();
    else if (activeTab === 'notifications') fetchDepartmentNotifications();
  }, [activeSubdepartment, filters, activeTab]);

  useEffect(() => {
    if (activeTab === 'customer-complaint' && allComplaints.length > 0 && pendingComplaintId) {
      setTimeout(() => {
        const el = document.querySelector(`[data-complaint-id="${pendingComplaintId}"]`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.style.backgroundColor = '#e8f4fd';
          setTimeout(() => el.style.backgroundColor = '', 3000);
        }
        setPendingComplaintId(null);
      }, 500);
    }
  }, [allComplaints, activeTab, pendingComplaintId]);

  // ============ RENDER ============
  return (
    <div className="hd-dashboard">
      <div id="hd-temp-notifications-container"></div>
      {renderContent()}

      {/* Modals – with prefixed class names */}
      {feedbackModal.isOpen && (
        <div className="hd-modal-overlay">
          <div className="hd-modal-content">
            <div className="hd-modal-header">
              <h3>📝 Provide Feedback</h3>
              <button className="hd-modal-close" onClick={closeFeedbackModal}>×</button>
            </div>
            <div className="hd-modal-body">
              {feedbackModal.error && <div className="hd-error-message">{feedbackModal.error}</div>}
              <div className="hd-complaint-info">
                <p><strong>Complaint:</strong> {feedbackModal.complaint?.title || 'Customer Complaint'}</p>
                <p><strong>Reference:</strong> {feedbackModal.complaint?.referenceNumber || feedbackModal.complaint?._id?.toString().slice(-6)}</p>
                <p><strong>Requester:</strong> {feedbackModal.complaint?.requesterName || 'Unknown'}</p>
                <p><strong>Current Status:</strong> {getStatusBadge(feedbackModal.complaint?.status, 'complaint')}</p>
              </div>
              <div className="hd-feedback-form">
                <label htmlFor="feedback">Your Feedback/Response:</label>
                <textarea
                  id="feedback"
                  className="hd-feedback-textarea"
                  placeholder="Enter your feedback or response to the requester..."
                  value={feedbackModal.feedback}
                  onChange={(e) => setFeedbackModal(prev => ({ ...prev, feedback: e.target.value }))}
                  rows={6}
                />
                <div className="hd-feedback-tips">
                  <small>💡 Tips: Be specific, professional, and provide clear next steps if needed.</small>
                </div>
              </div>
            </div>
            <div className="hd-modal-footer">
              <button className="hd-modal-btn hd-cancel-btn" onClick={closeFeedbackModal} disabled={feedbackModal.loading}>Cancel</button>
              <button className="hd-modal-btn hd-submit-btn" onClick={submitFeedback} disabled={feedbackModal.loading}>
                {feedbackModal.loading ? 'Submitting...' : 'Submit Feedback'}
              </button>
            </div>
          </div>
        </div>
      )}

      {assignModal.isOpen && (
        <div className="hd-modal-overlay">
          <div className="hd-modal-content">
            <div className="hd-modal-header">
              <h3>👤 Assign Complaint</h3>
              <button className="hd-modal-close" onClick={closeAssignModal}>×</button>
            </div>
            <div className="hd-modal-body">
              {assignModal.error && <div className="hd-error-message">{assignModal.error}</div>}
              <div className="hd-complaint-info">
                <p><strong>Complaint:</strong> {assignModal.complaint?.title || 'Customer Complaint'}</p>
                <p><strong>Reference:</strong> {assignModal.complaint?.referenceNumber || assignModal.complaint?._id?.toString().slice(-6)}</p>
                <p><strong>Current Status:</strong> {getStatusBadge(assignModal.complaint?.status, 'complaint')}</p>
              </div>
              {assignModal.loading ? (
                <div className="hd-loading-state"><p>Loading staff members...</p></div>
              ) : assignModal.staffMembers.length > 0 ? (
                <div className="hd-staff-selection">
                  <label>Select Staff Member:</label>
                  <div className="hd-staff-list">
                    {assignModal.staffMembers.map(staff => (
                      <div
                        key={staff._id}
                        className={`hd-staff-item ${assignModal.selectedStaff?._id === staff._id ? 'hd-selected' : ''}`}
                        onClick={() => setAssignModal(prev => ({ ...prev, selectedStaff: staff }))}
                      >
                        <div className="hd-staff-name">{staff.name}</div>
                        <div className="hd-staff-info">
                          <span className="hd-staff-role">{staff.role}</span>
                          <span className="hd-staff-subdept">{staff.subdepartment}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="hd-empty-state"><p>No staff members available in this department.</p></div>
              )}
            </div>
            <div className="hd-modal-footer">
              <button className="hd-modal-btn hd-cancel-btn" onClick={closeAssignModal} disabled={assignModal.loading}>Cancel</button>
              <button className="hd-modal-btn hd-submit-btn" onClick={assignComplaint} disabled={assignModal.loading || !assignModal.selectedStaff}>
                {assignModal.loading ? 'Assigning...' : 'Assign Complaint'}
              </button>
            </div>
          </div>
        </div>
      )}

      {detailsModal.isOpen && (
        <div className="hd-modal-overlay">
          <div className="hd-modal-content hd-details-modal">
            <div className="hd-modal-header">
              <h3>Complaint Details - {user.department} Department</h3>
              <button className="hd-modal-close" onClick={closeDetailsModal}>×</button>
            </div>
            <div className="hd-modal-body">
              {detailsModal.complaint && (
                <div className="hd-complaint-details">
                  <div className="hd-detail-row">
                    <div className="hd-detail-label">Reference Number:</div>
                    <div className="hd-detail-value">{detailsModal.complaint.referenceNumber || detailsModal.complaint._id?.toString().slice(-6)}</div>
                  </div>
                  <div className="hd-detail-row">
                    <div className="hd-detail-label">Title:</div>
                    <div className="hd-detail-value">{detailsModal.complaint.title || 'Customer Complaint'}</div>
                  </div>
                  <div className="hd-detail-row">
                    <div className="hd-detail-label">Description:</div>
                    <div className="hd-detail-value hd-description-text">{detailsModal.complaint.description || 'No description provided'}</div>
                  </div>
                  <div className="hd-detail-row">
                    <div className="hd-detail-label">Requester:</div>
                    <div className="hd-detail-value">
                      {detailsModal.complaint.requesterName || 'Unknown'} ({detailsModal.complaint.requesterEmail || 'No email'})
                    </div>
                  </div>
                  <div className="hd-detail-row">
                    <div className="hd-detail-label">Assigned Department:</div>
                    <div className="hd-detail-value">{detailsModal.complaint.assignedToDepartment} / {detailsModal.complaint.assignedToSubdepartment}</div>
                  </div>
                  <div className="hd-detail-row">
                    <div className="hd-detail-label">Priority:</div>
                    <div className="hd-detail-value">
                      <span className={`hd-priority-badge hd-priority-${detailsModal.complaint.priority || 'medium'}`}>
                        {detailsModal.complaint.priority || 'Medium'}
                      </span>
                    </div>
                  </div>
                  <div className="hd-detail-row">
                    <div className="hd-detail-label">Current Status:</div>
                    <div className="hd-detail-value">
                      <div className="hd-status-section">
                        <div className="hd-current-status-display">
                          {getStatusBadge(detailsModal.complaint.status, 'complaint')}
                          <span className="hd-status-updated-time">
                            {detailsModal.complaint.updatedAt ? `Updated ${timeAgo(detailsModal.complaint.updatedAt)}` : ''}
                          </span>
                          {updatingStatus[detailsModal.complaint._id] && <span className="hd-updating-indicator">🔄 Updating...</span>}
                        </div>
                        <div className="hd-status-change-section">
                          <div className="hd-status-change-label">Change Status:</div>
                          <div className="hd-status-select-wrapper">
                            <select
                              className="hd-status-change-select"
                              value={detailsModal.selectedStatus || detailsModal.complaint?.status || ''}
                              onChange={handleStatusChangeInModal}
                              disabled={updatingStatus[detailsModal.complaint._id]}
                            >
                              <option value="" disabled>-- Select New Status --</option>
                              <option value="pending">⏳ Pending</option>
                              <option value="in-progress">🔧 In Progress</option>
                              <option value="resolved">✅ Resolved</option>
                              <option value="closed">🔒 Closed</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  {detailsModal.complaint.comments?.length > 0 && (
                    <div className="hd-comments-section">
                      <h4>Comments/Updates ({detailsModal.complaint.comments.length})</h4>
                      <div className="hd-comments-list">
                        {detailsModal.complaint.comments.map((comment, index) => (
                          <div key={index} className={`hd-comment-item ${comment.isInternal ? 'hd-internal-comment' : ''}`}>
                            <div className="hd-comment-header">
                              <span className="hd-comment-author">{comment.userName || 'System'}</span>
                              <span className="hd-comment-role">{comment.userRole}</span>
                              <span className="hd-comment-date">{timeAgo(comment.createdAt)}</span>
                              {comment.isInternal && <span className="hd-internal-tag">Internal</span>}
                            </div>
                            <div className="hd-comment-text">{comment.comment}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="hd-modal-footer">
              <button className="hd-modal-btn hd-feedback-btn" onClick={() => { closeDetailsModal(); openFeedbackModal(detailsModal.complaint); }}>💬 Add Feedback</button>
              <button className="hd-modal-btn hd-close-btn" onClick={closeDetailsModal}>Close</button>
            </div>
          </div>
        </div>
      )}

      {confirmModal.isOpen && (
        <div className="hd-modal-overlay">
          <div className="hd-modal-content hd-confirm-modal">
            <div className="hd-modal-header">
              <h3>{confirmModal.title}</h3>
            </div>
            <div className="hd-modal-body">
              <p>{confirmModal.message}</p>
            </div>
            <div className="hd-modal-footer">
              <button className="hd-modal-btn hd-cancel-btn" onClick={() => { if (confirmModal.onCancel) confirmModal.onCancel(); closeConfirmation(); }}>Cancel</button>
              <button className="hd-modal-btn hd-submit-btn" onClick={handleConfirm}>Confirm</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default HeadDashboard;