import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  BrowserRouter as Router,
  Routes,
  Route,
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';

import { UI_ICONS } from '@workspace/shared';

import { ErrorBoundary } from './components/ErrorBoundary';
import { NotificationToast } from './components/NotificationToast';
import { RobotChat } from './components/RobotChat';
import WorkflowList from './components/WorkflowList';
import { ConfirmProvider, useConfirm } from './contexts/ConfirmContext';
import { SkillProvider } from './contexts/SkillContext';
import { UnsavedChangesProvider, useUnsavedChanges } from './contexts/UnsavedChangesContext';
import { WorkflowProvider } from './contexts/WorkflowContext';
import { WorkflowListProvider } from './contexts/WorkflowListContext';
import { RunningExecutionsProvider, useRunningExecutionsData } from './executions';
import {
  RaccoonWorkflowActionHandler,
  RaccoonWorkflowBanner,
  useWorkflowEventsSSE,
} from './features/raccoon';
import { useIsOnWorkflowEditor } from './hooks/useIsOnWorkflowEditor';
import './styles/App.css';
import './styles/executionHistoryShared.css';

const SIDEBAR_WIDTH_KEY = 'app-sidebar-width';
const SIDEBAR_COLLAPSED_KEY = 'app-sidebar-collapsed';
const SIDEBAR_MIN_WIDTH = 160;
const SIDEBAR_MAX_WIDTH = 320;
const SIDEBAR_DEFAULT_WIDTH = 180;

// =============================================================================
// Lazy-loaded Page Components (Code Splitting)
// =============================================================================

/**
 * Lazy load pages for code splitting
 * This reduces initial bundle size by loading pages on demand
 */
const WorkflowRouteHandler = lazy(() => import('./pages/WorkflowRouteHandler'));
const WorkflowEditor = lazy(() => import('./pages/WorkflowEditor'));
const SkillsPage = lazy(() => import('./pages/Skills'));
const McpPluginsPage = lazy(() => import('./pages/McpPlugins'));
const WorkflowsPage = lazy(() => import('./pages/Workflows'));
const ExecutorImagesPage = lazy(() => import('./pages/ExecutorImages/ExecutorImagesPage'));
const ExecutionHistoryPage = lazy(() => import('./pages/ExecutionHistory/ExecutionHistoryPage'));

const WorkflowLegacyRedirect = () => {
  const { id } = useParams();
  return <Navigate to={`/workflow/${id}/edit`} replace />;
};
/**
 * Preload functions for navigation prefetching
 */
const preloadFunctions = {
  '/workflow/new': () => import('./pages/WorkflowRouteHandler'),
  '/skills': () => import('./pages/Skills'),
  '/mcp-plugins': () => import('./pages/McpPlugins'),
  '/workflows': () => import('./pages/Workflows'),
  '/executor-images': () => import('./pages/ExecutorImages/ExecutorImagesPage'),
  '/execution-history': () => import('./pages/ExecutionHistory/ExecutionHistoryPage'),
} as const;

/**
 * Route definitions with labels
 */
const routes = [
  { path: '/workflow/new', label: 'Workflow Canvas' },
  { path: '/execution-history', label: 'Execution History' },
  { path: '/executor-images', label: 'Executor Images' },
  { path: '/workflows', label: 'Workflows' },
  { path: '/skills', label: 'Skills' },
  { path: '/mcp-plugins', label: 'MCP Plugins' },
] as const;

/**
 * Navigation Link with preload on hover and active state.
 * 离开画布（workflow editor）时若有未保存变更，弹出确认提示。
 */
function NavLink({ to, label }: { to: string; label: string }) {
  const location = useLocation();
  const navigate = useNavigate();
  const isOnWorkflowEditor = useIsOnWorkflowEditor();
  const { hasUnsavedChanges } = useUnsavedChanges();
  const { confirm } = useConfirm();
  const isWorkflowCanvasRoute =
    to === '/workflow/new' && location.pathname.startsWith('/workflow/');
  const isActive =
    location.pathname === to || location.pathname.startsWith(`${to}/`) || isWorkflowCanvasRoute;

  const handleMouseEnter = () => {
    const preloadFn = preloadFunctions[to as keyof typeof preloadFunctions];
    if (preloadFn) {
      preloadFn();
    }
  };

  const handleClick = async (e: React.MouseEvent) => {
    if (hasUnsavedChanges && isOnWorkflowEditor) {
      e.preventDefault();
      const ok = await confirm({
        title: 'Unsaved changes',
        message: 'You have unsaved changes. Leave without saving? Changes will be lost.',
        confirmLabel: 'Leave',
        cancelLabel: 'Stay',
        variant: 'danger',
      });
      if (ok) navigate(to);
    }
  };

  return (
    <Link
      to={to}
      onMouseEnter={handleMouseEnter}
      onClick={handleClick}
      className={isActive ? 'active' : ''}
    >
      {label}
    </Link>
  );
}

