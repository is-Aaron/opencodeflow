/**
 * 循环节点配置面板
 */
import React, { useState, useEffect } from 'react';

import { UI_ICONS } from '@workspace/shared';

import { useUIStore } from '../../stores/uiStore';
import { workflowManager } from '../../utils/workflowManager';
import { IMEAwareInput, IMEAwareTextarea } from '../IMEAwareFields';

import type { LoopNode, Condition, SimpleCondition, ConditionOperator } from '../../types/workflow';
import '../../styles/NodeConfigPanel.css';

interface LoopConfigPanelProps {
  node: LoopNode | null;
  onSave: (node: LoopNode) => void;
  onCancel: () => void;
}

const LoopConfigPanel: React.FC<LoopConfigPanelProps> = ({ node, onSave, onCancel }) => {
  const addNotification = useUIStore((s) => s.addNotification);
  const [loopType, setLoopType] = useState<'fixed' | 'condition'>('fixed');
  const [maxIterations, setMaxIterations] = useState(3);
  const [iteratorVar, setIteratorVar] = useState('');
  const [maxSafetyIterations, setMaxSafetyIterations] = useState(1000);

  // 条件循环配置
  const [conditionMode, setConditionMode] = useState<'simple' | 'expression'>('simple');
  const [simpleField, setSimpleField] = useState('$.iteration');
  const [simpleOperator, setSimpleOperator] = useState('<');
  const [simpleValue, setSimpleValue] = useState('5');
  const [expression, setExpression] = useState('');

  // 加载节点配置
  useEffect(() => {
    if (node) {
      setLoopType(node.config.loopType);
      setMaxIterations(node.config.maxIterations || 3);
      setIteratorVar(node.config.iteratorVar || '');
      setMaxSafetyIterations(node.config.maxSafetyIterations || 1000);

      if (node.config.continueCondition) {
        const condition = node.config.continueCondition;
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
    if (loopType === 'fixed' && maxIterations < 1) {
      addNotification({ type: 'warning', title: 'Iteration count must be greater than 0' });
      return;
    }

    // 构建条件对象（仅用于条件循环）
    let continueCondition: Condition | undefined;
    if (loopType === 'condition') {
      if (conditionMode === 'simple') {
        const simple: SimpleCondition = {
          field: simpleField,
          operator: simpleOperator as ConditionOperator,
          value: isNaN(Number(simpleValue)) ? simpleValue : Number(simpleValue),
        };
        continueCondition = { mode: 'simple', simple };
      } else {
        if (!expression.trim()) {
          addNotification({ type: 'warning', title: 'Please enter condition expression' });
          return;
        }
        continueCondition = { mode: 'expression', expression: expression.trim() };
      }
    }

    const updatedNode: LoopNode = {
      id: node?.id || workflowManager.generateId('loop'),
      name: (node?.name ?? 'Unnamed').trim(),
      type: 'loop',
      config: {
        loopType,
        maxIterations: loopType === 'fixed' ? maxIterations : undefined,
        continueCondition,
        iteratorVar: iteratorVar.trim() || undefined,
        maxSafetyIterations,
      },
      position: node?.position || { x: 0, y: 0 },
    };

    onSave(updatedNode);
  };

  return (
    <div className="node-config-panel">
      <div className="panel-content">
        <div className="panel-header">
          <h2>{node ? 'Edit loop node' : 'Create loop node'}</h2>
          <button className="btn-close" onClick={onCancel}>
            {UI_ICONS.remove}
          </button>
        </div>

        <div className="panel-body">
          {/* 循环配置 */}
          <section className="config-section">
            <h3>Loop config</h3>

            <div className="form-group">
              <label>Loop type</label>
              <div className="radio-group">
                <label className="radio-label">
                  <input
                    type="radio"
                    name="loop-type"
                    value="fixed"
                    checked={loopType === 'fixed'}
                    onChange={(e) => setLoopType(e.target.value as 'fixed' | 'condition')}
                  />
                  <span>Fixed iterations</span>
                </label>
                <label className="radio-label">
                  <input
                    type="radio"
                    name="loop-type"
                    value="condition"
                    checked={loopType === 'condition'}
                    onChange={(e) => setLoopType(e.target.value as 'fixed' | 'condition')}
                  />
                  <span>Condition loop</span>
                </label>
              </div>
            </div>

            {loopType === 'fixed' ? (
              <div className="form-group">
                <label htmlFor="max-iterations">
                  Iterations <span className="required">*</span>
                </label>
                <IMEAwareInput
                  type="number"
                  id="max-iterations"
                  value={maxIterations}
                  onChange={(e) => setMaxIterations(Number(e.target.value))}
                  min={1}
                  max={100}
                  className="input-field"
                />
                <small className="help-text">Loop will run the specified number of times</small>
              </div>
            ) : (
              <>
                <div className="form-group">
                  <label>Condition mode</label>
                  <div className="radio-group">
                    <label className="radio-label">
                      <input
                        type="radio"
                        name="condition-mode"
                        value="simple"
                        checked={conditionMode === 'simple'}
                        onChange={(e) =>
                          setConditionMode(e.target.value as 'simple' | 'expression')
                        }
                      />
                      <span>Simple mode</span>
                    </label>
                    <label className="radio-label">
                      <input
                        type="radio"
                        name="condition-mode"
                        value="expression"
                        checked={conditionMode === 'expression'}
                        onChange={(e) =>
                          setConditionMode(e.target.value as 'simple' | 'expression')
                        }
                      />
                      <span>Expression mode</span>
                    </label>
                  </div>
                </div>

                {conditionMode === 'simple' ? (
                  <>
                    <div className="form-group">
                      <label htmlFor="simple-field">Field</label>
                      <IMEAwareInput
                        type="text"
                        id="simple-field"
                        value={simpleField}
                        onChange={(e) => setSimpleField(e.target.value)}
                        placeholder="e.g. $.iteration"
                        className="input-field"
                      />
                      <small className="help-text">
                        Common: $.iteration (current iteration), exitCode, success
                      </small>
                    </div>

                    <div className="form-group">
                      <label htmlFor="simple-operator">Operator</label>
                      <select
                        id="simple-operator"
                        value={simpleOperator}
                        onChange={(e) => setSimpleOperator(e.target.value)}
                        className="select-field"
                      >
                        <option value="<">Less than (&lt;)</option>
                        <option value="<=">Less than or equal (&lt;=)</option>
                        <option value="==">Equal (==)</option>
                        <option value="!=">Not equal (!=)</option>
                        <option value=">=">Greater than or equal (&gt;=)</option>
                        <option value=">">Greater than (&gt;)</option>
                      </select>
                    </div>

                    <div className="form-group">
                      <label htmlFor="simple-value">Value</label>
                      <IMEAwareInput
                        type="text"
                        id="simple-value"
                        value={simpleValue}
                        onChange={(e) => setSimpleValue(e.target.value)}
                        placeholder="e.g. 5"
                        className="input-field"
                      />
                    </div>
                  </>
                ) : (
                  <div className="form-group">
                    <label htmlFor="expression">
                      Continue condition <span className="required">*</span>
                    </label>
                    <IMEAwareTextarea
                      id="expression"
                      value={expression}
                      onChange={(e) => setExpression(e.target.value)}
                      placeholder="e.g. $.iteration < 5 && exitCode !== 0"
                      className="textarea-field"
                      rows={4}
                    />
                    <small className="help-text">Loop continues while condition is true</small>
                  </div>
                )}
              </>
            )}

            <div className="form-group">
              <label htmlFor="iterator-var">
                Iterator variable <span className="optional">(optional)</span>
              </label>
              <IMEAwareInput
                type="text"
                id="iterator-var"
                value={iteratorVar}
                onChange={(e) => setIteratorVar(e.target.value)}
                placeholder="e.g. i, counter"
                className="input-field"
              />
              <small className="help-text">Custom variable name, defaults to $.iteration</small>
            </div>

            <div className="form-group">
              <label htmlFor="max-safety-iterations">
                Safety limit <span className="optional">(optional)</span>
              </label>
              <IMEAwareInput
                type="number"
                id="max-safety-iterations"
                value={maxSafetyIterations}
                onChange={(e) => setMaxSafetyIterations(Number(e.target.value))}
                min={1}
                max={10000}
                className="input-field"
              />
              <small className="help-text">
                Max iterations to prevent infinite loop (default 1000)
              </small>
            </div>
          </section>

          {/* 使用说明 */}
          <section className="config-section">
            <h3>Usage</h3>
            <div className="info-box">
              <p>
                <strong>Loop node has two outputs:</strong>
              </p>
              <ul>
                <li>
                  <strong>Loop body</strong>: Connect to nodes to repeat
                </li>
                <li>
                  <strong>Exit</strong>: Nodes to run after loop completes
                </li>
              </ul>
              <p>
                <strong>Typical use cases:</strong>
              </p>
              <ul>
                <li>Retry failed tasks (fixed count)</li>
                <li>Batch process data (condition loop)</li>
                <li>Wait for condition (condition loop)</li>
              </ul>
              <p>
                <strong>Notes:</strong>
              </p>
              <ul>
                <li>Condition loops need a proper exit condition to avoid infinite loops</li>
                <li>Safety limit forces termination at max iterations</li>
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

export default LoopConfigPanel;
