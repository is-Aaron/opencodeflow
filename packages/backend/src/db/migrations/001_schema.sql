-- 新环境初始化 schema，幂等可重复执行（IF NOT EXISTS）

-- 工作流表
CREATE TABLE IF NOT EXISTS workflows (
  row_id         BIGINT        NOT NULL AUTO_INCREMENT PRIMARY KEY,
  workflow_id    VARCHAR(256)  NOT NULL COMMENT '业务 id',
  name           VARCHAR(256)  NOT NULL COMMENT '冗余，便于列表展示',
  description    VARCHAR(5000) NULL COMMENT '冗余',
  node_count     INT           NOT NULL DEFAULT 0 COMMENT '冗余，便于列表统计',
  payload        JSON          NOT NULL COMMENT '完整 StoredWorkflow JSON',
  published_at   DATETIME(3)   NOT NULL,
  updated_at     DATETIME(3)   NOT NULL,
  created_at     DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_updated_at (updated_at DESC),
  INDEX idx_published_at (published_at DESC),
  UNIQUE KEY uk_workflow_id (workflow_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='工作流';

-- 执行器镜像管理表
CREATE TABLE IF NOT EXISTS executor_images (
  id           VARCHAR(256)  NOT NULL PRIMARY KEY COMMENT '业务 id',
  name         VARCHAR(256)  NOT NULL COMMENT '显示名称',
  image_ref    VARCHAR(512)  NOT NULL COMMENT 'Docker 镜像引用',
  description  VARCHAR(2000) NULL COMMENT '可选描述',
  created_at   DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at   DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX idx_updated_at (updated_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='执行器镜像（供工作流引用）';

-- 工作流版本历史表
CREATE TABLE IF NOT EXISTS workflow_versions (
  id              VARCHAR(256)  NOT NULL PRIMARY KEY COMMENT '版本唯一标识',
  workflow_id     VARCHAR(256)  NOT NULL COMMENT '所属工作流 ID',
  version_number  INT           NOT NULL COMMENT '工作流内递增版本号',
  snapshot        JSON          NOT NULL COMMENT '完整 Workflow JSON',
  comment         VARCHAR(500)  NOT NULL COMMENT '用户输入的 tag',
  created_at      DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_workflow_versions (workflow_id, version_number DESC),
  INDEX idx_workflow_created (workflow_id, created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='工作流版本历史';
