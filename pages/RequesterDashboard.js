import React, { useState, useEffect, useCallback } from 'react';
import DynamicForms from '../DynamicForms';
import FormManager from './FormManager';
import FormViewer from './FormViewer';
import { getMyQueue, getDashboardData, getMyRequests } from '../services/formApi';
import './RequesterDashboard.css';

const RequesterDashboard = ({ user, activeTab }) => {
  const currentUser = user;
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedComponent, setSelectedComponent] = useState(null);
  const [requestFilters, setRequestFilters] = useState({
    status: 'all',
    category: 'all',
    priority: 'all',
    dateRange: 'all'
  });
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [error, setError] = useState(null);
  const [requestSearchTerm, setRequestSearchTerm] = useState('');
  const [favoriteForms, setFavoriteForms] = useState([]);
  const [showFilters, setShowFilters] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState('grid');
  const [selectedCategoryGroup, setSelectedCategoryGroup] = useState(null);
  const [dashboardStats, setDashboardStats] = useState({
    pending: 0,
    inReview: 0,
    completed: 0,
    rejected: 0,
    total: 0
  });
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationPolling, setNotificationPolling] = useState(null);
  
  // NEW: Drafts state
  const [drafts, setDrafts] = useState([]);
  const [draftSearchTerm, setDraftSearchTerm] = useState('');
  const [showDraftModal, setShowDraftModal] = useState(false);
  
  // NEW: Customer Complaint state
  const [customerComplaint, setCustomerComplaint] = useState('');
  const [complaintSubmitted, setComplaintSubmitted] = useState(false);
  const [complaintLoading, setComplaintLoading] = useState(false);
  const [complaintError, setComplaintError] = useState('');
  const [complaintSuccess, setComplaintSuccess] = useState('');
  const [complaintCategory, setComplaintCategory] = useState('general');
  const [complaintPriority, setComplaintPriority] = useState('medium');
  const [complaintTitle, setComplaintTitle] = useState('');
  const [complaintEmail, setComplaintEmail] = useState(currentUser?.email || '');
  const [complaintPhone, setComplaintPhone] = useState(currentUser?.phone || '');
  const [showAllComplaintsModal, setShowAllComplaintsModal] = useState(false);
  const [showAllComplaints, setShowAllComplaints] = useState(false);
  
  // NEW: Complaints List state
  const [myComplaints, setMyComplaints] = useState([]);
  const [complaintsLoading, setComplaintsLoading] = useState(false);
  const [complaintStats, setComplaintStats] = useState({
    total: 0,
    pending: 0,
    inProgress: 0,
    resolved: 0,
    closed: 0
  });
  
  // NEW: Notification Panel state
  const [showNotificationPanel, setShowNotificationPanel] = useState(false);
  const [notificationMarkingRead, setNotificationMarkingRead] = useState(false);
  const [notificationError, setNotificationError] = useState('');
  // ✅ ADD THESE STATES (right after your existing states):
