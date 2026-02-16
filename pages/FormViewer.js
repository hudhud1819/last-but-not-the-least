
import React, { useState, useEffect, useCallback } from 'react';
import FormRenderer from '../components/FormRenderer';
import DocumentHeader from '../components/DocumentHeader';

// Import dynamic form configs
import { formDefinitions } from '../forms/formDefinitions';
import FORM_CONFIG from '../forms/formConfig';

/**
 * Dynamic FormViewer Component
 * Renders dynamic forms with their exact structure in read-only or edit mode
 */
const FormViewer = ({ 
  formId, 
  formData, 
  user, 
  readOnly = true, 
  onBack, 
  onEdit, 
  onCancel, 
  requestStatus = 'pending',
  onSave,
  onResubmit,
  requestId 
}) => {
  // State for edit mode
  const [isEditing, setIsEditing] = useState(false);
  const [editedFormData, setEditedFormData] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [originalData, setOriginalData] = useState({});
  
  // Map old form IDs to dynamic form IDs
  const formIdMapping = {
    'form-1': 'DOC_CREATION',
    'form-01': 'DOC_CREATION',
    'form-2': 'DOC_APPROVAL',
    'form-02': 'DOC_APPROVAL',
    'form-3': 'ADVANCED_SERVICE_REQUEST',
    'form-03': 'ADVANCED_SERVICE_REQUEST',
    'form-4': 'TRAINING_SCHEDULE',
    'form-04': 'TRAINING_SCHEDULE',
    'form-5': 'FILE_DELIVERY_FORM',
    'form-05': 'FILE_DELIVERY_FORM',
    'form-6': 'INCOMING_RECORDS',
    'form-06': 'INCOMING_RECORDS',
    'form-7': 'ACCESS_AUTHORIZATION',
    'form-07': 'ACCESS_AUTHORIZATION',
    'form-8': 'FILE_CLOSING',
    'form-08': 'FILE_CLOSING',
    'form-9': 'RISK_ASSESSMENT',
    'form-09': 'RISK_ASSESSMENT',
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

  // Get the dynamic form ID
  const dynamicFormId = formIdMapping[formId] || formId;
  
  // Get form definition and metadata
  const formDefinition = formDefinitions[dynamicFormId] || formDefinitions.DOC_CREATION;
  const formMetadata = FORM_CONFIG[dynamicFormId] || FORM_CONFIG.DOC_CREATION;

  // Initialize form data
  useEffect(() => {
    if (formData) {
      setEditedFormData(formData);
      setOriginalData(formData);
    }
  }, [formData]);

  // Handle field changes in edit mode - using useCallback to prevent re-renders
  const handleFieldChange = useCallback((fieldData) => {
    setEditedFormData(prev => ({
      ...prev,
      ...fieldData
    }));
  }, []);

  // Handle edit button click
  const handleEditClick = () => {
    if (onEdit) {
      onEdit();
    } else {
      setIsEditing(true);
    }
  };

  // Handle save changes (without resubmitting)
  const handleSaveChanges = async () => {
    if (onSave) {
      setIsSubmitting(true);
      try {
        await onSave(editedFormData);
        setIsEditing(false);
      } catch (error) {
        console.error('Save failed:', error);
      } finally {
        setIsSubmitting(false);
      }
    } else {
      // Default implementation if no onSave provided
      console.log('Saving changes:', editedFormData);
      setIsEditing(false);
    }
  };

  // Handle save and resubmit
  const handleSaveAndResubmit = async () => {
    if (onResubmit) {
      setIsSubmitting(true);
      try {
        await onResubmit(editedFormData);
        if (onBack) onBack(); // Go back after successful resubmit
      } catch (error) {
        console.error('Resubmit failed:', error);
      } finally {
        setIsSubmitting(false);
      }
    } else {
      // Default implementation if no onResubmit provided
      console.log('Resubmitting with data:', editedFormData);
      if (onBack) onBack();
    }
  };

  // Handle cancel edit
  const handleCancelEdit = () => {
    setEditedFormData(originalData); // Reset to original data
    setIsEditing(false);
  };

  // Debug logging
  console.log('FormViewer: formId:', formId, 'dynamicFormId:', dynamicFormId, 'Form found:', formDefinition ? 'Yes' : 'No');
  console.log('FormViewer: isEditing:', isEditing, 'readOnly:', readOnly);

  if (!formDefinition) {
    return (
      <div style={{ padding: '20px', textAlign: 'center', color: '#999' }}>
        <p>Form not found for: {formId} (dynamic: {dynamicFormId})</p>
        <p>Available form IDs: {Object.keys(formDefinitions).join(', ')}</p>
        <p>Form data:</p>
        <pre style={{ textAlign: 'left', background: '#f5f5f5', padding: '10px', borderRadius: '4px', overflow: 'auto' }}>
          {JSON.stringify(formData, null, 2)}
        </pre>
        <button 
          onClick={onBack}
          style={{ 
            marginTop: '20px',
            padding: '10px 20px',
            backgroundColor: '#4a90e2',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer'
          }}
        >
          ← Back to Dashboard
        </button>
      </div>
    );
  }

  return (
    <div className="form-viewer-container" style={{ position: 'relative', width: '100%' }}>
      {/* Add CSS to disable all inputs in read-only mode */}
      <style>{`
        .form-viewer-container {
          width: 100%;
          max-width: 1200px;
          margin: 0 auto;
          padding: 0;
        }
        
        .form-viewer-back-button {
          position: fixed;
          top: 20px;
          left: 20px;
          z-index: 1000;
          background-color: #4a90e2;
          color: white;
          border: none;
          border-radius: 4px;
          padding: 10px 20px;
          cursor: pointer;
          font-size: 14px;
          display: flex;
          align-items: center;
          gap: 8px;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
        }
        
        .form-viewer-back-button:hover {
          background-color: #357ae8;
        }
        
        /* Read-only mode styling - ONLY APPLIED WHEN NOT EDITING */
        .form-viewer-container.read-only-mode input:not([type="checkbox"]):not([type="radio"]),
        .form-viewer-container.read-only-mode textarea,
        .form-viewer-container.read-only-mode select {
          pointer-events: none !important;
          background-color: #f9f9f9 !important;
          cursor: default !important;
          opacity: 1 !important;
          border: 1px solid #ddd !important;
          color: #333 !important;
        }
        
        .form-viewer-container.read-only-mode input[type="checkbox"],
        .form-viewer-container.read-only-mode input[type="radio"] {
          pointer-events: none !important;
          cursor: default !important;
          opacity: 0.8;
        }
        
        /* EDIT MODE STYLING - REMOVE ALL DISABLING */
        .form-viewer-container.edit-mode input:not([type="checkbox"]):not([type="radio"]),
        .form-viewer-container.edit-mode textarea,
        .form-viewer-container.edit-mode select {
          pointer-events: auto !important;
          background-color: white !important;
          cursor: text !important;
          opacity: 1 !important;
          border: 1px solid #3498db !important;
          color: #333 !important;
        }
        
        .form-viewer-container.edit-mode input[type="checkbox"],
        .form-viewer-container.edit-mode input[type="radio"] {
          pointer-events: auto !important;
          cursor: pointer !important;
          opacity: 1;
        }
        
        /* Hide submit buttons in FormRenderer */
        .form-viewer-container .form-submit-button,
        .form-viewer-container .form-cancel-button {
          display: none !important;
        }
        
        /* Ensure form structure is visible */
        .form-viewer-container .dynamic-form-wrapper {
          width: 100% !important;
          display: block !important;
        }
        
        /* Header styling to match form container */
        .form-viewer-header-wrapper {
          width: 100%;
          max-width: 1200px;
          margin: 0 auto;
          padding: 0 150px;
        }

        /* Action buttons styling */
        .form-viewer-actions {
          position: fixed;
          bottom: 20px;
          right: 20px;
          display: flex;
          gap: 10px;
          z-index: 1000;
          flex-wrap: wrap;
          justify-content: flex-end;
        }

        .form-viewer-save-btn {
          padding: 10px 20px;
          background-color: #2ecc71;
          color: white;
          border: none;
          border-radius: 4px;
          cursor: pointer;
          font-size: 14px;
          display: flex;
          align-items: center;
          gap: 8px;
          transition: background-color 0.2s;
        }

        .form-viewer-save-btn:hover:not(:disabled) {
          background-color: #27ae60;
        }

        .form-viewer-save-btn:disabled {
          background-color: #95a5a6;
          cursor: not-allowed;
          opacity: 0.7;
        }

        .form-viewer-resubmit-btn {
          padding: 10px 20px;
          background-color: #3498db;
          color: white;
          border: none;
          border-radius: 4px;
          cursor: pointer;
          font-size: 14px;
          display: flex;
          align-items: center;
          gap: 8px;
          transition: background-color 0.2s;
        }

        .form-viewer-resubmit-btn:hover:not(:disabled) {
          background-color: #2980b9;
        }

        .form-viewer-resubmit-btn:disabled {
          background-color: #95a5a6;
          cursor: not-allowed;
          opacity: 0.7;
        }

        .form-viewer-cancel-edit-btn {
          padding: 10px 20px;
          background-color: #95a5a6;
          color: white;
          border: none;
          border-radius: 4px;
          cursor: pointer;
          font-size: 14px;
          display: flex;
          align-items: center;
          gap: 8px;
          transition: background-color 0.2s;
        }

        .form-viewer-cancel-edit-btn:hover:not(:disabled) {
          background-color: #7f8c8d;
        }

        .form-viewer-cancel-edit-btn:disabled {
          background-color: #bdc3c7;
          cursor: not-allowed;
          opacity: 0.7;
        }

        /* Edit mode banner */
        .edit-mode-banner {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          padding: 15px 20px;
          border-radius: 8px;
          margin-bottom: 20px;
          display: flex;
          align-items: center;
          gap: 10px;
          animation: slideIn 0.3s ease;
        }

        .edit-mode-banner h3 {
          margin: 0;
          font-size: 18px;
          display: flex;
          align-items: center;
          gap: 8px;
        }

        @keyframes slideIn {
          from {
            opacity: 0;
            transform: translateY(-10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        /* Loading overlay */
        .loading-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background-color: rgba(255, 255, 255, 0.8);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 2000;
        }

        .loading-spinner {
          border: 4px solid #f3f3f3;
          border-top: 4px solid #3498db;
          border-radius: 50%;
          width: 40px;
          height: 40px;
          animation: spin 1s linear infinite;
        }

        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }

        /* Field highlight in edit mode */
        .edit-mode-field {
          position: relative;
          transition: all 0.2s;
        }

        .edit-mode-field:hover {
          background-color: rgba(52, 152, 219, 0.05);
        }

        .edit-mode-field:focus-within {
          background-color: rgba(255, 255, 0, 0.05);
          border-radius: 4px;
          padding: 5px;
        }
      `}</style>
      
      {/* Loading overlay */}
      {isSubmitting && (
        <div className="loading-overlay">
          <div className="loading-spinner"></div>
          <span style={{ marginLeft: '10px', color: '#3498db', fontWeight: 'bold' }}>
            {isEditing ? 'Saving changes...' : 'Resubmitting...'}
          </span>
        </div>
      )}
      
      {/* Back button */}
      <button 
        className="form-viewer-back-button"
        onClick={onBack}
        disabled={isSubmitting}
      >
        ← Back to Dashboard
      </button>
      
      {/* Edit mode banner */}
      {isEditing && (
        <div className="edit-mode-banner">
          <h3>
            <span>✏️</span>
            Edit Mode - You can now edit the form fields below
          </h3>
        </div>
      )}
      
      {/* Header container with same width as form */}
      <div className="form-viewer-header-wrapper">
        <DocumentHeader
          docTitle={formMetadata.docTitle}
          docNo={formMetadata.docNo}
          issueNo={formMetadata.issueNo}
          pageInfo={formMetadata.pageInfo}
        />
      </div>
      
      {/* Render FormRenderer with appropriate mode */}
      <div 
        style={{ marginTop: '20px' }} 
        className={isEditing ? 'edit-mode' : 'read-only-mode'}
      >
        <FormRenderer
          formDefinition={formDefinition}
          formData={editedFormData}
          setFormData={isEditing ? handleFieldChange : () => {}} // Only allow changes in edit mode
          readOnly={!isEditing} // Pass readOnly prop to FormRenderer
          mode={isEditing ? "edit" : "view"}
          // Add additional props to ensure FormRenderer doesn't disable inputs
          enableInputs={isEditing}
          disableValidation={false}
        />
      </div>

      {/* Action buttons at bottom right - ONLY SHOW IN EDIT MODE */}
      {isEditing && (
        <div className="form-viewer-actions">
          <button
            className="form-viewer-save-btn"
            onClick={handleSaveChanges}
            disabled={isSubmitting}
          >
            {isSubmitting ? '⏳ Saving...' : '💾 Save Changes'}
          </button>
          
          <button
            className="form-viewer-resubmit-btn"
            onClick={handleSaveAndResubmit}
            disabled={isSubmitting}
          >
            {isSubmitting ? '⏳ Processing...' : '📤 Save & Resubmit'}
          </button>
          
          <button
            className="form-viewer-cancel-edit-btn"
            onClick={handleCancelEdit}
            disabled={isSubmitting}
          >
            ↩️ Cancel Edit
          </button>
        </div>
      )}
    </div>
  );
};

export default FormViewer;
