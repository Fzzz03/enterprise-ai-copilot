"use client";

import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const BREAK_TOKEN = "__MD_BR__";

function renderWithBreaks(children: React.ReactNode): React.ReactNode {
  return React.Children.map(children, (child) => {
    if (typeof child !== "string" || !child.includes(BREAK_TOKEN)) {
      return child;
    }
    const parts = child.split(BREAK_TOKEN);
    return parts.map((part, idx) => (
      <React.Fragment key={idx}>
        {part}
        {idx < parts.length - 1 && <br />}
      </React.Fragment>
    ));
  });
}

export function MarkdownContent({ content }: { content: string }) {
  const normalized = content.replace(/<br\s*\/?>/gi, BREAK_TOKEN);

  return (
    <div className="prose-custom text-[14px] leading-relaxed text-zinc-200 space-y-3">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="text-lg font-semibold text-white mt-4 mb-2 tracking-tight">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-base font-semibold text-white mt-4 mb-1.5 tracking-tight">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-sm font-semibold text-zinc-100 mt-3 mb-1">
              {children}
            </h3>
          ),
          p: ({ children }) => (
            <p className="leading-relaxed">{renderWithBreaks(children)}</p>
          ),
          strong: ({ children }) => (
            <strong className="font-semibold text-white">
              {renderWithBreaks(children)}
            </strong>
          ),
          ul: ({ children }) => (
            <ul className="list-disc pl-5 space-y-1 text-zinc-300">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-5 space-y-1 text-zinc-300">{children}</ol>
          ),
          li: ({ children }) => (
            <li className="leading-relaxed">{renderWithBreaks(children)}</li>
          ),
          code: ({ className, children }) => {
            const isBlock = Boolean(className);
            if (isBlock) {
              return (
                <code className="block bg-zinc-950 border border-zinc-800 rounded-lg p-3 text-xs font-mono text-zinc-200 overflow-x-auto my-2">
                  {children}
                </code>
              );
            }
            return (
              <code className="px-1.5 py-0.5 rounded bg-zinc-800/80 border border-zinc-700/60 text-[12px] font-mono text-zinc-100">
                {children}
              </code>
            );
          },
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-950/60">
              <table className="w-full text-left border-collapse text-xs">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-zinc-900/90 border-b border-zinc-800 text-zinc-300 uppercase tracking-wider text-[11px]">
              {children}
            </thead>
          ),
          th: ({ children }) => (
            <th className="px-3.5 py-2.5 font-semibold whitespace-nowrap">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-3.5 py-2.5 border-t border-zinc-800/70 text-zinc-300 align-top space-y-1">
              {renderWithBreaks(children)}
            </td>
          ),
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-zinc-700 pl-3 text-zinc-400 italic my-2">
              {renderWithBreaks(children)}
            </blockquote>
          ),
        }}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  );
}
