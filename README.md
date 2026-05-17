# Ink UI Web Preview

Run Ink components in Node and preview their terminal frames in a Vite page.

```sh
pnpm dev
```

Open the Vite URL. The page talks to `/__ink-preview/*`, a dev-only middleware in `vite.config.ts`.

## Add Your Ink Components

Edit `server/ink/custom-stories.tsx`.

```tsx
import {Text} from 'ink'
import type {InkStory} from './types'

export const customStories: InkStory[] = [
  {
    id: 'my-component',
    title: 'My component',
    render: () => <Text color="green">Hello</Text>,
  },
]
```

No Ink source changes are required. Vite reloads `server/ink/*.tsx`, resets the live Ink session, and asks the browser preview to refresh.
