/**
 * 后端常量定义
 *
 * Re-exports shared constants from @workspace/shared for backward compatibility.
 * All constants are now centralized in the shared package.
 */

// Re-export all constants from shared package
export {
  // Storage keys
  STORAGE_KEYS,

  // API configuration
  API_CONFIG,

  // Rate limiting
  RATE_LIMIT_CONFIG,

  // Error codes
  ERROR_CODES,
  type ErrorCode,

  // HTTP Headers
  HEADERS,

  // Execution modes
  EXECUTION_MODES,
  type ExecutionMode,

  // Sandbox modes
  SANDBOX_MODES,
  type SandboxMode,

  // Node types
  NODE_TYPES,
  type NodeType,

  // Node status
  NODE_STATUS,
  type NodeStatus,

  // Edge types
  EDGE_TYPES,
  type EdgeType,
} from '@workspace/shared';
