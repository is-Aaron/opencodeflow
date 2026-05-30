/**
 * Shared Constants
 *
 * This module contains all shared constants used across frontend and backend.
 * Centralizing constants here ensures consistency and prevents magic strings/numbers.
 */

// =============================================================================
// Error Codes
// =============================================================================

/**
 * Standardized error codes for API responses
 */
export const ERROR_CODES = {
  // General errors
  UNKNOWN_ERROR: 'UNKNOWN_ERROR',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  NOT_FOUND: 'NOT_FOUND',

  // Authentication errors
  AUTH_REQUIRED: 'AUTH_REQUIRED',
  AUTHENTICATION_ERROR: 'AUTHENTICATION_ERROR',

  // Request errors
  RATE_LIMIT_EXCEEDED: 'RATE_LIMIT_EXCEEDED',
  INVALID_REQUEST: 'INVALID_REQUEST',
  MISSING_REQUIRED_FIELD: 'MISSING_REQUIRED_FIELD',

  // Execution errors
  EXECUTION_FAILED: 'EXECUTION_FAILED',
  EXECUTION_TIMEOUT: 'EXECUTION_TIMEOUT',
  EXECUTION_CANCELLED: 'EXECUTION_CANCELLED',

  // CLI errors
  CLI_NOT_FOUND: 'CLI_NOT_FOUND',
  CLI_UNAVAILABLE: 'CLI_UNAVAILABLE',
  CLI_ERROR: 'CLI_ERROR',

  // Network errors
  NETWORK_ERROR: 'NETWORK_ERROR',
  REQUEST_TIMEOUT: 'REQUEST_TIMEOUT',

  // Workflow errors
  WORKFLOW_NOT_FOUND: 'WORKFLOW_NOT_FOUND',
  WORKFLOW_EXECUTION_FAILED: 'WORKFLOW_EXECUTION_FAILED',
  WORKFLOW_INVALID: 'WORKFLOW_INVALID',

  // Session errors
  SESSION_NOT_FOUND: 'SESSION_NOT_FOUND',
  SESSION_EXPIRED: 'SESSION_EXPIRED',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

// =============================================================================
// Model Configuration
// =============================================================================

/**
 * Default AI model used across the application (OpenCode provider/model format).
 * Change this value to update the default model everywhere.
 */
export const DEFAULT_MODEL = 'minimax/MiniMax-M2.7';

// =============================================================================
// API Configuration
// =============================================================================

/**
 * OpenCode CLI execution timeout configuration.
 * Used by workflow nodes, execute API, and opencode-cli-sdk.
 */
export const OPENCODE_CLI_TIMEOUT = {
  /** Default timeout in milliseconds (15 minutes) */
  DEFAULT_MS: 900000,
  /** Minimum allowed timeout in milliseconds (1 second) */
  MIN_MS: 1000,
  /** Maximum allowed timeout in milliseconds (1 hour) */
  MAX_MS: 3600000,
} as const;

/**
 * API configuration constants
 */
export const API_CONFIG = {
  /** API version */
  VERSION: 'v1',
  /** Default timeout in milliseconds (same as OPENCODE_CLI_TIMEOUT.DEFAULT_MS) */
  DEFAULT_TIMEOUT: OPENCODE_CLI_TIMEOUT.DEFAULT_MS,
  /** Maximum request body size */
  MAX_BODY_SIZE: '10mb',
  /** Default pagination limit */
  DEFAULT_PAGE_LIMIT: 20,
  /** Maximum pagination limit */
  MAX_PAGE_LIMIT: 100,
} as const;

// =============================================================================
// Rate Limiting
// =============================================================================

/**
 * Rate limiting configuration
 */
export const RATE_LIMIT_CONFIG = {
  /** Time window in milliseconds */
  WINDOW_MS: 15 * 60 * 1000, // 15 minutes
  /** Maximum requests in production */
  MAX_REQUESTS_PROD: 100,
  /** Maximum requests in development */
  MAX_REQUESTS_DEV: 1000,
} as const;

// =============================================================================
// Security
// =============================================================================

// =============================================================================
// Storage Keys
// =============================================================================

/**
 * Storage key constants for localStorage/sessionStorage
 */
export const STORAGE_KEYS = {
  /** Storage mode preference */
  STORAGE_MODE: 'opencode_storage_mode',
  /** Session history prefix */
  SESSION_PREFIX: 'opencode-session-',
} as const;

// =============================================================================
// HTTP Headers
// =============================================================================

/**
 * HTTP header constants
 */
export const HEADERS = {
  /** Execution context ID header */
  CONTEXT_ID: 'X-Context-Id',
  /** Request ID header */
  REQUEST_ID: 'X-Request-Id',
  /** Content-Type header */
  CONTENT_TYPE: 'Content-Type',
} as const;

// =============================================================================
// Execution Modes
// =============================================================================

/**
 * OpenCode CLI execution modes
 */
export const EXECUTION_MODES = {
  /** Plan mode - read-only analysis */
  PLAN: 'plan',
  /** Ask mode - Q&A mode */
  ASK: 'ask',
} as const;

export type ExecutionMode = (typeof EXECUTION_MODES)[keyof typeof EXECUTION_MODES];

// =============================================================================
// Sandbox Modes
// =============================================================================

/**
 * Sandbox mode options
 */
export const SANDBOX_MODES = {
  ENABLED: 'enabled',
  DISABLED: 'disabled',
} as const;

export type SandboxMode = (typeof SANDBOX_MODES)[keyof typeof SANDBOX_MODES];

// =============================================================================
// Node Types
// =============================================================================

/**
 * Workflow node types
 */
export const NODE_TYPES = {
  OPENCODE_CLI: 'opencodeCli',
  CONDITION: 'condition',
  LOOP: 'loop',
  START: 'start',
} as const;

export type NodeType = (typeof NODE_TYPES)[keyof typeof NODE_TYPES];

// =============================================================================
// Node Icons
// =============================================================================

/**
 * Default icon for each node type (idle/not-running state)
 */
export const NODE_TYPE_ICONS = {
  [NODE_TYPES.START]: '🚀',
  [NODE_TYPES.OPENCODE_CLI]: '🦊',
  [NODE_TYPES.CONDITION]: '❓',
  [NODE_TYPES.LOOP]: '🔄',
} as const;

/** Fallback icon when node type is unknown */
export const FALLBACK_NODE_ICON = '📋';

/**
 * Icon for node execution status
 */
export const NODE_STATUS_ICONS = {
  running: '⚙️',
  success: '✅',
  error: '❌',
  skipped: '⏭️',
  idle: '⏸️',
  unknown: '❓',
} as const;

/**
 * Icons for result panel meta fields (exit code, duration, session)
 */
export const META_FIELD_ICONS = {
  exitCode: '🔢',
  duration: '⏱️',
  executionTime: '⏱',
  session: '🔑',
} as const;

/**
 * Icons for content blocks (output, error, logs empty, logs section, warning)
 */
export const CONTENT_BLOCK_ICONS = {
  output: '📤',
  error: '⚠️',
  logsEmpty: '📝',
  logs: '📋',
  warning: '⚠️',
} as const;

/**
 * Icons for log levels (error, warn, info)
 */
export const LOG_LEVEL_ICONS = {
  error: '✕',
  warn: '⚠',
  info: 'ℹ',
} as const;

/**
 * Condition node result icons (when status is success)
 */
export const CONDITION_RESULT_ICONS = {
  true: '✓ True',
  false: '✗ False',
} as const;

// =============================================================================
// UI Icons (remove, copy, etc.)
// =============================================================================

export const UI_ICONS = {
  remove: '✕',
  copy: '📋',
  copied: '✓',
  inherit: '⬆️',
  nodeId: '🆔',
  /** Accordion: collapsed state (click to expand) */
  expandRight: '▶',
  /** Accordion: expanded state (click to collapse) */
  expandDown: '▼',
  /** Sidebar: show when hidden */
  sidebarShow: '▶',
  /** Sidebar: hide when visible */
  sidebarHide: '◀',
} as const;

// =============================================================================
// File / Reference Type Icons
// =============================================================================

export const FILE_TYPE_ICONS = {
  file: '📄',
  media: '🖼️',
  skill: '🧩',
  directory: '📁',
} as const;

// =============================================================================
// Section Icons (result panel section headers)
// =============================================================================

export const SECTION_ICONS = {
  variables: '🔧',
  files: '📝',
  header: '📊',
} as const;

// =============================================================================
// CLI Output View Icons
// =============================================================================

export const CLI_OUTPUT_ICONS = {
  response: '💬',
  thinking: '💭',
  toolCall: '🔧',
  raw: '📄',
} as const;

// =============================================================================
// Empty State Icons
// =============================================================================

export const EMPTY_STATE_ICONS = {
  noOutput: '📭',
  noWorkflows: '🚀',
} as const;

// =============================================================================
// Misc Icons
// =============================================================================

export const MISC_ICONS = {
  sessionLink: '🔗',
} as const;

/** Visibility toggle (show/hide password, API key) */
export const VISIBILITY_ICONS = {
  hide: '🙈',
  show: '👁️',
} as const;

/** Toolbar action icons */
export const TOOLBAR_ICONS = {
  add: '➕',
  execute: '▶️',
  executeDownstream: '⏩',
  delete: '🗑️',
  exportNodes: '📦',
  import: '📥',
  run: '🚀',
  save: '💾',
  saveAs: '📄',
  exportWorkflow: '📤',
  mergeImport: '📎',
  clear: '🗑️',
} as const;

/** Workflow header / list icons */
export const WORKFLOW_ICONS = {
  workflow: '📋',
} as const;

/** Security tips icons */
export const SECURITY_TIPS_ICONS = {
  lock: '🔒',
  noShare: '🚫',
  rotate: '🔄',
  warning: '⚠️',
} as const;

// =============================================================================
// Node Status
// =============================================================================

/**
 * Node execution status
 */
export const NODE_STATUS = {
  IDLE: 'idle',
  RUNNING: 'running',
  SUCCESS: 'success',
  ERROR: 'error',
  SKIPPED: 'skipped',
} as const;

export type NodeStatus = (typeof NODE_STATUS)[keyof typeof NODE_STATUS];

// =============================================================================
// Edge Types
// =============================================================================

/**
 * Workflow edge types
 */
export const EDGE_TYPES = {
  NORMAL: 'normal',
  CONDITIONAL: 'conditional',
  LOOP_BODY: 'loop_body',
  LOOP_EXIT: 'loop_exit',
} as const;

export type EdgeType = (typeof EDGE_TYPES)[keyof typeof EDGE_TYPES];
