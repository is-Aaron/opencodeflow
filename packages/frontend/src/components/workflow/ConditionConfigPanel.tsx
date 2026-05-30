/**
 * 条件节点配置面板
 */
import React, { useState, useEffect } from 'react';

import { CONDITION_RESULT_ICONS, UI_ICONS } from '@workspace/shared';

import { useUIStore } from '../../stores/uiStore';
import { workflowManager } from '../../utils/workflowManager';
import { IMEAwareInput, IMEAwareTextarea } from '../IMEAwareFields';

import type {
  ConditionNode,
  Condition,
  SimpleCondition,
  ConditionOperator,
} from '../../types/workflow';
import '../../styles/NodeConfigPanel.css';

interface ConditionConfigPanelProps {
  node: ConditionNode | null;
  onSave: (node: ConditionNode) => void;
  onCancel: () => void;
}

const ConditionConfigPanel: React.FC<ConditionConfigPanelProps> = ({ node, onSave, onCancel }) => {
  const addNotification = useUIStore((s) => s.addNotification);
  const [description, setDescription] = useState('');
  const [conditionMode, setConditionMode] = useState<'simple' | 'expression'>('simple');

  // 简单模式
  const [simpleField, setSimpleField] = useState('exitCode');
  const [simpleOperator, setSimpleOperator] = useState('==');
  const [simpleValue, setSimpleValue] = useState('0');

  // 表达式模式
  const [expression, setExpression] = useState('');

  // 加载节点配置
  useEffect(() => {
    if (node) {
      setDescription(node.config.description || '');

      const condition = node.config.condition;
      if (condition) {
        setConditionMode(condition.mode);
        if (condition.mode === 'simple' && condition.simple) {
          setSimpleField(condition.simple.field);
          setSimpleOperator(condition.simple.operator);
          setSimpleValue(String(condition.simple.value));
        } else if (condition.mode === 'expression' && condition.expression) {
          setExpression(condition.expression);
        }
      }
    }
  }, [node]);

  const handleSave = () => {
    // 构建条件对象
    const condition: Condition = {
      mode: conditionMode,
    };

    if (conditionMode === 'simple') {
      const simple: SimpleCondition = {
        field: simpleField,
        operator: simpleOperator as ConditionOperator,
        value:
          simpleValue === 'true'
            ? true
            : simpleValue === 'false'
              ? false
              : isNaN(Number(simpleValue))
                ? simpleValue
                : Number(simpleValue),
      };
      condition.simple = simple;
    } else {
      if (!expression.trim()) {
        addNotification({ type: 'warning', title: 'Please enter condition expression' });
        return;
      }
      condition.expression = expression.trim();
    }

    const updatedNode: ConditionNode = {
      id: node?.id || workflowManager.generateId('condition'),
      name: (node?.name ?? 'Unnamed').trim(),
      type: 'condition',
      config: {
        condition,
        description: description.trim() || undefined,
      },
      position: node?.position || { x: 0, y: 0 },
    };

    onSave(updatedNode);
  };

  return (
    <div className="node-config-panel">
      <div className="panel-content">
        <div className="panel-header">
          <h2>{node ? 'Edit condition node' : 'Create condition node'}</h2>
          <button className="btn-close" onClick={onCancel}>
            {UI_ICONS.remove}
          </button>
        </div>

        <div className="panel-body">
          {/* 基础信息 */}
          <section className="config-section">
            <h3>Basic info</h3>

            <div className="form-group">
              <label htmlFor="description">
                Description <span className="optional">(optional)</span>
              </label>
              <IMEAwareInput
                type="text"
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Condition node description"
                className="input-field"
              />
            </div>
          </section>

          {/* 条件配置 */}
          <section className="config-section">
            <h3>Condition config</h3>

            <div className="form-group">
              <label>Condition mode</label>
              <div className="radio-group">
                <label className="radio-label">
                  <input
                    type="radio"
                    name="condition-mode"
                    value="simple"
                    checked={conditionMode === 'simple'}
                    onChange={(e) => setConditionMode(e.target.value as 'simple' | 'expression')}
                  />
                  <span>Simple mode (recommended)</span>
                </label>
                <label className="radio-label">
                  <input
                    type="radio"
                    name="condition-mode"
                    value="expression"
                    checked={conditionMode === 'expression'}
                    onChange={(e) => setConditionMode(e.target.value as 'simple' | 'expression')}
                  />
                  <span>Expression mode (advanced)</span>
                </label>
              </div>
            </div>

            {conditionMode === 'simple' ? (
              <>
                <div className="form-group">
                  <label htmlFor="simple-field">Field</label>
                  <select
                    id="simple-field"
                    value={simpleField}
                    onChange={(e) => setSimpleField(e.target.value)}
                    className="select-field"
                  >
                    <option value="exitCode">Exit code (exitCode)</option>
                    <option value="success">Success (success)</option>
                    <option value="duration">Duration (duration)</option>
                    <option value="stdout">Stdout (stdout)</option>
                    <option value="stderr">Stderr (stderr)</option>
                    <option value="$.iteration">Loop iteration ($.iteration)</option>
                  </select>
                  <small className="help-text">Or enter custom path, e.g. $.variables.myVar</small>
                  <IMEAwareInput
                    type="text"
                    value={simpleField}
                    onChange={(e) => setSimpleField(e.target.value)}
                    placeholder="Or enter custom path"
                    className="input-field"
                    style={{ marginTop: '8px' }}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="simple-operator">Operator</label>
                  <select
                    id="simple-operator"
                    value={simpleOperator}
                    onChange={(e) => setSimpleOperator(e.target.value)}
                    className="select-field"
                  >
                    <option value="==">Equal (==)</option>
                    <option value="!=">Not equal (!=)</option>
                    <option value=">">Greater than (&gt;)</option>
                    <option value="<">Less than (&lt;)</option>
                    <option value=">=">Greater than or equal (&gt;=)</option>
                    <option value="<=">Less than or equal (&lt;=)</option>
                    <option value="contains">Contains</option>
                    <option value="not_contains">Not contains</option>
                    <option value="exists">Exists</option>
                    <option value="not_exists">Not exists</option>
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="simple-value">Value</label>
                  <IMEAwareInput
                    type="text"
                    id="simple-value"
                    value={simpleValue}
                    onChange={(e) => setSimpleValue(e.target.value)}
                    placeholder="e.g. 0, true, or string"
                    className="input-field"
                  />
                  <small className="help-text">
                    Supports number, boolean (true/false), and string
                  </small>
                </div>
              </>
            ) : (
              <div className="form-group">
                <label htmlFor="expression">
                  Condition expression <span className="required">*</span>
                </label>
                <IMEAwareTextarea
                  id="expression"
                  value={expression}
                  onChange={(e) => setExpression(e.target.value)}
                  placeholder="e.g. exitCode === 0 && duration < 1000"
                  className="textarea-field"
                  rows={4}
                />
                <small className="help-text">
                  Available: exitCode, success, duration, stdout, stderr, iteration
                  <br />
                  Example: exitCode === 0 || success === true
                </small>
              </div>
            )}
          </section>

          {/* 使用说明 */}
          <section className="config-section">
            <h3>Usage</h3>
            <div className="info-box">
              <p>
                <strong>Condition node selects branch by evaluation:</strong>
              </p>
              <ul>
                <li>{CONDITION_RESULT_ICONS.true} branch: executes when condition is true</li>
                <li>{CONDITION_RESULT_ICONS.false} branch: executes when condition is false</li>
              </ul>
              <p>
                <strong>Common use cases:</strong>
              </p>
              <ul>
                <li>Check if task succeeded</li>
                <li>Decide flow by execution duration</li>
                <li>Check loop iteration count</li>
              </ul>
            </div>
          </section>
        </div>

        <div className="panel-footer">
          <button className="btn btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={handleSave}>
            Save
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConditionConfigPanel;
