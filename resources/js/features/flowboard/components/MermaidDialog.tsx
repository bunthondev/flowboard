import React, { useState } from 'react';
import { X, Wand2, Copy, Check } from 'lucide-react';
import {
    detectMermaid,
    detectTextFlow,
    type MermaidKind,
} from '../utils/mermaid';

const EXAMPLES: {
    kind: MermaidKind | 'outline';
    label: string;
    code: string;
}[] = [
    {
        kind: 'text',
        label: 'Text flow',
        code: `Accounting -> Expend -> Accounting system (vendor)
Accounting -> Payroll -> Bank transfer
Expend -> Travel, Office supplies
Expend -> Approved? -yes-> Pay vendor
Approved? -no-> Reject
Pay vendor ..> Archive`,
    },
    {
        kind: 'outline',
        label: 'Outline',
        code: `# Accounting
## Expend
- Accounting system (vendor)
  - Vendor portal
- Corporate cards
## Payroll
- Bank transfer`,
    },
    {
        kind: 'flowchart',
        label: 'Flowchart',
        code: `flowchart LR
  U([Customer]) --> C{Logged in?}
  C -- Yes --> P[Checkout]
  C -- No --> L[Login] --> P
  P --> DB[(Orders DB)]`,
    },
    {
        kind: 'sequence',
        label: 'Sequence',
        code: `sequenceDiagram
  participant B as Browser
  participant API
  participant DB as Database
  B->>API: POST /login
  API->>DB: SELECT user
  DB-->>API: user row
  API-->>B: 200 OK + cookie`,
    },
    {
        kind: 'state',
        label: 'State',
        code: `stateDiagram-v2
  [*] --> Draft
  Draft --> Review : submit
  Review --> Approved : approve
  Review --> Draft : request changes
  Approved --> [*]`,
    },
    {
        kind: 'er',
        label: 'ER',
        code: `erDiagram
  CUSTOMER ||--o{ ORDER : places
  ORDER ||--|{ ORDER_ITEM : contains
  PRODUCT ||--o{ ORDER_ITEM : "ordered in"
  ORDER {
    string id PK
    string customer_id FK
    date created_at
  }`,
    },
    {
        kind: 'class',
        label: 'Class',
        code: `classDiagram
  class Animal {
    +String name
    +speak() void
  }
  Animal <|-- Dog
  Animal <|-- Cat
  Dog : +fetch()
  Owner --> Animal : owns`,
    },
    {
        kind: 'mindmap',
        label: 'Mindmap',
        code: `mindmap
  root((Product launch))
    Marketing
      Ads
      Social
    Product
      Beta
      Docs
    Sales
      Pricing`,
    },
];

const KIND_NAMES: Record<MermaidKind, string> = {
    flowchart: 'flowchart',
    sequence: 'sequence diagram',
    state: 'state diagram',
    er: 'ER diagram',
    class: 'class diagram',
    mindmap: 'mindmap',
    text: 'text flow',
};

interface MermaidDialogProps {
    /** Throws (MermaidError) with a readable message when the text can't be imported */
    onImport: (code: string) => void;
    onClose: () => void;
}

