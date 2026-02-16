import React from 'react';

// Import dynamic form system directly
import { formDefinitions } from '../forms/formDefinitions';
import FORM_CONFIG from '../forms/formConfig';
import FormRenderer from '../components/FormRenderer';
import DocumentHeader from '../components/DocumentHeader';
import FormFooter from '../components/FormFooter';

// Import the DynamicForms component (your App component)
import DynamicForms from '../DynamicForms'; // Adjust path as needed

// Category group configuration - KEEP EXISTING STRUCTURE
export const categoryGroups = [
  { id: 'general', name: 'General Forms', icon: '📝', description: 'General purpose forms for all departments including audit reports' },
  { id: 'cgd', name: 'CGD Forms', icon: '🏢', description: 'Corporate Governance Department forms' },
  { id: 'aead', name: 'AEAD Forms', icon: '📊', description: 'Accounts and External Audit Department forms' },
  { id: 'cacd', name: 'CACD Forms', icon: '⚖️', description: 'Corporate Affairs and Compliance Department forms' },
  { id: 'cac', name: 'CAC Forms', icon: '🤝', description: 'Corporate Affairs and Communications forms' },
  { id: 'gpsec', name: 'GPSEC Forms', icon: '🛡️', description: 'Group Security forms' },
  { id: 'csd', name: 'CSD Forms', icon: '💻', description: 'Cyber Security Department forms' },
  { id: 'cad', name: 'CAD Forms', icon: '🔧', description: 'Corporate Administration Department forms' },
  { id: 'pldc', name: 'PLDC Forms', icon: '📚', description: 'Professional Learning and Development Center forms' },
  { id: 'bdpdc', name: 'BDPDC Forms', icon: '📈', description: 'Business Development and Project Development Center forms' },
  { id: 'osc', name: 'OSC Forms', icon: '🔄', description: 'Operations Support Center forms' },
  { id: 'otsc', name: 'OTSC Forms', icon: '🎯', description: 'Operations Technical Support Center forms' },
  { id: 'cec', name: 'CEC Forms', icon: '⚡', description: 'Corporate Engineering Center forms' },
  { id: 'cdd', name: 'CDD Forms', icon: '📦', description: 'Corporate Delivery Department forms' },
  { id: 'cic', name: 'CIC Forms', icon: '💡', description: 'Corporate Innovation Center forms' },
  { id: 'drd', name: 'DRD Forms', icon: '🔬', description: 'Design and Research Department forms' },
  { id: 'npd', name: 'NPD Forms', icon: '🚀', description: 'New Product Development forms' },
  { id: 'ic', name: 'IC Forms', icon: '🏭', description: 'Innovation Center forms' },
  { id: 'as', name: 'AS Forms', icon: '🌟', description: 'Administrative Services forms' }
];

