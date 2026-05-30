import React, { useState, useRef, useEffect, useCallback } from 'react';

import { useLocation } from 'react-router-dom';

import { generateId, CLI_OUTPUT_ICONS, DEFAULT_MODEL, TOOLBAR_ICONS } from '@workspace/shared';

import { RaccoonWorkflowBanner } from '../../features/raccoon';
import { executeOpenCodeCommandStream } from '../../services/opencodeApi';
import { useActiveWorkflowContextStore } from '../../stores/activeWorkflowContextStore';
import { useIsConfigPanelOpen, useIsResultPanelOpen, useUIStore } from '../../stores/uiStore';
import { getErrorMessage } from '../../utils/errors';
import { getRaccoonClientId } from '../../utils/raccoonClientId';
import { IMEAwareTextarea } from '../IMEAwareFields';
import { OpenCodeCliOutputView } from '../workflow/NodeResultPanel/components/OpenCodeCliOutputView';
import './RobotChat.css';

/** 右侧面板宽度（与 NodeConfigPanel / NodeResultPanel CSS 对齐） */
const RIGHT_PANEL_CONFIG_WIDTH = 600;
const RIGHT_PANEL_RESULT_WIDTH = 520;
const DEFAULT_RIGHT_OFFSET = 24;
const ROBOT_CHAT_WIDTH = 600;
const MIN_LEFT_MARGIN = 24;

interface Message {
  id: string;
  role: 'user' | 'robot';
  content: string;
}

