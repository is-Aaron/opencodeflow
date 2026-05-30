/**
 * 判断当前是否在画布编辑页（/workflow/:id）
 * 用于离开画布时是否需要提示保存
 */
import { useLocation } from 'react-router-dom';

export function useIsOnWorkflowEditor(): boolean {
  const location = useLocation();

  return /^\/workflow\/[^/]+\/edit$/.test(location.pathname);
}