// Define which dynamic forms go to General category - ALL 64 FORMS (1-64)
const GENERAL_FORMS_MAP = {
  // Forms 1-25
  'form-1': { 
    id: 'form-1',
    name: 'Document Creation Form',
    description: 'Custom form interface with advanced features and attachments',
    dynamicId: 'DOC_CREATION',
    icon: '📄',
    category: 'Document Control'
  },
  'form-2': {
    id: 'form-2',
    name: 'Document Approval Request',
    description: 'Document approval request form with registration workflow',
    dynamicId: 'DOC_APPROVAL',
    icon: '✅',
    category: 'Document Control'
  },
  'form-3': {
    id: 'form-3',
    name: 'Advanced Document Request',
    description: 'Advanced document request form with approval workflow',
    dynamicId: 'ADVANCED_SERVICE_REQUEST',
    icon: '📊',
    category: 'Document Control'
  },
  'form-4': {
    id: 'form-4',
    name: 'Training Schedule',
    description: 'Training schedule planning form with bilingual support',
    dynamicId: 'TRAINING_SCHEDULE',
    icon: '📚',
    category: 'Training'
  },
  'form-5': {
    id: 'form-5',
    name: 'File Movement Control',
    description: 'File movement tracking and transfer register form',
    dynamicId: 'FILE_DELIVERY_FORM',
    icon: '📁',
    category: 'Records Management'
  },
  'form-6': {
    id: 'form-6',
    name: 'Incoming Records',
    description: 'Incoming records and document registration form',
    dynamicId: 'INCOMING_RECORDS',
    icon: '📋',
    category: 'Records Management'
  },
  'form-7': {
    id: 'form-7',
    name: 'Access Controlled Records',
    description: 'Access controlled records registration and authorization form',
    dynamicId: 'ACCESS_AUTHORIZATION',
    icon: '🔒',
    category: 'Security'
  },
  'form-8': {
    id: 'form-8',
    name: 'File Closing Form',
    description: 'Close files officially and document closure reasons with authorization',
    dynamicId: 'FILE_CLOSING',
    icon: '📂',
    category: 'Records Management'
  },
  'form-9': {
    id: 'form-9',
    name: 'Risk Assessment Form',
    description: 'Comprehensive risk assessment and management planning',
    dynamicId: 'RISK_ASSESSMENT',
    icon: '⚠️',
    category: 'Risk Management'
  },
  'form-10': {
    id: 'form-10',
    name: 'Outgoing Document Registration',
    description: 'Register and track outgoing documents with comprehensive details',
    dynamicId: 'OUTGOING_REGISTRATION',
    icon: '📤',
    category: 'Records Management'
  },
  'form-11': {
    id: 'form-11',
    name: 'Disciplinary Case Submission Form',
    description: 'Submit disciplinary complaints with evidence and witness details',
    dynamicId: 'DISCIPLINARY_CHARGE',
    icon: '⚖️',
    category: 'Human Resources'
  },
  'form-12': {
    id: 'form-12',
    name: 'Master List of Document Form',
    description: 'Comprehensive master list for tracking all organizational documents',
    dynamicId: 'MASTER_LIST_DOC',
    icon: '📋',
    category: 'Document Control'
  },
  'form-14': {
    id: 'form-14',
    name: 'Service Request Form',
    description: 'Service request and delivery tracking form with follow-up mechanism',
    dynamicId: 'SERVICE_REQUEST',
    icon: '🛠️',
    category: 'Service Management'
  },
  'form-15': {
    id: 'form-15',
    name: 'Corrective Action Plan',
    description: 'Track and manage corrective actions for non-conformities with root cause analysis',
    dynamicId: 'CORRECTIVE_ACTION',
    icon: '⚡',
    category: 'Quality Assurance'
  },
  'form-16': {
    id: 'form-16',
    name: 'Internal Audit Program',
    description: 'Annual internal audit schedule and program with directorate-wise monthly planning',
    dynamicId: 'ANNUAL_AUDIT_PROGRAM',
    icon: '📅',
    category: 'Audit'
  },
  'form-17': {
    id: 'form-17',
    name: 'Internal Quality Audit Plan',
    description: 'Plan and schedule internal quality audits with detailed audit scope, objectives, and team assignments',
    dynamicId: 'INTERNAL_QUALITY_AUDIT',
    icon: '📋',
    category: 'Audit'
  },
  'form-18': {
    id: 'form-18',
    name: 'Internal Audit Report',
    description: 'Document internal audit findings, non-conformities, and improvement opportunities',
    dynamicId: 'INTERNAL_AUDIT_REPORT',
    icon: '📊',
    category: 'Audit'
  },
  'form-19': {
    id: 'form-19',
    name: 'Non-Conformance Report',
    description: 'Report and track non-conformities identified during audits with corrective actions',
    dynamicId: 'NON_CONFORMANCE_REPORT',
    icon: '⚠️',
    category: 'Quality Assurance'
  },
  'form-20': {
    id: 'form-20',
    name: 'Root Cause Analysis Form',
    description: 'Perform 5 Whys analysis for non-conformities and issues',
    dynamicId: 'ROOT_CAUSE_ANALYSIS',
    icon: '🔍',
    category: 'Quality Assurance'
  },
  'form-21': {
    id: 'form-21',
    name: 'Non-Conformity Clearance Report',
    description: 'Track and manage non-conformity clearance and root cause investigations',
    dynamicId: 'NC_CLEARANCE',
    icon: '📋',
    category: 'Quality Assurance'
  },
  'form-22': {
    id: 'form-22',
    name: 'Disciplinary Case Witness Summons Form',
    description: 'Summon witnesses for disciplinary cases with official witness summons format',
    dynamicId: 'DISCIPLINE_WITNESS',
    icon: '⚖️',
    category: 'Human Resources'
  },
  'form-23': {
    id: 'form-23',
    name: 'Customer Grievance Register',
    description: 'Register and track customer complaints with detailed information and follow-up actions',
    dynamicId: 'COMPLAINT_LOG',
    icon: '📋',
    category: 'Customer Service'
  },
  'form-24': {
    id: 'form-24',
    name: 'Customer Complaint Form',
    description: 'Individual customer complaint submission form with detailed information and tracking',
    dynamicId: 'COMPLAINT_APP',
    icon: '📝',
    category: 'Customer Service'
  },
  'form-25': {
    id: 'form-25',
    name: 'Customer Complaint Resolution Form',
    description: 'Track and document resolution decisions for customer complaints with verification and approval',
    dynamicId: 'COMPLAINT_RESOLUTION',
    icon: '✅',
    category: 'Customer Service'
  },
  
  // Forms 26-50
  'form-26': {
    id: 'form-26',
    name: 'Meeting Attendance Form',
    description: 'Record meeting attendance, agenda, and minutes',
    dynamicId: 'MEETING_ATTENDANCE',
    icon: '👥',
    category: 'Administration'
  },
  'form-27': {
    id: 'form-27',
    name: 'Document Distribution Form',
    description: 'Track document distribution to various departments and individuals',
    dynamicId: 'DOC_DISTRIBUTION',
    icon: '📤',
    category: 'Document Control'
  },
  'form-28': {
    id: 'form-28',
    name: 'File Coding Form',
    description: 'Assign codes and classification to files for easy retrieval',
    dynamicId: 'FILE_CODING',
    icon: '#️⃣',
    category: 'Records Management'
  },
  'form-29': {
    id: 'form-29',
    name: 'Document Release Form',
    description: 'Authorize and track document release to external parties',
    dynamicId: 'DOC_RELEASE',
    icon: '📄',
    category: 'Document Control'
  },
  'form-30': {
    id: 'form-30',
    name: 'Record Disposal Form',
    description: 'Request and authorize disposal of records based on retention schedule',
    dynamicId: 'RECORD_DISPOSAL',
    icon: '🗑️',
    category: 'Records Management'
  },
  'form-31': {
    id: 'form-31',
    name: 'Communication Plan Form',
    description: 'Plan and schedule organizational communications',
    dynamicId: 'COMMUNICATION_PLAN',
    icon: '📢',
    category: 'Communication'
  },
  'form-32': {
    id: 'form-32',
    name: 'Management Decision Follow-up',
    description: 'Track implementation of management decisions and action items',
    dynamicId: 'MANAGEMENT_DECISION_FOLLOWUP',
    icon: '📋',
    category: 'Management'
  },
  'form-33': {
    id: 'form-33',
    name: 'QMS Monitoring Form',
    description: 'Monitor Quality Management System performance and metrics',
    dynamicId: 'QMS_MONITORING',
    icon: '📈',
    category: 'Quality Management'
  },
  'form-34': {
    id: 'form-34',
    name: 'Risk Evaluation Form',
    description: 'Evaluate identified risks and determine risk levels',
    dynamicId: 'RISK_EVALUATION',
    icon: '📊',
    category: 'Risk Management'
  },
  'form-35': {
    id: 'form-35',
    name: 'Risk Identification Form',
    description: 'Identify and document potential risks in organizational processes',
    dynamicId: 'RISK_IDENTIFICATION',
    icon: '🔎',
    category: 'Risk Management'
  },
  'form-36': {
    id: 'form-36',
    name: 'Risk Registration Form',
    description: 'Register and categorize identified risks in the risk register',
    dynamicId: 'RISK_REGISTRATION',
    icon: '📝',
    category: 'Risk Management'
  },
  'form-37': {
    id: 'form-37',
    name: 'Risk Summary Form',
    description: 'Summary report of organizational risks and mitigation status',
    dynamicId: 'RISK_SUMMARY',
    icon: '📑',
    category: 'Risk Management'
  },
  'form-38': {
    id: 'form-38',
    name: 'Service Follow-up Form',
    description: 'Follow up on service requests and track customer satisfaction',
    dynamicId: 'SERVICE_FOLLOWUP',
    icon: '📞',
    category: 'Service Management'
  },
  'form-39': {
    id: 'form-39',
    name: 'Order Acceptance Form',
    description: 'Accept and process customer orders with detailed specifications',
    dynamicId: 'ORDER_ACCEPTANCE',
    icon: '📥',
    category: 'Sales'
  },
  'form-40': {
    id: 'form-40',
    name: 'Order Modification Form',
    description: 'Request and track modifications to existing orders',
    dynamicId: 'ORDER_MODIFICATION',
    icon: '✏️',
    category: 'Sales'
  },
  'form-41': {
    id: 'form-41',
    name: 'Order Rejection Form',
    description: 'Document reasons for order rejection and communicate to customers',
    dynamicId: 'ORDER_REJECTION',
    icon: '❌',
    category: 'Sales'
  },
  'form-42': {
    id: 'form-42',
    name: 'Customer Requirement Registration',
    description: 'Register and track customer requirements and specifications',
    dynamicId: 'CUST_REQ_REGISTRATION',
    icon: '📋',
    category: 'Customer Service'
  },
  'form-43': {
    id: 'form-43',
    name: 'Customer Satisfaction Report',
    description: 'Report on customer satisfaction surveys and feedback',
    dynamicId: 'CUST_SATISFACTION_REPORT',
    icon: '😊',
    category: 'Customer Service'
  },
  'form-44': {
    id: 'form-44',
    name: 'Customer Survey Plan',
    description: 'Plan and schedule customer satisfaction surveys',
    dynamicId: 'CUST_SURVEY_PLAN',
    icon: '📊',
    category: 'Customer Service'
  },
  'form-45': {
    id: 'form-45',
    name: 'Service Realization Monitoring',
    description: 'Monitor service delivery and realization against requirements',
    dynamicId: 'SERVICE_REALIZATION_MONITORING',
    icon: '👀',
    category: 'Service Management'
  },
  'form-46': {
    id: 'form-46',
    name: 'Quality Objective Planning',
    description: 'Plan and set quality objectives for the organization',
    dynamicId: 'QUALITY_OBJECTIVE_PLANNING',
    icon: '🎯',
    category: 'Quality Management'
  },
  'form-47': {
    id: 'form-47',
    name: 'Quality Objective Evaluation',
    description: 'Evaluate achievement of quality objectives',
    dynamicId: 'QUALITY_OBJ_EVALUATION',
    icon: '📈',
    category: 'Quality Management'
  },
  'form-48': {
    id: 'form-48',
    name: 'Trainee Attendance Form',
    description: 'Record attendance and participation in training sessions',
    dynamicId: 'TRAINEE_ATTENDANCE',
    icon: '👨‍🎓',
    category: 'Training'
  },
  'form-49': {
    id: 'form-49',
    name: 'Document Records Index',
    description: 'Index and catalog document records for easy retrieval',
    dynamicId: 'DOC_RECORDS_INDEX',
    icon: '📑',
    category: 'Records Management'
  },
  'form-50': {
    id: 'form-50',
    name: 'Records Disposal Request',
    description: 'Request for records disposal with authorization and approval',
    dynamicId: 'RECORDS_DISPOSAL_REQ',
    icon: '🗑️',
    category: 'Records Management'
  },

  // Forms 51-64
  'form-51': {
    id: 'form-51',
    name: 'Supervisor Disciplinary Summons',
    description: 'Summons form for supervisors involved in disciplinary cases',
    dynamicId: 'DISCIPLINARY_SUMMONS_OFFICER',
    icon: '⚖️',
    category: 'Human Resources'
  },
  'form-52': {
    id: 'form-52',
    name: 'Meeting Notification Form',
    description: 'Form to notify about scheduled meetings',
    dynamicId: 'MEETING_NOTIFICATION',
    icon: '🔔',
    category: 'Administration'
  },
  'form-53': {
    id: 'form-53',
    name: 'Telephone Message Slip (A)',
    description: 'Telephone message slip form version A',
    dynamicId: 'TELEPHONE_SLIP_1',
    icon: '📞',
    category: 'Communication'
  },
  'form-54': {
    id: 'form-54',
    name: 'Disciplinary Witness Hearing',
    description: 'Witness hearing form for disciplinary cases',
    dynamicId: 'DISCIPLINARY_WITNESS_HEARING',
    icon: '👂',
    category: 'Human Resources'
  },
  'form-55': {
    id: 'form-55',
    name: 'Inter-Office Memo',
    description: 'Internal office memorandum form',
    dynamicId: 'INTER_OFFICE_MEMO',
    icon: '✉️',
    category: 'Communication'
  },
  'form-56': {
    id: 'form-56',
    name: 'Telephone Message Slip (B)',
    description: 'Telephone message slip form version B',
    dynamicId: 'TELEPHONE_SLIP_2',
    icon: '☎️',
    category: 'Communication'
  },
  'form-57': {
    id: 'form-57',
    name: 'Process Registration Form',
    description: 'Form to register organizational processes',
    dynamicId: 'PROCESS_REGISTRATION',
    icon: '⚙️',
    category: 'Process Management'
  },
  'form-58': {
    id: 'form-58',
    name: 'Communication Report Form',
    description: 'Form to report communication activities',
    dynamicId: 'COMMUNICATION_REPORT',
    icon: '📊',
    category: 'Communication'
  },
  'form-59': {
    id: 'form-59',
    name: 'Employee Disciplinary Summons',
    description: 'Summons form for employees in disciplinary cases',
    dynamicId: 'EMPLOYEE_DISCIPLINARY_SUMMONS',
    icon: '⚖️',
    category: 'Human Resources'
  },
  'form-60': {
    id: 'form-60',
    name: 'Complaint Submission Form',
    description: 'Form to submit complaints within the organization',
    dynamicId: 'COMPLAINT_SUBMISSION',
    icon: '📨',
    category: 'Complaint Management'
  },
  'form-61': {
    id: 'form-61',
    name: 'Complaint Defendant Summons',
    description: 'Summons form for defendants in complaint cases',
    dynamicId: 'COMPLAINT_DEFENDANT_SUMMONS',
    icon: '🏛️',
    category: 'Complaint Management'
  },
  'form-62': {
    id: 'form-62',
    name: 'Complaint Applicant Summons',
    description: 'Summons form for applicants in complaint cases',
    dynamicId: 'COMPLAINT_APPLICANT_SUMMONS',
    icon: '📜',
    category: 'Complaint Management'
  },
  'form-63': {
    id: 'form-63',
    name: 'Complaint Witness Summons',
    description: 'Summons form for witnesses in complaint cases',
    dynamicId: 'COMPLAINT_WITNESS_SUMMONS',
    icon: '📣',
    category: 'Complaint Management'
  },
  'form-64': {
    id: 'form-64',
    name: 'Complaint Witness Hearing',
    description: 'Witness hearing form for complaint cases',
    dynamicId: 'COMPLAINT_WITNESS_HEARING',
    icon: '👥',
    category: 'Complaint Management'
  }
};