/**
 * 侧边栏运行中指示器的链接，离开画布时若有未保存变更则提示确认
 */
function RunningIndicatorLink({ count }: { count: number }) {
  const navigate = useNavigate();
  const isOnWorkflowEditor = useIsOnWorkflowEditor();
  const { hasUnsavedChanges } = useUnsavedChanges();
  const { confirm } = useConfirm();

  const handleClick = async (e: React.MouseEvent) => {
    window.dispatchEvent(new CustomEvent('app:refresh-running'));
    if (hasUnsavedChanges && isOnWorkflowEditor) {
      e.preventDefault();
      const ok = await confirm({
        title: 'Unsaved changes',
        message: 'You have unsaved changes. Leave without saving? Changes will be lost.',
        confirmLabel: 'Leave',
        cancelLabel: 'Stay',
        variant: 'danger',
      });
      if (ok) navigate('/execution-history');
    }
  };

  return (
    <Link
      to="/execution-history"
      className="sidebar-running"
      title="View running workflows"
      onClick={handleClick}
    >
      <span className="sidebar-running__dot" />
      {count} running
    </Link>
  );
}

/**
 * 侧边栏运行中指示器（数据来自 RunningExecutionsProvider 的全局轮询）
 */
function RunningIndicator() {
  const { count } = useRunningExecutionsData();

  if (count === 0) return null;

  return <RunningIndicatorLink count={count} />;
}

/**
 * Sidebar with navigation and workflow list
 */
function AppSidebar({
  collapsed,
  width,
  onToggle,
  onResizeStart,
  onResizeStartTouch,
}: {
  collapsed: boolean;
  width: number;
  onToggle: () => void;
  onResizeStart: (e: React.MouseEvent) => void;
  onResizeStartTouch: (e: React.TouchEvent) => void;
}) {
  const location = useLocation();
  const isWorkflowPage =
    location.pathname.startsWith('/workflow/') && location.pathname !== '/workflows';

  if (collapsed) {
    return (
      <div className="app-sidebar app-sidebar--collapsed">
        <button
          type="button"
          className="app-sidebar__toggle"
          onClick={onToggle}
          title="Show sidebar"
          aria-label="Show sidebar"
        >
          <span aria-hidden>{UI_ICONS.sidebarShow}</span>
        </button>
      </div>
    );
  }

  return (
    <>
      <nav className="app-sidebar" style={{ width, minWidth: width }}>
        <div className="app-sidebar__header">
          <button
            type="button"
            className="app-sidebar__toggle"
            onClick={onToggle}
            title="Hide sidebar"
            aria-label="Hide sidebar"
          >
            <span aria-hidden>{UI_ICONS.sidebarHide}</span>
          </button>
        </div>
        <div className="sidebar-nav">
          {routes.map(({ path, label }) => (
            <NavLink key={path} to={path} label={label} />
          ))}
        </div>
        <RunningIndicator />
        {isWorkflowPage && (
          <>
            <div className="sidebar-divider" />
            <WorkflowList />
          </>
        )}
      </nav>
      <div
        role="separator"
        aria-orientation="vertical"
        className="app-sidebar__resize-handle"
        onMouseDown={onResizeStart}
        onTouchStart={onResizeStartTouch}
        title="Drag to resize"
      />
    </>
  );
}

// =============================================================================
// Loading Fallback
// =============================================================================

const PageLoader = () => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '400px',
      color: '#666',
    }}
  >
    <div style={{ textAlign: 'center' }}>
      <div
        style={{
          width: '40px',
          height: '40px',
          margin: '0 auto 16px',
          border: '3px solid #f3f3f3',
          borderTop: '3px solid #3498db',
          borderRadius: '50%',
          animation: 'spin 1s linear infinite',
        }}
      />
      <p>Loading...</p>
    </div>
  </div>
);

/**
 * 按 pathname 区分 Suspense，切换路由时先进入 fallback，避免旧页与懒加载新页短暂叠在一起。
 */
function RoutedSuspenseRoutes() {
  const location = useLocation();
  return (
    <Suspense key={location.pathname} fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<Navigate to="/workflow/new" replace />} />
        <Route path="/workflow" element={<Navigate to="/workflow/new" replace />} />
        <Route path="/workflow/new" element={<WorkflowRouteHandler />} />
        <Route path="/workflow/:id" element={<WorkflowLegacyRedirect />} />
        <Route path="/workflow/:id/edit" element={<WorkflowEditor />} />
        <Route path="/workflows" element={<WorkflowsPage />} />
        <Route path="/executor-images" element={<ExecutorImagesPage />} />
        <Route path="/execution-history" element={<ExecutionHistoryPage />} />
        <Route path="/skills" element={<SkillsPage />} />
        <Route path="/mcp-plugins" element={<McpPluginsPage />} />
      </Routes>
    </Suspense>
  );
}

