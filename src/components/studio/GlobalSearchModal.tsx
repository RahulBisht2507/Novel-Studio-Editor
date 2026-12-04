"use client";

import type { SearchResult } from "./types";

interface GlobalSearchModalProps {
  query: string;
  results: SearchResult[];
  onChangeQuery: (query: string) => void;
  onSelectResult: (result: SearchResult) => void;
  onClose: () => void;
}

export default function GlobalSearchModal({
  query,
  results,
  onChangeQuery,
  onSelectResult,
  onClose,
}: GlobalSearchModalProps) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="section-header">
          <h3 style={{ margin: 0 }}>Search Across Novel</h3>
          <button className="btn" onClick={onClose}>
            ✕
          </button>
        </div>
        <input
          className="text-input"
          style={{ width: "100%", marginBottom: 12 }}
          autoFocus
          placeholder="Search chapters, story bible, and characters..."
          value={query}
          onChange={(e) => onChangeQuery(e.target.value)}
        />
        {results.length === 0 ? (
          <div className="item-meta">
            {query.trim() ? "No matching passages found." : "Type a keyword to search."}
          </div>
        ) : (
          <ul className="item-list">
            {results.map((res) => (
              <li
                key={`${res.kind}-${res.id}`}
                className="item-row"
                onClick={() => onSelectResult(res)}
              >
                <div>
                  <div style={{ fontWeight: 600 }}>
                    [{res.kind === "CHAPTER" ? "Chapter" : res.kind === "CHARACTER" ? "Character" : "Story Bible"}] {res.title}
                  </div>
                  <div className="item-meta">{res.snippet}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
