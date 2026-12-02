'use client';

import hljs from 'highlight.js/lib/core';
import bash from 'highlight.js/lib/languages/bash';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import { useMemo, useState } from 'react';
import { SvgIcon } from '../../src';

const highlighter = hljs.newInstance();
highlighter.registerLanguage('bash', (core) => {
  const grammar = bash(core);
  grammar.contains?.unshift(
    { scope: 'built_in', begin: /^\s*(?:pnpm|npm|npx|yarn)\b/ },
    { scope: 'attr', begin: /\B--[a-z][\w-]*/i },
  );
  return grammar;
});
highlighter.registerLanguage('xml', xml);
highlighter.registerLanguage('typescript', typescript);

export function GalleryCodeBlock({ code, label, language, compact = false }: {
  readonly code: string;
  readonly label: string;
  readonly language: 'bash' | 'typescript' | 'xml';
  readonly compact?: boolean;
}) {
  const highlighted = useMemo(() => highlighter.highlight(code, { language }).value, [code, language]);
  const [copy, setCopy] = useState<{ code: string; success: boolean }>();
  const feedback = copy?.code === code ? copy.success ? 'Copied' : 'Copy failed' : '';

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopy({ code, success: true });
    } catch {
      setCopy({ code, success: false });
    }
  }

  return (
    <div className={compact ? 'emr-gallery-code emr-gallery-code--compact' : 'emr-gallery-code'}>
      <div className="emr-gallery-code-toolbar">
        <span role="status" className="emr-gallery-code-status">{feedback}</span>
        <button type="button" title={`Copy ${label}`} aria-label={`Copy ${label}`} onClick={copyCode}>
          <SvgIcon name={feedback === 'Copied' ? 'check' : 'copy'} />
        </button>
      </div>
      <pre tabIndex={0} aria-label={label}>
        {/* Highlight.js escapes the source before emitting token spans. */}
        <code className={`language-${language}`} dangerouslySetInnerHTML={{ __html: highlighted }} />
      </pre>
    </div>
  );
}