// Generate forms from configuration
export const generateForms = (currentUser, handleBackFromCustomComponent, BACKEND_URL) => {
  const forms = [];
  
  // 1. Add ALL 64 dynamic forms to General category
  Object.entries(GENERAL_FORMS_MAP).forEach(([formId, config]) => {
    forms.push({
      id: formId,
      name: config.name,
      description: config.description,
      category: config.category,
      categoryGroup: 'general', // All dynamic forms go here
      icon: config.icon,
      priorityOptions: true,
      department: 'all',
      comingSoon: false,
      fields: [],
      config: {
        formId: formId,
        dynamicFormId: config.dynamicId,
        user: currentUser,
        onBack: handleBackFromCustomComponent,
        backendUrl: BACKEND_URL
      },
      component: createDynamicFormComponent(formId, config.dynamicId)
    });
  });
  
  // 2. Add a special "Dynamic Forms Tester" form
  forms.push({
    id: 'dynamic-forms-tester',
    name: 'Dynamic Forms Tester',
    description: 'Test all dynamic forms in one interface with sidebar navigation',
    category: 'Development',
    categoryGroup: 'general',
    icon: '🧪',
    priorityOptions: false,
    department: 'IT',
    comingSoon: false,
    fields: [],
    config: {
      user: currentUser,
      onBack: handleBackFromCustomComponent,
      backendUrl: BACKEND_URL
    },
    component: DynamicForms // Use the imported DynamicForms component
  });
  
  // 3. Add placeholder forms to other categories
  // HR Forms (coming soon)
  for (let i = 2; i <= 4; i++) {
    forms.push({
      id: `hr-form-${i}`,
      name: `HR Form ${i}`,
      description: `HR Form ${i} - Human resources and personnel management`,
      category: 'HR',
      categoryGroup: 'hr',
      icon: '👥',
      priorityOptions: i % 2 === 0,
      department: 'HR',
      comingSoon: true,
      fields: [],
      config: {
        id: `hr-form-${i}`,
        name: `HR Form ${i}`,
        description: `HR Form ${i} description`,
        user: currentUser,
        onBack: handleBackFromCustomComponent,
        backendUrl: BACKEND_URL
      },
      component: null
    });
  }
  
  // QA Forms (coming soon)
  for (let i = 2; i <= 4; i++) {
    forms.push({
      id: `qa-form-${i}`,
      name: `QA Form ${i}`,
      description: `QA Form ${i} - Quality assurance and testing form`,
      category: 'QA',
      categoryGroup: 'qa',
      icon: '✅',
      priorityOptions: true,
      department: 'QA',
      comingSoon: true,
      fields: [],
      config: {
        id: `qa-form-${i}`,
        name: `QA Form ${i}`,
        description: `QA Form ${i} description`,
        user: currentUser,
        onBack: handleBackFromCustomComponent,
        backendUrl: BACKEND_URL
      },
      component: null
    });
  }
  
  // AI Forms (coming soon)
  for (let i = 1; i <= 4; i++) {
    forms.push({
      id: `ai-form-${i}`,
      name: `AI Form ${i}`,
      description: `AI Form ${i} - Artificial intelligence and machine learning requests`,
      category: 'AI',
      categoryGroup: 'ai',
      icon: '🤖',
      priorityOptions: true,
      department: 'AI',
      comingSoon: true,
      fields: [],
      config: {
        id: `ai-form-${i}`,
        name: `AI Form ${i}`,
        description: `AI Form ${i} description`,
        user: currentUser,
        onBack: handleBackFromCustomComponent,
        backendUrl: BACKEND_URL
      },
      component: null
    });
  }
  
  // Finance Forms (coming soon)
  for (let i = 1; i <= 4; i++) {
    forms.push({
      id: `finance-form-${i}`,
      name: `Finance Form ${i}`,
      description: `Finance Form ${i} - Financial requests and budget approvals`,
      category: 'Finance',
      categoryGroup: 'finance',
      icon: '💰',
      priorityOptions: i % 2 === 0,
      department: 'Finance',
      comingSoon: true,
      fields: [],
      config: {
        id: `finance-form-${i}`,
        name: `Finance Form ${i}`,
        description: `Finance Form ${i} description`,
        user: currentUser,
        onBack: handleBackFromCustomComponent,
        backendUrl: BACKEND_URL
      },
      component: null
    });
  }
  
  // Security Forms (coming soon)
  for (let i = 1; i <= 3; i++) {
    forms.push({
      id: `security-form-${i}`,
      name: `Security Form ${i}`,
      description: `Security Form ${i} - Security and compliance forms`,
      category: 'Security',
      categoryGroup: 'security',
      icon: '🔒',
      priorityOptions: true,
      department: 'Security',
      comingSoon: true,
      fields: [],
      config: {
        id: `security-form-${i}`,
        name: `Security Form ${i}`,
        description: `Security Form ${i} description`,
        user: currentUser,
        onBack: handleBackFromCustomComponent,
        backendUrl: BACKEND_URL
      },
      component: null
    });
  }
  
  return forms;
};

