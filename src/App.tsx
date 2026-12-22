import {useEffect, useRef, useState} from 'react';
import type {ReactNode} from 'react';
import './App.css';
import {HexColorPicker, HexColorInput} from 'react-colorful';
import {
    Bookmark,
    Check,
    Contrast,
    Copy,
    Image as ImageIcon,
    Layers,
    Menu,
    Moon,
    Palette,
    Pipette,
    RotateCcw,
    SlidersHorizontal,
    Sun,
    Upload,
    X,
} from 'lucide-react';

const GOLDEN_RATIO_CONJUGATE = 0.618033988749895;
const PALETTE_ROLES = ['Primary', 'Accent', 'Secondary', 'Tertiary', 'Highlight'];

type ViewMode = 'picker' | 'wheel' | 'mixer' | 'contrast' | 'blend' | 'extract' | 'saved' | 'notfound';
type HarmonyMode = 'complementary' | 'triadic' | 'analogous' | 'split' | 'tetradic' | 'square' | 'monochromatic';
type ExportFormat = 'css' | 'json';
type ColorFormat = 'hex' | 'rgb' | 'hsl' | 'hsv';
type EyeDropperInstance = {open: () => Promise<{sRGBHex: string}>};
type VisionMode = 'normal' | 'protanopia' | 'deuteranopia' | 'tritanopia' | 'achromatopsia';

const VISION_MODES: {id: VisionMode; label: string}[] = [
    {id: 'normal', label: 'Normal'},
    {id: 'protanopia', label: 'Protanopia'},
    {id: 'deuteranopia', label: 'Deuteranopia'},
    {id: 'tritanopia', label: 'Tritanopia'},
    {id: 'achromatopsia', label: 'Achromatopsia'},
];

const VISION_MATRICES: Record<Exclude<VisionMode, 'normal'>, [number, number, number][]> = {
    protanopia: [
        [0.567, 0.433, 0.0],
        [0.558, 0.442, 0.0],
        [0.0, 0.242, 0.758],
    ],
    deuteranopia: [
        [0.625, 0.375, 0.0],
        [0.7, 0.3, 0.0],
        [0.0, 0.3, 0.7],
    ],
    tritanopia: [
        [0.95, 0.05, 0.0],
        [0.0, 0.433, 0.567],
        [0.0, 0.475, 0.525],
    ],
    achromatopsia: [
        [0.299, 0.587, 0.114],
        [0.299, 0.587, 0.114],
        [0.299, 0.587, 0.114],
    ],
};

function simulateVision(hex: string, mode: VisionMode): string {
    if (mode === 'normal' || !isValidHex(hex)) return hex;
    const [r, g, b] = hexToRgbNorm(hex);
    const m = VISION_MATRICES[mode];
    return rgbNormToHex(
        m[0][0] * r + m[0][1] * g + m[0][2] * b,
        m[1][0] * r + m[1][1] * g + m[1][2] * b,
        m[2][0] * r + m[2][1] * g + m[2][2] * b,
    );
}

const COLOR_FORMATS: {id: ColorFormat; label: string}[] = [
    {id: 'hex', label: 'HEX'},
    {id: 'rgb', label: 'RGB'},
    {id: 'hsl', label: 'HSL'},
    {id: 'hsv', label: 'HSV'},
];
type BlendMode =
    | 'normal'
    | 'multiply'
    | 'screen'
    | 'overlay'
    | 'darken'
    | 'lighten'
    | 'color-dodge'
    | 'color-burn'
    | 'hard-light'
    | 'soft-light'
    | 'difference'
    | 'exclusion'
    | 'hue'
    | 'saturation'
    | 'color'
    | 'luminosity';
type SavedPalette = {
    id: string;
    label: string;
    colors: string[];
    createdAt: number;
};

const STORAGE_KEY = 'colorwork-saved-palettes';
const THEME_KEY = 'colorwork-theme';

type ThemeMode = 'light' | 'dark';

function loadInitialView(): ViewMode {
    const path = window.location.pathname.replace(/\/+$/, '') || '/';
    if (path === '/' || path === '/index.html') return 'picker';
    return 'notfound';
}

