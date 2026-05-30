/**
 * 全局通知 Toast 组件
 *
 * 以非模态方式展示通知，不会抢占其他应用的焦点（与 alert 不同）。
 * 适用于执行结果、保存成功等提示。
 */

import { useNotifications, useUIStore } from '../stores/uiStore';

import type { UINotification } from '../stores/uiStore';

import './NotificationToast.css';

const TYPE_ICONS: Record<UINotification['type'], string> = {
  success: '✓',
  error: '✕',
  warning: '⚠',
  info: 'ℹ',
};

export function NotificationToast() {
  const notifications = useNotifications();
  const removeNotification = useUIStore((s) => s.removeNotification);

  if (notifications.length === 0) return null;

  return (
    <div className="notification-toast-container" aria-live="polite" aria-atomic="true">
      {notifications.map((n) => (
        <ToastItem key={n.id} notification={n} onClose={() => removeNotification(n.id)} />
      ))}
    </div>
  );
}

function ToastItem({
  notification,
  onClose,
}: {
  notification: UINotification;
  onClose: () => void;
}) {
  return (
    <div className={`notification-toast notification-toast--${notification.type}`} role="status">
      <span className="notification-toast__icon">{TYPE_ICONS[notification.type]}</span>
      <div className="notification-toast__content">
        <div className="notification-toast__title">{notification.title}</div>
        {notification.message && (
          <div className="notification-toast__message">{notification.message}</div>
        )}
      </div>
      <button
        type="button"
        className="notification-toast__close"
        onClick={onClose}
        aria-label="Close"
      >
        ×
      </button>
    </div>
  );
}