// Create a dynamic form component wrapper
const createDynamicFormComponent = (formId, dynamicFormId) => {
  const DynamicFormWrapper = (props) => {
    const formDefinition = formDefinitions[dynamicFormId] || formDefinitions.DOC_CREATION;
    const formMetadata = FORM_CONFIG[dynamicFormId] || FORM_CONFIG.DOC_CREATION;
    const [formData, setFormData] = React.useState(props.existingData || props.duplicateData || {});
    
    const handleSubmit = (submitData) => {
      const submission = {
        formId,
        formType: formMetadata.formName,
        data: submitData,
        metadata: formMetadata,
        submittedAt: new Date().toISOString(),
        submittedBy: props.user?.employeeId || 'unknown',
        submittedByName: props.user?.name || 'Unknown User',
        status: 'submitted',
        priority: submitData.priority || 'medium'
      };
      
      // Save to localStorage
      const submissions = JSON.parse(localStorage.getItem('formSubmissions') || '[]');
      submissions.push(submission);
      localStorage.setItem('formSubmissions', JSON.stringify(submissions));
      
      // Show success notification
      if (window.showTempNotification) {
        window.showTempNotification(`${formMetadata.formName} submitted successfully!`, 'success');
      }
      
      // Return to dashboard
      if (props.config && props.config.onBack) {
        setTimeout(() => {
          props.config.onBack();
        }, 1500);
      }
      
      return submission;
    };
    
    return (
      <div className="dynamic-form-wrapper" style={{ backgroundColor: '#f8f9fa', minHeight: '100vh' }}>
        <DocumentHeader
          docTitle={formMetadata.docTitle}
          docNo={formMetadata.docNo}
          issueNo={formMetadata.issueNo}
          pageInfo={formMetadata.pageInfo}
        />
        
        <div className="form-content-wrapper" style={{ padding: '20px', maxWidth: '1200px', margin: '0 auto' }}>
          <FormRenderer
            formDefinition={formDefinition}
            formData={formData}
            setFormData={setFormData}
            onSubmit={handleSubmit}
            mode={props.editMode ? 'edit' : props.duplicateData ? 'duplicate' : 'create'}
            existingData={props.existingData}
            duplicateData={props.duplicateData}
            user={props.user}
          />
        </div>
        
        <FormFooter
          onCancel={() => {
            if (props.config?.onBack) {
              props.config.onBack();
            } else {
              window.history.back();
            }
          }}
          onSubmit={() => {
            // Trigger form submission through FormRenderer's submit
            const submitBtn = document.querySelector('.dynamic-form-wrapper .form-submit-button');
            if (submitBtn) {
              submitBtn.click();
            } else {
              // Fallback: manually trigger submission
              handleSubmit(formData);
            }
          }}
          submitText="Submit Form"
          showSaveDraft={formMetadata.allowDraft !== false}
        />
      </div>
    );
  };
  
  return DynamicFormWrapper;
};

