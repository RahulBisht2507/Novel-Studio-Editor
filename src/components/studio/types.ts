export interface Chapter {
  id: string;
  novelId: string;
  title: string;
  content: string;
  orderIndex: number;
  wordCount: number;
  updatedAt: string;
}

export interface LoreEntry {
  id: string;
  novelId: string;
  type: "STORY_BIBLE" | "CHARACTER";
  title: string;
  content: string;
  metadata: string;
  orderIndex: number;
}

export interface Novel {
  id: string;
  title: string;
  subtitle: string;
  synopsis: string;
  coverImage?: string;
  dailyGoal: number;
  chapters: Chapter[];
  loreEntries?: LoreEntry[];
}

export interface Revision {
  id: string;
  title: string;
  content: string;
  wordCount: number;
  note: string;
  createdAt: string;
}

export interface SearchResult {
  kind: "CHAPTER" | "STORY_BIBLE" | "CHARACTER";
  id: string;
  title: string;
  snippet: string;
}

export interface ImportItem {
  kind: "chapter" | "story_bible" | "character";
  title: string;
  content: string;
}

export interface OutlineHeading {
  level: number;
  text: string;
  line: number;
}
