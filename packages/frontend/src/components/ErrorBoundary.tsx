/**
 * Global Error Boundary Component
 * Catches JavaScript errors anywhere in the child component tree and displays a fallback UI
 */

import type { ErrorInfo, ReactNode } from 'react';
import React, { Component } from 'react';

import { CONTENT_BLOCK_ICONS } from '@workspace/shared';

// =============================================================================
// Types
// =============================================================================

interface ErrorBoundaryProps {
  /** Child components to render */
  children: ReactNode;
  /** Custom fallback UI to render when an error occurs */
  fallback?: ReactNode;
  /** Callback when an error is caught */
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
  /** Whether to show the reset button */
  showReset?: boolean;
  /** Custom reset button text */
  resetText?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

// =============================================================================
// Error Boundary Component
// =============================================================================

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    // Update state so the next render will show the fallback UI
    return { hasError: true, error };
  }

  override componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    // Log error to console in development
    console.error('ErrorBoundary caught an error:', error, errorInfo);

    // Update state with error info
    this.setState({ errorInfo });

    // Call optional error callback
    this.props.onError?.(error, errorInfo);

    // Report error to error tracking service (e.g., Sentry)
    this.reportError(error, errorInfo);
  }

  /**
   * Report error to tracking service
   */
  private reportError(error: Error, errorInfo: ErrorInfo): void {
    // TODO: Integrate with error tracking service
    // Example: Sentry.captureException(error, { extra: { componentStack: errorInfo.componentStack } });

    // For now, just log to console
    if (process.env.NODE_ENV === 'production') {
      // In production, you would send this to an error tracking service
      console.error('[Error Tracking]', {
        error: error.message,
        stack: error.stack,
        componentStack: errorInfo.componentStack,
        timestamp: new Date().toISOString(),
        url: window.location.href,
        userAgent: navigator.userAgent,
      });
    }
  }

  /**
   * Reset error state and try to re-render children
   */
  private handleReset = (): void => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
    });
  };

  /**
   * Reload the page
   */
  private handleReload = (): void => {
    window.location.reload();
  };

  override render(): ReactNode {
    const { hasError, error, errorInfo } = this.state;
    const { children, fallback, showReset = true, resetText = 'Retry' } = this.props;

    if (hasError) {
      // Render custom fallback if provided
      if (fallback) {
        return fallback;
      }

      // Render default error UI
      return (
        <div style={styles.container}>
          <div style={styles.content}>
            <div style={styles.icon}>{CONTENT_BLOCK_ICONS.warning}</div>
            <h1 style={styles.title}>Something went wrong</h1>
            <p style={styles.message}>
              The application encountered an unexpected error. We have logged the issue and will fix
              it as soon as possible.
            </p>

            {/* Error details (development only) */}
            {process.env.NODE_ENV !== 'production' && error && (
              <details style={styles.details}>
                <summary style={styles.summary}>Error details (development)</summary>
                <div style={styles.errorBox}>
                  <p style={styles.errorName}>
                    {error.name}: {error.message}
                  </p>
                  {error.stack && <pre style={styles.stackTrace}>{error.stack}</pre>}
                  {errorInfo?.componentStack && (
                    <>
                      <p style={styles.errorName}>Component stack:</p>
                      <pre style={styles.stackTrace}>{errorInfo.componentStack}</pre>
                    </>
                  )}
                </div>
              </details>
            )}

            {/* Action buttons */}
            <div style={styles.actions}>
              {showReset && (
                <button style={styles.primaryButton} onClick={this.handleReset}>
                  {resetText}
                </button>
              )}
              <button style={styles.secondaryButton} onClick={this.handleReload}>
                Reload page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return children;
  }
}

// =============================================================================
// Styles
// =============================================================================

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '100vh',
    padding: '20px',
    backgroundColor: '#f5f5f5',
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  },
  content: {
    maxWidth: '600px',
    padding: '40px',
    backgroundColor: 'white',
    borderRadius: '12px',
    boxShadow: '0 4px 20px rgba(0, 0, 0, 0.1)',
    textAlign: 'center',
  },
  icon: {
    fontSize: '64px',
    marginBottom: '20px',
  },
  title: {
    margin: '0 0 16px 0',
    fontSize: '28px',
    fontWeight: 600,
    color: '#333',
  },
  message: {
    margin: '0 0 24px 0',
    fontSize: '16px',
    color: '#666',
    lineHeight: 1.6,
  },
  details: {
    marginBottom: '24px',
    textAlign: 'left',
  },
  summary: {
    cursor: 'pointer',
    padding: '8px 12px',
    backgroundColor: '#f0f0f0',
    borderRadius: '4px',
    fontSize: '14px',
    color: '#666',
  },
  errorBox: {
    marginTop: '12px',
    padding: '16px',
    backgroundColor: '#fff5f5',
    borderRadius: '4px',
    border: '1px solid #ffccc7',
  },
  errorName: {
    margin: '0 0 8px 0',
    fontSize: '14px',
    fontWeight: 600,
    color: '#cf1322',
  },
  stackTrace: {
    margin: 0,
    padding: '12px',
    backgroundColor: '#fff1f0',
    borderRadius: '4px',
    fontSize: '12px',
    fontFamily: 'monospace',
    overflow: 'auto',
    maxHeight: '200px',
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
    color: '#a8071a',
  },
  actions: {
    display: 'flex',
    gap: '12px',
    justifyContent: 'center',
  },
  primaryButton: {
    padding: '12px 24px',
    backgroundColor: '#2563eb',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    fontSize: '16px',
    fontWeight: 500,
    cursor: 'pointer',
    transition: 'background-color 0.2s',
  },
  secondaryButton: {
    padding: '12px 24px',
    backgroundColor: 'white',
    color: '#666',
    border: '1px solid #d9d9d9',
    borderRadius: '8px',
    fontSize: '16px',
    fontWeight: 500,
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
};

// =============================================================================
// Exports
// =============================================================================

export default ErrorBoundary;

/**
 * Higher-order component to wrap a component with an ErrorBoundary
 */
export function withErrorBoundary<P extends object>(
  wrappedComponent: React.ComponentType<P>,
  errorBoundaryProps?: Omit<ErrorBoundaryProps, 'children'>
): React.FC<P> {
  const Component = wrappedComponent;
  const WithErrorBoundary: React.FC<P> = (props) => (
    <ErrorBoundary {...errorBoundaryProps}>
      <Component {...props} />
    </ErrorBoundary>
  );

  WithErrorBoundary.displayName = `withErrorBoundary(${Component.displayName || Component.name || 'Component'})`;

  return WithErrorBoundary;
}