// Filter forms based on category group and search
export const filterForms = (forms, selectedCategoryGroup, searchTerm) => {
  if (!selectedCategoryGroup) return [];
  
  return forms.filter(form => {
    const matchesCategoryGroup = form.categoryGroup === selectedCategoryGroup;
    const matchesSearch = searchTerm ? (
      form.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      form.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (form.category && form.category.toLowerCase().includes(searchTerm.toLowerCase()))
    ) : true;
    return matchesCategoryGroup && matchesSearch;
  });
};

// Sort forms by favorites
export const sortFormsByFavorites = (forms, favoriteForms) => {
  return [...forms].sort((a, b) => {
    const aIsFavorite = favoriteForms.includes(a.id);
    const bIsFavorite = favoriteForms.includes(b.id);
    const aIsComingSoon = a.comingSoon;
    const bIsComingSoon = b.comingSoon;
    
    if (aIsFavorite !== bIsFavorite) return aIsFavorite ? -1 : 1;
    if (aIsComingSoon !== bIsComingSoon) return aIsComingSoon ? 1 : -1;
    return a.name.localeCompare(b.name);
  });
};

// Handle form selection
export const handleFormSelect = (formConfig, setSelectedComponent, currentUser, handleBackFromCustomComponent, BACKEND_URL, showTempNotification) => {
  if (formConfig.comingSoon) {
    showTempNotification(`${formConfig.name} is coming soon!`, 'info');
    return;
  }
  
  if (formConfig.component) {
    document.body.classList.add('form-full-page-mode');
    
    setSelectedComponent({
      component: formConfig.component,
      config: {
        ...formConfig.config,
        formId: formConfig.id,
        user: currentUser,
        onBack: handleBackFromCustomComponent,
        backendUrl: BACKEND_URL
      },
      user: currentUser
    });
  } else {
    showTempNotification(`${formConfig.name} is not available yet!`, 'error');
  }
};