// =============================================================================
// Error Handler
// =============================================================================

/**
 * Error handler for global error boundary
 * Reports errors to tracking service
 */
function handleGlobalError(error: Error, errorInfo: React.ErrorInfo): void {
  // Log to console in development
  console.error('[Global Error]', error, errorInfo);

  // TODO: Send to error tracking service
  // Example: reportError(error, errorInfo);
}

// =============================================================================
// App Component
// =============================================================================

function App() {
  useWorkflowEventsSSE();

  const [sidebarWidth, setSidebarWidth] = useState(() => {
    if (typeof window === 'undefined') return SIDEBAR_DEFAULT_WIDTH;
    const stored = localStorage.getItem(SIDEBAR_WIDTH_KEY);
    const n = stored ? parseInt(stored, 10) : SIDEBAR_DEFAULT_WIDTH;
    return Number.isNaN(n)
      ? SIDEBAR_DEFAULT_WIDTH
      : Math.max(SIDEBAR_MIN_WIDTH, Math.min(SIDEBAR_MAX_WIDTH, n));
  });

  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
  });

  const hasUserInteractedRef = useRef(false);

  useEffect(() => {
    if (!hasUserInteractedRef.current) return;
    localStorage.setItem(SIDEBAR_WIDTH_KEY, String(sidebarWidth));
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, sidebarCollapsed ? '1' : '0');
  }, [sidebarWidth, sidebarCollapsed]);

  const resizeRef = useRef<{ startX: number; startWidth: number } | null>(null);

  const onToggle = useCallback(() => {
    hasUserInteractedRef.current = true;
    setSidebarCollapsed((c) => !c);
  }, []);

  const handleResizeStart = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
      resizeRef.current = { startX: e.clientX, startWidth: sidebarWidth };
    },
    [sidebarWidth]
  );

  const handleResizeStartTouch = useCallback(
    (e: React.TouchEvent) => {
      const touch = e.touches[0];
      if (!touch) return;
      e.preventDefault();
      hasUserInteractedRef.current = true;
      resizeRef.current = { startX: touch.clientX, startWidth: sidebarWidth };
    },
    [sidebarWidth]
  );

  useEffect(() => {
    const onMove = (clientX: number) => {
      if (!resizeRef.current) return;
      const delta = clientX - resizeRef.current.startX;
      const next = Math.max(
        SIDEBAR_MIN_WIDTH,
        Math.min(SIDEBAR_MAX_WIDTH, resizeRef.current.startWidth + delta)
      );
      setSidebarWidth(next);
    };
    const onMouseMove = (e: MouseEvent) => onMove(e.clientX);
    const onTouchMove = (e: TouchEvent) => {
      if (e.cancelable && resizeRef.current) e.preventDefault();
      const t = e.touches[0];
      if (t) onMove(t.clientX);
    };
    const onEnd = () => {
      if (resizeRef.current) {
        hasUserInteractedRef.current = true;
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      }
      resizeRef.current = null;
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onEnd);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onEnd);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, []);

  const sidebarProps = useMemo(
    () => ({
      collapsed: sidebarCollapsed,
      width: sidebarWidth,
      onToggle,
      onResizeStart: handleResizeStart,
      onResizeStartTouch: handleResizeStartTouch,
    }),
    [sidebarCollapsed, sidebarWidth, onToggle, handleResizeStart, handleResizeStartTouch]
  );

  return (
    <ErrorBoundary onError={handleGlobalError} showReset={true} resetText="Reload app">
      <Router
        future={{
          v7_startTransition: true,
          v7_relativeSplatPath: true,
        }}
      >
        <RunningExecutionsProvider>
          <WorkflowListProvider>
            <UnsavedChangesProvider>
              <ConfirmProvider>
                <WorkflowProvider>
                  <SkillProvider>
                    <div className="app">
                      <a href="#app-main-content" className="skip-link">
                        Skip to main content
                      </a>
                      <div className="app__body">
                        <main id="app-main-content" className="app-content" tabIndex={-1}>
                          <RaccoonWorkflowBanner />
                          <RaccoonWorkflowActionHandler />
                          <ErrorBoundary>
                            <RoutedSuspenseRoutes />
                          </ErrorBoundary>
                        </main>
                        <AppSidebar {...sidebarProps} />
                      </div>
                      <NotificationToast />
                      <RobotChat />
                    </div>
                  </SkillProvider>
                </WorkflowProvider>
              </ConfirmProvider>
            </UnsavedChangesProvider>
          </WorkflowListProvider>
        </RunningExecutionsProvider>
      </Router>
    </ErrorBoundary>
  );
}

export default App;
