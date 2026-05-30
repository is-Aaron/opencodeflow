/**
 * Commitlint 配置
 * 强制执行 Conventional Commits 规范
 *
 * 格式: type(scope?): subject
 *
 * type 类型:
 *   - feat: 新功能
 *   - fix: 修复 bug
 *   - docs: 文档更新
 *   - style: 代码格式化（不影响功能）
 *   - refactor: 重构代码
 *   - perf: 性能优化
 *   - test: 测试相关
 *   - build: 构建配置
 *   - ci: CI/CD 配置
 *   - chore: 其他杂项
 *   - revert: 回滚提交
 */

export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    // 类型必须是以下之一
    'type-enum': [
      2,
      'always',
      [
        'feat', // 新功能
        'fix', // 修复
        'docs', // 文档
        'style', // 格式
        'refactor', // 重构
        'perf', // 性能
        'test', // 测试
        'build', // 构建
        'ci', // CI
        'chore', // 杂项
        'revert', // 回滚
      ],
    ],
    // 类型小写
    'type-case': [2, 'always', 'lower-case'],
    // 类型不能为空
    'type-empty': [2, 'never'],
    // 主题不能为空
    'subject-empty': [2, 'never'],
    // 主题最大长度 100
    'subject-max-length': [2, 'always', 100],
    // 主题句首字母小写
    'subject-case': [0],
    // 主题不以句号结尾
    'subject-full-stop': [2, 'never', '.'],
    // 头部最大长度 120
    'header-max-length': [2, 'always', 120],
    // 正文每行最大长度
    'body-max-line-length': [2, 'always', 200],
  },
};
