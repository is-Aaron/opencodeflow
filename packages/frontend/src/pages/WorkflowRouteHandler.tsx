/**
 * /workflow 路径分发：
 * - 无参数 -> WorkflowEmpty（不打开画布）
 */
import WorkflowEmpty from './WorkflowEmpty';

export default function WorkflowRouteHandler() {
  return <WorkflowEmpty />;
}
