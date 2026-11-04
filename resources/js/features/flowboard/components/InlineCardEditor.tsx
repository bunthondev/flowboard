import React, { useState, useEffect, useRef } from 'react';
import type {
    BoardElement,
    FlowCardElement,
    TextElement,
    StepBadgeElement,
    ShapeElement,
    ConnectorElement,
    FlowShapeType,
    FontFamily,
} from '../types/board';
import { MARKER_COLORS } from '../utils/constants';
import { calculateCardDimensions, getTextWidth } from '../utils/geometry';
import { FLOW_SHAPES } from '../utils/shapeGeometry';
import { FONT_CATEGORIES, FONTS, fontStack, getFontInfo } from '../utils/fonts';
import { WhiteboardElementRenderer } from './WhiteboardElementRenderer';
import {
    X,
    Trash2,
    Copy,
    BringToFront,
    SendToBack,
    Sparkles,
    Heading,
    Minus,
    Highlighter,
    Hash,
    Type,
    CreditCard,
    Shapes,
    Pipette,
    ArrowRight,
    Plus,
    CornerDownRight,
    Spline,
    ChevronDown,
    FlipHorizontal2,
} from 'lucide-react';

interface InlineCardEditorProps {
    element: BoardElement;
    onSave: (updated: BoardElement) => void;
    onDuplicate: (element: BoardElement) => void;
    onBringToFront?: (element: BoardElement) => void;
    onSendToBack?: (element: BoardElement) => void;
    onDelete: (id: string) => void;
    onClose: () => void;
}

function formDefaults(element: BoardElement) {
    const f = {
        cardTitle: '',
        bulletsText: '',
        stepNum: undefined as number | undefined,
        color: '#d92626',
        fontFamily: 'Caveat' as FontFamily,
        textContent: '',
        fontSize: 24,
        shapeLabel: '',
        shapeType: 'diamond' as FlowShapeType,
        shapeFill: '#ffffff',
        cardBgFill: '#ffffff',
        arrowLabel: '',
        arrowStyle: 'straight' as 'straight' | 'orthogonal' | 'curved',
        arrowCornerCount: 'auto' as 'auto' | 1 | 2 | 3,
        arrowCornerMode: 'auto' as
            | 'auto'
            | 'horizontal-first'
            | 'vertical-first'
            | 'stepped',
        arrowLabelBg: '#ffffff',
        arrowStartLabel: '',
        arrowEndLabel: '',
    };
    if (element.type === 'card') {
        const card = element as FlowCardElement;
        f.cardTitle = card.title || '';
        f.bulletsText = (card.bullets || []).join('\n');
        f.stepNum = card.stepNumber;
        f.color = card.color || '#d92626';
        f.cardBgFill = card.bgFill || '#ffffff';
        f.fontFamily = card.fontFamily || 'Caveat';
    } else if (element.type === 'text') {
        const txt = element as TextElement;
        f.textContent = txt.text || '';
        f.fontSize = txt.fontSize || 24;
        f.color = txt.color || '#1e293b';
        f.fontFamily = txt.fontFamily || 'Plus Jakarta Sans';
    } else if (element.type === 'step') {
        const stp = element as StepBadgeElement;
        f.stepNum = stp.stepNumber || 1;
        f.color = stp.color || '#2563eb';
    } else if (element.type === 'shape') {
        const shp = element as ShapeElement;
        f.shapeLabel = shp.label || '';
        f.shapeType = shp.shapeType || 'diamond';
        f.color = shp.color || '#2563eb';
        f.shapeFill = shp.fillColor || '#ffffff';
        f.fontFamily = shp.fontFamily || 'Plus Jakarta Sans';
        f.fontSize = shp.fontSize || 16;
    } else if (element.type === 'arrow' || element.type === 'branch') {
        const conn = element as ConnectorElement;
        f.arrowLabel = conn.label || '';
        f.arrowStyle =
            conn.style === 'orthogonal' || conn.style === 'curved'
                ? conn.style
                : 'straight';
        f.arrowCornerCount = conn.cornerCount || 'auto';
        f.arrowCornerMode = conn.cornerMode || 'auto';
        f.arrowLabelBg = conn.labelBg || '#ffffff';
        f.arrowStartLabel = conn.startLabel || '';
        f.arrowEndLabel = conn.endLabel || '';
        f.color = conn.color || '#2563eb';
        f.fontFamily = conn.fontFamily || 'Plus Jakarta Sans';
        f.fontSize = conn.fontSize || 13;
    }
    return f;
}