// ADD THESE STATES near your other state declarations (around line 58-90)
const [selectedRequest, setSelectedRequest] = useState(null);
const [showRequestDetails, setShowRequestDetails] = useState(false);
// Feedback System States
const [selectedComplaint, setSelectedComplaint] = useState(null);
const [complaintDetails, setComplaintDetails] = useState(null);
const [showComplaintDetails, setShowComplaintDetails] = useState(false);
const [newReply, setNewReply] = useState('');
const [submittingReply, setSubmittingReply] = useState(false);
const [acknowledgingFeedback, setAcknowledgingFeedback] = useState(false);
  const BACKEND_URL = 'http://localhost:5001/api';

  // Cleanup effect
  useEffect(() => {
    return () => {
      document.body.classList.remove('form-full-page-mode');
      // Cleanup polling on unmount
      if (notificationPolling) {
        clearInterval(notificationPolling);
      }
    };
  }, [notificationPolling]);

  // Show temporary notification banner
  const showTempNotification = useCallback((message, type = 'info') => {
    // Create notification element
    const notification = document.createElement('div');
    notification.className = `temp-notification ${type}`;
    notification.textContent = message;
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      padding: 12px 20px;
      background: ${type === 'error' ? '#f44336' : type === 'success' ? '#4caf50' : '#2196f3'};
      color: white;
      border-radius: 4px;
      z-index: 9999;
      box-shadow: 0 2px 5px rgba(0,0,0,0.2);
      animation: slideIn 0.3s ease;
    `;
    
    document.body.appendChild(notification);
    
    // Remove after 3 seconds
    setTimeout(() => {
      notification.style.animation = 'slideOut 0.3s ease';
      setTimeout(() => {
        if (notification.parentNode) {
          document.body.removeChild(notification);
        }
      }, 300);
    }, 3000);
    
    // Add CSS animations if not already present
    if (!document.querySelector('#notification-animations')) {
      const style = document.createElement('style');
      style.id = 'notification-animations';
      style.textContent = `
        @keyframes slideIn {
          from { transform: translateX(100%); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }
        @keyframes slideOut {
          from { transform: translateX(0); opacity: 1; }
          to { transform: translateX(100%); opacity: 0; }
        }
      `;
      document.head.appendChild(style);
    }
  }, []);

  // Load drafts from localStorage
  const loadDrafts = useCallback(() => {
    if (!currentUser?.email) return;
    
    const savedDrafts = localStorage.getItem(`insa_drafts_${currentUser.email}`);
    if (savedDrafts) {
      try {
        const parsedDrafts = JSON.parse(savedDrafts);
        setDrafts(parsedDrafts);
        console.log(`📝 Loaded ${parsedDrafts.length} drafts for ${currentUser.email}`);
      } catch (error) {
        console.error('Error loading drafts:', error);
      }
    }
  }, [currentUser?.email]);

  // Save drafts to localStorage
  const saveDrafts = useCallback((updatedDrafts) => {
    if (currentUser?.email) {
      localStorage.setItem(`insa_drafts_${currentUser.email}`, JSON.stringify(updatedDrafts));
      setDrafts(updatedDrafts);
    }
  }, [currentUser?.email]);

  // ✅ NEW: Load user complaints from backend
  const loadMyComplaints = useCallback(async () => {
    try {
      setComplaintsLoading(true);
      console.log(`📋 Loading complaints for user: ${currentUser?.id}`);
      
      // Get user complaints
      const response = await fetch(`${BACKEND_URL}/complaints/user/${currentUser?._id}`);
      const result = await response.json();
      
      if (result.success) {
        setMyComplaints(result.data || []);
        
        // Calculate complaint stats
        const stats = {
          total: result.data?.length || 0,
          pending: result.data?.filter(c => c.status === 'pending').length || 0,
          inProgress: result.data?.filter(c => c.status === 'in-progress').length || 0,
          resolved: result.data?.filter(c => c.status === 'resolved').length || 0,
          closed: result.data?.filter(c => c.status === 'closed').length || 0
        };
        
        setComplaintStats(stats);
        console.log(`✅ Loaded ${stats.total} complaints for ${currentUser?.name}`);
      } else {
        console.warn('Failed to load complaints:', result.message);
      }
    } catch (error) {
      console.error('❌ Error loading complaints:', error);
    } finally {
      setComplaintsLoading(false);
    }
  }, [currentUser?.id, currentUser?.name, BACKEND_URL]);
// ✅ ADD THESE NEW FUNCTIONS (after loadMyComplaints function):

// Load detailed complaint information with comments/feedback
const loadComplaintDetails = useCallback(async (complaintId) => {
  try {
    console.log(`📋 Loading details for complaint: ${complaintId}`);
    
    const response = await fetch(`${BACKEND_URL}/complaints/${complaintId}`);
    const result = await response.json();
    
    if (result.success) {
      setComplaintDetails(result.data);
      console.log(`✅ Loaded complaint details with ${result.data?.comments?.length || 0} comments`);
      return result.data;
    } else {
      console.warn('Failed to load complaint details:', result.message);
      return null;
    }
  } catch (error) {
    console.error('❌ Error loading complaint details:', error);
    return null;
  }
}, [BACKEND_URL]);

// Handle viewing complaint details with feedback
const handleViewComplaintDetails = async (complaint) => {
  setSelectedComplaint(complaint);
  setNewReply('');
  
  // Load detailed complaint information
  const details = await loadComplaintDetails(complaint._id);
  
  if (details) {
    setComplaintDetails(details);
    setShowComplaintDetails(true);
  } else {
    // Fallback to basic alert if details fail to load
    alert(`Complaint Details:\n\nReference: ${complaint.referenceNumber}\nStatus: ${complaint.status}\nPriority: ${complaint.priority}\nSubmitted: ${formatDate(complaint.createdAt)}\nAssigned to: ${complaint.assignedToSubdepartment} sub-department\n\nDescription:\n${complaint.description}`);
  }
};

// Submit reply to feedback
const handleSubmitReply = async () => {
  if (!newReply.trim() || !selectedComplaint?._id) 
    ;
  
  setSubmittingReply(true);
  
  try {
    const response = await fetch(`${BACKEND_URL}/complaints/${selectedComplaint._id}/add-comment`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        comment: newReply.trim(),
        userId: currentUser._id,
        isInternal: false // Requester comments are always external
      })
    });
    
    const result = await response.json();
    
    if (result.success) {
      // Refresh complaint details
      const updatedDetails = await loadComplaintDetails(selectedComplaint._id);
      if (updatedDetails) {
        setComplaintDetails(updatedDetails);
      }
      
      // Refresh complaints list
      loadMyComplaints();
      
      // Clear reply input
      setNewReply('');
      
      // Show success message
      showTempNotification('Your reply has been submitted successfully', 'success');
    } else {
      showTempNotification(result.message || 'Failed to submit reply', 'error');
    }
  } catch (error) {
    console.error('Error submitting reply:', error);
    showTempNotification('Failed to submit reply', 'error');
  } finally {
    setSubmittingReply(false);
  }
};

// Acknowledge feedback
const handleAcknowledgeFeedback = async () => {
  if (!selectedComplaint?._id || !complaintDetails) return;
  
  setAcknowledgingFeedback(true);
  
  try {
    // Add a comment indicating acknowledgment
    const response = await fetch(`${BACKEND_URL}/complaints/${selectedComplaint._id}/add-comment`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        comment: `✅ Feedback acknowledged by requester on ${new Date().toLocaleDateString()}`,
        userId: currentUser._id,
        isInternal: true // Internal note
      })
    });
    
    const result = await response.json();
    
    if (result.success) {
      // Refresh complaint details
      const updatedDetails = await loadComplaintDetails(selectedComplaint._id);
      if (updatedDetails) {
        setComplaintDetails(updatedDetails);
      }
      
      showTempNotification('Feedback acknowledged', 'success');
    } else {
      showTempNotification(result.message || 'Failed to acknowledge feedback', 'error');
    }
  } catch (error) {
    console.error('Error acknowledging feedback:', error);
    showTempNotification('Failed to acknowledge feedback', 'error');
  } finally {
    setAcknowledgingFeedback(false);
  }
};
  // ✅ NEW: Load notifications from backend
  const loadNotifications = useCallback(async () => {
    try {
      setNotificationsLoading(true);
      setNotificationError('');
      console.log(`📢 Loading notifications for: ${currentUser.email}`);
      
      // Use userId for notifications endpoint
      const response = await fetch(`${BACKEND_URL}/notifications/${currentUser?._id}`);
      const result = await response.json();
      
      if (result.success) {
        setNotifications(result.data || []);
        // Calculate unread count
        const unread = result.data.filter(n => n.status === 'unread').length;
        setUnreadCount(unread);
        console.log(`✅ Loaded ${result.data.length} notifications (${unread} unread)`);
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
  }, [currentUser?.id, currentUser?.email, BACKEND_URL]);

  // ✅ NEW: Mark notifications as read
  const markNotificationsAsRead = useCallback(async (notificationIds = []) => {
    try {
      setNotificationMarkingRead(true);
      
      const response = await fetch(`${BACKEND_URL}/notifications/mark-read`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ userId: currentUser._id, notificationIds })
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
  }, [currentUser?.id, notifications, showTempNotification, BACKEND_URL]);

  // ✅ NEW: Clear all notifications
  const clearAllNotifications = useCallback(async () => {
    if (!window.confirm('Are you sure you want to clear all notifications?')) return;
    
    try {
      const response = await fetch(`${BACKEND_URL}/notifications/clear-all`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ userId: currentUser._id })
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
  }, [currentUser?.id, showTempNotification, BACKEND_URL]);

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

  // Handle back from custom component
  const handleBackFromCustomComponent = () => {
    setSelectedComponent(null);
    document.body.classList.remove('form-full-page-mode');
    
    // Refresh data based on current tab
    if (activeTab === 'dashboard') {
      loadMyRequests('dashboard');
    } else if (activeTab === 'my-requests') {
      loadAllRequests();
    } else if (activeTab === 'pending' || activeTab === 'in-review' || 
               activeTab === 'completed' || activeTab === 'rejected') {
      loadMyRequests(activeTab);
    } else if (activeTab === 'customer-complaint') {
      loadMyComplaints();
    } else if (activeTab === 'notifications') {
      loadNotifications();
    }
    
    loadDrafts(); // Reload drafts when returning
    showTempNotification('Returned to dashboard', 'info');
  };

  // Generate forms using DYNAMIC FormManager
  const generateForms = () => {
    return FormManager.generateForms(currentUser, handleBackFromCustomComponent, BACKEND_URL);
  };

  const availableForms = generateForms();
  const categoryGroups = FormManager.categoryGroups;

  // Initialize favorite forms from localStorage
  useEffect(() => {
    FormManager.initializeFavoriteForms(currentUser, setFavoriteForms);
  }, [currentUser]);

  // Save favorite forms to localStorage
  useEffect(() => {
    FormManager.saveFavoriteForms(currentUser, favoriteForms);
  }, [favoriteForms, currentUser]);

  // Helper function to filter out rejected/cancelled requests
  const filterNonRejectedRequests = useCallback((requestsList) => {
    return requestsList.filter(request => 
      request.status !== 'rejected' && request.status !== 'cancelled'
    );
  }, []);

  // ✅ NEW: Calculate dashboard stats from requests (excluding rejected for recent display)
  const calculateDashboardStats = useCallback((requests) => {
    const stats = {
      pending: requests.filter(r => r.status === 'pending').length,
      inReview: requests.filter(r => r.status?.includes('under-')).length,
      completed: requests.filter(r => r.status === 'completed').length,
      rejected: requests.filter(r => r.status === 'rejected').length,
      cancelled: requests.filter(r => r.status === 'cancelled').length,
      total: requests.length
    };
    
    setDashboardStats(stats);
    console.log('📊 Dashboard stats calculated for', currentUser?.name, ':', stats);
  }, [currentUser?.name]);

  // ✅ UPDATED: Load MY REQUESTS from backend
  const loadMyRequests = useCallback(async (tab = 'my-requests') => {
    try {
      setLoading(true);
      setError(null);
      
      console.log(`🔄 Loading ${tab} for: ${currentUser?.email} (Sub-department: ${currentUser?.subdepartment})`);
      
      let result;
      
      if (tab === 'dashboard') {
        // For dashboard, load dashboard data (includes stats and recent requests)
        const dashboardResult = await getDashboardData(currentUser?.email);
        if (dashboardResult.success) {
          // Filter out demo requests
          const userRequests = dashboardResult.data?.recentRequests || [];
          const filteredRequests = userRequests.filter(request => 
            request.requesterEmail === currentUser?.email
          );
          
          setRequests(filteredRequests);
          setDashboardStats(dashboardResult.data?.stats || {
            pending: 0,
            inReview: 0,
            completed: 0,
            rejected: 0,
            total: 0
          });
        } else {
          throw new Error(dashboardResult.error);
        }
      } else {
        // For other tabs, use the my-queue endpoint with specific tab
        result = await getMyQueue(
  currentUser?._id,
          currentUser?.role,
          currentUser?.subdepartment,
          tab,
          true,
          currentUser?.email
        );
        
        if (result.success) {
          // Filter out demo requests and only show current user's requests
          const allRequests = result.data || [];
          const userRequests = allRequests.filter(request => 
            request.requesterEmail === currentUser?.email
          );
          
          setRequests(userRequests);
          
          // Calculate stats from the loaded requests
          calculateDashboardStats(userRequests);
          
          console.log(`✅ Loaded ${userRequests.length} requests for ${currentUser?.name}`);
        } else {
          throw new Error(result.error);
        }
      }
    } catch (error) {
      console.error('❌ Error loading requests:', error);
      setError(error.message || 'Failed to load requests');
      showTempNotification('Failed to load requests', 'error');
    } finally {
      setLoading(false);
    }
  }, [currentUser, showTempNotification, calculateDashboardStats]);

  // ✅ UPDATED: Load ALL requests for requester
  const loadAllRequests = useCallback(async () => {
    try {
      console.log(`📋 Loading ALL requests for: ${currentUser?.email}`);
      
      const result = await getMyRequests(currentUser?.email);
      
      if (result.success) {
        // Filter out demo requests and only show current user's requests
        const allRequests = result.data || [];
        const userRequests = allRequests.filter(request => 
          request.requesterEmail === currentUser?.email
        );
        
        setRequests(userRequests);
        
        if (result.stats) {
          setDashboardStats(result.stats);
        } else {
          calculateDashboardStats(userRequests);
        }
        
        console.log(`✅ Loaded ${userRequests.length} total requests for ${currentUser?.name}`);
      } else {
        throw new Error(result.error);
      }
    } catch (error) {
      console.error('Error loading all requests:', error);
      setError(error.message || 'Failed to load requests');
    }
  }, [currentUser, calculateDashboardStats]);

  // ✅ IMPROVED: Handle Customer Complaint submission with better error handling
const handleSubmitComplaint = async (e) => {
  e.preventDefault();
  
  if (!customerComplaint.trim()) {
    setComplaintError('Please enter your complaint details');
    return;
  }
  
  setComplaintLoading(true);
  setComplaintError('');
  setComplaintSuccess('');
  
  try {
    // Validate user data
    if (!currentUser?.email) {
      throw new Error('User not authenticated. Please log in again.');
    }
    
    console.log('📤 Submitting complaint with data:', {
      description: customerComplaint.substring(0, 50) + '...',
      priority: complaintPriority,
      userEmail: currentUser.email,
      userSubdepartment: currentUser.subdepartment
    });
    
    // Use the correct URL (BACKEND_URL already includes /api)
    const submitUrl = `${BACKEND_URL}/complaints/submit`;
    console.log('🔗 Sending request to:', submitUrl);
    
    const requestBody = {
      description: customerComplaint.trim(),
      priority: complaintPriority,
      user: {
        email: currentUser.email,
        name: currentUser.name,
        employeeId: currentUser.employeeId,
        department: currentUser.department,
        subdepartment: currentUser.subdepartment,
        phone: complaintPhone || currentUser.phone || '',
        role: currentUser.role
      }
    };
    
    console.log('📦 Request body:', JSON.stringify(requestBody, null, 2));
    
    const response = await fetch(submitUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(requestBody)
    });
    
    console.log('📡 Response status:', response.status);
    console.log('📡 Response headers:', Object.fromEntries(response.headers.entries()));
    
    const responseText = await response.text();
    console.log('📨 Response text:', responseText);
    
    let result;
    try {
      result = JSON.parse(responseText);
    } catch (parseError) {
      console.error('❌ Failed to parse response as JSON:', responseText);
      throw new Error(`Server returned invalid JSON: ${responseText.substring(0, 100)}...`);
    }
    
    if (!response.ok) {
      console.error('❌ Server error response:', result);
      throw new Error(result.message || `Server error: ${response.status} ${response.statusText}`);
    }
    
    console.log('✅ Complaint submission successful:', result);
    
    if (result.success) {
      const successMessage = ` Submitted successfully! Reference: ${result.referenceNumber || 'N/A'}`;

      setComplaintSuccess(successMessage);
      setCustomerComplaint('');
      setComplaintSubmitted(true);
      
      // Load the updated complaints list
      loadMyComplaints();
      
      // Reset form after 5 seconds
      setTimeout(() => {
        setComplaintSubmitted(false);
      }, 5000);
    } else {
      throw new Error(result.message || 'Failed to submit complaint. Please try again.');
    }
  } catch (error) {
    console.error('❌ Error submitting complaint:', error);
    
    // Provide more specific error messages
    let errorMessage = error.message;
    
    if (error.message.includes('Failed to fetch')) {
      errorMessage = 'Cannot connect to the server. Please make sure the backend server is running on http://localhost:5001';
    } else if (error.message.includes('NetworkError')) {
      errorMessage = 'Network error. Please check your internet connection.';
    } else if (error.message.includes('CORS')) {
      errorMessage = 'Cross-origin request blocked. Please check server CORS settings.';
    }
    
    setComplaintError(`⚠️ ${errorMessage}`);
  } finally {
    setComplaintLoading(false);
  }
};

  // ✅ NEW: Notification icon click handler
  const handleNotificationIconClick = () => {
    setShowNotificationPanel(!showNotificationPanel);
    if (!showNotificationPanel) {
      loadNotifications();
    }
  };

  // ✅ NEW: Notification item click handler
 // ✅ UPDATED: Handle notification click to open the corresponding item
const handleNotificationClick = (notification) => {
  // Mark this notification as read
  markNotificationsAsRead([notification._id]);
  
  console.log('🔔 Notification clicked:', {
    type: notification.type,
    requestId: notification.requestId,
    complaintId: notification.complaintId
  });
  
  // If there's an action link, navigate to it
  if (notification.actionLink) {
    // Navigate to the action link
    window.location.href = notification.actionLink;
  } else if (notification.requestId) {
    // Find and open the corresponding request
    const foundRequest = requests.find(req => req._id === notification.requestId);
    if (foundRequest) {
      console.log('📄 Opening request:', foundRequest._id);
      handleViewRequest(foundRequest);
    } else {
      // Try to load the request first
      console.log('🔍 Request not in cache, loading from API...');
      loadRequestById(notification.requestId);
    }
  } else if (notification.complaintId) {
    // Find and open the corresponding complaint
    const foundComplaint = myComplaints.find(comp => comp._id === notification.complaintId);
    if (foundComplaint) {
      console.log('📋 Opening complaint:', foundComplaint._id);
      handleComplaintClick(foundComplaint);
    } else {
      // Try to load the complaint first
      console.log('🔍 Complaint not in cache, loading from API...');
      loadComplaintDetails(notification.complaintId).then(details => {
        if (details) {
           handleComplaintClick(details); 
        }
      });
    }
  } else {
    // Show notification details in a modal
    alert(`Notification: ${notification.title}\n\n${notification.message}\n\nSent: ${formatDate(notification.createdAt)}`);
  }
};

// ✅ NEW: Load specific request by ID
const loadRequestById = async (requestId) => {
  try {
    console.log(`📄 Loading request: ${requestId}`);
    
    const response = await fetch(`${BACKEND_URL}/requests/${requestId}`);
    const result = await response.json();
    
    if (result.success) {
      console.log('✅ Request loaded:', result.data._id);
      handleViewRequest(result.data);
    } else {
      console.warn('Failed to load request:', result.message);
      alert(`Unable to open request. ${result.message || 'Request not found.'}`);
    }
  } catch (error) {
    console.error('❌ Error loading request:', error);
    alert('Failed to load request. Please try again.');
  }
};

// ✅ NEW: Handle view request (similar to handleViewForm but simpler)
const handleViewRequest = (request) => {
  setSelectedRequest(request);
  setShowRequestDetails(true);
};

  // ✅ UPDATED: Load data based on active tab
  useEffect(() => {
  if (!currentUser?.email || !currentUser?._id) {
    console.log('⏳ Waiting for user data...');
    return;
  }
    console.log(`📊 Loading ${activeTab} for ${currentUser?.email}`);
    
    switch(activeTab) {
      case 'notifications':
        // Setup polling when notifications tab is active
        const interval = setupNotificationPolling();
        return () => clearInterval(interval);
      case 'dashboard':
        loadMyRequests('dashboard');
        // Setup polling for notifications in dashboard too
        const dashboardInterval = setupNotificationPolling();
        return () => clearInterval(dashboardInterval);
      case 'my-requests':
        loadAllRequests();
        break;
      case 'create-request':
        if (dashboardStats.total === 0) {
          loadMyRequests('dashboard');
        }
        break;
      case 'draft':
        loadDrafts();
        break;
      case 'customer-complaint':
        // Load complaints when tab is selected
        loadMyComplaints();
        setComplaintError('');
        setComplaintSuccess('');
        break;
      default:
        if (activeTab === 'pending' || activeTab === 'in-review' || 
          activeTab === 'completed' || activeTab === 'rejected') {
          loadMyRequests(activeTab);
        }
        break;
    }
 }, [
  activeTab,
  currentUser?.email,
  currentUser?._id,          // ✅ ADD THIS – triggers after login
  loadMyRequests,
  loadAllRequests,
  loadDrafts,
  loadNotifications,
  // dashboardStats.total,   // ❌ REMOVE THIS (causes infinite loops)
  loadMyComplaints,
  setupNotificationPolling
]);
  // Filter forms based on category group and search
  const filteredForms = FormManager.filterForms(availableForms, selectedCategoryGroup, searchTerm);

  // Sort forms by favorites
  const sortedForms = FormManager.sortFormsByFavorites(filteredForms, favoriteForms);

  // ✅ UPDATED: Filter and sort requests
  const filteredRequests = requests
    .filter(request => {
      if (!request) return false;
      
      const matchesStatus = requestFilters.status === 'all' || 
                           (request.status === requestFilters.status);
      const matchesPriority = requestFilters.priority === 'all' || 
                             (request.priority === requestFilters.priority);
      
      const matchesCategory = requestFilters.category === 'all' || 
                             (request.formName && request.formName.toLowerCase().includes(requestFilters.category.toLowerCase())) ||
                             (request.formType && request.formType.toLowerCase() === requestFilters.category.toLowerCase());
      
      return matchesStatus && matchesCategory && matchesPriority;
    })
    .filter(request => {
      if (!request) return false;
      
      const searchLower = requestSearchTerm.toLowerCase();
      
      const requestIdStr = request._id ? 
                          (request._id.toString ? request._id.toString().substr(-6) : String(request._id).substr(-6)) : 
                          '';
      
      const formNameStr = request.formName ? 
                         (typeof request.formName === 'string' ? request.formName.toLowerCase() : 
                         request.formName.toString ? request.formName.toString().toLowerCase() : '') : 
                         '';
      
      const requesterNameStr = request.requesterName ? 
                              (typeof request.requesterName === 'string' ? request.requesterName.toLowerCase() : 
                              request.requesterName.toString ? request.requesterName.toString().toLowerCase() : '') : 
                              '';
      
      return requestIdStr.includes(requestSearchTerm) ||
             formNameStr.includes(searchLower) ||
             requesterNameStr.includes(searchLower);
    })
    .sort((a, b) => {
      const order = sortOrder === 'asc' ? 1 : -1;
      
      if (sortBy === 'createdAt') {
        const aDate = new Date(a.createdAt || 0);
        const bDate = new Date(b.createdAt || 0);
        return (aDate - bDate) * order;
      }
      
      if (sortBy === 'priority') {
        const priorityOrder = { urgent: 4, high: 3, medium: 2, low: 1 };
        const aPriority = priorityOrder[a.priority] || 0;
        const bPriority = priorityOrder[b.priority] || 0;
        return (aPriority - bPriority) * order;
      }
      
      const aValue = a[sortBy] || '';
      const bValue = b[sortBy] || '';
      return (aValue < bValue ? -1 : 1) * order;
    });

  // Filter drafts based on search
  const filteredDrafts = drafts.filter(draft => {
    if (!draft) return false;
    
    const searchLower = draftSearchTerm.toLowerCase();
    const formNameStr = draft.formName ? draft.formName.toLowerCase() : '';
    const formTypeStr = draft.formType ? draft.formType.toLowerCase() : '';
    
    return formNameStr.includes(searchLower) || formTypeStr.includes(searchLower);
  });

  // Handle form selection - Dynamic Forms Interface
  const handleFormSelect = () => {
    document.body.classList.add('form-full-page-mode');
    
    setSelectedComponent({
      component: DynamicForms,
      config: {
        user: currentUser,
        onBack: handleBackFromCustomComponent,
        backendUrl: BACKEND_URL
      },
      user: currentUser
    });
  };

  // Handle category group selection
  const handleCategoryGroupSelect = (categoryGroupId) => {
    if (categoryGroupId === 'general') {
      handleFormSelect();
    } else {
      setSelectedCategoryGroup(categoryGroupId);
    }
  };

  // Handle individual form selection
  const handleIndividualFormSelect = (formConfig) => {
    FormManager.handleFormSelect(
      formConfig, 
      setSelectedComponent, 
      currentUser, 
      handleBackFromCustomComponent, 
      BACKEND_URL, 
      showTempNotification
    );
  };

  // Handle request click to show details
 const handleRequestClick = (request) => {
  setSelectedRequest(request);
  setShowRequestDetails(true);   // ✅ use the existing modal
};

  // Handle draft click
  const handleDraftClick = (draft) => {
    setShowDraftModal(true);
  };

  // ✅ NEW: Handle complaint click to view details
  // ✅ REPLACE the existing handleComplaintClick function with this:

// ✅ UPDATED: Handle complaint click with feedback check
const handleComplaintClick = async (complaint) => {
  console.log('📋 Viewing complaint:', complaint.referenceNumber);
  
  // Check if there's new feedback
  const details = await loadComplaintDetails(complaint._id);
  
  if (!details) {
    showTempNotification('Failed to load complaint details', 'error');
    return;
  }
  
  // Check for unread feedback (comments from non-requesters)
  const staffComments = details.comments?.filter(comment => 
    comment.userRole !== 'requester' && !comment.isInternal
  ) || [];
  
  const hasNewFeedback = staffComments.length > 0;
  
  setSelectedComplaint(complaint);
  setComplaintDetails(details);
  setNewReply(''); // Clear any existing reply
  
  if (hasNewFeedback) {
    // Check if user has seen this feedback before
    const seenFeedbackKey = `seen_feedback_${complaint._id}`;
    const lastSeenCount = localStorage.getItem(seenFeedbackKey) || 0;
    const currentCount = staffComments.length;
    
    if (currentCount > lastSeenCount) {
      // New feedback since last view
      showTempNotification(`📢 New feedback from ${complaint.assignedToSubdepartment} staff!`, 'info');
    }
    
    // Update last seen count
    localStorage.setItem(seenFeedbackKey, currentCount);
  }
  
  // Show the details modal
  setShowComplaintDetails(true);
};
  // FIXED: Continue editing a draft
  const continueDraft = (draft) => {
    document.body.classList.add('form-full-page-mode');
    
    const formMapping = {
      'form-1': 'DOC_CREATION',
      'form-2': 'DOC_APPROVAL',
      'form-3': 'ADVANCED_SERVICE_REQUEST',
      'form-4': 'TRAINING_SCHEDULE',
      'form-5': 'FILE_DELIVERY_FORM',
      'form-6': 'INCOMING_RECORDS',
      'form-7': 'ACCESS_AUTHORIZATION',
      'form-8': 'FILE_CLOSING',
      'form-9': 'RISK_ASSESSMENT',
      'form-10': 'OUTGOING_REGISTRATION',
      'form-11': 'DISCIPLINARY_CHARGE',
      'form-12': 'MASTER_LIST_DOC',
      'form-14': 'SERVICE_REQUEST',
      'form-15': 'CORRECTIVE_ACTION',
      'form-16': 'ANNUAL_AUDIT_PROGRAM',
      'form-17': 'INTERNAL_QUALITY_AUDIT',
      'form-18': 'INTERNAL_AUDIT_REPORT',
      'form-19': 'NON_CONFORMANCE_REPORT',
      'form-20': 'ROOT_CAUSE_ANALYSIS',
      'form-21': 'NC_CLEARANCE',
      'form-22': 'DISCIPLINE_WITNESS',
      'form-23': 'COMPLAINT_LOG',
      'form-24': 'COMPLAINT_APP',
      'form-25': 'COMPLAINT_RESOLUTION',
      'form-26': 'MEETING_ATTENDANCE',
      'form-27': 'DOC_DISTRIBUTION',
      'form-28': 'FILE_CODING',
      'form-29': 'DOC_RELEASE',
      'form-30': 'RECORD_DISPOSAL'
    };
    
    const correctFormId = formMapping[draft.formId] || draft.formId;
    
    const DynamicFormsWithDraft = ({ user, onBack, draftData }) => {
      return (
        <DynamicForms 
          user={user} 
          onBack={onBack}
          initialFormData={draftData.formData}
          initialFormId={correctFormId}
          initialPriority={draftData.formData.priority || 'medium'}
        />
      );
    };
    
    setSelectedComponent({
      component: DynamicFormsWithDraft,
      config: {
        user: currentUser,
        onBack: handleBackFromCustomComponent,
        draftData: draft
      },
      user: currentUser
    });
  };

  // NEW: Delete a draft
  const deleteDraft = (draftId) => {
    if (window.confirm('Are you sure you want to delete this draft?')) {
      const updatedDrafts = drafts.filter(draft => draft.id !== draftId);
      saveDrafts(updatedDrafts);
      showTempNotification('Draft deleted', 'info');
      
      if (showDraftModal) {
        setShowDraftModal(false);
      }
    }
  };

  // ✅ UPDATED: Handle edit request - redirect to original form for editing
  const handleEditRequest = (request) => {
    document.body.classList.add('form-full-page-mode');
    
    const requestId = request._id;
    const requestStatus = request.status || 'pending';
    const formId = request.formId;
    const formData = request.formData || {};
    
    console.log('📝 Editing request:', {
      requestId,
      formId,
      status: requestStatus,
      formName: request.formName
    });
    
    // Create a wrapper component that uses DynamicForms
    const DynamicFormsForEdit = ({ user, onBack, initialData }) => {
      // Handle form submission from DynamicForms
      const handleFormSubmit = async (formData, priority, formName) => {
        try {
          showTempNotification('Updating and resubmitting request...', 'info');
          console.log('📤 Updating request:', {
            requestId,
            formName,
            priority,
            formDataKeys: Object.keys(formData || {})
          });
          
          // Update the existing request with new data
          const updateUrl = `${BACKEND_URL}/requests/${requestId}/update`;
          console.log('🔗 Update URL:', updateUrl);
          
          const response = await fetch(updateUrl, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              formData: formData,
              formName: formName,
              priority: priority,
              updatedBy: {
  id: String(currentUser._id),
                name: currentUser.name,
                email: currentUser.email, // CRITICAL: Must include email
                role: currentUser.role,
                department: currentUser.department,
                subdepartment: currentUser.subdepartment
              },
              action: 'resubmit',
              status: 'pending', // Reset to pending when resubmitted
              currentSubdepartment: request.requesterSubdepartment, // Start from requester's subdepartment
              formId: formId, // Ensure formId is preserved
              requesterName: currentUser.name,
              requesterEmail: currentUser.email,
              requesterSubdepartment: currentUser.subdepartment,
              requesterDepartment: currentUser.department
            })
          });
          
          console.log('📡 Update response status:', response.status);
          
          if (!response.ok) {
            const errorText = await response.text();
            console.error('❌ Update failed with status:', response.status);
            console.error('❌ Error response:', errorText);
            throw new Error(`HTTP ${response.status}: ${errorText}`);
          }
          
          const result = await response.json();
          console.log('📦 Update response:', result);
          
          if (result.success) {
            showTempNotification('Request updated and resubmitted successfully', 'success');
            console.log('✅ Request updated successfully:', result.data);
            
            // Close the form and go back
            if (onBack) onBack();
            
            // Refresh the requests list
            if (activeTab === 'dashboard') {
              loadMyRequests('dashboard');
            } else if (activeTab === 'my-requests') {
              loadAllRequests();
            } else {
              loadMyRequests(activeTab);
            }
          } else {
            console.error('❌ Update failed:', result.message || result.error);
            throw new Error(result.message || result.error || 'Failed to update request');
          }
        } catch (error) {
          console.error('❌ Update failed:', error);
          
          // Show detailed error
          let errorMessage = error.message || 'Failed to update request';
          
          // Try to get more specific error details
          if (error.message.includes('HTTP')) {
            errorMessage = `Server error: ${error.message}`;
          } else if (error.message.includes('NetworkError')) {
            errorMessage = 'Network error: Cannot connect to server. Make sure backend is running on http://localhost:5001';
          }
          
          throw new Error(errorMessage);
        }
      };
      
      return (
        <DynamicForms 
          user={user} 
          onBack={onBack}
          onFormSubmit={handleFormSubmit}
          initialFormId={formId}
          initialFormData={initialData}
          initialPriority={request.priority || 'medium'}
          isEditing={true}
          requestId={requestId}
          originalRequest={request}
        />
      );
    };
    
    // Set the component with initial form data
    setSelectedComponent({
      component: DynamicFormsForEdit,
      config: {
        user: currentUser,
        onBack: handleBackFromCustomComponent,
        initialData: formData
      },
      user: currentUser
    });
  };

  // ✅ UPDATED: Handle view form - keep as read-only
  const handleViewForm = (request) => {
    document.body.classList.add('form-full-page-mode');
    
    const requestId = request._id;
    const requestStatus = request.status || 'pending';
    
    // Determine which action buttons to show based on status
    const showEditButton = requestStatus === 'pending' || 
                          requestStatus === 'returned' || 
                          (requestStatus && requestStatus.includes('under-'));
    
    const showCancelButton = requestStatus === 'pending';
    
    // Create a custom FormViewer wrapper for read-only view
    const FormViewerWithActions = ({ formId, formData, user, readOnly, onBack }) => {
      
      // Handle edit click - only for applicable statuses
      const handleEditClick = () => {
        document.body.classList.remove('form-full-page-mode');
        setSelectedComponent(null);
        // Navigate to edit mode using the original form
        setTimeout(() => {
          handleEditRequest(request);
        }, 100);
      };
      
      // Handle cancel request - only for pending status
      const handleCancel = () => {
        if (window.confirm('Are you sure you want to cancel this request?')) {
          handleCancelRequest(requestId).then(() => {
            document.body.classList.remove('form-full-page-mode');
            setSelectedComponent(null);
          });
        }
      };
      
      return (
        <FormViewer 
          formId={formId}
          formData={formData}
          user={user}
          readOnly={true} // Always read-only in view mode
          onBack={onBack}
          onEdit={showEditButton ? handleEditClick : undefined} // Only pass onEdit if allowed
          onCancel={showCancelButton ? handleCancel : undefined} // Only pass onCancel if allowed
          requestStatus={requestStatus}
          requestId={requestId}
        />
      );
    };
    
    setSelectedComponent({
      component: FormViewerWithActions,
      config: {
        formId: request.formId,
        formData: request.formData,
        user: currentUser,
        readOnly: true,
        onBack: handleBackFromCustomComponent
      },
      user: currentUser
    });
  };

  // ✅ Handle cancel request
  const handleCancelRequest = async (requestId) => {
    try {
      const response = await fetch(`${BACKEND_URL}/requests/${requestId}/decide`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'cancel',
          comment: 'Cancelled by requester',
          decidedBy: {
  id: String(currentUser._id),
            name: currentUser.name,
            role: currentUser.role,
            department: currentUser.department,
            subdepartment: currentUser.subdepartment
          }
        })
      });
      
      const result = await response.json();
      
      if (result.success) {
        showTempNotification('Request cancelled successfully', 'info');
        
        // Update local state immediately for better UX
        setRequests(prev => prev.filter(request => request._id !== requestId));
        
        // Update dashboard stats
        setDashboardStats(prev => ({
          ...prev,
          cancelled: prev.cancelled + 1,
          pending: prev.pending > 0 ? prev.pending - 1 : 0,
          total: prev.total
        }));
        
        // Refresh data based on current tab
        if (activeTab === 'dashboard') {
          loadMyRequests('dashboard');
        } else if (activeTab === 'my-requests') {
          loadAllRequests();
        } else {
          loadMyRequests(activeTab);
        }
        
 
        
      } else {
        showTempNotification(result.message || 'Failed to cancel request', 'error');
      }
    } catch (error) {
      console.error('Cancel failed:', error);
      showTempNotification('Failed to cancel request', 'error');
    }
  };

  // Handle filter change
  const handleFilterChange = (filterType, value) => {
    setRequestFilters(prev => ({
      ...prev,
      [filterType]: value
    }));
  };

  // Handle sort change
  const handleSortChange = (field) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('desc');
    }
  };

  // ✅ Status badge for complaints
  const getComplaintStatusBadge = (status) => {
    const statusConfig = {
      'pending': { 
        class: 'status-pending', 
        label: 'Pending', 
        emoji: '⏳' 
      },
      'in-progress': { 
        class: 'status-in-review', 
        label: 'In Progress', 
        emoji: '🔄' 
      },
      'resolved': { 
        class: 'status-completed', 
        label: 'Resolved', 
        emoji: '✅' 
      },
      'closed': { 
        class: 'status-completed', 
        label: 'Closed', 
        emoji: '🔒' 
      },
      'reopened': { 
        class: 'status-in-review', 
        label: 'Reopened', 
        emoji: '🔁' 
      }
    };

    const config = statusConfig[status] || { 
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

  // ✅ Status badge for requests
  const getStatusBadge = (status) => {
    const statusConfig = {
      'pending': { 
        class: 'status-pending', 
        label: 'Pending', 
        emoji: '⏳' 
      },
      'under-review': { 
        class: 'status-in-review', 
        label: 'Under Review', 
        emoji: '🔍' 
      },
      'processing': { 
        class: 'status-processing', 
        label: 'Processing', 
        emoji: '⚙️' 
      },
      'completed': { 
        class: 'status-completed', 
        label: 'Completed', 
        emoji: '✅' 
      },
      'rejected': { 
        class: 'status-rejected', 
        label: 'Rejected', 
        emoji: '❌' 
      },
      'cancelled': { 
        class: 'status-cancelled', 
        label: 'Cancelled', 
        emoji: '🚫' 
      },
      'returned': {
        class: 'status-returned',
        label: 'Returned',
        emoji: '↩️'
      }
    };

    const config = statusConfig[status] || { 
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

  // ✅ NEW: Notification priority badge
  const getNotificationPriorityBadge = (priority) => {
    const priorityConfig = {
      high: { class: 'notification-priority-high', label: 'High', emoji: '🔴' },
      medium: { class: 'notification-priority-medium', label: 'Medium', emoji: '🟡' },
      low: { class: 'notification-priority-low', label: 'Low', emoji: '🟢' }
    };

    const config = priorityConfig[priority] || { class: 'notification-priority-medium', label: 'Medium', emoji: '🟡' };
    
    return (
      <span className={`notification-priority-badge ${config.class}`}>
        {config.emoji} {config.label}
      </span>
    );
  };

  const getPriorityBadge = (priority) => {
    const priorityConfig = {
      urgent: { class: 'priority-urgent', label: 'Urgent', emoji: '🔴' },
      high: { class: 'priority-high', label: 'High', emoji: '🟠' },
      medium: { class: 'priority-medium', label: 'Medium', emoji: '🟡' },
      low: { class: 'priority-low', label: 'Low', emoji: '🟢' }
    };

    const config = priorityConfig[priority?.toLowerCase()] || { class: 'priority-medium', label: 'Medium', emoji: '🟡' };
    
    return (
      <span className={`priority-badge ${config.class}`}>
        {config.emoji} {config.label}
      </span>
    );
  };

  const formatDate = (date) => {
    if (!date) return 'N/A';
    try {
      return new Date(date).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (e) {
      return 'Invalid Date';
    }
  };

  const formatDateShort = (date) => {
    if (!date) return 'N/A';
    try {
      return new Date(date).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (e) {
      return 'N/A';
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

  // ✅ FIXED: Safe renderFieldValue function
  const renderFieldValue = (value) => {
    if (value === null || value === undefined) {
      return 'N/A';
    }
    
    if (typeof value === 'object') {
      if (value.value !== undefined && value.label !== undefined) {
        return value.label;
      }
      if (Array.isArray(value)) {
        return value.map(item => renderFieldValue(item)).join(', ');
      }
      if (Object.keys(value).length > 5) {
        return '[Complex Data]';
      }
      return JSON.stringify(value);
    }
    
    if (typeof value === 'boolean') {
      return value ? 'Yes' : 'No';
    }
    
    try {
      return value.toString();
    } catch (e) {
      return 'Invalid value';
    }
  };

  // Toggle favorite form using FormManager
  const toggleFavorite = (formId, e) => {
    FormManager.toggleFavorite(formId, favoriteForms, setFavoriteForms, showTempNotification, e);
  };

  // ✅ NEW: Filter function for recent requests
  const filterRecentRequests = useCallback((requestsList) => {
    return requestsList.filter(request => 
      request.status === 'pending' || 
      request.status === 'under-review' ||
      (request.status && request.status.includes('under-'))
    );
  }, []);

  // ✅ NEW: Notification Panel Component
  const renderNotificationPanel = () => {
    if (!showNotificationPanel) return null;

    return (
      <div className="rnotification-panel-overlay" onClick={() => setShowNotificationPanel(false)}>
        <div className="rnotification-panel" onClick={(e) => e.stopPropagation()}>
          <div className="rnotification-panel-header">
            <h3>
              🔔 Notifications 
              {unreadCount > 0 && (
                <span className="unread-badge">{unreadCount}</span>
              )}
            </h3>
            <div className="rnotification-panel-actions">
              <button 
                className="btn-icon"
                onClick={clearAllNotifications}
                disabled={notifications.length === 0 || notificationMarkingRead}
                title="Clear all notifications"
              >
                🗑️ Clear All
              </button>
              <button 
                className="btn-icon"
                onClick={() => markNotificationsAsRead()}
                disabled={unreadCount === 0 || notificationMarkingRead}
                title="Mark all as read"
              >
                📝 Mark All Read
              </button>
              <button 
                className="btn-icon close-btn"
                onClick={() => setShowNotificationPanel(false)}
                title="Close panel"
              >
                ✕
              </button>
            </div>
          </div>
          
          {notificationError && (
            <div className="rnotification-error">
              ⚠️ {notificationError}
            </div>
          )}
          
          <div className="rnotification-list">
            {notificationsLoading ? (
              <div className="notifications-loading">
                <div className="rloading-spinner"></div>
                <p>Loading notifications...</p>
              </div>
            ) : notifications.length === 0 ? (
              <div className="rno-notifications">
                <div className="rempty-icon">📭</div>
                <h4>No notifications</h4>
                <p>You're all caught up!</p>
              </div>
            ) : (
              notifications.map(notification => (
                <div 
                  key={notification._id}
                  className={`rnotification-item ${notification.status === 'unread' ? 'unread' : 'read'}`}
                  onClick={() => handleNotificationClick(notification)}
                >
                  <div className="rnotification-icon">
                    {notification.type === 'request_submitted' && '📨'}
                    {notification.type === 'request_approved' && '✅'}
                    {notification.type === 'request_rejected' && '❌'}
                    {notification.type === 'request_returned' && '↩️'}
                    {notification.type === 'request_completed' && '🎉'}
                    {notification.type === 'request_forwarded' && '📤'}
                    {notification.type === 'complaint_submitted' && '📋'}
                    {notification.type === 'complaint_resolved' && '✅'}
                    {notification.type === 'system_alert' && '⚠️'}
                    {!['request_submitted', 'request_approved', 'request_rejected', 'request_returned', 'request_completed', 'request_forwarded', 'complaint_submitted', 'complaint_resolved', 'system_alert'].includes(notification.type) && '🔔'}
                  </div>
                  
                  <div className="rnotification-content">
                    <div className="rnotification-header">
                      <h4 className="rnotification-title">{notification.title}</h4>
                      {getNotificationPriorityBadge(notification.priority)}
                      <span className="rnotification-time">
                        {formatNotificationTime(notification.createdAt)}
                      </span>
                    </div>
                    
                    <p className="rrnotification-message">{notification.message}</p>
                    
                    {notification.requestName && (
                      <div className="rnotification-context">
                        <span className="rcontext-label">Request:</span>
                        <span className="context-value">{notification.requestName}</span>
                      </div>
                    )}
                    
                    {notification.approverSubdepartment && (
                      <div className="rnotification-context">
                        <span className="rcontext-label">From:</span>
                        <span className="rcontext-value">{notification.approverSubdepartment}</span>
                      </div>
                    )}
                    
                    {notification.actionLink && (
                      <div className="rnotification-actions">
                        <span className="raction-link-hint">Click to view details →</span>
                      </div>
                    )}
                  </div>
                  
                  {notification.status === 'unread' && (
                    <div className="rnotification-unread-indicator"></div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  };

  // If a custom component is selected, render it as FULL PAGE
  if (selectedComponent) {
    document.body.classList.add('form-full-page-mode');
    
    const CustomComponent = selectedComponent.component;
    return (
      <div className="rform-full-page-container">
        <CustomComponent 
          {...selectedComponent.config}
          user={selectedComponent.user}
          onBack={() => {
            document.body.classList.remove('form-full-page-mode');
            handleBackFromCustomComponent();
          }}
        />
      </div>
    );
  }

  // ✅ Status filter options
  const getStatusFilterOptions = () => {
    return [
      { value: 'all', label: 'All Statuses' },
      { value: 'pending', label: 'Pending' },
      { value: 'under-review', label: 'Under Review' },
      { value: 'completed', label: 'Completed' },
      { value: 'rejected', label: 'Rejected' },
      { value: 'cancelled', label: 'Cancelled' },
      { value: 'returned', label: 'Returned' }
    ];
  };

  // ✅ NEW: Notification Icon Component (to be used in your sidebar)
  const NotificationIcon = () => (
    <div className="rnotification-icon-wrapper" onClick={handleNotificationIconClick}>
      <div className="rnotification-icon-bell">
        🔔
        {unreadCount > 0 && (
          <span className="rnotification-badge">{unreadCount}</span>
        )}
      </div>
    </div>
  );

const renderCustomerComplaint = () => (
  <div className="rdashboard-content">
    <div className="rcustomer-complaint-header">
      <h2>📋 Customer Complaint System</h2>
    </div>

    <div className="rcomplaint-section-grid">
      {/* Submit Complaint Form */}
      <div className="rinsa-card customer-complaint-card">
        <h3>📝 Submit New Complaint</h3>
        {complaintSubmitted ? (
          <div className="rcomplaint-success-message">
            <div className="rsuccess-icon">✅</div>
            <h3>Complaint Submitted Successfully!</h3>
            <p>{complaintSuccess}</p>
            <button
              className="rinsa-btn primary"
              onClick={() => {
                setComplaintSubmitted(false);
                setCustomerComplaint('');
                loadMyComplaints();
              }}
            >
              Submit Another Complaint
            </button>
          </div>
        ) : (
          <form className="rcustomer-complaint-form" onSubmit={handleSubmitComplaint}>
            {complaintError && <div className="error-message">⚠️ {complaintError}</div>}
            <div className="rcomplaint-form-section">
              <div className="rform-group">
                <label htmlFor="rcustomerComplaint">
                  <span className="rlabel-icon">✍️</span> Complaint Details *
                </label>
                <textarea
                  id="customerComplaint"
                  value={customerComplaint}
                  onChange={(e) => setCustomerComplaint(e.target.value)}
                  placeholder="Describe your complaint in detail..."
                  rows={8}
                  required
                  className="rinsa-textarea"
                  disabled={complaintLoading}
                />
              </div>
            </div>
            <div className="rcomplaint-form-actions">
              <button
                type="submit"
                className="rinsa-btn primary submit-complaint-btn"
                disabled={complaintLoading || !customerComplaint.trim()}
              >
                {complaintLoading ? (
                  <>
                    <span className="rspinner"></span> Submitting...
                  </>
                ) : (
                  <>
                    <span className="rsubmit-icon">📨</span>
                    Submit Complaint to {currentUser?.subdepartment}
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>

      <br />

      {/* My Complaints List – Expanded Inline */}
      <div className="rinsa-card my-complaints-card">
        <div className="rcard-header">
          <h3>📋 My Complaints ({myComplaints.length})</h3>
          <div className="rcard-header-actions">
            {myComplaints.length > 5 && (
              <button
                onClick={() => setShowAllComplaints(!showAllComplaints)}
                className="rview-all-btn"
                title={showAllComplaints ? 'Show less' : 'View all complaints'}
              >
                {showAllComplaints ? 'Show Less' : `View All (${myComplaints.length})`}
              </button>
            )}
            <button
              onClick={loadMyComplaints}
              className="rrefresh-small-btn"
              disabled={complaintsLoading}
            >
              {complaintsLoading ? '🔄' : '↻'}
            </button>
          </div>
        </div>

        {complaintsLoading ? (
          <div className="rloading-state">
            <div className="rloading-spinner"></div>
            <p>Loading your complaints...</p>
          </div>
        ) : myComplaints.length === 0 ? (
          <div className="rempty-state">
            <div className="rempty-icon">📭</div>
            <h4>No complaints submitted yet</h4>
            <p>Your submitted complaints will appear here</p>
          </div>
        ) : (
          <>
            {/* All complaints – shown either fully or partially */}
            <div className="rcomplaints-list">
              {(showAllComplaints ? myComplaints : myComplaints.slice(0, 5)).map(complaint => {
                const feedbackCount = complaint.comments?.filter(
                  comment => comment.userRole !== 'requester' && !comment.isInternal
                ).length || 0;

                const hasUnreadFeedback = () => {
                  if (!complaint.comments?.length) return false;
                  const seenKey = `seen_feedback_${complaint._id}`;
                  const lastSeen = parseInt(localStorage.getItem(seenKey) || 0);
                  return feedbackCount > lastSeen;
                };

                return (
                  <div
                    key={complaint._id}
                    className={`rcomplaint-item ${hasUnreadFeedback() ? 'has-unread-feedback' : ''}`}
                    onClick={() => handleComplaintClick(complaint)}
                  >
                    <div className="rcomplaint-header">
                      <div className="rcomplaint-ref">
                        <strong>{complaint.referenceNumber}</strong>
                        {feedbackCount > 0 && (
                          <span
                            className={`rfeedback-indicator-small ${hasUnreadFeedback() ? 'unread' : 'read'}`}
                            title={`${feedbackCount} staff feedback(s)`}
                          >
                            💬 {feedbackCount}
                            {hasUnreadFeedback() && <span className="unread-dot"></span>}
                          </span>
                        )}
                      </div>
                      {getComplaintStatusBadge(complaint.status)}
                    </div>

                    <div className="rcomplaint-body">
                      <div className="rcomplaint-meta">
                        <div className="rmeta-item">
                          <span className="rmeta-label">Submitted:</span>
                          <span className="rmeta-value">{formatDateShort(complaint.createdAt)}</span>
                        </div>
                        <div className="rmeta-item">
                          <span className="rmeta-label">Assigned to:</span>
                          <span className="rsubdepartment-badge">{complaint.assignedToSubdepartment}</span>
                        </div>
                      </div>
                    </div>

                    <div className="rcomplaint-footer">
                      <span className="rview-details-link">
                        {hasUnreadFeedback()
                          ? '📢 New feedback! Click to view →'
                          : 'Click to view details →'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* If not showing all and there are more than 5, show a second "View All" button */}
            {!showAllComplaints && myComplaints.length > 5 && (
              <div className="rshow-all-complaints">
                <button
                  className="rinsa-btn secondary"
                  onClick={() => setShowAllComplaints(true)}
                >
                  View All {myComplaints.length} Complaints
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  </div>
);
    

  // ✅ NEW: Render Notifications Tab
  const renderNotificationsTab = () => (
    <div className="rdashboard-content">
      <div className="rnotifications-header">
        <h2>🔔 Notifications</h2>
        
      </div>

      <div className="rinsa-card">
        <div className="rnotification-controls">
          <button 
            onClick={loadNotifications}
            className="rinsa-btn secondary"
            disabled={notificationsLoading}
          >
            {notificationsLoading ? '🔄 Refreshing...' : '↻ Refresh'}
          </button>
          
          {notifications.length > 0 && (
            <div className="rnotification-bulk-actions">
              <button 
                onClick={() => markNotificationsAsRead()}
                className="rinsa-btn secondary"
                disabled={unreadCount === 0 || notificationMarkingRead}
              >
                {notificationMarkingRead ? '📝 Marking...' : '📝 Mark All Read'}
              </button>
              <button 
                onClick={clearAllNotifications}
                className="rinsa-btn danger"
                disabled={notifications.length === 0}
              >
                🗑️ Clear All
              </button>
            </div>
          )}
        </div>

        {notificationError && (
          <div className="rerror-message notification-error-message">
            ⚠️ {notificationError}
            <button onClick={loadNotifications} className="retry-btn">
              Retry
            </button>
          </div>
        )}

        {notificationsLoading ? (
          <div className="rloading-state">
            <div className="rloading-spinner"></div>
            <p>Loading notifications...</p>
          </div>
        ) : notifications.length === 0 ? (
          <div className="rempty-state">
            <div className="rempty-icon">📭</div>
            <h3>No notifications</h3>
            <p>You're all caught up! New notifications will appear here automatically.</p>
          </div>
        ) : (
          <div className="rnotifications-list-detailed">
            {notifications.map(notification => (
              <div 
                key={notification._id}
                className={`rnotification-detailed-item ${notification.status === 'unread' ? 'unread' : 'read'}`}
                onClick={() => handleNotificationClick(notification)}
              >
                <div className="rnotification-detailed-icon">
                  {notification.type === 'request_submitted' && '📨'}
                  {notification.type === 'request_approved' && '✅'}
                  {notification.type === 'request_rejected' && '❌'}
                  {notification.type === 'request_returned' && '↩️'}
                  {notification.type === 'request_completed' && '🎉'}
                  {notification.type === 'request_forwarded' && '📤'}
                  {notification.type === 'complaint_submitted' && '📋'}
                  {notification.type === 'complaint_resolved' && '✅'}
                  {notification.type === 'system_alert' && '⚠️'}
                  {!['request_submitted', 'request_approved', 'request_rejected', 'request_returned', 'request_completed', 'request_forwarded', 'complaint_submitted', 'complaint_resolved', 'system_alert'].includes(notification.type) && '🔔'}
                </div>
                
                <div className="rnotification-detailed-content">
                  <div className="rnotification-detailed-header">
                    <h4>{notification.title}</h4>
                    <div className="rnotification-detailed-meta">
                      {getNotificationPriorityBadge(notification.priority)}
                      <span className="rnotification-detailed-time">
                        {formatDate(notification.createdAt)}
                      </span>
                      {notification.status === 'unread' && (
                        <span className="runread-label">NEW</span>
                      )}
                    </div>
                  </div>
                  
                  <p className="rnotification-detailed-message">{notification.message}</p>
                  
                  <div className="rnotification-detailed-context">
                    {notification.requestName && (
                      <div className="rcontext-item">
                        <span className="rcontext-label">Request:</span>
                        <span className="rcontext-value">{notification.requestName}</span>
                      </div>
                    )}
                    
                    {notification.approverSubdepartment && (
                      <div className="rcontext-item">
                        <span className="rcontext-label">From:</span>
                        <span className="rcontext-value">{notification.approverSubdepartment} sub-department</span>
                      </div>
                    )}
                    
                    {notification.requesterName && (
                      <div className="rcontext-item">
                        <span className="rcontext-label">Requester:</span>
                        <span className="rcontext-value">{notification.requesterName}</span>
                      </div>
                    )}
                  </div>
                  
              
{notification.actionLink ? (
  <div className="rnotification-detailed-actions">
    <span 
      className="raction-link" 
      onClick={(e) => {
        e.stopPropagation();
        
        // Handle different types of notifications
        if (notification.type.includes('complaint') || notification.complaintId) {
          console.log('Redirecting to customer complaint tab...');
          
          // You need to pass a setActiveTab function as a prop
          // If using parent component control:
          if (window.setActiveTab) {
            window.setActiveTab('customer-complaint');
          } else if (window.parent?.setActiveTab) {
            window.parent.setActiveTab('customer-complaint');
          } else {
            // Fallback: show the complaint details directly
            if (notification.complaintId) {
              loadComplaintDetails(notification.complaintId).then(details => {
                if (details) {
                  setComplaintDetails(details);
                  setShowComplaintDetails(true);
                }
              });
            }
          }
        } else if (notification.type.includes('request') || notification.requestId) {
          // Handle request notifications
          if (notification.requestId) {
            loadRequestById(notification.requestId);
          }
        } else {
          // Default: use the action link
          window.location.href = notification.actionLink;
        }
      }}
    >
      Click to view details →
    </span>
  </div>
) : (
  // If no action link, check if we have IDs
  (notification.requestId || notification.complaintId) && (
    <div className="rnotification-detailed-actions">
      <span 
        className="raction-link"
        onClick={(e) => {
          e.stopPropagation();
          handleNotificationClick(notification);
        }}
      >
        Click to open item →
      </span>
    </div>
  )
)}
                </div>
                
                <div className="rnotification-detailed-actions-side">
                  {notification.status === 'unread' && (
                    <button 
                      className="rbtn-icon mark-read-btn"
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
          <div className="rnotification-stats">
            <p className="stats-text">
              Showing {notifications.length} notifications ({unreadCount} unread)
            </p>
            <p className="rstats-note">
              Notifications automatically refresh every 30 seconds
            </p>
          </div>
        )}
      </div>
    </div>
  );

  // ✅ UPDATED: Render content based on active tab
  const renderContent = () => {
    switch(activeTab) {
      case 'notifications':
        return renderNotificationsTab();
      case 'dashboard':
        return (
          <div className="rdashboard-content">
            <h2>📊 Welcome, {currentUser?.name || 'User'}!</h2>
            <p className="ruser-role-info">
              <strong>Sub-department:</strong> {currentUser?.subdepartment || currentUser?.department} |
              <strong> Role:</strong> {currentUser?.role}
            </p>
            
            <div className="rstats-grid">
              <div className="rinsa-card stat-card">
                <h3>Total Requests</h3>
                <p className="rstat-number">{dashboardStats.total || 0}</p>
              </div>
              <div className="rinsa-card stat-card status-pending">
                <h3>Pending</h3>
                <p className="rstat-number">{dashboardStats.pending || 0}</p>
              </div>
              <div className="rinsa-card stat-card status-in-review">
                <h3>In Review</h3>
                <p className="rstat-number">{dashboardStats.inReview || 0}</p>
              </div>
              <div className="rinsa-card stat-card status-completed">
                <h3>Completed</h3>
                <p className="rstat-number">{dashboardStats.completed || 0}</p>
              </div>
              <div className="rinsa-card stat-card status-rejected">
                <h3>Rejected</h3>
                <p className="rstat-number">{dashboardStats.rejected || 0}</p>
              </div>
            </div>
            
            {/* Recent Activity */}
            <div className="rinsa-card">
              <div className="rcard-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0 }}>📋 Recent Requests </h3>
                <button 
                  onClick={() => loadMyRequests('dashboard')}
                  className="rrefresh-small-btn"
                  disabled={loading}
                  style={{ marginLeft: 'auto' }}
                >
                  {loading ? '🔄' : '↻'}
                </button>
              </div>
              
              {loading ? (
                <div className="rrecent-requests-loading">
                  <div className="rloading-spinner"></div>
                  <p>Loading active requests...</p>
                </div>
              ) : filterRecentRequests(requests).length > 0 ? (
                <div className="rrecent-requests">
                  {filterRecentRequests(requests).slice(0, 5).map(request => (
                    <div 
                      key={request._id || Math.random()}
                      className="rrequest-item"
                      onClick={() => handleRequestClick(request)}
                    >
                      <div className="rstatus-indicator"></div>
                      <div className="rrequest-info">
                        <div className="rrequest-title">{renderFieldValue(request.formName)}</div>
                        <div className="rrequest-meta">
                          <span className="rrequest-id">#{request._id?.substr(-6)}</span>
                          <span className="request-subdepartment">{request.requesterSubdepartment}</span>
                          {getPriorityBadge(request.priority)}
                          {getStatusBadge(request.status)}
                        </div>
                      </div>
                      <div className="rrequest-date">
                        {formatDate(request.createdAt)}
                      </div>
                    </div>
                  ))}
                  {filterRecentRequests(requests).length > 5 && (
                    <div className="rshow-more-link">
                      <span>... and {filterRecentRequests(requests).length - 5} more active requests</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rrecent-requests-empty">
                  <div className="rempty-icon">🎉</div>
                  <h4>No active requests</h4>
                  <p>All your requests are completed or you haven't submitted any yet.</p>
                </div>
              )}
            </div>
          </div>
        );
      
      case 'create-request':
        return (
          <div className="rdashboard-content">
            <div className="rcategory-groups-header">
              <h2>Select Form Category</h2>
            </div>
            
            <div className="rinsa-card">

              {selectedCategoryGroup === null ? (
                <div className="rcategory-groups-container">
                  <div className="rcategory-groups-grid">
                    {categoryGroups.map((group) => (
                      <div 
                        key={group.id}
                        className="rcategory-group-card"
                        onClick={() => handleCategoryGroupSelect(group.id)}
                      >
                        <div className="rcategory-group-icon">{group.icon}</div>
                        <div className="rcategory-group-content">
                          <h4>{group.name}</h4>
                          <p className="category-group-description">{group.description}</p>
                        </div>
                        <div className="rcategory-group-arrow">→</div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="rcategory-forms-container">
                  <div className="rcategory-header">
                    <button 
                      className="rback-to-categories-btn"
                      onClick={() => setSelectedCategoryGroup(null)}
                    >
                      ← 
                    </button>
                    <h3>{categoryGroups.find(g => g.id === selectedCategoryGroup)?.name}</h3>
                    <div className="rcategory-stats">
                      <span className="ravailable-count">
                        {availableForms.filter(f => f.categoryGroup === selectedCategoryGroup && !f.comingSoon).length} Available
                      </span>
                      <span className="rcoming-soon-count">
                        {availableForms.filter(f => f.categoryGroup === selectedCategoryGroup && f.comingSoon).length} Coming Soon
                      </span>
                    </div>
                  </div>
                  
                  {selectedCategoryGroup !== 'general' && (
                    <div className="rcoming-soon-banner">
                      <div className="rcoming-soon-icon">🚧</div>
                      <div className="rcoming-soon-content">
                        <h4>Coming Soon!</h4>
                        <p>{categoryGroups.find(g => g.id === selectedCategoryGroup)?.name} are currently under development. Check back soon for updates!</p>
                      </div>
                    </div>
                  )}
                  
                  {selectedCategoryGroup === 'general' && sortedForms.length > 0 && (
                    <div className="rform-controls">
                      <div className="rsearch-filter">
                        <input
                          type="text"
                          placeholder={`Search ${categoryGroups.find(g => g.id === selectedCategoryGroup)?.name} forms...`}
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="rsearch-input"
                          aria-label="Search forms"
                        />
                        <div className="view-toggle">
                          <button 
                            className={`rview-btn ${viewMode === 'grid' ? 'active' : ''}`}
                            onClick={() => setViewMode('grid')}
                            aria-label="Grid view"
                          >
                            ⏹️
                          </button>
                          <button 
                            className={`rview-btn ${viewMode === 'list' ? 'active' : ''}`}
                            onClick={() => setViewMode('list')}
                            aria-label="List view"
                          >
                            📋
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {sortedForms.length === 0 ? (
                    <div className="rempty-forms-state">
                      <div className="rempty-icon">📄</div>
                      <h4>No forms found</h4>
                      <p>Try adjusting your search or check back later for new forms</p>
                    </div>
                  ) : (
                    <div className={`rcategory-forms-${viewMode}`}>
                      {sortedForms.map(form => (
                        <div 
                          key={form.id}
                          className={`rform-card ${form.comingSoon ? 'coming-soon' : 'available'}`}
                          onClick={() => handleIndividualFormSelect(form)}
                        >
                          <div className="rform-header">
                            <div className="rform-icon">{form.icon}</div>
                            <div className={`rform-badge ${form.comingSoon ? 'coming-soon-badge' : 'available-badge'}`}>
                              {form.comingSoon ? 'Coming Soon' : 'Available Now'}
                            </div>
                            <button 
                              className={`rfavorite-btn ${favoriteForms.includes(form.id) ? 'favorited' : ''}`}
                              onClick={(e) => toggleFavorite(form.id, e)}
                              aria-label={favoriteForms.includes(form.id) ? 'Remove from favorites' : 'Add to favorites'}
                            >
                              {favoriteForms.includes(form.id) ? '★' : '☆'}
                            </button>
                          </div>
                          <div className="rform-content">
                            <h3 className="rform-name">{form.name}</h3>
                            <p className="rform-description">{form.description}</p>
                            <div className="rform-meta">
                              <span className="form-category">{form.category}</span>
                              {form.priorityOptions && (
                                <span className="rform-priority-available">Priority Options</span>
                              )}
                            </div>
                          </div>
                          <div className="rform-actions">
                            {form.comingSoon ? (
                              <button className="rbtn-secondary" disabled>Coming Soon</button>
                            ) : (
                              <button className="rbtn-primary">Start Form</button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      
      case 'my-requests':
        return (
          <div className="rdashboard-content">
            <h2>📋 My Requests ({requests.length})</h2>
            

            <div className="rinsa-card">
              <div className="rcontrols-row">
                <div className="rsearch-filter">
                  <input
                    type="text"
                    placeholder="Search by form name, ID, or requester..."
                    value={requestSearchTerm}
                    onChange={(e) => setRequestSearchTerm(e.target.value)}
                    className="rsearch-input"
                    aria-label="Search requests"
                  />
                  <button 
                    className={`rfilter-toggle ${showFilters ? 'active' : ''}`}
                    onClick={() => setShowFilters(!showFilters)}
                  >
                    {showFilters ? 'Hide Filters' : 'Show Filters'}
                  </button>
                  <button 
                    onClick={() => loadMyRequests('dashboard')}
                    className="rrefresh-small-btn emoji-btn"
                    disabled={loading}
                    title="Refresh requests"
                  >
                    {loading ? '🔄' : '↻'}
                  </button>
                </div>
              </div>

              {showFilters && (
                <div className="rfilters-panel">
                  <div className="rfilter-group">
                    <label htmlFor="rstatus-filter">Status:</label>
                    <select 
                      id="rstatus-filter"
                      value={requestFilters.status}
                      onChange={(e) => handleFilterChange('status', e.target.value)}
                    >
                      {getStatusFilterOptions().map(option => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="rfilter-group">
                    <label htmlFor="rpriority-filter">Priority:</label>
                    <select 
                      id="priority-filter"
                      value={requestFilters.priority}
                      onChange={(e) => handleFilterChange('priority', e.target.value)}
                    >
                      <option value="all">All Priorities</option>
                      <option value="urgent">Urgent</option>
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </div>
                </div>
              )}

              {error ? (
                <div className="rerror-state">
                  <div className="rerror-icon">⚠️</div>
                  <h3>Error Loading Data</h3>
                  <p>{error}</p>
                  <button onClick={() => loadAllRequests()} className="insa-btn primary">
                    Retry
                  </button>
                </div>
              ) : loading ? (
                <div className="rloading-state">
                  <div className="rloading-spinner"></div>
                  <p>Loading your requests...</p>
                </div>
              ) : filteredRequests.length === 0 ? (
                <div className="rempty-state">
                  <div className="rempty-icon">📨</div>
                  <h3>No requests found</h3>
                  <p>Try adjusting your filters or submit a new request</p>
                </div>
              ) : (
                <div className="rrequests-table-container">
                  <table className="rrequests-table">
                    <thead>
                      <tr>
                        <th onClick={() => handleSortChange('_id')}>
                          ID {sortBy === '_id' && (sortOrder === 'asc' ? '↑' : '↓')}
                        </th>
                        <th onClick={() => handleSortChange('formName')}>
                          Form {sortBy === 'formName' && (sortOrder === 'asc' ? '↑' : '↓')}
                        </th>
                        <th>department</th>
                        <th onClick={() => handleSortChange('priority')}>
                          Priority {sortBy === 'priority' && (sortOrder === 'asc' ? '↑' : '↓')}
                        </th>
                        <th onClick={() => handleSortChange('status')}>
                          Status {sortBy === 'status' && (sortOrder === 'asc' ? '↑' : '↓')}
                        </th>
                        <th onClick={() => handleSortChange('createdAt')}>
                          Submitted {sortBy === 'createdAt' && (sortOrder === 'asc' ? '↑' : '↓')}
                        </th>
                        <th> department</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRequests.map(request => (
                        <tr 
                          key={request._id} 
                          className={`rstatus-${request.status} clickable-row`}
                          onClick={() => handleRequestClick(request)}
                        >
                          <td className="rrequest-id-cell">
                            <strong>#{request._id?.substr(-6)}</strong>
                          </td>
                          <td>{renderFieldValue(request.formName)}</td>
                          <td>
                            <span className="rsubdepartment-badge">{request.requesterSubdepartment}</span>
                          </td>
                          <td>{getPriorityBadge(request.priority)}</td>
                          <td>{getStatusBadge(request.status)}</td>
                          <td>{formatDate(request.createdAt)}</td>
                          <td>
                            <span className="rhandler-info">
                              {request.currentSubdepartment || request.requesterSubdepartment || 'N/A'}
                            </span>
                          </td>
                          <td className="raction-cell">
                            <div className="raction-buttons-group">
                              <button 
                                className="rbtn-icon view-btn"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleViewForm(request);
                                }}
                                aria-label="rView form details"
                                title="rView Full Form"
                              >
                                📄
                              </button>
                              
                              {/* Edit button - only for pending, returned, and under-review requests */}
                              {(request.status === 'pending' || 
                                request.status === 'returned' || 
                                (request.status && request.status.includes('under-'))) && (
                                <button 
                                  className="rbtn-icon edit-btn"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleEditRequest(request);
                                  }}
                                  aria-label="Edit request"
                                  title="Edit Request"
                                >
                                  ✏️
                                </button>
                              )}
                            </div>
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
      
      case 'draft':
        return (
          <div className="rdashboard-content">
            <h2>📝 Drafts ({drafts.length})</h2>
            <p className="rsubtitle">
              Your saved forms that haven't been submitted yet
            </p>

            <div className="rinsa-card">
              <div className="rcontrols-row">
                <div className="rsearch-filter">
                  <input
                    type="text"
                    placeholder="Search drafts by form name or type..."
                    value={draftSearchTerm}
                    onChange={(e) => setDraftSearchTerm(e.target.value)}
                    className="rsearch-input"
                    aria-label="Search drafts"
                  />
                  <button 
                    onClick={loadDrafts}
                    className="rrefresh-small-btn emoji-btn"
                    disabled={loading}
                    title="Refresh drafts"
                  >
                    {loading ? '🔄' : '↻'}
                  </button>
                </div>
              </div>

              {drafts.length === 0 ? (
                <div className="rempty-state">
                  <div className="rempty-icon">📝</div>
                  <h3>No drafts saved</h3>
                  <p>Start creating a form in "Create Request" and save it as a draft</p>
                </div>
              ) : (
                <div className="rdrafts-grid">
                  {filteredDrafts.map(draft => (
                    <div 
                      key={draft.id}
                      className="rdraft-card"
                      onClick={() => handleDraftClick(draft)}
                    >
                      <div className="rdraft-header">

                        <div className="rdraft-actions">
                          <button 
                            className="rbtn-icon draft-delete-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteDraft(draft.id);
                            }}
                            aria-label="Delete draft"
                            title="Delete draft"
                          >
                            🗑️
                          </button>
                        </div>
                      </div>
                      
                      <div className="rdraft-content">
                        <h3 className="rdraft-title">{draft.formName}</h3>
                        <p className="rdraft-type">{draft.formType}</p>
                        
                        <div className="rdraft-meta-info">
                          <div className="rdraft-meta-item">
                            <span className="rmeta-label">Created:</span>
                            <span className="rmeta-value">{formatDateShort(draft.createdAt)}</span>
                          </div>
                          <div className="rdraft-meta-item">
                            <span className="rmeta-label">Modified:</span>
                            <span className="rmeta-value">{formatDateShort(draft.lastModified)}</span>
                          </div>
                        </div>
                        
                        <div className="rdraft-preview">
                          <h4>Preview:</h4>
                          {Object.entries(draft.formData || {}).slice(0, 3).map(([key, value]) => (
                            <div key={key} className="preview-item">
                              <span className="rpreview-key">{key}:</span>
                              <span className="rpreview-value">{renderFieldValue(value)}</span>
                            </div>
                          ))}
                          {Object.keys(draft.formData || {}).length > 3 && (
                            <div className="rpreview-more">... and {Object.keys(draft.formData || {}).length - 3} more fields</div>
                          )}
                        </div>
                      </div>
                      
                      <div className="rdraft-footer">
                        <button 
                          className="rbtn-secondary"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteDraft(draft.id);
                          }}
                        >
                          🗑️ Delete
                        </button>
                        <button 
                          className="rbtn-primary"
                          onClick={(e) => {
                            e.stopPropagation();
                            continueDraft(draft);
                          }}
                        >
                          ✏️ Continue
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      
      case 'customer-complaint':
        return renderCustomerComplaint();
      
      case 'report':
        return (
          <div className="rdashboard-content">
            <h2>📈 Reports & Analytics</h2>
            <p className="rsubtitle">
              Detailed insights and statistics for {currentUser?.subdepartment || currentUser?.department} sub-department
            </p>
      
            <div className="rinsa-card">
      
              {/* Summary Statistics */}
              <div className="rreports-summary">
                <h3>📋 Summary Statistics</h3>
                <div className="rsummary-grid">
                  <div className="rsummary-card">
                    <div className="rsummary-icon">📈</div>
                    <div className="rsummary-content">
                      <h4>Total Requests</h4>
                      <p className="rsummary-number">{dashboardStats.total || 0}</p>
                      <p className="rsummary-subtext">All time submissions</p>
                    </div>
                  </div>
                  <div className="rsummary-card">
                    <div className="rsummary-icon">⚡</div>
                    <div className="rsummary-content">
                      <h4>Pending Requests</h4>
                      <p className="rsummary-number">{dashboardStats.pending || 0}</p>
                      <p className="rsummary-subtext">Awaiting action</p>
                    </div>
                  </div>
                  <div className="rsummary-card">
                    <div className="rsummary-icon">🎯</div>
                    <div className="rsummary-content">
                      <h4>Completed</h4>
                      <p className="rsummary-number">{dashboardStats.completed || 0}</p>
                      <p className="rsummary-subtext">Successfully processed</p>
                    </div>
                  </div>
                </div>
              </div>
      
              {/* Status Distribution Chart */}
              <div className="rreports-section">
                <h3>📊 Status Distribution</h3>
                <div className="rstatus-chart">
                  <div className="rchart-container">
                    {requests.length > 0 ? (
                      <div className="rchart-bars">
                        {[
                          { status: 'Pending', count: dashboardStats.pending, color: '#3498db' },
                          { status: 'In Review', count: dashboardStats.inReview, color: '#f39c12' },
                          { status: 'Completed', count: dashboardStats.completed, color: '#2ecc71' },
                          { status: 'Rejected', count: dashboardStats.rejected, color: '#e74c3c' },
                          { status: 'Cancelled', count: dashboardStats.cancelled, color: '#95a5a6' }
                        ].map((item, index) => {
                          const percentage = dashboardStats.total > 0 
                            ? Math.round((item.count / dashboardStats.total) * 100) 
                            : 0;
                          
                          return (
                            <div key={index} className="rchart-bar-item">
                              <div className="rbar-label">
                                <span className="rbar-status">{item.status}</span>
                                <span className="rbar-count">{item.count} ({percentage}%)</span>
                              </div>
                              <div className="rbar-container">
                                <div 
                                  className="rbar-fill"
                                  style={{
                                    width: `${percentage}%`,
                                    backgroundColor: item.color
                                  }}
                                ></div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="rchart-empty">
                        <div className="rempty-icon">📊</div>
                        <p>No data available for chart</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      // ✅ ADD THIS COMPONENT (right before the main return statement):

      default:
        return (
          <div className="rdashboard-content">
            <h2>Welcome to Requester Portal</h2>
            <div className="rinsa-card">
              <p>Select an option from the sidebar to get started.</p>
            </div>
          </div>
        );
    }
  };
// ✅ ADD THIS COMPONENT (right before the main return statement):

// Complaint Details Modal Component
const ComplaintDetailsModal = () => {
  if (!showComplaintDetails || !selectedComplaint || !complaintDetails) return null;
  
  const hasStaffFeedback = complaintDetails.comments?.some(comment => 
    comment.userRole !== 'requester' && !comment.isInternal
  );
  
  const staffComments = complaintDetails.comments?.filter(comment => 
    comment.userRole !== 'requester' && !comment.isInternal
  ) || [];
  
  const requesterComments = complaintDetails.comments?.filter(comment => 
    comment.userRole === 'requester' && !comment.isInternal
  ) || [];
  
  const internalComments = complaintDetails.comments?.filter(comment => 
    comment.isInternal
  ) || [];
  
  return (
    <div className="rmodal-overlay" onClick={() => setShowComplaintDetails(false)}>
      <div className="rmodal-content complaint-details-modal" onClick={(e) => e.stopPropagation()}>
        <div className="rmodal-header">
          <div className="rmodal-header-content">
            <h3> Complaint Details</h3>
            <div className="rcomplaint-ref-badge">
              {complaintDetails.referenceNumber || selectedComplaint._id?.toString().slice(-6)}
            </div>
          </div>
          <button 
            className="rmodal-close"
            onClick={() => setShowComplaintDetails(false)}
            aria-label="Close"
          >
            ×
          </button>
        </div>
        
        <div className="rmodal-body">
          {/* Complaint Basic Info */}
          <div className="rcomplaint-info-section">
            <div className="rinfo-row">
              <div className="rinfo-label">Status:</div>
              <div className="rinfo-value">{getComplaintStatusBadge(complaintDetails.status)}</div>
            </div>
            <div className="rinfo-row">
              <div className="rinfo-label">Priority:</div>
              <div className="rinfo-value">{getPriorityBadge(complaintDetails.priority)}</div>
            </div>
            <div className="rinfo-row">
              <div className="rinfo-label">Submitted:</div>
              <div className="rinfo-value">{formatDate(complaintDetails.createdAt)}</div>
            </div>
            <div className="rinfo-row">
              <div className="rinfo-label">Assigned To:</div>
              <div className="rinfo-value">
                <span className="rsubdepartment-badge">{complaintDetails.assignedToSubdepartment}</span>
                {complaintDetails.assignedToName && (
                  <span className="rstaff-name"> ({complaintDetails.assignedToName})</span>
                )}
              </div>
            </div>
          </div>
          
          {/* Complaint Description */}
          <div className="rcomplaint-description-section">
            <h4>📝 Complaint Description</h4>
            <div className="rdescription-content">
              {complaintDetails.description || 'No description provided'}
            </div>
          </div>
          
          {/* Feedback & Comments Section */}
          <div className="rcomments-feedback-section">
            <div className="rsection-header">
              <h4>💬 Feedback & Communication
                <span className="rfeedback-count"> ({staffComments.length})</span>
              </h4>
             
            </div>
            
            {/* Staff Feedback */}
            {staffComments.length > 0 && (
              <div className="rstaff-feedback-section">
                
                <div className="staff-comments-list">
                  {staffComments.map((comment, index) => (
                    <div key={index} className="staff-comment-card">
                      <div className="rcomment-header">
                        <div className="rcomment-author-info">
                          <span className="rcomment-author-name">{comment.userName || 'Staff Member'}</span>
                          <span className="rcomment-author-role">{comment.userRole}</span>
                          <span className="rcomment-author-dept">{comment.userSubdepartment}</span>
                        </div>
                        <div className="rcomment-date">{formatCommentDate(comment.createdAt)}</div>
                      </div>
                      <div className="rcomment-content">
                        {comment.comment}
                      </div>
                      <div className="rcomment-type-badge staff-badge">
                        📢 Official Feedback
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            
            {/* Your Replies */}
            {requesterComments.length > 0 && (
              <div className="rrequester-replies-section">
                <h5 className="rrfeedback-section-title">
                  ✍️ Your Replies
                  <span className="rfeedback-count"> ({requesterComments.length})</span>
                </h5>
                <div className="rrequester-comments-list">
                  {requesterComments.map((comment, index) => (
                    <div key={index} className="requester-comment-card">
                      <div className="rcomment-header">
                        <div className="rcomment-author-info">
                          <span className="rcomment-author-name">You</span>
                          <span className="rcomment-author-role">Requester</span>
                        </div>
                        <div className="rcomment-date">{formatCommentDate(comment.createdAt)}</div>
                      </div>
                      <div className="rcomment-content">
                        {comment.comment}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            
           
          </div>
        </div>
        
        <div className="rmodal-footer">
          <button
            className="rinsa-btn secondary"
            onClick={() => {
              setShowComplaintDetails(false);
              loadMyComplaints(); // Refresh the complaints list
            }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

// Helper function to format comment dates
const formatCommentDate = (date) => {
  if (!date) return 'N/A';
  try {
    const commentDate = new Date(date);
    const now = new Date();
    const diffMs = now - commentDate;
    const diffMins = Math.floor(diffMs / 60000);
    
    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    
    return commentDate.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch (e) {
    return 'N/A';
  }
};
const AllComplaintsModal = () => {
  if (!showAllComplaintsModal) return null;
  
  return (
    <div className="rmodal-overlay" onClick={() => setShowAllComplaintsModal(false)}>
      <div className="rmodal-content all-complaints-modal" onClick={(e) => e.stopPropagation()}>
        <div className="rmodal-header">
          <div className="rmodal-header-content">
            <h3>📋 All My Complaints ({myComplaints.length})</h3>
          </div>
          <button 
            className="rmodal-close"
            onClick={() => setShowAllComplaintsModal(false)}
            aria-label="Close"
          >
            ×
          </button>
        </div>
        
        <div className="rmodal-body">
          {complaintsLoading ? (
            <div className="rloading-state">
              <div className="rloading-spinner"></div>
              <p>Loading complaints...</p>
            </div>
          ) : myComplaints.length === 0 ? (
            <div className="rempty-state">
              <div className="rempty-icon">📭</div>
              <h4>No complaints submitted yet</h4>
              <p>Your submitted complaints will appear here</p>
            </div>
          ) : (
            <div className="rall-complaints-list">
              <div className="rcomplaints-stats-summary">
                <div className="rstat-chip">
                  <span className="rstat-label">Total:</span>
                  <span className="rstat-value">{complaintStats.total}</span>
                </div>
                <div className="rstat-chip">
                  <span className="rstat-label">Pending:</span>
                  <span className="rstat-value">{complaintStats.pending}</span>
                </div>
                <div className="rstat-chip">
                  <span className="rstat-label">In Progress:</span>
                  <span className="rstat-value">{complaintStats.inProgress}</span>
                </div>
                <div className="rstat-chip">
                  <span className="rstat-label">Resolved:</span>
                  <span className="rstat-value">{complaintStats.resolved}</span>
                </div>
                <div className="rstat-chip">
                  <span className="rstat-label">Closed:</span>
                  <span className="rstat-value">{complaintStats.closed}</span>
                </div>
              </div>
              
              <div className="rcomplaints-table-container">
                <table className="rcomplaints-table">
                  <thead>
                    <tr>
                      <th>Reference #</th>
                      <th>Status</th>
                      <th>Priority</th>
                      <th>Submitted</th>
                      <th>Assigned To</th>
                      <th>Feedback</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {myComplaints.map(complaint => {
                      const feedbackCount = complaint.comments?.filter(comment => 
                        comment.userRole !== 'requester' && !comment.isInternal
                      ).length || 0;
                      
                      const hasUnreadFeedback = () => {
                        if (!complaint.comments || complaint.comments.length === 0) return false;
                        const seenKey = `seen_feedback_${complaint._id}`;
                        const lastSeen = parseInt(localStorage.getItem(seenKey) || 0);
                        return feedbackCount > lastSeen;
                      };
                      
                      return (
                        <tr 
                          key={complaint._id} 
                          className={`rcomplaint-table-row ${hasUnreadFeedback() ? 'has-unread' : ''}`}
                          onClick={() => {
                            setShowAllComplaintsModal(false);
                            handleComplaintClick(complaint);
                          }}
                        >
                          <td className="rcomplaint-ref-cell">
                            <strong>{complaint.referenceNumber || complaint._id?.toString().slice(-6)}</strong>
                          </td>
                          <td>{getComplaintStatusBadge(complaint.status)}</td>
                          <td>{getPriorityBadge(complaint.priority)}</td>
                          <td>{formatDateShort(complaint.createdAt)}</td>
                          <td>
                            <span className="rsubdepartment-badge">{complaint.assignedToSubdepartment}</span>
                          </td>
                          <td className="rfeedback-cell">
                            {feedbackCount > 0 ? (
                              <span className={`rfeedback-badge ${hasUnreadFeedback() ? 'unread' : 'read'}`}>
                                💬 {feedbackCount}
                                {hasUnreadFeedback() && <span className="runread-dot"></span>}
                              </span>
                            ) : (
                              <span className="rno-feedback">No feedback</span>
                            )}
                          </td>
                          <td className="raction-cell">
                            <button 
                              className="rbtn-icon view-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                setShowAllComplaintsModal(false);
                                handleComplaintClick(complaint);
                              }}
                              title="View Details"
                            >
                              👁️
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
        
        <div className="rmodal-footer">
          <button
            className="rinsa-btn secondary"
            onClick={() => setShowAllComplaintsModal(false)}
          >
            Close
          </button>
          <button
            className="rinsa-btn primary"
            onClick={() => {
              setShowAllComplaintsModal(false);
              loadMyComplaints();
            }}
          >
            ↻ Refresh
          </button>
        </div>
      </div>
    </div>
  );
};


// Request Details Modal Component
const RequestDetailsModal = () => {
  if (!showRequestDetails || !selectedRequest) return null;
  
  return (
    <div className="rmodal-overlay" onClick={() => setShowRequestDetails(false)}>
      <div className="rmodal-content request-details-modal" onClick={(e) => e.stopPropagation()}>
        <div className="rmodal-header">
          <div className="rmodal-header-content">
            <h3>📄 Request Details</h3>
            
          </div>
          <button 
            className="rmodal-close"
            onClick={() => setShowRequestDetails(false)}
            aria-label="Close"
          >
            ×
          </button>
        </div>
        
        <div className="rmodal-body">
          {/* Request Basic Info */}
          <div className="rrequest-info-section">
            <div className="rinfo-row">
              <div className="rinfo-label">Form:</div>
              <div className="rinfo-value">{selectedRequest.formName}</div>
            </div>
            <div className="rinfo-row">
              <div className="rinfo-label">Status:</div>
              <div className="rinfo-value">{getStatusBadge(selectedRequest.status)}</div>
            </div>
            <div className="rinfo-row">
              <div className="rinfo-label">Priority:</div>
              <div className="rinfo-value">{getPriorityBadge(selectedRequest.priority)}</div>
            </div>
            <div className="rinfo-row">
              <div className="rinfo-label">Submitted:</div>
              <div className="rinfo-value">{formatDate(selectedRequest.createdAt)}</div>
            </div>
            <div className="rinfo-row">
              <div className="rinfo-label">Requester:</div>
              <div className="rinfo-value">{selectedRequest.requesterName}</div>
            </div>
            <div className="rinfo-row">
              <div className="rinfo-label">Current Handler:</div>
              <div className="rinfo-value">
                <span className="subdepartment-badge">
                  {selectedRequest.currentSubdepartment || selectedRequest.requesterSubdepartment}
                </span>
              </div>
            </div>
          </div>
          
      
          
          {/* Actions */}
          <div className="rrequest-actions-section">
            <button
              className="rinsa-btn primary"
              onClick={() => {
                setShowRequestDetails(false);
                handleViewForm(selectedRequest);
              }}
            >
              📄 View Full Form
            </button>
            
            {/* Edit button - only for pending, returned, and under-review requests */}
            {(selectedRequest.status === 'pending' || 
              selectedRequest.status === 'returned' || 
              (selectedRequest.status && selectedRequest.status.includes('under-'))) && (
              <button
                className="rinsa-btn secondary"
                onClick={() => {
                  setShowRequestDetails(false);
                  handleEditRequest(selectedRequest);
                }}
              >
                ✏️ Edit Request
              </button>
            )}
            
           
          </div>
        </div>
        
        
      </div>
    </div>
  );
};
return (
  <div className="rrequester-dashboard">
    {/* Notification Panel */}
    {renderNotificationPanel()}
    
    {/* Modals */}
    <ComplaintDetailsModal />
    <RequestDetailsModal />
     <AllComplaintsModal />
    
    {renderContent()}
  </div>
);
};

export default RequesterDashboard;