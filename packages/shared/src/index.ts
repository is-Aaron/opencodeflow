/**
 * @workspace/shared - Shared utilities, types, constants, and schemas for the monorepo
 */

// Constants
export * from './constants/index.js';

// Types
export * from './types/index.js';

// Error types (classes and guards from errors.ts)
export {
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ExecutionError,
  TimeoutError,
  RateLimitError,
  CliError,
  WorkflowError,
  SessionError,
  isAppError,
  isOperationalError,
  toAppError,
} from './types/errors.js';

// Schemas
export * from './schemas/index.js';

// ID generator
export { generateId, nanoid } from './idGenerator.js';
