import {
  Alert,
  Badge,
  ConfirmInput,
  MultiSelect,
  ProgressBar,
  Select,
  Spinner,
  StatusMessage,
  TextInput,
} from "@inkjs/ui";
import { Box, Text, useInput } from "ink";
import { useState, type FC } from "react";
import { customStories } from "./custom-stories";
import type { InkStory } from "./types";

const options = [
  { label: "Dashboard", value: "dashboard" },
  { label: "Config", value: "config" },
  { label: "Deploy", value: "deploy" },
  { label: "Logs", value: "logs" },
  { label: "Exit", value: "exit" },
];

const SelectStory: FC = () => {
  const [value, setValue] = useState("dashboard");

  return (
    <Box flexDirection="column" gap={1}>
      <Text bold color="cyan">
        Select
      </Text>
      <Select
        defaultValue={value}
        onChange={setValue}
        options={options}
        visibleOptionCount={5}
      />
      <StatusMessage variant="info">selected: {value}</StatusMessage>
    </Box>
  );
};

const MultiSelectStory: FC = () => {
  const [value, setValue] = useState<string[]>(["config"]);

  return (
    <Box flexDirection="column" gap={1}>
      <Text bold color="cyan">
        MultiSelect
      </Text>
      <MultiSelect
        defaultValue={value}
        onChange={setValue}
        options={options}
        visibleOptionCount={5}
      />
      <StatusMessage variant="success">
        selected: {value.join(", ") || "none"}
      </StatusMessage>
    </Box>
  );
};

const TextInputStory: FC = () => {
  const [name, setName] = useState("");
  const [submitted, setSubmitted] = useState("");

  return (
    <Box flexDirection="column" gap={1}>
      <Text bold color="cyan">
        TextInput
      </Text>
      <TextInput
        onChange={setName}
        onSubmit={setSubmitted}
        placeholder="type and press enter"
        suggestions={["ink", "react", "terminal", "preview"]}
      />
      <StatusMessage variant="info">draft: {name || "empty"}</StatusMessage>
      <StatusMessage variant="success">
        submitted: {submitted || "none"}
      </StatusMessage>
    </Box>
  );
};

const StatusStory: FC = () => (
  <Box flexDirection="column" gap={1}>
    <Text bold color="cyan">
      Static states
    </Text>
    <Box gap={1}>
      <Badge color="green">Pass</Badge>
      <Badge color="yellow">Warn</Badge>
      <Badge color="red">Fail</Badge>
      <Badge color="blue">Todo</Badge>
    </Box>
    <StatusMessage variant="success">Build completed</StatusMessage>
    <StatusMessage variant="warning">Missing optional config</StatusMessage>
    <StatusMessage variant="error">Deploy target rejected</StatusMessage>
    <Alert title="Heads up" variant="info">
      This frame is rendered by Ink in Node, then previewed in the browser.
    </Alert>
  </Box>
);

const ProgressStory: FC = () => {
  const [progress, setProgress] = useState(36);

  useInput((input, key) => {
    if (key.leftArrow) setProgress((current) => Math.max(0, current - 5));
    if (key.rightArrow) setProgress((current) => Math.min(100, current + 5));
    if (input === " ")
      setProgress((current) => (current >= 100 ? 0 : current + 10));
  });

  return (
    <Box flexDirection="column" gap={1}>
      <Text bold color="cyan">
        Progress
      </Text>
      <Spinner label="Rendering" />
      <ProgressBar value={progress} />
      <StatusMessage variant="info">progress: {progress}%</StatusMessage>
      <ConfirmInput
        onCancel={() => setProgress(0)}
        onConfirm={() => setProgress(100)}
      />
    </Box>
  );
};

export const stories: InkStory[] = [
  {
    id: "select",
    title: "Select",
    render: () => <SelectStory />,
  },
  {
    id: "multi-select",
    title: "MultiSelect",
    render: () => <MultiSelectStory />,
  },
  {
    id: "text-input",
    title: "TextInput",
    render: () => <TextInputStory />,
  },
  {
    id: "status",
    title: "Status",
    render: () => <StatusStory />,
  },
  {
    id: "progress",
    title: "Progress",
    render: () => <ProgressStory />,
  },
  ...customStories,
];
