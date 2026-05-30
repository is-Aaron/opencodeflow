/**
 * Audit Logger Tests
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

import { auditLogger } from '../utils/auditLogger.js';

// Mock fs to prevent actual file writes during tests
vi.mock('fs', () => ({
  default: {
    mkdirSync: vi.fn(),
    createWriteStream: vi.fn(() => ({
      write: vi.fn(),
      end: vi.fn(),
      on: vi.fn(),
    })),
    existsSync: vi.fn(() => true),
  },
  mkdirSync: vi.fn(),
  createWriteStream: vi.fn(() => ({
    write: vi.fn(),
    end: vi.fn(),
    on: vi.fn(),
  })),
  existsSync: vi.fn(() => true),
}));

// Mock the logger
vi.mock('../utils/logger.js', () => ({
  default: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
    getLogDir: vi.fn(() => '/tmp/logs'),
  },
}));

describe('AuditLogger', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('log', () => {
    it('should log audit events without throwing', () => {
      expect(() => {
        auditLogger.log({
          category: 'authentication',
          action: 'login',
          outcome: 'success',
          severity: 'info',
        });
      }).not.toThrow();
    });

    it('should accept different severity levels', () => {
      expect(() => {
        auditLogger.log({
          category: 'security_alert',
          action: 'brute_force_detected',
          outcome: 'blocked',
          severity: 'critical',
        });
      }).not.toThrow();

      expect(() => {
        auditLogger.log({
          category: 'authentication',
          action: 'failed_login',
          outcome: 'failure',
          severity: 'warning',
        });
      }).not.toThrow();
    });

    it('should accept actor information', () => {
      expect(() => {
        auditLogger.log({
          category: 'authentication',
          action: 'login',
          outcome: 'success',
          severity: 'info',
          actor: {
            type: 'user',
            id: 'user123',
            ip: '192.168.1.1',
          },
        });
      }).not.toThrow();
    });

    it('should accept target information', () => {
      expect(() => {
        auditLogger.log({
          category: 'data_access',
          action: 'read',
          outcome: 'success',
          severity: 'info',
          target: {
            type: 'workflow',
            id: 'wf-123',
          },
        });
      }).not.toThrow();
    });
  });

  describe('logAuth', () => {
    it('should log successful authentication', () => {
      expect(() => {
        auditLogger.logAuth('login', 'success', {
          type: 'user',
          id: 'user123',
          ip: '192.168.1.1',
        });
      }).not.toThrow();
    });

    it('should log failed authentication', () => {
      expect(() => {
        auditLogger.logAuth('login', 'failure', {
          type: 'user',
          ip: '192.168.1.1',
        });
      }).not.toThrow();
    });
  });

  describe('logSecurityAlert', () => {
    it('should log security alerts', () => {
      expect(() => {
        auditLogger.logSecurityAlert('brute_force_detected', 'critical', {
          type: 'api_key',
          ip: '192.168.1.1',
        });
      }).not.toThrow();
    });

    it('should handle different severity levels', () => {
      expect(() => {
        auditLogger.logSecurityAlert('rate_limit_exceeded', 'warning');
      }).not.toThrow();

      expect(() => {
        auditLogger.logSecurityAlert('suspicious_activity', 'info');
      }).not.toThrow();
    });
  });

  describe('logDataAccess', () => {
    it('should log data access events', () => {
      expect(() => {
        auditLogger.logDataAccess('read', {
          type: 'workflow',
          id: 'wf-123',
        });
      }).not.toThrow();
    });

    it('should include actor information', () => {
      expect(() => {
        auditLogger.logDataAccess(
          'modify',
          { type: 'workflow', id: 'wf-123' },
          { type: 'user', id: 'user123' }
        );
      }).not.toThrow();
    });
  });

  describe('logAuthzFailure', () => {
    it('should log authorization failures', () => {
      expect(() => {
        auditLogger.logAuthzFailure(
          'access_denied',
          { type: 'user', id: 'user123' },
          { type: 'workflow', id: 'wf-123' }
        );
      }).not.toThrow();
    });
  });
});
