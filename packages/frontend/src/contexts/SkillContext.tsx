/**
 * Skill Context
 *
 * 提供 Skill 列表的全局状态。
 * 侧边栏和 Skill 管理页面都通过此 Context 同步数据。
 */

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from 'react';

import { getSkills, type SkillSummary } from '../services/skillApi';

// =============================================================================
// Types
// =============================================================================

interface SkillContextType {
  /** Skill 列表 */
  skills: SkillSummary[];
  /** Skills 存储目录的绝对路径（由后端返回） */
  skillsBasePath: string;
  /** 是否正在加载 */
  loading: boolean;
  /** 错误信息 */
  error: string | null;
  /** 刷新 Skill 列表（从后端重新加载） */
  refreshSkills: () => void;
}

// =============================================================================
// Context
// =============================================================================

const SkillContext = createContext<SkillContextType>({
  skills: [],
  skillsBasePath: '',
  loading: false,
  error: null,
  refreshSkills: () => {},
});

/**
 * 获取 Skill Context
 */
export const useSkills = () => useContext(SkillContext);

/**
 * Skill Provider
 * 应包裹在 Router 内，使所有页面组件都能访问
 */
export const SkillProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [skills, setSkills] = useState<SkillSummary[]>([]);
  const [skillsBasePath, setSkillsBasePath] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const refreshSkills = useCallback(() => {
    // 取消上一个进行中的请求
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);

    getSkills(controller.signal)
      .then(({ skills, basePath }) => {
        if (!controller.signal.aborted) {
          setSkills(skills);
          if (basePath) setSkillsBasePath(basePath);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const message = err instanceof Error ? err.message : 'Failed to load Skills';
        setError(message);
        console.error('[Skill] Failed to load skills:', err);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
  }, []);

  // 初始加载 + 卸载清理
  useEffect(() => {
    refreshSkills();
    return () => {
      abortRef.current?.abort();
    };
  }, [refreshSkills]);

  const contextValue = useMemo(
    () => ({ skills, skillsBasePath, loading, error, refreshSkills }),
    [skills, skillsBasePath, loading, error, refreshSkills]
  );

  return <SkillContext.Provider value={contextValue}>{children}</SkillContext.Provider>;
};