function loadInitialTheme(): ThemeMode {
    try {
        const stored = localStorage.getItem(THEME_KEY);
        if (stored === 'light' || stored === 'dark') return stored;
    } catch {
        // Storage may be unavailable
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function loadSavedPalettes(): SavedPalette[] {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? (JSON.parse(raw) as SavedPalette[]) : [];
    } catch {
        return [];
    }
}

const BLEND_MODES: {id: BlendMode; label: string}[] = [
    {id: 'normal', label: 'Normal'},
    {id: 'multiply', label: 'Multiply'},
    {id: 'screen', label: 'Screen'},
    {id: 'overlay', label: 'Overlay'},
    {id: 'darken', label: 'Darken'},
    {id: 'lighten', label: 'Lighten'},
    {id: 'color-dodge', label: 'Color Dodge'},
    {id: 'color-burn', label: 'Color Burn'},
    {id: 'hard-light', label: 'Hard Light'},
    {id: 'soft-light', label: 'Soft Light'},
    {id: 'difference', label: 'Difference'},
    {id: 'exclusion', label: 'Exclusion'},
    {id: 'hue', label: 'Hue'},
    {id: 'saturation', label: 'Saturation'},
    {id: 'color', label: 'Color'},
    {id: 'luminosity', label: 'Luminosity'},
];

const HARMONY_OPTIONS: {id: HarmonyMode; label: string}[] = [
    {id: 'complementary', label: 'Complementary (180°)'},
    {id: 'triadic', label: 'Triadic (120°)'},
    {id: 'analogous', label: 'Analogous (30°)'},
    {id: 'split', label: 'Split-complementary (150°)'},
    {id: 'tetradic', label: 'Tetradic (60° / 180°)'},
    {id: 'square', label: 'Square (90°)'},
    {id: 'monochromatic', label: 'Monochromatic (tones)'},
];

const hasEyeDropper = typeof window !== 'undefined' && 'EyeDropper' in window;

function isValidHex(hex: string): boolean {
    return /^#[0-9a-fA-F]{6}$/.test(hex);
}

function hexToRgbNorm(hex: string): [number, number, number] {
    const clean = hex.replace('#', '');
    return [
        parseInt(clean.slice(0, 2), 16) / 255,
        parseInt(clean.slice(2, 4), 16) / 255,
        parseInt(clean.slice(4, 6), 16) / 255,
    ];
}

function rgbNormToHex(r: number, g: number, b: number): string {
    const toHex = (x: number) =>
        Math.round(Math.min(1, Math.max(0, x)) * 255)
            .toString(16)
            .padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToHsv(hex: string): [number, number, number] {
    const [r, g, b] = hexToRgbNorm(hex);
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

    return rgbNormToHex(r, g, b);
}

function formatColor(hex: string, format: ColorFormat): string {
    if (format === 'hex') return hex;
    const [r, g, b] = hexToRgbNorm(hex);
    if (format === 'rgb') {
        return `rgb(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)})`;
    }
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    let h = 0;
    if (d !== 0) {
        if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
        else if (max === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
        h /= 6;
    }
    if (format === 'hsv') {
        const s = max === 0 ? 0 : d / max;
        return `hsv(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(max * 100)}%)`;
    }
    const l = (max + min) / 2;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

function extractProminentColors(img: HTMLImageElement, count = 5): string[] {
    const maxDim = 160;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    if (!ctx) return [];

    ctx.drawImage(img, 0, 0, width, height);
    const data = ctx.getImageData(0, 0, width, height).data;

    const bucketSize = 24;
    const buckets = new Map<string, {count: number; r: number; g: number; b: number}>();

    for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3];
        if (a < 128) continue;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const key = `${Math.round(r / bucketSize)}-${Math.round(g / bucketSize)}-${Math.round(b / bucketSize)}`;
        const entry = buckets.get(key);
        if (entry) {
            entry.count += 1;
            entry.r += r;
            entry.g += g;
            entry.b += b;
        } else {
            buckets.set(key, {count: 1, r, g, b});
        }
    }

    const sorted = Array.from(buckets.values())
        .sort((a, b) => b.count - a.count)
        .map((b) => ({
            r: b.r / b.count,
            g: b.g / b.count,
            b: b.b / b.count,
        }));

    const picked: {r: number; g: number; b: number}[] = [];
    const minDistSq = 55 * 55;

    for (const c of sorted) {
        if (picked.length >= count) break;
        const isDistinct = picked.every((p) => (p.r - c.r) ** 2 + (p.g - c.g) ** 2 + (p.b - c.b) ** 2 >= minDistSq);
        if (isDistinct) picked.push(c);
    }

    if (picked.length < count) {
        for (const c of sorted) {
            if (picked.length >= count) break;
            if (!picked.includes(c)) picked.push(c);
        }
    }

    return picked.map((c) => rgbNormToHex(c.r / 255, c.g / 255, c.b / 255));
}

function getLuminance(hex: string): number {
    const [r, g, b] = hexToRgbNorm(hex);
    const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function getContrastRatio(hexA: string, hexB: string): number {
    const lumA = getLuminance(hexA);
    const lumB = getLuminance(hexB);
    const lighter = Math.max(lumA, lumB);
    const darker = Math.min(lumA, lumB);
    return (lighter + 0.05) / (darker + 0.05);
}

function getGoldenRatioPalette(h: number, s: number, v: number, count = 5): string[] {
    return Array.from({length: count}, (_, i) => {
        const nextH = (h + i * GOLDEN_RATIO_CONJUGATE) % 1;
        return hsvToHex(nextH, s, v);
    });
}

function buildExportText(colors: string[], format: ExportFormat, names?: string[]): string {
    const keys = colors.map((_, i) => (names?.[i] ?? `color-${i + 1}`).toLowerCase());
    if (format === 'css') {
        return `:root {\n${colors.map((hex, i) => `  --${keys[i]}: ${hex};`).join('\n')}\n}`;
    }
    return JSON.stringify(Object.fromEntries(colors.map((hex, i) => [keys[i], hex])), null, 2);
}

function mixHex(hexA: string, hexB: string, ratio: number): string {
    const [r1, g1, b1] = hexToRgbNorm(hexA);
    const [r2, g2, b2] = hexToRgbNorm(hexB);
    return rgbNormToHex(r1 + (r2 - r1) * ratio, g1 + (g2 - g1) * ratio, b1 + (b2 - b1) * ratio);
}

function getHarmonyColors(h: number, s: number, v: number, mode: HarmonyMode): {angle: number; hex: string}[] {
    if (mode === 'monochromatic') {
        const tones: [number, number][] = [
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

function lumRgb(c: [number, number, number]): number {
    return 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
}

function satRgb(c: [number, number, number]): number {
    return Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]);
}

function clipColor(c: [number, number, number]): [number, number, number] {
    const l = lumRgb(c);
    const n = Math.min(c[0], c[1], c[2]);
    const x = Math.max(c[0], c[1], c[2]);
    let [r, g, b] = c;
    if (n < 0) {
        r = l + ((r - l) * l) / (l - n);
        g = l + ((g - l) * l) / (l - n);
        b = l + ((b - l) * l) / (l - n);
    }
    if (x > 1) {
        r = l + ((r - l) * (1 - l)) / (x - l);
        g = l + ((g - l) * (1 - l)) / (x - l);
        b = l + ((b - l) * (1 - l)) / (x - l);
    }
    return [r, g, b];
}

function setLum(c: [number, number, number], l: number): [number, number, number] {
    const d = l - lumRgb(c);
    return clipColor([c[0] + d, c[1] + d, c[2] + d]);
}

function setSat(c: [number, number, number], s: number): [number, number, number] {
    const indexed = c.map((val, idx) => ({val, idx})).sort((a, b) => a.val - b.val);
    const [min, mid, max] = indexed;
    const out: [number, number, number] = [0, 0, 0];
    if (max.val > min.val) {
        out[mid.idx] = ((mid.val - min.val) * s) / (max.val - min.val);
        out[max.idx] = s;
    } else {
        out[mid.idx] = 0;
        out[max.idx] = 0;
    }
    out[min.idx] = 0;
    return out;
}

function blendChannel(b: number, s: number, mode: BlendMode): number {
    switch (mode) {
        case 'normal':
            return s;
        case 'multiply':
            return b * s;
        case 'screen':
            return b + s - b * s;
        case 'overlay':
            return b <= 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s);
        case 'darken':
            return Math.min(b, s);
        case 'lighten':
            return Math.max(b, s);
        case 'color-dodge':
            if (b === 0) return 0;
            if (s === 1) return 1;
            return Math.min(1, b / (1 - s));
        case 'color-burn':
            if (b === 1) return 1;
            if (s === 0) return 0;
            return 1 - Math.min(1, (1 - b) / s);
        case 'hard-light':
            return s <= 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s);
        case 'soft-light': {
            if (s <= 0.5) return b - (1 - 2 * s) * b * (1 - b);
            const d = b <= 0.25 ? ((16 * b - 12) * b + 4) * b : Math.sqrt(b);
            return b + (2 * s - 1) * (d - b);
        }
        case 'difference':
            return Math.abs(b - s);
        case 'exclusion':
            return b + s - 2 * b * s;
        default:
            return s;
    }
}

function blendColors(baseHex: string, topHex: string, mode: BlendMode): string {
    const b = hexToRgbNorm(baseHex);
    const s = hexToRgbNorm(topHex);

    let result: [number, number, number];
    switch (mode) {
        case 'hue':
            result = setLum(setSat(s, satRgb(b)), lumRgb(b));
            break;
        case 'saturation':
            result = setLum(setSat(b, satRgb(s)), lumRgb(b));
            break;
        case 'color':
            result = setLum(s, lumRgb(b));
            break;
        case 'luminosity':
            result = setLum(b, lumRgb(s));
            break;
        default:
            result = [blendChannel(b[0], s[0], mode), blendChannel(b[1], s[1], mode), blendChannel(b[2], s[2], mode)];
            break;
    }

    return rgbNormToHex(result[0], result[1], result[2]);
}

export function App() {
    const [view, setView] = useState<ViewMode>(loadInitialView);
    const [menuOpen, setMenuOpen] = useState(false);
    const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);
    const [loading, setLoading] = useState(true);
    const [copiedKey, setCopiedKey] = useState<string | null>(null);

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
        try {
            localStorage.setItem(THEME_KEY, theme);
        } catch {
            // Storage may be unavailable
        }
    }, [theme]);
    useEffect(() => {
        if (!menuOpen) return;

        const getItems = () => Array.from(document.querySelectorAll<HTMLButtonElement>('.side-menu .side-menu-item'));

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setMenuOpen(false);
                return;
            }
            if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;

            const items = getItems();
            if (items.length === 0) return;

            e.preventDefault();
            const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);

            if (e.key === 'Home') {
                items[0].focus();
            } else if (e.key === 'End') {
                items[items.length - 1].focus();
            } else if (e.key === 'ArrowDown') {
                const next = currentIndex === -1 ? 0 : (currentIndex + 1) % items.length;
                items[next].focus();
            } else if (e.key === 'ArrowUp') {
                const prev = currentIndex <= 0 ? items.length - 1 : currentIndex - 1;
                items[prev].focus();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [menuOpen]);

    // Picker & Wheel state
    const [hsv, setHsv] = useState<[number, number, number]>(() => hexToHsv('#3b82f6'));
    const [hexInput, setHexInput] = useState('#3b82f6');
    const [colorFormat, setColorFormat] = useState<ColorFormat>('hex');
    const [harmonyMode, setHarmonyMode] = useState<HarmonyMode>('complementary');
    const [visionMode, setVisionMode] = useState<VisionMode>('normal');
    const svRef = useRef<HTMLDivElement>(null);
    const wheelRef = useRef<HTMLDivElement>(null);

    // Mixer state
    const [mixA, setMixA] = useState('#3b82f6');
    const [mixB, setMixB] = useState('#f59e0b');
    const [mixRatio, setMixRatio] = useState(0.5);
    const [mixEditing, setMixEditing] = useState<'a' | 'b' | null>(null);

    // Contrast state
    const [textColor, setTextColor] = useState('#111111');
    const [bgColor, setBgColor] = useState('#ffffff');
    const [editing, setEditing] = useState<'text' | 'bg' | null>(null);

    // Blend Mode state
    const [blendBase, setBlendBase] = useState('#3b82f6');
    const [blendTop, setBlendTop] = useState('#f59e0b');
    const [blendMode, setBlendMode] = useState<BlendMode>('multiply');
    const [blendEditing, setBlendEditing] = useState<'base' | 'top' | null>(null);

    const [savedPalettes, setSavedPalettes] = useState<SavedPalette[]>(loadSavedPalettes);

    // Image Extractor state
    const [extractedImageUrl, setExtractedImageUrl] = useState<string | null>(null);
    const [extractedColors, setExtractedColors] = useState<string[]>([]);
    const [extractFileName, setExtractFileName] = useState<string | null>(null);

    const pickFromScreen = async (onPick: (hex: string) => void) => {
        try {
            const EyeDropperCtor = (window as unknown as {EyeDropper: new () => EyeDropperInstance}).EyeDropper;
            const result = await new EyeDropperCtor().open();
            if (result?.sRGBHex) onPick(result.sRGBHex.toLowerCase());
        } catch {
            // User pressed Esc or browser cancelled
        }
    };

    const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            const dataUrl = typeof reader.result === 'string' ? reader.result : null;
            if (!dataUrl) return;
            const img = new Image();
            img.onload = () => {
                setExtractedImageUrl(dataUrl);
                setExtractFileName(file.name.replace(/\.[^/.]+$/, ''));
                setExtractedColors(extractProminentColors(img, 5));
            };
            img.src = dataUrl;
        };
        reader.readAsDataURL(file);
        e.target.value = '';
    };

    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(savedPalettes));
        } catch {
            // Storage may be full or unavailable
        }
    }, [savedPalettes]);

    const savePalette = (colors: string[], label: string) => {
        const entry: SavedPalette = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            label,
            colors,
            createdAt: Date.now(),
        };
        setSavedPalettes((prev) => [entry, ...prev]);
        setCopiedKey('save-palette');
        setTimeout(() => setCopiedKey(null), 1200);
    };

    const deletePalette = (id: string) => {
        setSavedPalettes((prev) => prev.filter((p) => p.id !== id));
    };

    useEffect(() => {
        const timer = setTimeout(() => setLoading(false), 350);
        return () => clearTimeout(timer);
    }, []);

    const [h, s, v] = hsv;
    const currentHex = hsvToHex(h, s, v);
    const palette = getGoldenRatioPalette(h, s, v, 5);
    const ratio = getContrastRatio(textColor, bgColor);
    const blendResult = blendColors(blendBase, blendTop, blendMode);

    const setEditingColor = (hex: string) => {
        if (!isValidHex(hex)) return;
        if (editing === 'text') setTextColor(hex);
        else setBgColor(hex);
    };

    const setMixEditingColor = (hex: string) => {
        if (!isValidHex(hex)) return;
        if (mixEditing === 'a') setMixA(hex);
        else setMixB(hex);
    };

    const setBlendEditingColor = (hex: string) => {
        if (!isValidHex(hex)) return;
        if (blendEditing === 'base') setBlendBase(hex);
        else setBlendTop(hex);
    };

    const resetAll = () => {
        setHsv(hexToHsv('#3b82f6'));
        setHexInput('#3b82f6');
        setHarmonyMode('complementary');
        setVisionMode('normal');
        setMixA('#3b82f6');
        setMixB('#f59e0b');
        setMixRatio(0.5);
        setMixEditing(null);
        setTextColor('#111111');
        setBgColor('#ffffff');
        setEditing(null);
        setBlendBase('#3b82f6');
        setBlendTop('#f59e0b');
        setBlendMode('multiply');
        setBlendEditing(null);
        setMenuOpen(false);
    };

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

    const updateFromWheelPointer = (clientX: number, clientY: number) => {
        const rect = wheelRef.current?.getBoundingClientRect();
        if (!rect) return;
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const angleDeg = (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI + 90;
        const nextH = ((angleDeg + 360) % 360) / 360;
        const nextHex = hsvToHex(nextH, s, v);
        setHsv([nextH, s, v]);
        setHexInput(nextHex);
    };

    const handleWheelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromWheelPointer(e.clientX, e.clientY);
    };

    const handleWheelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.buttons !== 1) return;
        updateFromWheelPointer(e.clientX, e.clientY);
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

    const copyText = async (text: string, key: string) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopiedKey(key);
            setTimeout(() => setCopiedKey(null), 1200);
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

        canvas.toBlob(async (blob) => {
            if (!blob) return;
            const file = new File([blob], 'colorwork-palette.png', {type: 'image/png'});
            const isTouch = window.matchMedia('(pointer: coarse)').matches;

            if (isTouch && navigator.canShare?.({files: [file]})) {
                try {
                    await navigator.share({files: [file]});
                } catch {
                    // user cancelled the share sheet
                }
                return;
            }

            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.download = 'colorwork-palette.png';
            link.href = url;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }, 'image/png');
    };

    const renderFormatSwitch = () => {
        const activeIndex = Math.max(
            0,
            COLOR_FORMATS.findIndex((fmt) => fmt.id === colorFormat),
        );

        return (
            <div className="format-switch" role="group" aria-label="Color code format">
                <span
                    className="format-thumb"
                    aria-hidden="true"
                    style={{transform: `translateX(${activeIndex * 100}%)`}}
                />
                {COLOR_FORMATS.map((fmt) => (
                    <button
                        key={fmt.id}
                        type="button"
                        className={`format-btn ${colorFormat === fmt.id ? 'active' : ''}`}
                        onClick={() => setColorFormat(fmt.id)}>
                        {fmt.label}
                    </button>
                ))}
            </div>
        );
    };

    const renderVisionSwitch = () => (
        <div className="mode-row" role="group" aria-label="Color vision simulation">
            {VISION_MODES.map((opt) => (
                <button
                    key={opt.id}
                    type="button"
                    className={`mode-btn ${visionMode === opt.id ? 'active' : ''}`}
                    onClick={() => setVisionMode(opt.id)}>
                    {opt.label}
                </button>
            ))}
        </div>
    );

    const renderExportRow = (colors: string[], names?: string[], label = viewMeta[view].title) => (
        <div className="export-row">
            <button type="button" className="export-btn" onClick={() => savePalette(colors, label)}>
                {copiedKey === 'save-palette' ? 'Saved' : 'Save'}
            </button>
            <button type="button" className="export-btn" onClick={() => exportPaletteImage(colors)}>
                Export IMG
            </button>
            <button
                type="button"
                className="export-btn"
                onClick={() => copyText(buildExportText(colors, 'css', names), 'export-css')}>
                {copiedKey === 'export-css' ? 'Copied' : 'Copy CSS'}
            </button>
            <button
                type="button"
                className="export-btn"
                onClick={() => copyText(buildExportText(colors, 'json', names), 'export-json')}>
                {copiedKey === 'export-json' ? 'Copied' : 'Copy JSON'}
            </button>
        </div>
    );

    const mixColors = [0, 0.25, mixRatio, 0.75, 1].map((r) =>
        mixHex(isValidHex(mixA) ? mixA : '#3b82f6', isValidHex(mixB) ? mixB : '#f59e0b', r),
    );

    const viewMeta: Record<ViewMode, {title: string; sub: string}> = {
        picker: {title: 'Color Picker', sub: 'Golden Ratio Palettes'},
        wheel: {title: 'Color Harmony Wheel', sub: 'Color Harmonies'},
        mixer: {title: 'Interactive Color Mixer', sub: 'Blend Two Colors'},
        contrast: {title: 'Contrast Checker', sub: 'WCAG Contrast Ratio'},
        blend: {title: 'Blend Modes', sub: 'CSS / W3C Compositing Modes'},
        extract: {title: 'Image Extractor', sub: 'Canvas Pixel Color Sampling'},
        saved: {title: 'Saved Palettes', sub: 'Stored Locally in Browser'},
        notfound: {title: '404', sub: 'Page Not Found'},
    };

    const navItems: {id: ViewMode; label: string; icon: ReactNode; badge?: number}[] = [
        {id: 'picker', label: 'Color Picker', icon: <Pipette size={17} />},
        {id: 'wheel', label: 'Color Harmony Wheel', icon: <Palette size={17} />},
        {id: 'mixer', label: 'Interactive Color Mixer', icon: <SlidersHorizontal size={17} />},
        {id: 'blend', label: 'Blend Modes', icon: <Layers size={17} />},
        {id: 'contrast', label: 'Contrast Checker', icon: <Contrast size={17} />},
        {id: 'extract', label: 'Image Extractor', icon: <ImageIcon size={17} />},
        {id: 'saved', label: 'Saved Palettes', icon: <Bookmark size={17} />, badge: savedPalettes.length},
    ];

    const simTextColor = simulateVision(textColor, visionMode);
    const simBgColor = simulateVision(bgColor, visionMode);

    return (
        <>
            <button
                type="button"
                className={`hamburger-btn ${menuOpen ? 'open' : ''}`}
                aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((prev) => !prev)}>
                {menuOpen ? <X size={20} strokeWidth={1.85} /> : <Menu size={20} strokeWidth={1.85} />}
            </button>

            <button
                type="button"
                className="theme-toggle-btn"
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
                onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}>
                {theme === 'dark' ? <Sun size={18} strokeWidth={1.85} /> : <Moon size={18} strokeWidth={1.85} />}
            </button>

            {menuOpen && <div className="menu-backdrop" onClick={() => setMenuOpen(false)} aria-hidden="true" />}

            <aside className={`side-menu ${menuOpen ? 'open' : ''}`} aria-label="Menu" aria-hidden={!menuOpen}>
                <div className="side-menu-header">
                    <img src="/favicon/favicon.png?v=2" alt="" className="side-menu-logo" />
                    <div className="side-menu-title">ColorWork</div>
                </div>
                <nav className="side-menu-nav">
                    {navItems.map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            className={`side-menu-item ${view === item.id ? 'active' : ''}`}
                            onClick={() => {
                                if (window.location.pathname !== '/') {
                                    window.history.pushState({}, '', '/');
                                }
                                setView(item.id);
                                setMenuOpen(false);
                            }}>
                            <span className="side-menu-item-icon" aria-hidden="true">
                                {item.icon}
                            </span>
                            <span className="side-menu-item-label">{item.label}</span>
                            {typeof item.badge === 'number' && <span className="side-menu-badge">{item.badge}</span>}
                        </button>
                    ))}
                </nav>
                <div className="side-menu-footer">
                    <button type="button" className="side-menu-item reset" onClick={resetAll}>
                        <span className="side-menu-item-icon" aria-hidden="true">
                            <RotateCcw size={17} />
                        </span>
                        <span className="side-menu-item-label">Reset Color</span>
                    </button>
                </div>
            </aside>

            <main className="container">
                <div className="section-header">
                    <h1>{viewMeta[view].title}</h1>
                    <p className="section-sub">{viewMeta[view].sub}</p>
                </div>

                {loading ? (
                    <div className="skeleton-wrap" aria-busy="true" aria-label="Loading">
                        <div className="skeleton-card">
                            <div className="skeleton skeleton-sv" />
                            <div className="skeleton skeleton-hue" />
                            <div className="skeleton skeleton-switch" />
                            <div className="skeleton-footer">
                                <div className="skeleton skeleton-square-btn" />
                                <div className="skeleton skeleton-input" />
                                {hasEyeDropper && <div className="skeleton skeleton-square-btn" />}
                                <div className="skeleton skeleton-square-btn" />
                            </div>
                        </div>

                        <div className="skeleton-modes">
                            {[62, 82, 92, 78, 98].map((w, i) => (
                                <div key={i} className="skeleton skeleton-pill" style={{width: `${w}px`}} />
                            ))}
                        </div>

                        <div className="skeleton-row">
                            {Array.from({length: 5}).map((_, i) => (
                                <div key={i} className="skeleton-swatch">
                                    <div className="skeleton skeleton-swatch-box" />
                                    <div className="skeleton-swatch-meta">
                                        <div className="skeleton skeleton-line" style={{width: '48px'}} />
                                        <div className="skeleton skeleton-line" style={{width: '62px'}} />
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="skeleton-export">
                            {[56, 86, 80, 86].map((w, i) => (
                                <div key={i} className="skeleton skeleton-export-btn" style={{width: `${w}px`}} />
                            ))}
                        </div>

                        <div className="skeleton skeleton-hint" />
                    </div>
                ) : null}

                {!loading && view === 'notfound' && (
                    <div className="notfound-card">
                        <div className="notfound-code">404</div>
                        <p className="hint">This page doesn’t exist in ColorWork.</p>
                        <button
                            type="button"
                            className="export-btn"
                            onClick={() => {
                                window.history.pushState({}, '', '/');
                                setView('picker');
                            }}>
                            Back to Color Picker
                        </button>
                    </div>
                )}

                {!loading && view === 'picker' && (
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

                            {renderFormatSwitch()}

                            <div className="picker-footer">
                                <span className="color-preview" style={{backgroundColor: currentHex}} />
                                <input
                                    type="text"
                                    className="hex-input"
                                    aria-label={`${colorFormat.toUpperCase()} color`}
                                    value={colorFormat === 'hex' ? hexInput : formatColor(currentHex, colorFormat)}
                                    readOnly={colorFormat !== 'hex'}
                                    onChange={(e) => handleHexChange(e.target.value)}
                                />
                                {hasEyeDropper && (
                                    <button
                                        type="button"
                                        className="copy-icon-btn"
                                        aria-label="Pick color from screen"
                                        title="Pick color from screen"
                                        onClick={() =>
                                            pickFromScreen((picked) => {
                                                setHsv(hexToHsv(picked));
                                                setHexInput(picked);
                                            })
                                        }>
                                        <Pipette size={15} />
                                    </button>
                                )}
                                <button
                                    type="button"
                                    className="copy-icon-btn"
                                    aria-label="Copy color code"
                                    title="Copy color code"
                                    onClick={() => copyText(formatColor(currentHex, colorFormat), 'picker-code')}>
                                    {copiedKey === 'picker-code' ? <Check size={15} /> : <Copy size={15} />}
                                </button>
                            </div>
                        </div>

                        {renderVisionSwitch()}

                        <div className="palette">
                            {palette.map((hex, index) => {
                                const key = `picker-${index}`;
                                const label = formatColor(hex, colorFormat);
                                return (
                                    <button
                                        key={key}
                                        type="button"
                                        className="swatch"
                                        onClick={() => copyText(label, key)}
                                        title="Click to copy">
                                        <span
                                            className="swatch-box"
                                            style={{backgroundColor: simulateVision(hex, visionMode)}}
                                        />
                                        <span className="swatch-role">{PALETTE_ROLES[index]}</span>
                                        <span>{copiedKey === key ? 'Copied' : label}</span>
                                    </button>
                                );
                            })}
                        </div>

                        {renderExportRow(palette, PALETTE_ROLES)}

                        <p className="hint">Golden ratio hue steps (φ⁻¹ ≈ 0.618). Click a swatch to copy.</p>
                    </>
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
                            <div
                                ref={wheelRef}
                                className="wheel-wrap"
                                onPointerDown={handleWheelPointerDown}
                                onPointerMove={handleWheelPointerMove}>
                                <div className="color-wheel" />
                                {getHarmonyColors(h, s, v, harmonyMode).map((item, idx) => {
                                    const rad = ((item.angle - 90) * Math.PI) / 180;
                                    const radiusPct = 35.5; // matches 78 / 220
                                    const xPct = 50 + radiusPct * Math.cos(rad);
                                    const yPct = 50 + radiusPct * Math.sin(rad);
                                    return (
                                        <div
                                            key={idx}
                                            className="wheel-dot"
                                            style={{left: `${xPct}%`, top: `${yPct}%`, backgroundColor: item.hex}}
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

                            {renderFormatSwitch()}
                        </div>

                        <div className="palette">
                            {getHarmonyColors(h, s, v, harmonyMode).map((item, idx) => {
                                const key = `wheel-${idx}`;
                                const label = formatColor(item.hex, colorFormat);
                                return (
                                    <button
                                        key={key}
                                        type="button"
                                        className="swatch"
                                        onClick={() => copyText(label, key)}
                                        title="Click to copy">
                                        <span className="swatch-box" style={{backgroundColor: item.hex}} />
                                        <span>{copiedKey === key ? 'Copied' : label}</span>
                                    </button>
                                );
                            })}
                        </div>

                        {renderExportRow(getHarmonyColors(h, s, v, harmonyMode).map((c) => c.hex))}
                    </>
                )}

                {!loading && view === 'mixer' && (
                    <>
                        <div className="mixer-card">
                            <div className="mixer-inputs">
                                <div className="mixer-col">
                                    <span>Color A</span>
                                    <button
                                        type="button"
                                        className={`color-swatch-btn ${mixEditing === 'a' ? 'active' : ''}`}
                                        aria-label="Edit color A"
                                        style={{backgroundColor: isValidHex(mixA) ? mixA : '#3b82f6'}}
                                        onClick={() => setMixEditing(mixEditing === 'a' ? null : 'a')}
                                    />
                                    <span>{formatColor(isValidHex(mixA) ? mixA : '#3b82f6', colorFormat)}</span>
                                </div>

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

                                <div className="mixer-col">
                                    <span>Color B</span>
                                    <button
                                        type="button"
                                        className={`color-swatch-btn ${mixEditing === 'b' ? 'active' : ''}`}
                                        aria-label="Edit color B"
                                        style={{backgroundColor: isValidHex(mixB) ? mixB : '#f59e0b'}}
                                        onClick={() => setMixEditing(mixEditing === 'b' ? null : 'b')}
                                    />
                                    <span>{formatColor(isValidHex(mixB) ? mixB : '#f59e0b', colorFormat)}</span>
                                </div>
                            </div>

                            {mixEditing && (
                                <>
                                    <HexColorPicker
                                        color={mixEditing === 'a' ? mixA : mixB}
                                        onChange={setMixEditingColor}
                                    />
                                    <HexColorInput
                                        className="hex-input"
                                        aria-label={mixEditing === 'a' ? 'Color A hex' : 'Color B hex'}
                                        prefixed
                                        color={mixEditing === 'a' ? mixA : mixB}
                                        onChange={setMixEditingColor}
                                    />
                                </>
                            )}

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
                            {renderFormatSwitch()}
                        </div>

                        <div className="palette">
                            {[0, 0.25, mixRatio, 0.75, 1].map((r, idx) => {
                                const hex = mixColors[idx];
                                const key = `mixer-${idx}`;
                                const label = formatColor(hex, colorFormat);
                                return (
                                    <button
                                        key={key}
                                        type="button"
                                        className="swatch"
                                        onClick={() => copyText(label, key)}
                                        title="Click to copy">
                                        <span className="swatch-box" style={{backgroundColor: hex}} />
                                        <span className="swatch-role">
                                            {idx === 2 ? 'Mixed' : `${Math.round(r * 100)}%`}
                                        </span>
                                        <span>{copiedKey === key ? 'Copied' : label}</span>
                                    </button>
                                );
                            })}
                        </div>

                        {renderExportRow(mixColors)}
                    </>
                )}

                {!loading && view === 'blend' && (
                    <>
                        <div className="mode-row blend-mode-row">
                            {BLEND_MODES.map((opt) => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    className={`mode-btn ${blendMode === opt.id ? 'active' : ''}`}
                                    onClick={() => setBlendMode(opt.id)}>
                                    {opt.label}
                                </button>
                            ))}
                        </div>

                        <div className="mixer-card">
                            <div className="mixer-inputs">
                                <div className="mixer-col">
                                    <span>Base</span>
                                    <button
                                        type="button"
                                        className={`color-swatch-btn ${blendEditing === 'base' ? 'active' : ''}`}
                                        aria-label="Edit base color"
                                        style={{backgroundColor: blendBase}}
                                        onClick={() => setBlendEditing(blendEditing === 'base' ? null : 'base')}
                                    />
                                    <span>{formatColor(blendBase, colorFormat)}</span>
                                </div>

                                <button
                                    type="button"
                                    className="swap-btn"
                                    aria-label="Swap colors"
                                    title="Swap colors"
                                    onClick={() => {
                                        setBlendBase(blendTop);
                                        setBlendTop(blendBase);
                                    }}>
                                    ⇄
                                </button>

                                <div className="mixer-col">
                                    <span>Blend</span>
                                    <button
                                        type="button"
                                        className={`color-swatch-btn ${blendEditing === 'top' ? 'active' : ''}`}
                                        aria-label="Edit blend color"
                                        style={{backgroundColor: blendTop}}
                                        onClick={() => setBlendEditing(blendEditing === 'top' ? null : 'top')}
                                    />
                                    <span>{formatColor(blendTop, colorFormat)}</span>
                                </div>
                            </div>

                            {blendEditing && (
                                <>
                                    <HexColorPicker
                                        color={blendEditing === 'base' ? blendBase : blendTop}
                                        onChange={setBlendEditingColor}
                                    />
                                    <HexColorInput
                                        className="hex-input"
                                        aria-label={blendEditing === 'base' ? 'Base color hex' : 'Blend color hex'}
                                        prefixed
                                        color={blendEditing === 'base' ? blendBase : blendTop}
                                        onChange={setBlendEditingColor}
                                    />
                                </>
                            )}

                            <div className="blend-preview">
                                <div className="blend-layer" style={{backgroundColor: blendBase}} />
                                <div
                                    className="blend-layer blend-layer-top"
                                    style={{backgroundColor: blendTop, mixBlendMode: blendMode}}
                                />
                            </div>

                            <div className="blend-result-hex">{formatColor(blendResult, colorFormat)}</div>
                            {renderFormatSwitch()}
                        </div>

                        <div className="palette">
                            {[
                                {label: 'Base', hex: blendBase, key: 'blend-base'},
                                {label: 'Blend', hex: blendTop, key: 'blend-top'},
                                {label: 'Result', hex: blendResult, key: 'blend-result'},
                            ].map((item) => {
                                const value = formatColor(item.hex, colorFormat);
                                return (
                                    <button
                                        key={item.key}
                                        type="button"
                                        className="swatch"
                                        onClick={() => copyText(value, item.key)}
                                        title="Click to copy">
                                        <span className="swatch-box" style={{backgroundColor: item.hex}} />
                                        <span className="swatch-role">{item.label}</span>
                                        <span>{copiedKey === item.key ? 'Copied' : value}</span>
                                    </button>
                                );
                            })}
                        </div>

                        {renderExportRow([blendBase, blendTop, blendResult], ['Base', 'Blend', 'Result'])}
                    </>
                )}

                {!loading && view === 'contrast' && (
                    <div className="contrast-card">
                        <div className="contrast-controls">
                            <div className="mixer-inputs">
                                <div className="mixer-col">
                                    <span>Text</span>
                                    <button
                                        type="button"
                                        className={`color-swatch-btn ${editing === 'text' ? 'active' : ''}`}
                                        aria-label="Edit text color"
                                        style={{backgroundColor: textColor}}
                                        onClick={() => setEditing(editing === 'text' ? null : 'text')}
                                    />
                                    <span>{formatColor(textColor, colorFormat)}</span>
                                </div>

                                <button
                                    type="button"
                                    className="swap-btn"
                                    aria-label="Swap colors"
                                    title="Swap colors"
                                    onClick={() => {
                                        setTextColor(bgColor);
                                        setBgColor(textColor);
                                    }}>
                                    ⇄
                                </button>

                                <div className="mixer-col">
                                    <span>Background</span>
                                    <button
                                        type="button"
                                        className={`color-swatch-btn ${editing === 'bg' ? 'active' : ''}`}
                                        aria-label="Edit background color"
                                        style={{backgroundColor: bgColor}}
                                        onClick={() => setEditing(editing === 'bg' ? null : 'bg')}
                                    />
                                    <span>{formatColor(bgColor, colorFormat)}</span>
                                </div>
                            </div>

                            {renderFormatSwitch()}
                        </div>

                        {editing && (
                            <div className="contrast-picker-box">
                                <HexColorPicker
                                    color={editing === 'text' ? textColor : bgColor}
                                    onChange={setEditingColor}
                                />
                                <HexColorInput
                                    className="hex-input"
                                    aria-label={editing === 'text' ? 'Text color hex' : 'Background color hex'}
                                    prefixed
                                    color={editing === 'text' ? textColor : bgColor}
                                    onChange={setEditingColor}
                                />
                            </div>
                        )}

                        {renderVisionSwitch()}

                        <div className="contrast-preview" style={{color: simTextColor, backgroundColor: simBgColor}}>
                            <strong>Sample heading</strong>
                            <p>Doom demands banana split!</p>
                        </div>

                        <div className="contrast-result">
                            <div className="contrast-ratio-block">
                                <span className="contrast-ratio-label">Contrast Ratio</span>
                                <div className="contrast-ratio">{ratio.toFixed(2)} : 1</div>
                            </div>

                            <div className="contrast-checks">
                                {[
                                    {label: 'AA Text', req: '4.5:1', min: 4.5},
                                    {label: 'AA Large', req: '3.0:1', min: 3},
                                    {label: 'AAA Text', req: '7.0:1', min: 7},
                                ].map(({label, req, min}) => {
                                    const ok = ratio >= min;
                                    return (
                                        <div key={label} className={`contrast-check-item ${ok ? 'pass' : 'fail'}`}>
                                            <span className="contrast-check-label">{label}</span>
                                            <span className="contrast-check-req">{req}</span>
                                            <span className={`badge ${ok ? 'pass' : 'fail'}`}>
                                                {ok ? 'Pass' : 'Fail'}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                )}

                {!loading && view === 'extract' && (
                    <>
                        <div className="extract-card">
                            <label className="upload-zone">
                                <input
                                    type="file"
                                    accept="image/*"
                                    className="upload-input"
                                    onChange={handleImageUpload}
                                />
                                {extractedImageUrl ? (
                                    <img
                                        src={extractedImageUrl}
                                        alt={extractFileName ?? 'Uploaded preview'}
                                        className="extract-preview"
                                    />
                                ) : (
                                    <div className="upload-placeholder">
                                        <Upload size={22} strokeWidth={1.75} />
                                        <span>Upload Image</span>
                                    </div>
                                )}
                            </label>

                            {extractedImageUrl && (
                                <div className="extract-actions">
                                    <label className="export-btn upload-change-btn">
                                        <input
                                            type="file"
                                            accept="image/*"
                                            className="upload-input"
                                            onChange={handleImageUpload}
                                        />
                                        Change Image
                                    </label>
                                    <button
                                        type="button"
                                        className="export-btn"
                                        onClick={() => {
                                            setExtractedImageUrl(null);
                                            setExtractedColors([]);
                                            setExtractFileName(null);
                                        }}>
                                        Reset
                                    </button>
                                </div>
                            )}

                            {renderFormatSwitch()}
                        </div>

                        {extractedColors.length > 0 && (
                            <>
                                <div className="palette">
                                    {extractedColors.map((hex, idx) => {
                                        const key = `extract-${idx}`;
                                        const label = formatColor(hex, colorFormat);
                                        return (
                                            <button
                                                key={key}
                                                type="button"
                                                className="swatch"
                                                onClick={() => copyText(label, key)}
                                                title="Click to copy">
                                                <span className="swatch-box" style={{backgroundColor: hex}} />
                                                <span className="swatch-role">
                                                    {PALETTE_ROLES[idx] ?? `Color ${idx + 1}`}
                                                </span>
                                                <span>{copiedKey === key ? 'Copied' : label}</span>
                                            </button>
                                        );
                                    })}
                                </div>

                                {renderExportRow(extractedColors, PALETTE_ROLES, extractFileName ?? 'Image Palette')}
                            </>
                        )}
                    </>
                )}

                {!loading && view === 'saved' && (
                    <>
                        {savedPalettes.length === 0 ? (
                            <p className="hint">No saved palettes yet. Hit Save on any palette to keep it here.</p>
                        ) : (
                            <div className="saved-list">
                                {renderFormatSwitch()}
                                {savedPalettes.map((entry) => (
                                    <div key={entry.id} className="saved-card">
                                        <div className="saved-card-header">
                                            <span className="saved-card-title">{entry.label}</span>
                                            <button
                                                type="button"
                                                className="export-btn"
                                                onClick={() => deletePalette(entry.id)}>
                                                Delete
                                            </button>
                                        </div>
                                        <div className="saved-swatches">
                                            {entry.colors.map((hex, idx) => {
                                                const key = `saved-${entry.id}-${idx}`;
                                                const label = formatColor(hex, colorFormat);
                                                return (
                                                    <button
                                                        key={key}
                                                        type="button"
                                                        className="swatch"
                                                        onClick={() => copyText(label, key)}
                                                        title="Click to copy">
                                                        <span className="swatch-box" style={{backgroundColor: hex}} />
                                                        <span>{copiedKey === key ? 'Copied' : label}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </>
                )}
            </main>

            <div className="corner-logo" aria-label="ColorWork">
                <img src="/favicon/favicon.png?v=2" alt="" className="corner-logo-img" />
                <span className="corner-logo-text">ColorWork</span>
            </div>
        </>
    );
}

export default App;