// Handle edit request
export const handleEditRequest = (request, availableForms, setSelectedComponent, currentUser, handleBackFromCustomComponent, BACKEND_URL, setShowRequestModal, showTempNotification) => {
  const formConfig = availableForms.find(f => f.id === request.formId);
  
  if (formConfig) {
    if (formConfig.component) {
      document.body.classList.add('form-full-page-mode');
      
      setSelectedComponent({
        component: formConfig.component,
        config: {
          ...formConfig.config,
          editMode: true,
          existingData: request.formData,
          requestId: request._id,
          formId: request.formId,
          user: currentUser,
          onBack: handleBackFromCustomComponent,
          backendUrl: BACKEND_URL
        },
        user: currentUser
      });
    } else {
      showTempNotification(`${formConfig.name} is coming soon!`, 'info');
    }
    setShowRequestModal(false);
  }
};

// Handle duplicate request
export const handleDuplicateRequest = (request, availableForms, setSelectedComponent, currentUser, handleBackFromCustomComponent, BACKEND_URL, setShowRequestModal, showTempNotification) => {
  const formConfig = availableForms.find(f => f.id === request.formId);
  
  if (formConfig) {
    if (formConfig.component) {
      document.body.classList.add('form-full-page-mode');
      
      setSelectedComponent({
        component: formConfig.component,
        config: {
          ...formConfig.config,
          duplicateData: request.formData,
          formId: request.formId,
          user: currentUser,
          onBack: handleBackFromCustomComponent,
          backendUrl: BACKEND_URL
        },
        user: currentUser
      });
    } else {
      showTempNotification(`${formConfig.name} is coming soon!`, 'info');
    }
    setShowRequestModal(false);
  }
};