export const InlineCardEditor: React.FC<InlineCardEditorProps> = ({
    element,
    onSave,
    onDuplicate,
    onBringToFront,
    onSendToBack,
    onDelete,
    onClose,
}) => {
    // Form state, seeded once from the element (parent remounts via key per element)
    const [init] = useState(() => formDefaults(element));
    // Card state
    const [cardTitle, setCardTitle] = useState(init.cardTitle);
    const [bulletsText, setBulletsText] = useState(init.bulletsText);
    const [stepNum, setStepNum] = useState<number | undefined>(init.stepNum);
    const [color, setColor] = useState(init.color);
    const [cardBgFill, setCardBgFill] = useState<string>(init.cardBgFill);
    const [fontFamily, setFontFamily] = useState<FontFamily>(init.fontFamily);

    // Text state
    const [textContent, setTextContent] = useState(init.textContent);
    const [fontSize, setFontSize] = useState(init.fontSize);

    // Shape state
    const [shapeLabel, setShapeLabel] = useState(init.shapeLabel);
    const [shapeType, setShapeType] = useState<FlowShapeType>(init.shapeType);
    const [shapeFill, setShapeFill] = useState<string>(init.shapeFill);

    // Arrow / Connector state
    const [arrowLabel, setArrowLabel] = useState(init.arrowLabel);
    const [arrowStyle, setArrowStyle] = useState<
        'straight' | 'orthogonal' | 'curved'
    >(init.arrowStyle);
    const [arrowCornerCount, setArrowCornerCount] = useState<
        'auto' | 1 | 2 | 3
    >(init.arrowCornerCount);
    const [arrowCornerMode, setArrowCornerMode] = useState<
        'auto' | 'horizontal-first' | 'vertical-first' | 'stepped'
    >(init.arrowCornerMode);
    const [arrowLabelBg, setArrowLabelBg] = useState<string>(init.arrowLabelBg);
    const [arrowStartLabel, setArrowStartLabel] = useState(
        init.arrowStartLabel,
    );
    const [arrowEndLabel, setArrowEndLabel] = useState(init.arrowEndLabel);

    const textareaRef = useRef<HTMLTextAreaElement>(null);

    // Handle Save
    const handleApply = () => {
        if (element.type === 'card') {
            const card = element as FlowCardElement;
            const bullets = bulletsText
                .split('\n')
                .filter((line) => line.trim().length > 0);
            const { width, height } = calculateCardDimensions(
                cardTitle,
                bullets,
                fontFamily,
                stepNum,
            );
            const updated: FlowCardElement = {
                ...card,
                title: cardTitle,
                bullets,
                stepNumber: stepNum,
                color,
                fontFamily,
                width,
                height,
                bgFill: cardBgFill,
            };
            onSave(updated);
        } else if (element.type === 'text') {
            const updated: TextElement = {
                ...(element as TextElement),
                text: textContent,
                fontSize: Number(fontSize) || 24,
                color,
                fontFamily,
            };
            onSave(updated);
        } else if (element.type === 'step') {
            const updated: StepBadgeElement = {
                ...(element as StepBadgeElement),
                stepNumber: Number(stepNum) || 1,
                color,
            };
            onSave(updated);
        } else if (element.type === 'shape') {
            const updated: ShapeElement = {
                ...(element as ShapeElement),
                shapeType,
                label: shapeLabel,
                color,
                fillColor: shapeFill,
                fontFamily,
                fontSize: Number(fontSize) || 16,
                strokeWidth: (element as ShapeElement).strokeWidth || 2,
            };
            onSave(updated);
        } else if (element.type === 'arrow' || element.type === 'branch') {
            const conn = element as ConnectorElement;
            const updated: ConnectorElement = {
                ...conn,
                label: arrowLabel.trim(),
                // branches keep their own style (fork/brace/tree)
                ...(element.type === 'arrow'
                    ? {
                          style: arrowStyle,
                          cornerCount: arrowCornerCount,
                          cornerMode: arrowCornerMode,
                          startLabel: arrowStartLabel.trim() || undefined,
                          endLabel: arrowEndLabel.trim() || undefined,
                      }
                    : {}),
                labelBg: arrowLabelBg,
                color,
                fontFamily,
                fontSize: Number(fontSize) || 13,
            };
            onSave(updated);
        }
        onClose();
    };

    // Keyboard shortcut listener: Cmd/Ctrl + Enter to save, Esc to close
    const keyActions = useRef({ handleApply, onClose });
    useEffect(() => {
        keyActions.current = { handleApply, onClose };
    });
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                keyActions.current.handleApply();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                keyActions.current.onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    // Insert or wrap markdown formatting in the textarea
    const insertFormatting = (
        prefix: string,
        suffix = '',
        defaultText = '',
    ) => {
        const textarea = textareaRef.current;
        if (!textarea) {
            setBulletsText(
                (prev) =>
                    prev +
                    (prev && !prev.endsWith('\n') ? '\n' : '') +
                    prefix +
                    defaultText +
                    suffix +
                    '\n',
            );
            return;
        }
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const currentVal = textarea.value;
        const selected = currentVal.substring(start, end);
        const insertText = selected || defaultText;

        const before = currentVal.substring(0, start);
        const after = currentVal.substring(end);

        const needsPrecedingNewline =
            (prefix.startsWith('#') ||
                prefix.startsWith('-') ||
                prefix.startsWith('[')) &&
            before.length > 0 &&
            !before.endsWith('\n');
        const lead = needsPrecedingNewline ? '\n' : '';
        const trail =
            (prefix.startsWith('#') || prefix.startsWith('-')) &&
            !after.startsWith('\n')
                ? '\n'
                : '';

        const replacement = lead + prefix + insertText + suffix + trail;
        const newContent = before + replacement + after;
        setBulletsText(newContent);

        setTimeout(() => {
            textarea.focus();
            const newPos =
                start +
                lead.length +
                prefix.length +
                insertText.length +
                suffix.length;
            textarea.setSelectionRange(newPos, newPos);
        }, 10);
    };

    // Calculate live preview element
    const getPreviewData = () => {
        if (element.type === 'card') {
            const bullets = bulletsText.split('\n');
            const filteredBullets = bullets.filter((b) => b.trim().length > 0);
            const displayBullets =
                filteredBullets.length > 0
                    ? bullets
                    : ['- Add your step item here'];
            const dims = calculateCardDimensions(
                cardTitle || 'Card Title',
                displayBullets,
                fontFamily,
                stepNum,
            );
            const previewCard: FlowCardElement = {
                id: 'preview-card',
                type: 'card',
                x: 24,
                y: 24,
                width: dims.width,
                height: dims.height,
                title: cardTitle || 'Card Title',
                bullets: displayBullets,
                stepNumber: stepNum,
                color,
                fontFamily,
                bgFill: cardBgFill,
            };
            return {
                element: previewCard,
                viewBox: `0 0 ${dims.width + 48} ${dims.height + 48}`,
                meta: `${dims.width} × ${dims.height} px`,
                badge: `${filteredBullets.length} bullet item${filteredBullets.length === 1 ? '' : 's'}`,
            };
        } else if (element.type === 'shape') {
            const shp = element as ShapeElement;
            const width = shp.width || 170;
            const height = shp.height || 105;
            const previewShape: ShapeElement = {
                id: 'preview-shape',
                type: 'shape',
                x: 24,
                y: 24,
                width,
                height,
                shapeType,
                label: shapeLabel || 'Shape Label',
                color,
                fillColor: shapeFill,
                fontFamily,
                fontSize,
                strokeWidth: shp.strokeWidth || 2,
            };
            return {
                element: previewShape,
                viewBox: `0 0 ${width + 48} ${height + 48}`,
                meta: `${width} × ${height} px`,
                badge:
                    FLOW_SHAPES.find((s) => s.id === shapeType)?.name ||
                    shapeType,
            };
        } else if (element.type === 'text') {
            const previewText = textContent || 'Sample Text';
            const previewTextEl: TextElement = {
                id: 'preview-text',
                type: 'text',
                x: 24,
                y: 24 + fontSize,
                text: previewText,
                fontSize,
                color,
                fontFamily,
            };
            const textWidth = Math.max(140, getTextWidth(previewTextEl));
            return {
                element: previewTextEl,
                viewBox: `0 0 ${textWidth + 48} ${fontSize * 2 + 48}`,
                meta: `${fontSize}px font`,
                badge: fontFamily,
            };
        } else if (element.type === 'step') {
            const previewStep: StepBadgeElement = {
                id: 'preview-step',
                type: 'step',
                x: 48,
                y: 48,
                radius: 24,
                stepNumber: Number(stepNum) || 1,
                color,
            };
            return {
                element: previewStep,
                viewBox: `0 0 96 96`,
                meta: `Radius 24px`,
                badge: `Step Badge #${stepNum || 1}`,
            };
        } else if (element.type === 'arrow' || element.type === 'branch') {
            const conn = element as ConnectorElement;
            const isOrtho = arrowStyle === 'orthogonal';
            const isCurved = arrowStyle === 'curved';
            const startPt = { x: 30, y: isOrtho ? 35 : isCurved ? 80 : 80 };
            const endPt = { x: 230, y: isOrtho ? 125 : isCurved ? 80 : 80 };
            const previewArrow: ConnectorElement = {
                id: 'preview-arrow',
                type: 'arrow',
                startPoint: startPt,
                endPoint: endPt,
                style: arrowStyle,
                cornerCount: arrowCornerCount,
                cornerMode: arrowCornerMode,
                label: arrowLabel.trim(),
                labelBg: arrowLabelBg,
                // line and end styles as on the board (changed from the arrow menu)
                dashed: conn.dashed,
                linePattern: conn.linePattern,
                startHead: conn.startHead,
                endHead: conn.endHead,
                showArrowheads: conn.showArrowheads,
                sharpCorners: conn.sharpCorners,
                startLabel:
                    element.type === 'arrow'
                        ? arrowStartLabel.trim()
                        : undefined,
                endLabel:
                    element.type === 'arrow' ? arrowEndLabel.trim() : undefined,
                color,
                strokeWidth: conn.strokeWidth || 2.5,
                fontFamily,
                fontSize: Number(fontSize) || 13,
            };
            return {
                element: previewArrow,
                viewBox: '0 0 260 160',
                meta: arrowLabel.trim()
                    ? `Text: "${arrowLabel.trim()}"`
                    : 'Middle Text',
                badge: isOrtho
                    ? 'Elbow Corner'
                    : isCurved
                      ? 'Curved'
                      : 'Straight',
            };
        }
        return null;
    };

    const previewData = getPreviewData();
    const activeColorObj = MARKER_COLORS.find(
        (c) => c.hex.toLowerCase() === color.toLowerCase(),
    );

    const kind =
        element.type === 'arrow' || element.type === 'branch'
            ? 'arrow'
            : element.type;
    const TITLES: Record<string, [string, string]> = {
        card: ['Edit card', 'Title, items and style of this process card'],
        shape: ['Edit shape', 'Type, label and style of this shape'],
        text: ['Edit text', 'Content and style of this text'],
        step: ['Edit step', 'Number and color of this step badge'],
        arrow: ['Edit arrow', 'Label, route and style of this connection'],
    };
    const [title, subtitle] = TITLES[kind] ?? TITLES.card;
    const inkTint = `${color}18`;

    const fillOptions = (withNone: boolean): SwatchOption[] => [
        { value: '#ffffff', label: 'White', border: '#cbd5e1' },
        { value: inkTint, label: 'Ink tint', border: `${color}40` },
        { value: '#fefce8', label: 'Yellow', border: '#fde68a' },
        { value: '#f0fdf4', label: 'Green', border: '#bbf7d0' },
        { value: '#eff6ff', label: 'Blue', border: '#bfdbfe' },
        { value: '#fff7ed', label: 'Orange', border: '#fed7aa' },
        { value: '#faf5ff', label: 'Purple', border: '#e9d5ff' },
        ...(withNone
            ? [{ value: 'transparent', label: 'None', border: '#cbd5e1' }]
            : []),
    ];

    const appearance = (opts: {
        fill?: {
            value: string;
            onChange: (v: string) => void;
            withNone?: boolean;
        };
        font?: boolean;
    }) => (
        <section className="ed-section">
            <div className="ed-section-title">Appearance</div>
            <Field
                label="Color"
                hint={
                    activeColorObj ? activeColorObj.name : color.toUpperCase()
                }
            >
                <div className="ed-color-row">
                    <Swatches
                        options={MARKER_COLORS.map((c) => ({
                            value: c.hex,
                            label: c.name,
                        }))}
                        value={color}
                        onChange={setColor}
                        round
                        solid
                    />
                    <input
                        className="ed-input ed-hex"
                        value={color}
                        onChange={(e) => setColor(e.target.value)}
                        spellCheck={false}
                        aria-label="Hex color"
                    />
                </div>
            </Field>
            {opts.fill && (
                <Field
                    label="Fill"
                    hint={
                        fillOptions(true).find(
                            (o) => o.value === opts.fill!.value,
                        )?.label ?? opts.fill.value
                    }
                >
                    <Swatches
                        options={fillOptions(!!opts.fill.withNone)}
                        value={opts.fill.value}
                        onChange={opts.fill.onChange}
                    />
                </Field>
            )}
            {opts.font && (
                <Field label="Font" hint={getFontInfo(fontFamily).category}>
                    <FontSelect value={fontFamily} onChange={setFontFamily} />
                </Field>
            )}
        </section>
    );

    return (
        <div className="editor-modal-backdrop" onClick={onClose}>
            <div
                className="editor-modal-card redesigned ed-modal"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="ed-header">
                    <div
                        className="ed-header-icon"
                        style={{ color, backgroundColor: `${color}14` }}
                    >
                        {kind === 'card' && <CreditCard size={17} />}
                        {kind === 'shape' && <Shapes size={17} />}
                        {kind === 'text' && <Type size={17} />}
                        {kind === 'step' && <Hash size={17} />}
                        {kind === 'arrow' && <ArrowRight size={17} />}
                    </div>
                    <div className="ed-header-text">
                        <h3>{title}</h3>
                        <p>{subtitle}</p>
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

                <div className="modal-body-split">
                    <div className="modal-form-col ed-form">
                        {element.type === 'card' && (
                            <>
                                <section className="ed-section">
                                    <div className="ed-section-title">
                                        Content
                                    </div>
                                    <div className="ed-row">
                                        <Field label="Title" grow>
                                            <input
                                                className="ed-input"
                                                value={cardTitle}
                                                onChange={(e) =>
                                                    setCardTitle(e.target.value)
                                                }
                                                placeholder="Card title"
                                                autoFocus
                                            />
                                        </Field>
                                        <Field label="Step">
                                            <div className="ed-stepper">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setStepNum((n) =>
                                                            n && n > 1
                                                                ? n - 1
                                                                : undefined,
                                                        )
                                                    }
                                                    title="Decrease (to none)"
                                                >
                                                    <Minus size={13} />
                                                </button>
                                                <span
                                                    className={
                                                        stepNum
                                                            ? ''
                                                            : 'ed-muted'
                                                    }
                                                >
                                                    {stepNum ?? 'None'}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setStepNum(
                                                            (n) => (n ?? 0) + 1,
                                                        )
                                                    }
                                                    title="Increase"
                                                >
                                                    <Plus size={13} />
                                                </button>
                                            </div>
                                        </Field>
                                    </div>
                                    <Field
                                        label="Items"
                                        hint={`${bulletsText.split('\n').filter((l) => l.trim()).length} lines`}
                                    >
                                        <div className="ed-textarea-wrap">
                                            <div className="ed-format-bar">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        insertFormatting(
                                                            '# ',
                                                            '',
                                                            'Section title',
                                                        )
                                                    }
                                                    title="Section heading (# Title)"
                                                >
                                                    <Heading size={13} />
                                                    <span>Section</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        insertFormatting(
                                                            '---\n',
                                                            '',
                                                            '',
                                                        )
                                                    }
                                                    title="Divider line (---)"
                                                >
                                                    <Minus size={13} />
                                                    <span>Divider</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        insertFormatting(
                                                            '==',
                                                            '==',
                                                            'Highlighted note',
                                                        )
                                                    }
                                                    title="Highlight (==text==)"
                                                >
                                                    <Highlighter size={13} />
                                                    <span>Highlight</span>
                                                </button>
                                                <span className="ed-format-sep" />
                                                {(
                                                    [
                                                        'red',
                                                        'green',
                                                        'blue',
                                                        'orange',
                                                        'purple',
                                                    ] as const
                                                ).map((c) => (
                                                    <button
                                                        key={c}
                                                        type="button"
                                                        className="ed-format-dot"
                                                        onClick={() =>
                                                            insertFormatting(
                                                                `[${c}]- `,
                                                                '',
                                                                `${c[0].toUpperCase()}${c.slice(1)} item`,
                                                            )
                                                        }
                                                        title={`Colored item ([${c}]- Item)`}
                                                    >
                                                        <span
                                                            style={{
                                                                background:
                                                                    ITEM_COLORS[
                                                                        c
                                                                    ],
                                                            }}
                                                        />
                                                    </button>
                                                ))}
                                            </div>
                                            <textarea
                                                ref={textareaRef}
                                                className="ed-textarea"
                                                value={bulletsText}
                                                onChange={(e) =>
                                                    setBulletsText(
                                                        e.target.value,
                                                    )
                                                }
                                                rows={6}
                                                placeholder={
                                                    '- First step\n- Second step\n# Section\n- Another step'
                                                }
                                            />
                                        </div>
                                        <p className="ed-help">
                                            One item per line. # makes a
                                            section, --- a divider, ==text== a
                                            highlight.
                                        </p>
                                    </Field>
                                </section>
                                {appearance({
                                    fill: {
                                        value: cardBgFill,
                                        onChange: setCardBgFill,
                                        withNone: true,
                                    },
                                    font: true,
                                })}
                            </>
                        )}

                        {element.type === 'shape' && (
                            <>
                                <section className="ed-section">
                                    <div className="ed-section-title">
                                        Content
                                    </div>
                                    <Field label="Shape type">
                                        <ShapeTypePicker
                                            value={shapeType}
                                            onChange={setShapeType}
                                            color={color}
                                        />
                                    </Field>
                                    <Field label="Label">
                                        <textarea
                                            className="ed-textarea"
                                            value={shapeLabel}
                                            onChange={(e) =>
                                                setShapeLabel(e.target.value)
                                            }
                                            rows={2}
                                            placeholder="Shape label"
                                            autoFocus
                                        />
                                    </Field>
                                    <Field
                                        label="Text size"
                                        hint={`${fontSize}px`}
                                    >
                                        <input
                                            type="range"
                                            className="ed-range"
                                            min={10}
                                            max={40}
                                            value={fontSize}
                                            onChange={(e) =>
                                                setFontSize(
                                                    Number(e.target.value),
                                                )
                                            }
                                        />
                                    </Field>
                                </section>
                                {appearance({
                                    fill: {
                                        value: shapeFill,
                                        onChange: setShapeFill,
                                        withNone: true,
                                    },
                                    font: true,
                                })}
                            </>
                        )}

                        {element.type === 'text' && (
                            <>
                                <section className="ed-section">
                                    <div className="ed-section-title">
                                        Content
                                    </div>
                                    <Field label="Text">
                                        <textarea
                                            className="ed-textarea"
                                            value={textContent}
                                            onChange={(e) =>
                                                setTextContent(e.target.value)
                                            }
                                            rows={3}
                                            placeholder="Type text"
                                            autoFocus
                                        />
                                    </Field>
                                    <Field
                                        label="Text size"
                                        hint={`${fontSize}px`}
                                    >
                                        <input
                                            type="range"
                                            className="ed-range"
                                            min={12}
                                            max={72}
                                            value={fontSize}
                                            onChange={(e) =>
                                                setFontSize(
                                                    Number(e.target.value),
                                                )
                                            }
                                        />
                                    </Field>
                                </section>
                                {appearance({ font: true })}
                            </>
                        )}

                        {element.type === 'step' && (
                            <>
                                <section className="ed-section">
                                    <div className="ed-section-title">
                                        Content
                                    </div>
                                    <Field label="Step number">
                                        <div className="ed-stepper">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setStepNum((n) =>
                                                        Math.max(
                                                            1,
                                                            (n ?? 1) - 1,
                                                        ),
                                                    )
                                                }
                                                title="Decrease"
                                            >
                                                <Minus size={13} />
                                            </button>
                                            <span>{stepNum ?? 1}</span>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setStepNum(
                                                        (n) => (n ?? 0) + 1,
                                                    )
                                                }
                                                title="Increase"
                                            >
                                                <Plus size={13} />
                                            </button>
                                        </div>
                                    </Field>
                                </section>
                                {appearance({})}
                            </>
                        )}

                        {(element.type === 'arrow' ||
                            element.type === 'branch') && (
                            <>
                                <section className="ed-section">
                                    <div className="ed-section-title">
                                        Content
                                    </div>
                                    <Field
                                        label="Label"
                                        hint="Shown in the middle"
                                    >
                                        <input
                                            className="ed-input"
                                            value={arrowLabel}
                                            onChange={(e) =>
                                                setArrowLabel(e.target.value)
                                            }
                                            placeholder="e.g. Yes, Submit, HTTPS"
                                            autoFocus
                                        />
                                        <div className="ed-suggestions">
                                            {[
                                                'Yes',
                                                'No',
                                                'Next',
                                                'Submit',
                                                'Approved',
                                                'Rejected',
                                            ].map((sug) => (
                                                <button
                                                    key={sug}
                                                    type="button"
                                                    className={
                                                        arrowLabel === sug
                                                            ? 'active'
                                                            : ''
                                                    }
                                                    onClick={() =>
                                                        setArrowLabel(
                                                            arrowLabel === sug
                                                                ? ''
                                                                : sug,
                                                        )
                                                    }
                                                >
                                                    {sug}
                                                </button>
                                            ))}
                                        </div>
                                    </Field>
                                    {element.type === 'arrow' && (
                                        <div className="ed-row">
                                            <Field
                                                label="Start label"
                                                hint="Near the start"
                                                grow
                                            >
                                                <input
                                                    className="ed-input"
                                                    value={arrowStartLabel}
                                                    onChange={(e) =>
                                                        setArrowStartLabel(
                                                            e.target.value,
                                                        )
                                                    }
                                                    placeholder="e.g. 1"
                                                />
                                            </Field>
                                            <Field
                                                label="End label"
                                                hint="Near the end"
                                                grow
                                            >
                                                <input
                                                    className="ed-input"
                                                    value={arrowEndLabel}
                                                    onChange={(e) =>
                                                        setArrowEndLabel(
                                                            e.target.value,
                                                        )
                                                    }
                                                    placeholder="e.g. 0..*"
                                                />
                                            </Field>
                                        </div>
                                    )}
                                    {element.type === 'arrow' && (
                                        <Field label="Route">
                                            <Segmented
                                                options={[
                                                    {
                                                        value: 'straight',
                                                        label: 'Straight',
                                                        icon: (
                                                            <ArrowRight
                                                                size={13}
                                                            />
                                                        ),
                                                    },
                                                    {
                                                        value: 'orthogonal',
                                                        label: 'Corner',
                                                        icon: (
                                                            <CornerDownRight
                                                                size={13}
                                                            />
                                                        ),
                                                    },
                                                    {
                                                        value: 'curved',
                                                        label: 'Curved',
                                                        icon: (
                                                            <Spline size={13} />
                                                        ),
                                                    },
                                                ]}
                                                value={arrowStyle}
                                                onChange={(v) =>
                                                    setArrowStyle(
                                                        v as
                                                            | 'straight'
                                                            | 'orthogonal'
                                                            | 'curved',
                                                    )
                                                }
                                            />
                                        </Field>
                                    )}
                                    {element.type === 'arrow' &&
                                        arrowStyle === 'orthogonal' && (
                                            <Field label="Corners">
                                                <div className="ed-color-row">
                                                    <Segmented
                                                        options={(
                                                            [
                                                                'auto',
                                                                1,
                                                                2,
                                                                3,
                                                            ] as const
                                                        ).map((c) => ({
                                                            value: String(c),
                                                            label:
                                                                c === 'auto'
                                                                    ? 'Auto'
                                                                    : String(c),
                                                        }))}
                                                        value={String(
                                                            arrowCornerCount,
                                                        )}
                                                        onChange={(v) =>
                                                            setArrowCornerCount(
                                                                v === 'auto'
                                                                    ? 'auto'
                                                                    : (Number(
                                                                          v,
                                                                      ) as
                                                                          | 1
                                                                          | 2
                                                                          | 3),
                                                            )
                                                        }
                                                    />
                                                    <button
                                                        type="button"
                                                        className="ed-btn ed-btn-sm"
                                                        onClick={() =>
                                                            setArrowCornerMode(
                                                                (m) =>
                                                                    m ===
                                                                    'horizontal-first'
                                                                        ? 'vertical-first'
                                                                        : 'horizontal-first',
                                                            )
                                                        }
                                                        title="Flip corner direction"
                                                    >
                                                        <FlipHorizontal2
                                                            size={13}
                                                        />
                                                        <span>Flip</span>
                                                    </button>
                                                </div>
                                            </Field>
                                        )}
                                    <Field
                                        label="Label background"
                                        hint={
                                            fillOptions(true).find(
                                                (o) => o.value === arrowLabelBg,
                                            )?.label ?? arrowLabelBg
                                        }
                                    >
                                        <Swatches
                                            options={[
                                                {
                                                    value: '#ffffff',
                                                    label: 'White',
                                                    border: '#cbd5e1',
                                                },
                                                {
                                                    value: 'transparent',
                                                    label: 'None',
                                                    border: '#cbd5e1',
                                                },
                                                {
                                                    value: '#fefce8',
                                                    label: 'Yellow',
                                                    border: '#fde68a',
                                                },
                                                {
                                                    value: '#f0fdf4',
                                                    label: 'Green',
                                                    border: '#bbf7d0',
                                                },
                                                {
                                                    value: '#eff6ff',
                                                    label: 'Blue',
                                                    border: '#bfdbfe',
                                                },
                                            ]}
                                            value={arrowLabelBg}
                                            onChange={setArrowLabelBg}
                                            noCustom
                                        />
                                    </Field>
                                </section>
                                {appearance({ font: true })}
                            </>
                        )}
                    </div>

                    {/* Right Column: Live Whiteboard Preview */}
                    <div className="modal-preview-col">
                        <div className="preview-panel-header">
                            <div className="preview-status-indicator">
                                <span className="live-pulse-dot" />
                                <span className="preview-header-label">
                                    LIVE PREVIEW
                                </span>
                            </div>
                            {previewData?.meta && (
                                <div className="preview-meta-badge">
                                    {previewData.meta}
                                </div>
                            )}
                        </div>

                        <div className="preview-whiteboard-stage">
                            <div className="whiteboard-preview-canvas-wrapper">
                                {previewData && (
                                    <svg
                                        viewBox={previewData.viewBox}
                                        className="preview-svg-element"
                                        preserveAspectRatio="xMidYMid meet"
                                    >
                                        <defs>
                                            <filter
                                                id="marker-texture"
                                                x="-10%"
                                                y="-10%"
                                                width="120%"
                                                height="120%"
                                            >
                                                <feTurbulence
                                                    type="fractalNoise"
                                                    baseFrequency="0.04"
                                                    numOctaves="2"
                                                    result="noise"
                                                />
                                                <feDisplacementMap
                                                    in="SourceGraphic"
                                                    in2="noise"
                                                    scale="1.4"
                                                    xChannelSelector="R"
                                                    yChannelSelector="G"
                                                />
                                            </filter>
                                        </defs>
                                        <WhiteboardElementRenderer
                                            element={previewData.element}
                                            isSelected={false}
                                            isHighlighted={false}
                                        />
                                    </svg>
                                )}
                            </div>
                        </div>

                        <div className="preview-panel-footer">
                            <div className="preview-footer-chips">
                                <span className="preview-chip">
                                    <span
                                        className="chip-dot"
                                        style={{ backgroundColor: color }}
                                    />
                                    {activeColorObj
                                        ? activeColorObj.name
                                        : color}
                                </span>
                                <span className="preview-chip">
                                    <Type size={11} />
                                    {getFontInfo(fontFamily).label}
                                </span>
                                {previewData?.badge && (
                                    <span className="preview-chip">
                                        <Sparkles size={11} />
                                        {previewData.badge}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                <div className="ed-footer">
                    <div className="ed-footer-left">
                        <button
                            type="button"
                            className="ed-ghost-btn danger"
                            onClick={() => {
                                onDelete(element.id);
                                onClose();
                            }}
                            title="Delete this element"
                        >
                            <Trash2 size={14} />
                            <span>Delete</span>
                        </button>
                        <button
                            type="button"
                            className="ed-ghost-btn"
                            onClick={() => {
                                onDuplicate(element);
                                onClose();
                            }}
                            title="Duplicate this element"
                        >
                            <Copy size={14} />
                            <span>Duplicate</span>
                        </button>
                        {onBringToFront && (
                            <button
                                type="button"
                                className="ed-ghost-btn"
                                onClick={() => onBringToFront(element)}
                                title="Bring to front"
                            >
                                <BringToFront size={14} />
                                <span>To front</span>
                            </button>
                        )}
                        {onSendToBack && (
                            <button
                                type="button"
                                className="ed-ghost-btn"
                                onClick={() => onSendToBack(element)}
                                title="Send to back"
                            >
                                <SendToBack size={14} />
                                <span>To back</span>
                            </button>
                        )}
                    </div>
                    <div className="ed-footer-right">
                        <button
                            type="button"
                            className="ed-btn"
                            onClick={onClose}
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            className="ed-btn primary"
                            onClick={handleApply}
                            title="Save (Cmd+Enter)"
                        >
                            <span>Save</span>
                            <kbd>⌘↵</kbd>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

// ---- small form controls (local to the editor) ----

const ITEM_COLORS = {
    red: '#dc2626',
    green: '#059669',
    blue: '#2563eb',
    orange: '#ea580c',
    purple: '#7c3aed',
} as const;

const Field: React.FC<{
    label: string;
    hint?: string;
    grow?: boolean;
    children: React.ReactNode;
}> = ({ label, hint, grow, children }) => (
    <div className={`ed-field ${grow ? 'grow' : ''}`}>
        <div className="ed-label-row">
            <label className="ed-label">{label}</label>
            {hint && <span className="ed-hint">{hint}</span>}
        </div>
        {children}
    </div>
);

interface SwatchOption {
    value: string;
    label: string;
    border?: string;
}

/** Row of color swatches with an optional custom picker; the current value gets a ring. */
const Swatches: React.FC<{
    options: SwatchOption[];
    value: string;
    onChange: (v: string) => void;
    round?: boolean;
    solid?: boolean;
    noCustom?: boolean;
}> = ({ options, value, onChange, round, solid, noCustom }) => {
    const isPreset = options.some(
        (o) => o.value.toLowerCase() === value.toLowerCase(),
    );
    return (
        <div className="ed-swatches">
            {options.map((o) => (
                <button
                    key={o.label}
                    type="button"
                    className={`ed-swatch ${round ? 'round' : ''} ${o.value.toLowerCase() === value.toLowerCase() ? 'active' : ''}`}
                    style={{
                        background:
                            o.value === 'transparent'
                                ? 'repeating-conic-gradient(#e2e8f0 0% 25%, #ffffff 0% 50%) 50% / 8px 8px'
                                : o.value,
                        borderColor: solid ? o.value : o.border,
                    }}
                    onClick={() => onChange(o.value)}
                    title={o.label}
                    aria-label={o.label}
                />
            ))}
            {!noCustom && (
                <label
                    className={`ed-swatch ed-swatch-custom ${round ? 'round' : ''} ${isPreset ? '' : 'active'}`}
                    title="Custom color"
                >
                    <input
                        type="color"
                        value={
                            /^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff'
                        }
                        onChange={(e) => onChange(e.target.value)}
                    />
                    <Pipette size={11} />
                </label>
            )}
        </div>
    );
};

/** Compact segmented control (font, route, corners). */
const Segmented: React.FC<{
    options: {
        value: string;
        label: string;
        icon?: React.ReactNode;
        style?: React.CSSProperties;
    }[];
    value: string;
    onChange: (v: string) => void;
}> = ({ options, value, onChange }) => (
    <div className="ed-segmented">
        {options.map((o) => (
            <button
                key={o.value}
                type="button"
                className={value === o.value ? 'active' : ''}
                onClick={() => onChange(o.value)}
            >
                {o.icon}
                <span style={o.style}>{o.label}</span>
            </button>
        ))}
    </div>
);

/** Font: a button in the current font, opening every font grouped by category (each shown in its own face). */
const FontSelect: React.FC<{
    value: FontFamily;
    onChange: (v: FontFamily) => void;
}> = ({ value, onChange }) => {
    const [open, setOpen] = useState(false);
    const current = getFontInfo(value);
    return (
        <div className="ed-shape-picker">
            <button
                type="button"
                className="ed-input ed-shape-trigger"
                onClick={() => setOpen((o) => !o)}
            >
                <span
                    className="ed-shape-name"
                    style={{
                        fontFamily: fontStack(value),
                        fontSize: current.previewSize + 1,
                    }}
                >
                    {current.label}
                </span>
                {current.label !== current.id && (
                    <span className="ed-muted">{current.id}</span>
                )}
                <ChevronDown size={14} />
            </button>
            {open && (
                <div className="ed-shape-pop ed-font-pop">
                    {FONT_CATEGORIES.map((cat) => (
                        <div key={cat}>
                            <div className="ed-font-cat">{cat}</div>
                            <div className="ed-font-grid">
                                {FONTS.filter((f) => f.category === cat).map(
                                    (f) => (
                                        <button
                                            key={f.id}
                                            type="button"
                                            className={
                                                f.id === value ? 'active' : ''
                                            }
                                            onClick={() => {
                                                onChange(f.id);
                                                setOpen(false);
                                            }}
                                            title={f.id}
                                        >
                                            <span
                                                style={{
                                                    fontFamily: fontStack(f.id),
                                                    fontSize: f.previewSize + 2,
                                                }}
                                            >
                                                {f.label}
                                            </span>
                                        </button>
                                    ),
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

/** Shape type: a button showing the current shape, opening a searchable grid of every shape. */
const ShapeTypePicker: React.FC<{
    value: FlowShapeType;
    onChange: (v: FlowShapeType) => void;
    color: string;
}> = ({ value, onChange, color }) => {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const current = FLOW_SHAPES.find((s) => s.id === value) ?? FLOW_SHAPES[0];
    const q = query.trim().toLowerCase();
    const shown = FLOW_SHAPES.filter(
        (s) => !q || `${s.name} ${s.desc}`.toLowerCase().includes(q),
    );
    return (
        <div className="ed-shape-picker">
            <button
                type="button"
                className="ed-input ed-shape-trigger"
                onClick={() => setOpen((o) => !o)}
            >
                <span className="ed-shape-icon">{current.iconSvg(color)}</span>
                <span className="ed-shape-name">{current.name}</span>
                <span className="ed-muted">{current.group}</span>
                <ChevronDown size={14} />
            </button>
            {open && (
                <div className="ed-shape-pop">
                    <input
                        className="ed-input"
                        autoFocus
                        placeholder="Search shapes"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                    />
                    <div className="ed-shape-grid">
                        {shown.map((s) => (
                            <button
                                key={s.id}
                                type="button"
                                className={s.id === value ? 'active' : ''}
                                onClick={() => {
                                    onChange(s.id);
                                    setOpen(false);
                                    setQuery('');
                                }}
                                title={`${s.name} (${s.group})`}
                            >
                                {s.iconSvg(s.id === value ? color : '#334155')}
                                <span>{s.name}</span>
                            </button>
                        ))}
                        {shown.length === 0 && (
                            <p className="ed-muted">No match</p>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};
