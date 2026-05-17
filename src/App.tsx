import Anser from "anser";
import {
  Button,
  Card,
  ConfigProvider,
  Flex,
  Input,
  InputNumber,
  Layout,
  List,
  Segmented,
  Slider,
  Space,
  Tag,
  Typography,
  theme,
} from "antd";
import { useCallback, useEffect, useState, type FC } from "react";
import "./App.css";

type StoryInfo = {
  id: string;
  title: string;
};

type PreviewFrame = {
  storyId: string;
  columns: number;
  frame: string;
  frameCount: number;
  updatedAt: number;
  error?: string;
};

const keyMap: Record<string, string> = {
  ArrowUp: "\u001B[A",
  ArrowDown: "\u001B[B",
  ArrowRight: "\u001B[C",
  ArrowLeft: "\u001B[D",
  Enter: "\r",
  Tab: "\t",
  Backspace: "\u007F",
  Escape: "\u001B",
  " ": " ",
};

const fetchJson = async <T,>(url: string, init?: RequestInit): Promise<T> => {
  const res = await fetch(url, init);

  if (!res.ok) {
    throw new Error(`${res.status} ${res.statusText}`);
  }

  return res.json() as Promise<T>;
};

const TerminalFrame: FC<{ frame: string }> = ({ frame }) => {
  const rows = frame.split("\n");

  return (
    <pre className="terminal-frame">
      {rows.map((row, rowIndex) => (
        <span className="terminal-row" key={`${rowIndex}-${row}`}>
          {Anser.ansiToJson(row, { remove_empty: false }).map(
            (chunk, index) => (
              <span
                className={
                  chunk.decoration === "bold" ? "terminal-bold" : undefined
                }
                key={`${index}-${chunk.content}`}
                style={{
                  color: chunk.fg ? `var(--ansi-${chunk.fg})` : undefined,
                  backgroundColor: chunk.bg
                    ? `var(--ansi-bg-${chunk.bg})`
                    : undefined,
                  textDecoration:
                    chunk.decoration === "underline" ? "underline" : undefined,
                }}
              >
                {chunk.content.length > 0 ? chunk.content : " "}
              </span>
            ),
          )}
          {rowIndex < rows.length - 1 ? "\n" : null}
        </span>
      ))}
    </pre>
  );
};

const App: FC = () => {
  const [stories, setStories] = useState<StoryInfo[]>([]);
  const [storyId, setStoryId] = useState("");
  const [columns, setColumns] = useState(100);
  const [frame, setFrame] = useState<PreviewFrame | null>(null);
  const [typedInput, setTypedInput] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "error">("loading");

  const loadStories = useCallback(async () => {
    const nextStories = await fetchJson<StoryInfo[]>("/__ink-preview/stories");

    setStories(nextStories);
    setStoryId((current) => current || nextStories[0]?.id || "");
  }, []);

  const loadFrame = useCallback(
    async (nextStoryId = storyId, nextColumns = columns) => {
      if (!nextStoryId) return;

      setStatus("loading");
      const nextFrame = await fetchJson<PreviewFrame>(
        `/__ink-preview/frame?story=${encodeURIComponent(nextStoryId)}&columns=${nextColumns}`,
      );

      setFrame(nextFrame);
      setStatus(nextFrame.error ? "error" : "idle");
    },
    [columns, storyId],
  );

  const sendInput = useCallback(
    async (input: string) => {
      if (!storyId || input.length === 0) return;

      const nextFrame = await fetchJson<PreviewFrame>("/__ink-preview/input", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ story: storyId, columns, input }),
      });

      setFrame(nextFrame);
      setTypedInput("");
    },
    [columns, storyId],
  );

  const reset = useCallback(async () => {
    if (!storyId) return;

    const nextFrame = await fetchJson<PreviewFrame>("/__ink-preview/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ story: storyId, columns }),
    });

    setFrame(nextFrame);
  }, [columns, storyId]);

  useEffect(() => {
    loadStories().catch(() => setStatus("error"));
  }, [loadStories]);

  useEffect(() => {
    loadFrame().catch(() => setStatus("error"));
  }, [loadFrame]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      loadFrame().catch(() => setStatus("error"));
    }, 500);

    return () => window.clearInterval(timer);
  }, [loadFrame]);

  useEffect(() => {
    if (!import.meta.hot) return;

    const onPreviewUpdate = () => {
      loadStories()
        .then(() => loadFrame())
        .catch(() => setStatus("error"));
    };

    import.meta.hot.on("ink-preview:update", onPreviewUpdate);
  }, [loadFrame, loadStories]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const input = keyMap[event.key];
      if (!input || event.target instanceof HTMLInputElement) return;

      event.preventDefault();
      sendInput(input).catch(() => setStatus("error"));
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sendInput]);

  return (
    <ConfigProvider
      theme={{
        algorithm: theme.defaultAlgorithm,
        token: {
          borderRadius: 6,
          colorPrimary: "#1677ff",
          fontFamily: "Avenir Next, Helvetica Neue, Arial, sans-serif",
        },
      }}
    >
      <Layout className="app-shell">
        <Layout.Sider className="story-nav" theme="light" width={280}>
          <Typography.Title level={4}>Ink UI Preview</Typography.Title>
          <List
            dataSource={stories}
            renderItem={(story) => (
              <List.Item
                className={
                  story.id === storyId
                    ? "story-item story-item-active"
                    : "story-item"
                }
                onClick={() => setStoryId(story.id)}
              >
                {story.title}
              </List.Item>
            )}
          />
        </Layout.Sider>

        <Layout.Content className="preview-main">
          <Flex align="center" justify="space-between" gap={12} wrap>
            <Space size="middle" wrap>
              <Segmented
                onChange={(value) => setStoryId(String(value))}
                options={stories.map((story) => ({
                  label: story.title,
                  value: story.id,
                }))}
                value={storyId}
              />
              <Tag color={status === "error" ? "red" : "blue"}>
                {frame?.frameCount ?? 0} frames
              </Tag>
            </Space>
            <Space wrap>
              <Button onClick={() => sendInput("\u001B[A")}>Up</Button>
              <Button onClick={() => sendInput("\u001B[B")}>Down</Button>
              <Button onClick={() => sendInput(" ")}>Space</Button>
              <Button onClick={() => sendInput("\r")}>Enter</Button>
              <Button onClick={reset}>Reset</Button>
            </Space>
          </Flex>

          <Card className="preview-card">
            <Flex align="center" gap={16} wrap>
              <Typography.Text>Columns</Typography.Text>
              <Slider
                min={40}
                max={160}
                onChange={setColumns}
                value={columns}
                className="columns-slider"
              />
              <InputNumber
                min={40}
                max={160}
                onChange={(value) => setColumns(value ?? 100)}
                value={columns}
              />
            </Flex>
            <TerminalFrame
              frame={frame?.error ? frame.error : (frame?.frame ?? "")}
            />
          </Card>

          <Space.Compact className="input-row">
            <InputNumber disabled value={columns} />
            <Input
              className="raw-input"
              onChange={(event) => setTypedInput(event.target.value)}
              onPressEnter={() => {
                sendInput(`${typedInput}\r`).catch(() => setStatus("error"));
              }}
              placeholder="stdin"
              value={typedInput}
            />
            <Button type="primary" onClick={() => sendInput(typedInput)}>
              Send
            </Button>
          </Space.Compact>
        </Layout.Content>
      </Layout>
    </ConfigProvider>
  );
};

export default App;