// NEW: Handle draft continuation
export const handleDraftContinue = (draft, formConfig, setSelectedComponent, currentUser, handleBackFromCustomComponent, BACKEND_URL, showTempNotification) => {
  // Find the form configuration from availableForms
  const availableForm = formConfig; // formConfig should be passed from RequesterDashboard
  
  if (!availableForm) {
    showTempNotification('Form configuration not found for this draft', 'error');
    return;
  }
  
  if (availableForm.component) {
    document.body.classList.add('form-full-page-mode');
    
    // Create a wrapper component that passes draft data to the form
    const DynamicFormWithDraftData = (props) => {
      // Check if this is the DynamicForms component or a custom form
      if (availableForm.id === 'dynamic-forms-tester') {
        // For DynamicForms component, we need to pass initial data
        return (
          <DynamicForms 
            user={currentUser}
            onBack={handleBackFromCustomComponent}
            initialFormId={draft.formId}
            initialFormData={draft.formData}
          />
        );
      } else {
        // For custom form components
        const FormComponent = availableForm.component;
        return (
          <FormComponent 
            {...props}
            existingData={draft.formData}
            formId={draft.formId}
          />
        );
      }
    };
    
    setSelectedComponent({
      component: DynamicFormWithDraftData,
      config: {
        ...availableForm.config,
        draftData: draft.formData,
        formId: draft.formId,
        user: currentUser,
        onBack: handleBackFromCustomComponent,
        backendUrl: BACKEND_URL
      },
      user: currentUser
    });
    
    showTempNotification('Draft loaded. Continue editing...', 'info');
  } else {
    showTempNotification(`${availableForm.name} is not available yet!`, 'error');
  }
};

