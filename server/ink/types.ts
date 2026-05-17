import type { ReactElement } from 'react'

export type InkStory = {
  id: string
  title: string
  render: () => ReactElement
}

export type InkStoryModule = {
  stories: InkStory[]
}

export type InkFrame = {
  storyId: string
  columns: number
  frame: string
  frameCount: number
  updatedAt: number
  error?: string
}
