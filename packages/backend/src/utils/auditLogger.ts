/**
 * Audit Logger - Security Event Logging
 *
 * Provides structured logging for security-sensitive operations:
 * - Authentication events (login, logout)
 * - Authorization events (access denied, permission changes)
 * - Data access events (sensitive data access, modifications)
 * - Security alerts (suspicious activity, rate limit violations)
 */

import fs from 'fs';
import path from 'path';

import logger from './logger.js';

// =============================================================================
// Types
// =============================================================================

/** Audit event categories */
export type AuditCategory =
  | 'authentication'
  | 'authorization'
  | 'data_access'
  | 'data_modification'
  | 'security_alert'
  | 'admin_action'
  | 'system';

/** Audit event severity levels */
export type AuditSeverity = 'info' | 'warning' | 'critical';

/** Audit event outcome */
export type AuditOutcome = 'success' | 'failure' | 'blocked';

/** Audit event data */
export interface AuditEvent {
  /** Event timestamp */
  timestamp: string;
  /** Event category */
  category: AuditCategory;
  /** Specific action performed */
  action: string;
  /** Event outcome */
  outcome: AuditOutcome;
  /** Severity level */
  severity: AuditSeverity;
  /** User/Actor information */
  actor?: {
    type: 'user' | 'system' | 'api_key';
    id?: string;
    ip?: string;
    userAgent?: string;
  };
  /** Target resource */
  target?: {
    type: string;
    id?: string;
    name?: string;
  };
  /** Request information */
  request?: {
    id?: string;
    method?: string;
    path?: string;
    query?: Record<string, unknown>;
  };
  /** Additional context */
  context?: Record<string, unknown>;
  /** Error details if applicable */
  error?: {
    code?: string;
    message?: string;
  };
}

// =============================================================================
// Audit Logger Implementation
// =============================================================================

class AuditLogger {
  private logDir: string;
  private auditLogPath: string;
  private writeStream: fs.WriteStream | null = null;

  constructor() {
    this.logDir = path.join(process.cwd(), 'logs', 'audit');
    this.auditLogPath = path.join(this.logDir, 'audit.log');
    this.ensureLogDirectory();
  }

  /**
   * Ensure audit log directory exists
   */
  private ensureLogDirectory(): void {
    try {
      fs.mkdirSync(this.logDir, { recursive: true });
    } catch {
      // Directory may already exist
    }
  }

  /**
   * Get or create write stream for audit log
   */
  private getWriteStream(): fs.WriteStream {
    if (!this.writeStream) {
      this.writeStream = fs.createWriteStream(this.auditLogPath, {
        flags: 'a',
        encoding: 'utf8',
      });
    }
    return this.writeStream;
  }

  /**
   * Write audit event to log file
   */
  private writeToFile(event: AuditEvent): void {
    try {
      const stream = this.getWriteStream();
      stream.write(`${JSON.stringify(event)}\n`);
    } catch (error) {
      console.error('Failed to write audit log:', error);
    }
  }

  /**
   * Log an audit event
   */
  log(event: Omit<AuditEvent, 'timestamp'>): void {
    const fullEvent: AuditEvent = {
      ...event,
      timestamp: new Date().toISOString(),
    };

    // Log to main logger as well
    const logLevel =
      event.severity === 'critical' ? 'error' : event.severity === 'warning' ? 'warn' : 'info';

    logger[logLevel](
      'Audit',
      `[${event.category}] ${event.action} - ${event.outcome}`,
      fullEvent.context
    );

    // Write to dedicated audit log file
    this.writeToFile(fullEvent);

    // For critical events, also output to console
    if (event.severity === 'critical') {
      console.error('[AUDIT CRITICAL]', fullEvent);
    }
  }

  // =========================================================================
  // Convenience Methods
  // =========================================================================

  /**
   * Log authentication event
   */
  logAuth(
    action: string,
    outcome: AuditOutcome,
    actor?: AuditEvent['actor'],
    context?: Record<string, unknown>
  ): void {
    this.log({
      category: 'authentication',
      action,
      outcome,
      severity: outcome === 'failure' ? 'warning' : 'info',
      actor,
      context,
    });
  }

  /**
   * Log authorization failure
   */
  logAuthzFailure(
    action: string,
    actor?: AuditEvent['actor'],
    target?: AuditEvent['target'],
    context?: Record<string, unknown>
  ): void {
    this.log({
      category: 'authorization',
      action,
      outcome: 'blocked',
      severity: 'warning',
      actor,
      target,
      context,
    });
  }

  /**
   * Log data access
   */
  logDataAccess(
    action: string,
    target: AuditEvent['target'],
    actor?: AuditEvent['actor'],
    context?: Record<string, unknown>
  ): void {
    this.log({
      category: 'data_access',
      action,
      outcome: 'success',
      severity: 'info',
      actor,
      target,
      context,
    });
  }

  /**
   * Log security alert
   */
  logSecurityAlert(
    action: string,
    severity: AuditSeverity,
    actor?: AuditEvent['actor'],
    context?: Record<string, unknown>,
    error?: AuditEvent['error']
  ): void {
    this.log({
      category: 'security_alert',
      action,
      outcome: 'blocked',
      severity,
      actor,
      context,
      error,
    });
  }

  /**
   * Log rate limit violation
   */
  logRateLimitViolation(ip: string, path: string, requestId?: string): void {
    this.log({
      category: 'security_alert',
      action: 'rate_limit_exceeded',
      outcome: 'blocked',
      severity: 'warning',
      actor: {
        type: 'user',
        ip,
      },
      request: {
        id: requestId,
        path,
      },
    });
  }

  /**
   * Log suspicious input detected
   */
  logSuspiciousInput(field: string, ip?: string, path?: string, requestId?: string): void {
    this.log({
      category: 'security_alert',
      action: 'suspicious_input_detected',
      outcome: 'blocked',
      severity: 'warning',
      actor: {
        type: 'user',
        ip,
      },
      request: {
        id: requestId,
        path,
      },
      context: {
        field,
      },
    });
  }

  /**
   * Log command execution
   */
  logCommandExecution(
    command: string,
    outcome: AuditOutcome,
    actor?: AuditEvent['actor'],
    context?: Record<string, unknown>
  ): void {
    this.log({
      category: 'data_modification',
      action: 'command_execution',
      outcome,
      severity: outcome === 'failure' ? 'warning' : 'info',
      actor,
      context: {
        ...context,
        command: command.substring(0, 100), // Truncate for security
      },
    });
  }

  /**
   * Close write stream
   */
  close(): void {
    if (this.writeStream) {
      this.writeStream.end();
      this.writeStream = null;
    }
  }

  /**
   * Get audit log file path
   */
  getAuditLogPath(): string {
    return this.auditLogPath;
  }
}

// =============================================================================
// Export Singleton
// =============================================================================

export const auditLogger = new AuditLogger();
export default auditLogger;
