import {useEffect, useRef, useState} from 'react';
import './App.css';

const GOLDEN_RATIO_CONJUGATE = 0.618033988749895;
const PALETTE_ROLES = ['Primary', 'Accent', 'Secondary', 'Tertiary', 'Highlight'];

function isValidHex(hex: string): boolean {
    return /^#[0-9a-fA-F]{6}$/.test(hex);
}

function hexToHsv(hex: string): [number, number, number] {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    const v = max;
    const s = max === 0 ? 0 : d / max;

    let h = 0;
    if (d !== 0) {
        if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
        else if (max === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
        h /= 6;
    }

    return [h, s, v];
}

function hsvToHex(h: number, s: number, v: number): string {
    const i = Math.floor(h * 6);
    const f = h * 6 - i;
    const p = v * (1 - s);
    const q = v * (1 - f * s);
    const t = v * (1 - (1 - f) * s);

    let r = 0;
    let g = 0;
    let b = 0;
    switch (i % 6) {
        case 0:
            r = v;
            g = t;
            b = p;
            break;
        case 1:
            r = q;
            g = v;
            b = p;
            break;
        case 2:
            r = p;
            g = v;
            b = t;
            break;
        case 3:
            r = p;
            g = q;
            b = v;
            break;
        case 4:
            r = t;
            g = p;
            b = v;
            break;
        case 5:
            r = v;
            g = p;
            b = q;
            break;
    }

    const toHex = (x: number) =>
        Math.round(x * 255)
            .toString(16)
            .padStart(2, '0');

    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function getGoldenRatioPalette(h: number, s: number, v: number, count = 5): string[] {
    return Array.from({length: count}, (_, i) => {
        const nextH = (h + i * GOLDEN_RATIO_CONJUGATE) % 1;
        return hsvToHex(nextH, s, v);
    });
}

type ViewMode = 'picker' | 'wheel' | 'mixer';
type HarmonyMode = 'complementary' | 'triadic' | 'analogous' | 'split' | 'tetradic' | 'square' | 'monochromatic';

function mixHex(hexA: string, hexB: string, ratio: number): string {
    const parse = (hex: string) => {
        const clean = hex.replace('#', '');
        return [parseInt(clean.slice(0, 2), 16), parseInt(clean.slice(2, 4), 16), parseInt(clean.slice(4, 6), 16)];
    };
    const [r1, g1, b1] = parse(hexA);
    const [r2, g2, b2] = parse(hexB);
    const toHex = (n: number) => Math.round(n).toString(16).padStart(2, '0');
    return `#${toHex(r1 + (r2 - r1) * ratio)}${toHex(g1 + (g2 - g1) * ratio)}${toHex(b1 + (b2 - b1) * ratio)}`;
}

const HARMONY_OPTIONS: {id: HarmonyMode; label: string}[] = [
    {id: 'complementary', label: 'Complementary (180°)'},
    {id: 'triadic', label: 'Triadic (120°)'},
    {id: 'analogous', label: 'Analogous (30°)'},
    {id: 'split', label: 'Split-complementary (150°)'},
    {id: 'tetradic', label: 'Tetradic (60° / 180°)'},
    {id: 'square', label: 'Square (90°)'},
    {id: 'monochromatic', label: 'Monochromatic (tones)'},
];

function getHarmonyColors(h: number, s: number, v: number, mode: HarmonyMode): {angle: number; hex: string}[] {
    if (mode === 'monochromatic') {
        const tones = [
            [s, Math.min(1, v * 0.45)],
            [s, Math.min(1, v * 0.7)],
            [s, v],
            [Math.max(0.15, s * 0.5), Math.min(1, v * 1.15)],
        ];
        return tones.map(([ts, tv]) => ({
            angle: h * 360,
            hex: hsvToHex(h, ts, tv),
        }));
    }

    let offsets: number[];
    switch (mode) {
        case 'complementary':
            offsets = [0, 180];
            break;
        case 'triadic':
            offsets = [0, 120, 240];
            break;
        case 'analogous':
            offsets = [-30, 0, 30];
            break;
        case 'split':
            offsets = [0, 150, 210];
            break;
        case 'tetradic':
            offsets = [0, 60, 180, 240];
            break;
        case 'square':
            offsets = [0, 90, 180, 270];
            break;
    }

    return offsets.map((offset) => {
        const angle = (h * 360 + offset + 360) % 360;
        return {angle, hex: hsvToHex(angle / 360, s, v)};
    });
}

export function App() {
    const [view, setView] = useState<ViewMode>('picker');
    const [hsv, setHsv] = useState<[number, number, number]>(() => hexToHsv('#3b82f6'));
    const [hexInput, setHexInput] = useState('#3b82f6');
    const [copied, setCopied] = useState<string | null>(null);
    const [menuOpen, setMenuOpen] = useState(false);
    const [harmonyMode, setHarmonyMode] = useState<HarmonyMode>('complementary');
    const [mixA, setMixA] = useState('#3b82f6');
    const [mixB, setMixB] = useState('#f59e0b');
    const [mixRatio, setMixRatio] = useState(0.5);
    const [loading, setLoading] = useState(true);
    const svRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const timer = setTimeout(() => setLoading(false), 350);
        return () => clearTimeout(timer);
    }, []);

    const [h, s, v] = hsv;
    const currentHex = hsvToHex(h, s, v);
    const palette = getGoldenRatioPalette(h, s, v, 5);

    const updateFromSvPointer = (clientX: number, clientY: number) => {
        const rect = svRef.current?.getBoundingClientRect();
        if (!rect) return;
        const nextS = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
        const nextV = Math.min(1, Math.max(0, 1 - (clientY - rect.top) / rect.height));
        const nextHex = hsvToHex(h, nextS, nextV);
        setHsv([h, nextS, nextV]);
        setHexInput(nextHex);
    };

    const handleSvPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromSvPointer(e.clientX, e.clientY);
    };

    const handleSvPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.buttons !== 1) return;
        updateFromSvPointer(e.clientX, e.clientY);
    };

    const handleHueChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const nextH = parseFloat(e.target.value);
        const nextHex = hsvToHex(nextH, s, v);
        setHsv([nextH, s, v]);
        setHexInput(nextHex);
    };

    const handleHexChange = (value: string) => {
        setHexInput(value);
        if (isValidHex(value)) {
            setHsv(hexToHsv(value));
        }
    };

    const copyColor = async (hex: string) => {
        try {
            await navigator.clipboard.writeText(hex);
            setCopied(hex);
            setTimeout(() => setCopied(null), 1200);
        } catch {
            // Clipboard may be unavailable in some contexts
        }
    };

    const exportPaletteImage = (colors: string[]) => {
        const swatchSize = 96;
        const gap = 16;
        const padding = 24;
        const labelHeight = 28;
        const width = padding * 2 + colors.length * swatchSize + (colors.length - 1) * gap;
        const height = padding * 2 + swatchSize + labelHeight;

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);

        ctx.font = 'bold 14px "League Spartan", sans-serif';
        ctx.textAlign = 'center';

        colors.forEach((hex, i) => {
            const x = padding + i * (swatchSize + gap);
            const y = padding;
            ctx.fillStyle = hex;
            ctx.fillRect(x, y, swatchSize, swatchSize);

            ctx.strokeStyle = 'rgba(0,0,0,0.12)';
            ctx.strokeRect(x, y, swatchSize, swatchSize);

            ctx.fillStyle = '#111111';
            ctx.fillText(hex.toUpperCase(), x + swatchSize / 2, y + swatchSize + 20);
        });

        const link = document.createElement('a');
        link.download = 'colorwork-palette.png';
        link.href = canvas.toDataURL('image/png');
        link.click();
    };

    return (
        <>
            <button
                type="button"
                className={`hamburger-btn ${menuOpen ? 'open' : ''}`}
                aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((prev) => !prev)}>
                <span className="hamburger-lines" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                </span>
            </button>

            {menuOpen && <div className="menu-backdrop" onClick={() => setMenuOpen(false)} aria-hidden="true" />}

            <aside className={`side-menu ${menuOpen ? 'open' : ''}`} aria-label="Menu">
                <div className="side-menu-title">ColorWork</div>
                <nav className="side-menu-nav">
                    <button
                        type="button"
                        className={`side-menu-item ${view === 'picker' ? 'active' : ''}`}
                        onClick={() => {
                            setView('picker');
                            setMenuOpen(false);
                        }}>
                        Color Picker
                    </button>
                    <button
                        type="button"
                        className={`side-menu-item ${view === 'wheel' ? 'active' : ''}`}
                        onClick={() => {
                            setView('wheel');
                            setMenuOpen(false);
                        }}>
                        Color Harmony Wheel
                    </button>
                    <button
                        type="button"
                        className={`side-menu-item ${view === 'mixer' ? 'active' : ''}`}
                        onClick={() => {
                            setView('mixer');
                            setMenuOpen(false);
                        }}>
                        Interactive Color Mixer
                    </button>
                    <button
                        type="button"
                        className="side-menu-item"
                        onClick={() => {
                            setHsv(hexToHsv('#3b82f6'));
                            setHexInput('#3b82f6');
                            setMixA('#3b82f6');
                            setMixB('#f59e0b');
                            setMixRatio(0.5);
                            setMenuOpen(false);
                        }}>
                        Reset Color
                    </button>
                </nav>
            </aside>

            <main className="container">
                <div className="section-header">
                    <h1>
                        {view === 'picker'
                            ? 'Color Picker'
                            : view === 'wheel'
                              ? 'Color Harmony Wheel'
                              : 'Interactive Color Mixer'}
                    </h1>
                    <p className="section-sub">
                        {view === 'picker'
                            ? 'Golden Ratio Palette Generator'
                            : view === 'wheel'
                              ? 'Color Harmonies'
                              : 'Blend Two Colors'}
                    </p>
                </div>

                {loading ? (
                    <div className="skeleton-wrap" aria-busy="true" aria-label="Loading">
                        <div className="skeleton skeleton-card" />
                        <div className="skeleton-row">
                            {Array.from({length: 5}).map((_, i) => (
                                <div key={i} className="skeleton skeleton-swatch" />
                            ))}
                        </div>
                    </div>
                ) : (
                    view === 'picker' && (
                        <>
                            <div className="picker-card">
                                <div
                                    ref={svRef}
                                    className="sv-area"
                                    style={{backgroundColor: `hsl(${h * 360}, 100%, 50%)`}}
                                    onPointerDown={handleSvPointerDown}
                                    onPointerMove={handleSvPointerMove}>
                                    <div className="sv-white" />
                                    <div className="sv-black" />
                                    <div
                                        className="sv-thumb"
                                        style={{
                                            left: `${s * 100}%`,
                                            top: `${(1 - v) * 100}%`,
                                            backgroundColor: currentHex,
                                        }}
                                    />
                                </div>

                                <input
                                    type="range"
                                    className="hue-slider"
                                    aria-label="Hue"
                                    min={0}
                                    max={0.9999}
                                    step={0.001}
                                    value={h}
                                    onChange={handleHueChange}
                                />

                                <div className="picker-footer">
                                    <span className="color-preview" style={{backgroundColor: currentHex}} />
                                    <input
                                        type="text"
                                        className="hex-input"
                                        aria-label="Hex color"
                                        value={hexInput}
                                        onChange={(e) => handleHexChange(e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="palette">
                                {palette.map((hex, index) => (
                                    <button
                                        key={`${hex}-${index}`}
                                        type="button"
                                        className="swatch"
                                        onClick={() => copyColor(hex)}
                                        title="Click to copy">
                                        <span className="swatch-box" style={{backgroundColor: hex}} />
                                        <span className="swatch-role">{PALETTE_ROLES[index]}</span>
                                        <span>{copied === hex ? 'Copied' : hex}</span>
                                    </button>
                                ))}
                            </div>

                            <div className="export-row">
                                <button
                                    type="button"
                                    className="export-btn"
                                    onClick={() => exportPaletteImage(palette)}>
                                    Export IMG
                                </button>
                            </div>

                            <p className="hint">Golden ratio hue steps (φ⁻¹ ≈ 0.618). Click a swatch to copy.</p>
                        </>
                    )
                )}

                {!loading && view === 'wheel' && (
                    <>
                        <div className="mode-row">
                            {HARMONY_OPTIONS.map((opt) => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    className={`mode-btn ${harmonyMode === opt.id ? 'active' : ''}`}
                                    onClick={() => setHarmonyMode(opt.id)}>
                                    {opt.label}
                                </button>
                            ))}
                        </div>

                        <div className="wheel-card">
                            <div className="wheel-wrap">
                                <div className="color-wheel" />
                                {getHarmonyColors(h, s, v, harmonyMode).map((item, idx) => {
                                    const rad = ((item.angle - 90) * Math.PI) / 180;
                                    const radius = 78;
                                    const x = 110 + radius * Math.cos(rad);
                                    const y = 110 + radius * Math.sin(rad);
                                    return (
                                        <div
                                            key={idx}
                                            className="wheel-dot"
                                            style={{left: `${x}px`, top: `${y}px`, backgroundColor: item.hex}}
                                        />
                                    );
                                })}
                            </div>

                            <input
                                type="range"
                                className="hue-slider wheel-hue"
                                aria-label="Wheel Hue"
                                min={0}
                                max={0.9999}
                                step={0.001}
                                value={h}
                                onChange={handleHueChange}
                            />
                        </div>

                        <div className="palette">
                            {getHarmonyColors(h, s, v, harmonyMode).map((item, idx) => (
                                <button
                                    key={`${item.hex}-${idx}`}
                                    type="button"
                                    className="swatch"
                                    onClick={() => copyColor(item.hex)}
                                    title="Click to copy">
                                    <span className="swatch-box" style={{backgroundColor: item.hex}} />
                                    <span>{copied === item.hex ? 'Copied' : item.hex}</span>
                                </button>
                            ))}
                        </div>

                        <div className="export-row">
                            <button
                                type="button"
                                className="export-btn"
                                onClick={() =>
                                    exportPaletteImage(getHarmonyColors(h, s, v, harmonyMode).map((c) => c.hex))
                                }>
                                Export IMG
                            </button>
                        </div>
                    </>
                )}

                {!loading && view === 'mixer' && (
                    <>
                        <div className="mixer-card">
                            <div className="mixer-inputs">
                                <button
                                    type="button"
                                    className="swap-btn"
                                    aria-label="Swap colors"
                                    title="Swap colors"
                                    onClick={() => {
                                        setMixA(mixB);
                                        setMixB(mixA);
                                    }}>
                                    ⇄
                                </button>

                                <label className="mixer-col">
                                    <span>Color A</span>
                                    <input
                                        type="color"
                                        value={isValidHex(mixA) ? mixA : '#3b82f6'}
                                        onChange={(e) => setMixA(e.target.value)}
                                    />
                                    <span>{mixA}</span>
                                </label>

                                <button
                                    type="button"
                                    className="swap-btn"
                                    aria-label="Swap colors"
                                    title="Swap colors"
                                    onClick={() => {
                                        setMixA(mixB);
                                        setMixB(mixA);
                                    }}>
                                    ⇄
                                </button>

                                <label className="mixer-col">
                                    <span>Color B</span>
                                    <input
                                        type="color"
                                        value={isValidHex(mixB) ? mixB : '#f59e0b'}
                                        onChange={(e) => setMixB(e.target.value)}
                                    />
                                    <span>{mixB}</span>
                                </label>
                            </div>

                            <input
                                type="range"
                                aria-label="Mix ratio"
                                min={0}
                                max={1}
                                step={0.01}
                                value={mixRatio}
                                onChange={(e) => setMixRatio(parseFloat(e.target.value))}
                            />
                            <span className="hint">{Math.round(mixRatio * 100)}%</span>
                        </div>

                        <div className="palette">
                            {[0, 0.25, mixRatio, 0.75, 1].map((r, idx) => {
                                const hex = mixHex(
                                    isValidHex(mixA) ? mixA : '#3b82f6',
                                    isValidHex(mixB) ? mixB : '#f59e0b',
                                    r,
                                );
                                return (
                                    <button
                                        key={`${hex}-${idx}`}
                                        type="button"
                                        className="swatch"
                                        onClick={() => copyColor(hex)}
                                        title="Click to copy">
                                        <span className="swatch-box" style={{backgroundColor: hex}} />
                                        <span className="swatch-role">
                                            {idx === 2 ? 'Mixed' : `${Math.round(r * 100)}%`}
                                        </span>
                                        <span>{copied === hex ? 'Copied' : hex}</span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="export-row">
                            <button
                                type="button"
                                className="export-btn"
                                onClick={() =>
                                    exportPaletteImage(
                                        [0, 0.25, mixRatio, 0.75, 1].map((r) =>
                                            mixHex(
                                                isValidHex(mixA) ? mixA : '#3b82f6',
                                                isValidHex(mixB) ? mixB : '#f59e0b',
                                                r,
                                            ),
                                        ),
                                    )
                                }>
                                Export IMG
                            </button>
                        </div>
                    </>
                )}
            </main>
        </>
    );
}

export default App;