// Get form categories for filters
export const getFormCategories = (forms) => {
  const categories = [...new Set(forms.map(form => form.category))];
  return ['all', ...categories];
};

// Get most used forms
export const getMostUsedForms = (forms, requests) => {
  const formUsage = {};
  requests.forEach(request => {
    formUsage[request.formId] = (formUsage[request.formId] || 0) + 1;
  });
  
  return forms
    .map(form => ({
      ...form,
      usageCount: formUsage[form.id] || 0
    }))
    .filter(form => !form.comingSoon)
    .sort((a, b) => b.usageCount - a.usageCount)
    .slice(0, 5);
};

// Get form statistics from configuration
export const getFormStatistics = (forms) => {
  const availableForms = forms.filter(f => !f.comingSoon);
  
  return {
    total: forms.length,
    available: availableForms.length,
    comingSoon: forms.filter(f => f.comingSoon).length,
    categories: getFormCategories(forms)
  };
};

// Initialize favorite forms from localStorage
export const initializeFavoriteForms = (currentUser, setFavoriteForms) => {
  const savedFavorites = localStorage.getItem(`favorites_${currentUser.employeeId}`);
  if (savedFavorites) {
    setFavoriteForms(JSON.parse(savedFavorites));
  }
};

// Save favorite forms to localStorage
export const saveFavoriteForms = (currentUser, favoriteForms) => {
  localStorage.setItem(`favorites_${currentUser.employeeId}`, JSON.stringify(favoriteForms));
};

// Toggle favorite form
export const toggleFavorite = (formId, favoriteForms, setFavoriteForms, showTempNotification, e) => {
  e?.stopPropagation();
  if (favoriteForms.includes(formId)) {
    setFavoriteForms(favoriteForms.filter(id => id !== formId));
    showTempNotification('Removed from favorites', 'info');
  } else {
    setFavoriteForms([...favoriteForms, formId]);
    showTempNotification('Added to favorites', 'info');
  }
};

// Get forms for quick access
export const getQuickAccessForms = (forms, favoriteForms, count = 4) => {
  return forms
    .filter(form => !form.comingSoon || favoriteForms.includes(form.id))
    .slice(0, count);
};

// Default export
const FormManager = {
  categoryGroups,
  generateForms,
  filterForms,
  sortFormsByFavorites,
  handleFormSelect,
  handleEditRequest,
  handleDuplicateRequest,
  handleDraftContinue, // NEW: Add draft continuation
  getFormCategories,
  getMostUsedForms,
  getFormStatistics,
  initializeFavoriteForms,
  saveFavoriteForms,
  toggleFavorite,
  getQuickAccessForms,
  // Export the DynamicForms component for direct use
  DynamicForms
};

export default FormManager; 