/** Type a quick text flow / outline, or paste Mermaid (from an AI, docs, GitHub...), and get editable shapes and arrows. */
export const MermaidDialog: React.FC<MermaidDialogProps> = ({
    onImport,
    onClose,
}) => {
    const [code, setCode] = useState('');
    const [error, setError] = useState('');
    const [copied, setCopied] = useState(false);
    const mermaidKind = detectMermaid(code);
    const kind: MermaidKind | null =
        mermaidKind ?? (detectTextFlow(code) ? 'text' : null);
    const isOutline = kind === 'text' && !/(-+>|=+>|→|\.{2,}>)/.test(code);
    const prompt = `Create a Mermaid ${mermaidKind ? KIND_NAMES[mermaidKind] : 'flowchart'} of <describe your process or system>. Reply with only the Mermaid code.`;

    const submit = () => {
        try {
            onImport(code);
            onClose();
        } catch (err) {
            setError((err as Error).message || 'Could not read that diagram');
        }
    };

    return (
        <div className="editor-modal-backdrop" onClick={onClose}>
            <form
                className="editor-modal-card rooms-card mermaid-card"
                onClick={(e) => e.stopPropagation()}
                onSubmit={(e) => {
                    e.preventDefault();
                    if (code.trim()) submit();
                }}
                onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                        e.stopPropagation();
                        onClose();
                    }
                    if (
                        (e.metaKey || e.ctrlKey) &&
                        e.key === 'Enter' &&
                        code.trim()
                    ) {
                        e.preventDefault();
                        submit();
                    }
                }}
            >
                <div className="ed-header">
                    <div
                        className="ed-header-icon"
                        style={{
                            color: '#7c3aed',
                            backgroundColor: '#7c3aed14',
                        }}
                    >
                        <Wand2 size={17} />
                    </div>
                    <div className="ed-header-text">
                        <h3>Diagram from text</h3>
                        <p>
                            Type steps like <code>A -&gt; B -&gt; C</code> or an
                            outline, or paste Mermaid; it becomes editable
                            shapes and arrows.
                        </p>
                    </div>
                    <button
                        type="button"
                        className="ed-icon-btn"
                        onClick={onClose}
                        title="Close (Esc)"
                    >
                        <X size={17} />
                    </button>
                </div>

                <div className="mermaid-body">
                    <div className="ed-field">
                        <div className="ed-label-row">
                            <span className="ed-label">Ask your AI</span>
                            <button
                                type="button"
                                className="mermaid-copy"
                                onClick={() => {
                                    void navigator.clipboard?.writeText(prompt);
                                    setCopied(true);
                                    setTimeout(() => setCopied(false), 1500);
                                }}
                            >
                                {copied ? (
                                    <Check size={12} />
                                ) : (
                                    <Copy size={12} />
                                )}
                                <span>{copied ? 'Copied' : 'Copy prompt'}</span>
                            </button>
                        </div>
                        <div className="mermaid-prompt">{prompt}</div>
                    </div>

                    <div className="ed-field">
                        <div className="ed-label-row">
                            <span className="ed-label">Diagram text</span>
                            <span
                                className={`ed-hint ${code.trim() && !kind ? 'mermaid-bad' : ''}`}
                            >
                                {!code.trim()
                                    ? 'Text flow, outline, or Mermaid'
                                    : kind
                                      ? `Detected: ${isOutline ? 'outline' : KIND_NAMES[kind]}`
                                      : 'Add arrows (A -> B) or an indented outline'}
                            </span>
                        </div>
                        <textarea
                            className="ed-textarea mermaid-code"
                            autoFocus
                            spellCheck={false}
                            value={code}
                            onChange={(e) => {
                                setCode(e.target.value);
                                setError('');
                            }}
                            rows={11}
                            placeholder={
                                'Accounting -> Expend -> Accounting system (vendor)\nExpend -> Approved? -yes-> Pay vendor'
                            }
                        />
                        <div className="ed-suggestions">
                            <span className="ed-hint">Examples:</span>
                            {EXAMPLES.map((ex) => (
                                <button
                                    key={ex.kind}
                                    type="button"
                                    className={
                                        (
                                            ex.kind === 'outline'
                                                ? isOutline
                                                : kind === ex.kind && !isOutline
                                        )
                                            ? 'active'
                                            : ''
                                    }
                                    onClick={() => {
                                        setCode(ex.code);
                                        setError('');
                                    }}
                                >
                                    {ex.label}
                                </button>
                            ))}
                        </div>
                    </div>
                    <details className="flow-syntax">
                        <summary>Text flow syntax</summary>
                        <ul>
                            <li>
                                <code>A -&gt; B -&gt; C</code> steps in a chain;
                                the same name is the same box, so lines can
                                branch
                            </li>
                            <li>
                                <code>A -&gt; B, C, D</code> one to many ·{' '}
                                <code>B, C -&gt; D</code> many to one ·{' '}
                                <code>"Smith, John"</code> quotes keep a comma
                            </li>
                            <li>
                                <code>A -yes-&gt; B</code> text on the arrow ·{' '}
                                <code>A ..&gt; B</code> dashed ·{' '}
                                <code>A &lt;-&gt; B</code> two-way
                            </li>
                            <li>
                                <code>Approved?</code> ends with ? → decision ·{' '}
                                <code>(Start)</code> pill · <code>[(DB)]</code>{' '}
                                database · <code>[[Sub]]</code> subprocess ·{' '}
                                <code>{'{Check}'}</code> diamond
                            </li>
                            <li>
                                <code># Heading</code>, <code>## Sub</code>,{' '}
                                <code>- bullet</code> (indent to nest): an
                                outline, each item linked from its parent
                            </li>
                            <li>
                                <code>direction LR</code> or{' '}
                                <code>direction TB</code> to choose the layout
                            </li>
                        </ul>
                    </details>
                    {error && <p className="rooms-error">{error}</p>}
                </div>

                <div className="ed-footer">
                    <span className="ed-hint">
                        Tip: paste Mermaid or arrow lines straight onto the
                        board (Cmd+V).
                    </span>
                    <div className="ed-footer-right">
                        <button
                            type="button"
                            className="ed-btn"
                            onClick={onClose}
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="ed-btn primary"
                            disabled={!kind}
                        >
                            <span>Insert diagram</span>
                            <kbd>⌘↵</kbd>
                        </button>
                    </div>
                </div>
            </form>
        </div>
    );
};
