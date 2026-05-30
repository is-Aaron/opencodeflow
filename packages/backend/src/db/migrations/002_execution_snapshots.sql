-- 执行快照表（方案 B：元数据 + Payload 分离）
-- 幂等可重复执行（IF NOT EXISTS）

-- 元数据表：轻量，用于列表、筛选、统计
CREATE TABLE IF NOT EXISTS execution_snapshots (
  id              VARCHAR(256)  NOT NULL PRIMARY KEY COMMENT 'execution_id，与运行时一致',
  workflow_id     VARCHAR(256)  NULL     COMMENT '工作流 ID，inline 执行时可能为空',
  workflow_name   VARCHAR(256)  NOT NULL,
  source          VARCHAR(32)   NOT NULL DEFAULT 'manual' COMMENT 'manual|api',
  success         TINYINT       NOT NULL,
  total_duration_ms INT         NOT NULL,
  executed_nodes  JSON         NOT NULL COMMENT '["node-a","node-b"]',
  failed_nodes    JSON         NOT NULL COMMENT '[]',
  skipped_nodes   JSON         NOT NULL COMMENT '["node-c"]',
  start_node_id   VARCHAR(256)  NULL     COMMENT '若有指定起始节点',
  started_at      DATETIME(3)  NOT NULL,
  finished_at     DATETIME(3)  NOT NULL,
  created_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_workflow_finished (workflow_id, finished_at DESC),
  INDEX idx_finished_at (finished_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='执行快照元数据';

-- Payload 表：完整 context，供详情查看
CREATE TABLE IF NOT EXISTS execution_snapshot_payloads (
  id              VARCHAR(256)  NOT NULL PRIMARY KEY COMMENT '与 execution_snapshots.id 一致',
  context         JSON         NOT NULL COMMENT '完整 ExecutionContext',
  created_at      DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_payload_snapshot FOREIGN KEY (id) REFERENCES execution_snapshots(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='执行快照完整上下文';