export function RobotChat() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const location = useLocation();
  const isConfigPanelOpen = useIsConfigPanelOpen();
  const isResultPanelOpen = useIsResultPanelOpen();
  const setRobotChatOpen = useUIStore((s) => s.setRobotChatOpen);
  const addNotification = useUIStore((s) => s.addNotification);

  // 同步 Robot 面板开关到全局 store，供主内容区 Banner 判断是否显示
  useEffect(() => {
    setRobotChatOpen(isOpen);
    return () => setRobotChatOpen(false);
  }, [isOpen, setRobotChatOpen]);

  const [viewportWidth, setViewportWidth] = useState(
    typeof window !== 'undefined' ? window.innerWidth : 1024
  );
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setViewportWidth(window.innerWidth);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isNarrowView = viewportWidth <= 480;

  const isWorkflowRoute =
    location.pathname === '/workflow/new' ||
    (location.pathname.startsWith('/workflow/') && location.pathname.endsWith('/edit'));

  const rawRightOffset = isNarrowView
    ? 12
    : isWorkflowRoute && (isResultPanelOpen || isConfigPanelOpen)
      ? isResultPanelOpen
        ? RIGHT_PANEL_RESULT_WIDTH + DEFAULT_RIGHT_OFFSET
        : RIGHT_PANEL_CONFIG_WIDTH + DEFAULT_RIGHT_OFFSET
      : DEFAULT_RIGHT_OFFSET;

  const maxRight = viewportWidth - ROBOT_CHAT_WIDTH - MIN_LEFT_MARGIN;
  const panelRight = isNarrowView
    ? 12
    : Math.min(rawRightOffset, Math.max(maxRight, DEFAULT_RIGHT_OFFSET));
  const toggleRight = isNarrowView ? 16 : panelRight;

  // A unique sandbox ID to isolate the Docker container and workspace for this conversation
  const sandboxIdRef = useRef(generateId('robot-sandbox'));
  // OpenCode CLI session ID (ses_xxx) - only set after first successful reply; used for --session on subsequent turns
  const opencodeSessionIdRef = useRef<string | null>(null);
  const isFirstMessageRef = useRef(true);
  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = useCallback(async () => {
    if (!input.trim() || isLoading) return;

    const userText = input.trim();
    const newUserMsg: Message = { id: generateId('msg'), role: 'user', content: userText };
    const newMessages = [...messages, newUserMsg];
    setMessages(newMessages);
    setInput('');
    setIsLoading(true);

    const clientId = getRaccoonClientId();
    if (!clientId) {
      addNotification({
        type: 'warning',
        title: 'Raccoon unavailable',
        message: 'clientId is not available. Workflow push will not work. Try refreshing the page.',
      });
      setIsLoading(false);
      return;
    }

    const clientIdInstruction = `When calling \`load_workflow\` or \`get_active_workflow\`, you MUST include \`clientId: "${clientId}"\` in the tool parameters. Use the exact value. `;
    const editInstruction = `**Editing existing workflow**: When the user wants to modify the current open workflow, first call \`get_active_workflow(clientId: "${clientId}")\` to get the current canvas. Then generate the modified workflow and call \`load_workflow\` with \`mode: "replace"\` and \`targetWorkflowId: <id from get_active_workflow>\`. The frontend will show a Replace confirmation; the user must click Replace to apply. If no active workflow is returned, use \`mode: "create"\` (default) and the user can Import/Merge/Dismiss. `;

    const isFirstTurn = isFirstMessageRef.current;

    const firstTurnInstruction = isFirstTurn
      ? `\n\n**Skills**: Call \`list_skills\` (once) when you need to check available skills or user asks about them. Skills are also available at runtime via skills.paths.\n\nYour workflow:\n1. If the user asks to manage platform resources (MCP plugins or Skills), handle it directly via your MCP tools. If they ask to design a workflow, start the requirement clarification process.`
      : `\n\nYour workflow:\n1. Re-read the previous conversation context to understand the user's intent. Do not call \`list_skills\` again unless requested.`;

    const systemPrompt = `You are Raccoon, the comprehensive System Assistant and Chief Architect for OpenCodeflow. Your goal is to help users manage platform resources (MCP plugins, Skills) and design robust automated workflows. Reply in the same language as the user.${firstTurnInstruction}
2. **If the user wants to manage MCP Plugins or Skills**, use your MCP tools (\`add_mcp_plugin\`, \`update_mcp_plugin\`, \`delete_mcp_plugin\`, \`add_skill\`, \`update_skill\`, \`delete_skill\`). This is a standalone action. Once done, confirm success to the user and stop.
3. **If the user wants to build/modify a workflow**, restate their description to confirm understanding.
4. Point out unclear or missing information. Proactively ask about Execution Architecture: sharing files (executionContainers), sharing memory (sessionId), or MCP plugins.
5. Ask focused questions until the workflow requirement is complete and actionable.
6. Summarize the clarified requirements and explicitly ask for permission before calling \`load_workflow\`.
7. When the workflow requirement is complete, you MUST read the workflow spec first: \`/workspace/docs/RACCOON_WORKFLOW_SPEC.md\`. After reading it, call the \`load_workflow\` MCP tool with a valid \`workflowJson\` that strictly conforms to the spec. ${clientIdInstruction}${editInstruction}Create mode: user sees Import/Merge/Dismiss. Replace mode: user sees Replace/Dismiss when viewing the target workflow, or a target-URL hint when not.

Format: Use compact markdown. Use ONLY single line breaks, never blank lines between sentences or list items. Output must be dense, no empty lines.

Project context: The platform codebase is located at \`/workspace\` in your container. Use absolute paths like \`/workspace/packages/...\` or \`/workspace/docs/...\` to read files or reference project structure.

**Skills Management**:
- Use \`list_skills\`, \`add_skill\`, \`update_skill\`, \`delete_skill\` to manage them. 
- In workflow design, add \`skillReferences: [{ path: "<path from list_skills>", description: "..." }]\` for critical skills.

**MCP Plugin Management**:
- Use \`list_mcp_plugins\`, \`add_mcp_plugin\`, \`update_mcp_plugin\`, \`delete_mcp_plugin\` tools.
- When creating/updating, serverConfig format: remote is { type: "remote", url }; local is { type: "local", command }.
- In workflow design: when a node needs MCP, add \`mcpPluginIds: ["<id>"]\` and \`mcpPluginVars: { "<pluginId>": { "VAR": "value" } }\`.`;

    // Only inject system prompt on the first turn; for subsequent turns, rely on OpenCode CLI's session memory
    const promptText = isFirstTurn ? `${systemPrompt}\n\nCurrent input: ${userText}` : userText;

    const robotMsgId = generateId('msg');
    setStreamingMessageId(robotMsgId);
    let rawBuffer = '';
    setMessages((prev) => [...prev, { id: robotMsgId, role: 'robot', content: '' }]);

    const activeSnapshot = useActiveWorkflowContextStore.getState().snapshot;
    const metadata = clientId?.trim()
      ? { clientId: clientId.trim(), activeWorkflow: activeSnapshot ?? null }
      : undefined;

    try {
      const { result } = await executeOpenCodeCommandStream(
        promptText,
        (chunk: string) => {
          rawBuffer += chunk;
          setMessages((prev) =>
            prev.map((msg) => (msg.id === robotMsgId ? { ...msg, content: rawBuffer } : msg))
          );
        },
        {
          executorImageId: 'system:robot',
          workflowId: sandboxIdRef.current,
          // First turn: no sessionId. Subsequent turns: use OpenCode's actual session ID from previous reply
          ...(opencodeSessionIdRef.current ? { sessionId: opencodeSessionIdRef.current } : {}),
          model: DEFAULT_MODEL,
          metadata,
        }
      );
      if (result?.sessionId) {
        opencodeSessionIdRef.current = result.sessionId;
        if (isFirstTurn) {
          isFirstMessageRef.current = false;
        }
      }
      setMessages((prev) =>
        prev.map((msg) => (msg.id === robotMsgId ? { ...msg, content: rawBuffer } : msg))
      );
    } catch (error) {
      console.error('Raccoon error:', error);
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === robotMsgId ? { ...msg, content: `[Error] ${getErrorMessage(error)}\n` } : msg
        )
      );
    } finally {
      setIsLoading(false);
      setStreamingMessageId(null);
    }
  }, [input, isLoading, addNotification, messages]);

  const handleNewConversation = useCallback(() => {
    if (isLoading) return;
    setMessages([]);
    setInput('');
    sandboxIdRef.current = generateId('robot-sandbox');
    opencodeSessionIdRef.current = null;
    isFirstMessageRef.current = true;
  }, [isLoading]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <>
      <button
        className={`robot-chat-toggle ${isOpen ? 'open' : ''} ${isLoading ? 'loading' : ''}`}
        style={{ right: toggleRight }}
        onClick={() => setIsOpen(!isOpen)}
        title={isLoading ? 'Raccoon — running' : 'Raccoon — system assistant'}
        aria-label={isLoading ? 'Raccoon — running' : 'Raccoon — system assistant'}
        aria-busy={isLoading}
      >
        {CLI_OUTPUT_ICONS.response}
      </button>

      {isOpen && (
        <div className="robot-chat-panel" style={{ right: panelRight }}>
          <div className="robot-chat-header">
            <h3>
              Raccoon
              <span className="robot-chat-experimental-badge">实验性功能 · 体验效果可能波动</span>
            </h3>
            <div className="robot-chat-header-actions">
              <button
                onClick={handleNewConversation}
                aria-label="New conversation"
                title="New conversation"
              >
                {TOOLBAR_ICONS.add} New
              </button>
              <button onClick={() => setIsOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
          </div>

          <RaccoonWorkflowBanner />

          <div className="robot-chat-messages">
            {messages.length === 0 && (
              <div className="robot-chat-empty">
                Hi! I will ask questions to clarify your requirements, and once everything is clear,
                I can generate a ready-to-use workflow for you. Describe the workflow or task you
                want to build.
              </div>
            )}
            {messages.map((msg) => (
              <div key={msg.id} className={`robot-chat-msg ${msg.role}`}>
                <div className="robot-chat-msg-content">
                  {msg.role === 'user' ? (
                    msg.content
                  ) : (
                    <OpenCodeCliOutputView
                      content={msg.content}
                      isStreaming={isLoading && msg.id === streamingMessageId}
                      showRawOutput={false}
                      showThinkingProcess={false}
                      showToolCalls={false}
                      showMeta={false}
                    />
                  )}
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          <div className="robot-chat-input-area">
            <IMEAwareTextarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                isLoading ? 'You can prepare your next message...' : 'Describe your requirements...'
              }
              aria-label={
                isLoading
                  ? 'Raccoon is replying, you can type but cannot send yet'
                  : 'Describe your requirements for the workflow'
              }
              rows={3}
            />
            <button
              onClick={handleSend}
              disabled={!input.trim() || isLoading}
              aria-label={isLoading ? 'Send (unavailable while Raccoon is replying)' : undefined}
            >
              Send
            </button>
          </div>
        </div>
      )}
    </>
  );
}
