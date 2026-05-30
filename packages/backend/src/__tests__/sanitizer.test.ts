/**
 * 输入清理工具测试
 *
 * Tests for sanitizer utilities that provide XSS protection
 * and input validation functionality.
 */

import { describe, it, expect } from 'vitest';

import { sanitizeString, sanitizePath, containsPotentialInjection } from '../utils/sanitizer.js';

describe('Sanitizer Utils', () => {
  describe('sanitizeString', () => {
    it('should remove script tags and their content', () => {
      const result = sanitizeString('  <script>alert(1)</script>  ');
      expect(result).not.toContain('<script>');
      expect(result).not.toContain('alert(1)');
    });

    it('should remove null bytes', () => {
      expect(sanitizeString('hello\x00world')).toBe('helloworld');
    });

    it('should remove javascript: protocol', () => {
      const result = sanitizeString('javascript:alert(1)');
      expect(result).not.toContain('javascript:');
    });

    it('should remove on* event handlers', () => {
      const result = sanitizeString('<div onclick="alert(1)">test</div>');
      expect(result).not.toContain('onclick');
    });

    it('should trim whitespace', () => {
      expect(sanitizeString('  hello  ')).toBe('hello');
    });
  });

  describe('sanitizePath', () => {
    it('should remove directory traversal attempts', () => {
      expect(sanitizePath('../../../etc/passwd')).toBe('etc/passwd');
    });

    it('should normalize backslashes to forward slashes', () => {
      expect(sanitizePath('path\\to\\file')).toBe('path/to/file');
    });

    it('should remove null bytes', () => {
      expect(sanitizePath('file.txt\x00.exe')).toBe('file.txt.exe');
    });

    it('should remove multiple consecutive slashes', () => {
      expect(sanitizePath('path///to//file')).toBe('path/to/file');
    });

    it('should handle empty paths', () => {
      expect(sanitizePath('')).toBe('');
    });
  });

  describe('containsPotentialInjection', () => {
    it('should detect XSS patterns with script tags', () => {
      expect(containsPotentialInjection('<script>alert(1)</script>')).toBe(true);
    });

    it('should detect javascript: protocol', () => {
      expect(containsPotentialInjection('javascript:alert(1)')).toBe(true);
    });

    it('should detect on* event handlers', () => {
      expect(containsPotentialInjection('<img onerror=alert(1)>')).toBe(true);
    });

    it('should detect template injection patterns', () => {
      expect(containsPotentialInjection('{{constructor.constructor}}')).toBe(true);
      expect(containsPotentialInjection('${process.env.SECRET}')).toBe(true);
    });

    it('should detect dangerous HTML elements', () => {
      expect(containsPotentialInjection('<iframe src="evil">')).toBe(true);
      expect(containsPotentialInjection('<object data="evil">')).toBe(true);
      expect(containsPotentialInjection('<embed src="evil">')).toBe(true);
    });

    it('should not flag normal content', () => {
      expect(containsPotentialInjection('Hello, this is a normal message')).toBe(false);
      expect(containsPotentialInjection('Please analyze the code in src/index.ts')).toBe(false);
    });
  });
});
