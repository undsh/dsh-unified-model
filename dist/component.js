import { Button, IconCheckOutlineRegular, IconChevronDownOutlineRegular, IconChevronRightOutlineRegular, IconCloseFillRegular, IconInfoOutlineRegular, Input, MenuGroup, MenuSurface, Modal, StateDot, Switch, Tag, Tooltip, isMobileDevice, observeStickyMenuGroups } from "@deepseek-ai/dsh-client-ui-primitives";
import { Fragment, createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Fragment as Fragment$1, jsx, jsxs } from "react/jsx-runtime";
//#region src/client/components/extra-menu.tsx
const ExtraMenuContext = createContext(null);
function useNavigation() {
	const navigation = useContext(ExtraMenuContext);
	if (!navigation) throw new Error("ExtraMenu requires ModelSelect.extra");
	return navigation;
}
const row = "box-border flex min-h-[34px] w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-[var(--dsw-radius-md)] border-0 bg-transparent px-2 text-left text-[13px] leading-5 text-(--dsw-alias-label-primary) outline-none hover:enabled:bg-(--dsw-alias-interactive-bg-hover) focus-visible:bg-(--dsw-alias-interactive-bg-hover) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)";
function Menu({ label, value, disabled, children }) {
	const id = useId();
	const { path, open, remove, target, disabled: locked } = useNavigation();
	const expanded = path.includes(id);
	const current = path.at(-1) === id;
	useLayoutEffect(() => () => remove(id), [id, remove]);
	return /* @__PURE__ */ jsxs(Fragment$1, { children: [/* @__PURE__ */ jsxs("button", {
		type: "button",
		role: "menuitem",
		"aria-haspopup": "menu",
		"aria-expanded": expanded,
		"data-extra-menu": id,
		className: row,
		disabled: disabled || locked,
		onClick: () => open(id),
		onKeyDown: (event) => {
			if (event.key === "ArrowRight") {
				event.preventDefault();
				open(id);
			}
		},
		children: [
			/* @__PURE__ */ jsx("span", {
				id: `${id}-title`,
				className: "min-w-0 truncate",
				children: label
			}),
			/* @__PURE__ */ jsx("span", {
				className: "min-w-0 flex-1 truncate text-right text-(--dsw-alias-label-tertiary)",
				children: value
			}),
			/* @__PURE__ */ jsx(IconChevronRightOutlineRegular, { className: "size-3 flex-none text-(--dsw-alias-menu-icon)" })
		]
	}), expanded && target && createPortal(/* @__PURE__ */ jsx("div", {
		hidden: !current,
		role: "group",
		"aria-labelledby": `${id}-title`,
		children: /* @__PURE__ */ jsx(MenuOptions, {
			disabled: !!disabled,
			children
		})
	}), target)] });
}
const SelectionContext = createContext(null);
function MenuOptions({ children, disabled }) {
	const navigation = useNavigation();
	const [pending, setPending] = useState(null);
	const [error, setError] = useState();
	const saving = useRef(false);
	useLayoutEffect(() => () => {
		saving.current = false;
	}, []);
	async function select(id, onSelect) {
		if (saving.current || disabled || navigation.disabled) return;
		saving.current = true;
		setPending(id);
		setError(void 0);
		try {
			const saved = await onSelect();
			if (saving.current && saved !== false) navigation.close();
		} catch (reason) {
			if (saving.current) setError(reason instanceof Error ? reason.message : String(reason));
		} finally {
			if (saving.current) {
				saving.current = false;
				setPending(null);
			}
		}
	}
	return /* @__PURE__ */ jsx(ExtraMenuContext.Provider, {
		value: {
			...navigation,
			disabled: navigation.disabled || disabled || pending !== null
		},
		children: /* @__PURE__ */ jsxs(SelectionContext.Provider, {
			value: {
				pending,
				select
			},
			children: [error && /* @__PURE__ */ jsx("div", {
				role: "alert",
				className: "max-w-xs px-2 py-1 text-xs break-words text-(--dsw-alias-state-error-primary)",
				children: error
			}), children]
		})
	});
}
function Item({ label, value, checked, disabled, onSelect }) {
	const id = useId();
	const navigation = useNavigation();
	const selection = useContext(SelectionContext);
	if (!selection) throw new Error("ExtraMenu.Item requires an ExtraMenu parent");
	return /* @__PURE__ */ jsxs("button", {
		type: "button",
		role: checked === void 0 ? "menuitem" : "menuitemradio",
		"aria-checked": checked,
		"aria-disabled": disabled || navigation.disabled,
		disabled,
		className: row,
		onClick: () => {
			if (!navigation.disabled) selection.select(id, onSelect);
		},
		children: [
			/* @__PURE__ */ jsx("span", {
				className: "min-w-0 truncate",
				children: label
			}),
			/* @__PURE__ */ jsx("span", {
				className: "min-w-0 flex-1 truncate text-right text-(--dsw-alias-label-tertiary)",
				children: value
			}),
			/* @__PURE__ */ jsx("span", {
				className: "grid w-3.5 flex-none place-items-center [&_svg]:size-3.5",
				children: selection.pending === id ? /* @__PURE__ */ jsx(StateDot, { state: "ongoing" }) : checked ? /* @__PURE__ */ jsx(IconCheckOutlineRegular, {}) : null
			})
		]
	});
}
const ExtraMenu = Object.assign(Menu, { Item });
//#endregion
//#region src/client/components/pixel-flow.ts
const FRAME_MS = 1e3 / 30;
const BAYER_4X4 = [
	0,
	8,
	2,
	10,
	12,
	4,
	14,
	6,
	3,
	11,
	1,
	9,
	15,
	7,
	13,
	5
].map((value) => value / 16 - .5);
const ALPHA_STEPS = [
	0,
	.12,
	.3,
	.62,
	.92
];
const ALPHA_LEVELS = ALPHA_STEPS.length - 1;
const SCALE_X = 26;
const SCALE_Y = 9;
const WARP_AMOUNT = .55;
const FBM_OCTAVES = 4;
const CONTRAST = 1.15;
let colorProbeCanvas = null;
function parseCssRgb(value) {
	if (typeof document === "undefined") return null;
	try {
		if (colorProbeCanvas === null) {
			colorProbeCanvas = document.createElement("canvas");
			colorProbeCanvas.width = 1;
			colorProbeCanvas.height = 1;
		}
		const ctx = colorProbeCanvas.getContext("2d", { willReadFrequently: true });
		if (ctx === null) return null;
		ctx.clearRect(0, 0, 1, 1);
		ctx.fillStyle = "rgba(0, 0, 0, 0)";
		ctx.fillStyle = value;
		ctx.fillRect(0, 0, 1, 1);
		const data = ctx.getImageData(0, 0, 1, 1).data;
		if (data[3] === 0) return null;
		return [
			data[0] ?? 255,
			data[1] ?? 255,
			data[2] ?? 255
		];
	} catch {
		return null;
	}
}
function readCssRgb(node, varNames) {
	if (typeof window === "undefined") return null;
	try {
		const computed = window.getComputedStyle(node);
		for (const name of varNames) {
			const raw = computed.getPropertyValue(name).trim();
			if (raw === "") continue;
			const rgb = parseCssRgb(raw);
			if (rgb !== null) return rgb;
		}
	} catch {
		return null;
	}
	return null;
}
function hash2d(x, y, seed) {
	let h = x * 374761393 + y * 668265263 + seed * 1274126177;
	h = (h ^ h >>> 13) * 1274126177;
	return ((h ^ h >>> 16) >>> 0) / 4294967295;
}
function smoothstep(t) {
	return t * t * (3 - 2 * t);
}
function valueNoise(x, y, seed) {
	const ix = Math.floor(x);
	const iy = Math.floor(y);
	const fx = smoothstep(x - ix);
	const fy = smoothstep(y - iy);
	const a = hash2d(ix, iy, seed);
	const b = hash2d(ix + 1, iy, seed);
	const c = hash2d(ix, iy + 1, seed);
	const d = hash2d(ix + 1, iy + 1, seed);
	return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}
function fbm(x, y, octaves, seed) {
	let sum = 0;
	let amp = .5;
	let freq = 1;
	for (let i = 0; i < octaves; i += 1) {
		sum += valueNoise(x * freq, y * freq, seed + i * 17) * amp;
		amp *= .5;
		freq *= 2;
	}
	return sum;
}
/** Mount a Canvas 2D domain-warped fBm Bayer-dithered pixel flow field onto `canvas`. */
function createPixelFlow(canvas, options) {
	const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d", { alpha: true }) : null;
	if (ctx === null) return null;
	const cell = Math.max(2, options.cell ?? 5);
	let width = 0;
	let height = 0;
	let imageData = null;
	let time = 0;
	let rafId = 0;
	let lastTimestamp = 0;
	let tick = 0;
	let rgb = [
		255,
		255,
		255
	];
	let disposed = false;
	const refreshColor = () => {
		const next = options.color?.();
		if (next !== null && next !== void 0) rgb = next;
	};
	const paint = () => {
		if (disposed || imageData === null) return;
		const data = imageData.data;
		const [r, g, b] = rgb;
		for (let y = 0; y < height; y += 1) {
			const bayerRow = (y & 3) * 4;
			for (let x = 0; x < width; x += 1) {
				const nx = x / SCALE_X;
				const ny = y / SCALE_Y;
				const wx = nx + (fbm(nx * 1.1 + 3.1, ny * 1.1, 2, 11) - .5) * WARP_AMOUNT * 2;
				const wy = ny + (fbm(nx * 1.1, ny * 1.1 + 7.7, 2, 23) - .5) * WARP_AMOUNT * 2;
				let value = fbm(wx + time * .12, wy - time * .05, FBM_OCTAVES, 5);
				value = (value - .32) * CONTRAST * 2.4;
				if (value < 0) value = 0;
				else if (value > 1) value = 1;
				const dithered = value * ALPHA_LEVELS + (BAYER_4X4[bayerRow + (x & 3)] ?? 0);
				const step = dithered < 0 ? 0 : dithered > ALPHA_LEVELS ? ALPHA_LEVELS : Math.floor(dithered);
				const offset = (y * width + x) * 4;
				data[offset] = r;
				data[offset + 1] = g;
				data[offset + 2] = b;
				data[offset + 3] = Math.round((ALPHA_STEPS[step] ?? 0) * 255);
			}
		}
		ctx.putImageData(imageData, 0, 0);
	};
	const resize = () => {
		if (disposed) return;
		const cssWidth = Math.max(cell, options.track.getBoundingClientRect().width);
		const host = canvas.parentElement;
		const cssHeight = host ? host.getBoundingClientRect().height : canvas.clientHeight;
		const nextWidth = Math.max(1, Math.ceil(cssWidth / cell));
		const nextHeight = Math.max(1, Math.ceil((cssHeight || 1) / cell));
		if (nextWidth === width && nextHeight === height) return;
		width = nextWidth;
		height = nextHeight;
		canvas.width = width;
		canvas.height = height;
		canvas.style.width = `${width * cell}px`;
		canvas.style.height = `${height * cell}px`;
		imageData = ctx.createImageData(width, height);
		tick = 0;
		paint();
	};
	const loop = (now) => {
		if (disposed) return;
		rafId = requestAnimationFrame(loop);
		if (now - lastTimestamp < FRAME_MS) return;
		const dt = lastTimestamp === 0 ? 0 : Math.min(.1, (now - lastTimestamp) / 1e3);
		lastTimestamp = now;
		const power = options.power?.() ?? 1;
		const speed = options.speed?.() ?? 1;
		time += dt * (.35 + 1.65 * power) * speed;
		if (tick % 15 === 0) refreshColor();
		tick += 1;
		paint();
	};
	refreshColor();
	resize();
	if (options.reduced?.() ?? false) paint();
	else if (typeof requestAnimationFrame === "function") rafId = requestAnimationFrame(loop);
	const observer = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
	observer?.observe(options.track);
	return {
		resize,
		dispose() {
			disposed = true;
			if (rafId !== 0 && typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
			rafId = 0;
			observer?.disconnect();
		}
	};
}
//#endregion
//#region src/utils/slider-config.ts
const DEFAULT_GRADIENT_COLORS = [
	"var(--um-fill)",
	"var(--um-accent)",
	"var(--um-particle)"
];
const VARIANTS = [
	"compact",
	"block",
	"pill"
];
const DRAG_MODES = ["step", "smooth"];
const THUMB_SHAPES = ["rounded", "circle"];
const THUMB_SIZES = ["standard", "large"];
const TICKS_MODES = [
	"auto",
	"always",
	"ends",
	"off"
];
const EFFECTS = [
	"auto",
	"none",
	"flow",
	"dust",
	"gradient"
];
const TRAIL_LENGTHS = [
	"short",
	"medium",
	"long"
];
const DEFAULT_SLIDER_CONFIG = {
	enabled: false,
	variant: "compact",
	dragMode: "step",
	thumbSize: "standard",
	ticks: "auto",
	effect: "auto",
	effectOptions: {
		maxOnly: false,
		speed: 1,
		trail: true,
		trailLength: "short",
		gradientColors: [],
		gradientReverse: false
	},
	closeOnCommit: false,
	keyboardDebounceMs: 200
};
function pickOne(value, allowed, fallback) {
	return typeof value === "string" && allowed.includes(value) ? value : fallback;
}
function normalizeTicks(value, fallback) {
	if (value === true) return "always";
	if (value === false) return "off";
	return pickOne(value, TICKS_MODES, fallback);
}
function clampSpeed(value) {
	if (typeof value !== "number" || !Number.isFinite(value)) return 1;
	return Math.min(3, Math.max(.25, value));
}
function sanitizeColor(value) {
	if (typeof value !== "string") return void 0;
	const trimmed = value.trim();
	if (trimmed === "" || trimmed.length > 64 || /[;{}()<>]/.test(trimmed.replace(/rgba?\([^)]+\)|hsla?\([^)]+\)|var\([^)]+\)/gu, ""))) return void 0;
	return trimmed;
}
/** Resolve and clamp a slider boolean/config override against a base configuration. */
function resolveSliderConfig(input, base = DEFAULT_SLIDER_CONFIG) {
	const enabled = typeof input === "boolean" ? input : input?.enabled ?? (input !== void 0 ? true : Boolean(base.enabled));
	const overrides = typeof input === "object" && input !== null ? input : {};
	const variant = pickOne(overrides.variant ?? base.variant, VARIANTS, "compact");
	const dragMode = pickOne(overrides.dragMode ?? base.dragMode, DRAG_MODES, "step");
	const thumbShape = variant === "block" ? "rounded" : pickOne(overrides.thumbShape ?? base.thumbShape, THUMB_SHAPES, variant === "pill" ? "circle" : "rounded");
	const thumbSize = pickOne(overrides.thumbSize ?? base.thumbSize, THUMB_SIZES, "standard");
	const baseTicks = normalizeTicks(base.ticks, "auto");
	const ticks = normalizeTicks(overrides.ticks, baseTicks);
	const rawEffect = pickOne(overrides.effect ?? base.effect, EFFECTS, "auto");
	const effect = rawEffect === "auto" ? variant === "pill" ? "dust" : "none" : rawEffect;
	const baseFx = base.effectOptions ?? {};
	const overrideFx = overrides.effectOptions ?? {};
	const gradientColors = (overrideFx.gradientColors ?? baseFx.gradientColors ?? []).map((color) => sanitizeColor(color)).filter((color) => color !== void 0).slice(0, 6);
	const rawDebounce = overrides.keyboardDebounceMs ?? base.keyboardDebounceMs ?? 200;
	const keyboardDebounceMs = typeof rawDebounce === "number" && Number.isFinite(rawDebounce) && rawDebounce >= 0 ? Math.min(2e3, Math.round(rawDebounce)) : 200;
	return {
		enabled,
		variant,
		dragMode,
		thumbShape,
		thumbSize,
		ticks,
		effect,
		rawEffect,
		effectOptions: {
			maxOnly: overrideFx.maxOnly ?? baseFx.maxOnly ?? false,
			speed: clampSpeed(overrideFx.speed ?? baseFx.speed ?? 1),
			trail: overrideFx.trail ?? baseFx.trail ?? true,
			trailLength: pickOne(overrideFx.trailLength ?? baseFx.trailLength, TRAIL_LENGTHS, "short"),
			gradientColors,
			gradientReverse: overrideFx.gradientReverse ?? baseFx.gradientReverse ?? false
		},
		closeOnCommit: overrides.closeOnCommit ?? base.closeOnCommit ?? false,
		keyboardDebounceMs
	};
}
function resolveModelSliderConfig(useDefaultModel, input, preferences) {
	const base = useDefaultModel && (!preferences.effect || preferences.effect === "auto") ? {
		...preferences,
		effect: "flow"
	} : preferences;
	return resolveSliderConfig(input ?? useDefaultModel, base);
}
/** Convert a discrete effort index into a normalized `[0, 1]` track ratio. */
function ratioForIndex(index, count) {
	if (count <= 1) return 0;
	return Math.min(count - 1, Math.max(0, index)) / (count - 1);
}
/** Snap a normalized `[0, 1]` track ratio to the nearest discrete effort index. */
function indexForRatio(ratio, count) {
	if (count <= 1) return 0;
	return Math.round(Math.min(1, Math.max(0, ratio)) * (count - 1));
}
function sliderEffectPower(ratio, count, maxOnly) {
	if (count <= 1) return 0;
	if (!maxOnly) return ratio;
	const start = 1 - .5 / (count - 1);
	const t = Math.max(0, Math.min(1, (ratio - start) / (1 - start)));
	return t * t * (3 - 2 * t);
}
function resolveTickMode(mode, variant) {
	return mode === "auto" ? variant === "block" ? "ends" : "always" : mode;
}
function shouldShowTickLabel(mode, index, count, _activeIndex, variant = "compact") {
	const resolved = resolveTickMode(mode, variant);
	return resolved === "always" || resolved === "ends" && (index === 0 || index === count - 1);
}
//#endregion
//#region src/client/components/reasoning-slider.tsx
const PARTICLES = [
	{
		top: 4,
		duration: 3,
		delay: 0,
		depth: .9
	},
	{
		top: 9,
		duration: 4.3,
		delay: -.7,
		depth: .2
	},
	{
		top: 14,
		duration: 3.6,
		delay: -1.4,
		depth: .55
	},
	{
		top: 19,
		duration: 4.6,
		delay: -2.1,
		depth: .1
	},
	{
		top: 6,
		duration: 3.9,
		delay: -.3,
		depth: .35
	},
	{
		top: 11,
		duration: 3.2,
		delay: -1.8,
		depth: .75
	},
	{
		top: 16,
		duration: 2.8,
		delay: -1.1,
		depth: 1
	},
	{
		top: 21,
		duration: 3.4,
		delay: -2.5,
		depth: .65
	}
];
const TRAIL_SCALE = {
	short: 1,
	medium: 2.2,
	long: 4.4
};
const DISCS = {
	compact: {
		viewBox: "0 0 16 16",
		center: 8,
		radius: 7,
		stroke: 2
	},
	pill: {
		viewBox: "0 0 32 32",
		center: 16,
		radius: 15.25,
		stroke: 1.5
	}
};
function sliderGeometry({ variant, thumbShape, thumbSize }) {
	const disc = variant !== "block" && thumbShape === "circle" ? DISCS[variant] : void 0;
	const compactSize = disc ? 16 : 12;
	const base = {
		compact: {
			pad: 6,
			width: compactSize,
			height: compactSize,
			track: 20
		},
		block: {
			pad: 14,
			width: 24,
			height: 28,
			track: 28
		},
		pill: {
			pad: 16,
			width: 32,
			height: 32,
			track: 28
		}
	}[variant];
	const scale = thumbSize === "large" ? 1.2 : 1;
	return {
		disc,
		pad: Math.round(base.pad * scale),
		width: Math.round(base.width * scale),
		height: Math.round(base.height * scale),
		track: base.track
	};
}
function sliderPosition(ratio) {
	return `calc(var(--um-pad) + ${ratio} * (100% - 2 * var(--um-pad)))`;
}
function gradientImage(stops) {
	const colors = stops.length >= 2 ? stops : DEFAULT_GRADIENT_COLORS;
	const tile = [
		...colors,
		...colors,
		colors[0]
	];
	return `linear-gradient(90deg, ${tile.map((color, i) => `${color} ${(100 * i / (tile.length - 1)).toFixed(3)}%`).join(", ")})`;
}
function SliderEffect({ config, trackRef, power }) {
	const { variant, effect, effectOptions: fx } = config;
	const thin = variant === "compact";
	const layerRef = useRef(null);
	const canvasRef = useRef(null);
	const live = useRef({
		power,
		speed: fx.speed
	});
	live.current = {
		power,
		speed: fx.speed
	};
	useEffect(() => {
		const layer = layerRef.current;
		if (!layer?.getAnimations) return;
		for (const animation of layer.getAnimations({ subtree: true })) animation.playbackRate = (.55 + 1.7 * power) * fx.speed;
	}, [
		effect,
		variant,
		power,
		fx.speed
	]);
	useEffect(() => {
		const canvas = canvasRef.current;
		const track = trackRef.current;
		if (!canvas || !track) return;
		const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
		const start = () => createPixelFlow(canvas, {
			track,
			cell: variant === "compact" ? 3 : 5,
			color: () => readCssRgb(canvas, ["--um-particle", "--um-accent"]),
			power: () => live.current.power,
			speed: () => live.current.speed,
			reduced: () => motion?.matches ?? false
		});
		let field = start();
		const restart = () => {
			field?.dispose();
			field = start();
		};
		motion?.addEventListener("change", restart);
		return () => {
			motion?.removeEventListener("change", restart);
			field?.dispose();
		};
	}, [
		trackRef,
		effect,
		variant
	]);
	return /* @__PURE__ */ jsxs("span", {
		ref: layerRef,
		className: "dsh-um-fx",
		"data-trail": fx.trail ? "" : void 0,
		style: {
			"--um-power": power,
			"--um-floor": fx.maxOnly ? 0 : .18,
			"--um-scale": TRAIL_SCALE[fx.trailLength]
		},
		children: [
			effect === "gradient" && /* @__PURE__ */ jsx("span", {
				className: "dsh-um-gradient",
				style: {
					backgroundImage: gradientImage(fx.gradientColors),
					animationDirection: fx.gradientReverse ? "reverse" : "normal"
				}
			}),
			effect === "flow" && /* @__PURE__ */ jsx("canvas", {
				ref: canvasRef,
				className: "dsh-um-pixel-flow"
			}),
			effect === "dust" && /* @__PURE__ */ jsx("span", { className: "dsh-um-sheen" }),
			effect === "dust" && !thin && PARTICLES.map(({ top, duration, delay, depth }, index) => /* @__PURE__ */ jsx("span", {
				className: "dsh-um-path",
				style: {
					top,
					"animationDuration": `${duration}s`,
					"animationDelay": `${delay}s`,
					"--um-index": index,
					"--um-size": `${(1.1 + 1.2 * depth).toFixed(2)}px`,
					"--um-tail": `${(7 + 16 * depth).toFixed(1)}px`
				},
				children: /* @__PURE__ */ jsx("i", { style: { opacity: (.45 + .55 * depth).toFixed(2) } })
			}, top))
		]
	});
}
function ReasoningSlider({ label, options, value, disabled = false, config, onCommit }) {
	const count = options.length;
	const committedIndex = Math.max(0, options.findIndex((option) => option.effort === value));
	const [dragRatio, setDragRatio] = useState(null);
	const [pendingIndex, setPendingIndex] = useState(null);
	const trackRef = useRef(null);
	const debounceTimer = useRef(null);
	const cancelKeyboard = () => {
		if (debounceTimer.current !== null) {
			clearTimeout(debounceTimer.current);
			debounceTimer.current = null;
		}
	};
	useEffect(() => {
		setPendingIndex(null);
		setDragRatio(null);
		return cancelKeyboard;
	}, [
		value,
		count,
		disabled
	]);
	if (count === 0) return null;
	const { pad, width, height, track, disc } = sliderGeometry(config);
	const following = config.dragMode === "smooth" && dragRatio !== null;
	const activeIndex = dragRatio !== null && !following ? indexForRatio(dragRatio, count) : pendingIndex ?? committedIndex;
	const ratio = following ? dragRatio : ratioForIndex(activeIndex, count);
	const position = sliderPosition(ratio);
	const displayOption = options[activeIndex] ?? options[committedIndex];
	const tickMode = resolveTickMode(config.ticks, config.variant);
	const showTicks = tickMode !== "off" && count > 1;
	const commitIndex = (index) => {
		cancelKeyboard();
		setDragRatio(null);
		setPendingIndex(null);
		const option = options[index];
		if (!disabled && option && option.effort !== value) onCommit(option.effort);
	};
	const ratioAt = (event) => {
		const rect = event.currentTarget.getBoundingClientRect();
		const span = Math.max(1, rect.width - 2 * pad);
		return Math.min(1, Math.max(0, (event.clientX - rect.left - pad) / span));
	};
	const onPointerDown = (event) => {
		if (disabled || count < 2 || event.button !== 0 || !event.isPrimary) return;
		event.preventDefault();
		cancelKeyboard();
		setPendingIndex(null);
		event.currentTarget.setPointerCapture(event.pointerId);
		event.currentTarget.focus();
		setDragRatio(ratioAt(event));
	};
	const onPointerMove = (event) => {
		if (dragRatio !== null && !disabled && event.currentTarget.hasPointerCapture(event.pointerId)) setDragRatio(ratioAt(event));
	};
	const onPointerUp = (event) => {
		if (dragRatio === null || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
		event.currentTarget.releasePointerCapture(event.pointerId);
		commitIndex(indexForRatio(ratioAt(event), count));
	};
	const onSliderKeyDown = (event) => {
		if (disabled || event.nativeEvent.isComposing) return;
		let next;
		if (event.key === "ArrowRight" || event.key === "ArrowUp" || event.key === "PageUp") next = Math.min(count - 1, activeIndex + 1);
		else if (event.key === "ArrowLeft" || event.key === "ArrowDown" || event.key === "PageDown") next = Math.max(0, activeIndex - 1);
		else if (event.key === "Home") next = 0;
		else if (event.key === "End") next = count - 1;
		else return;
		event.preventDefault();
		event.stopPropagation();
		cancelKeyboard();
		setDragRatio(null);
		setPendingIndex(next);
		debounceTimer.current = setTimeout(commitIndex, config.keyboardDebounceMs, next);
	};
	return /* @__PURE__ */ jsxs("div", {
		className: "dsh-um-slider flex flex-col gap-0.5 px-2 pt-1 pb-1.5 select-none",
		"data-variant": config.variant,
		"data-shape": config.thumbShape,
		style: {
			"--um-pad": `${pad}px`,
			"--um-levels": count
		},
		onMouseDown: (event) => event.stopPropagation(),
		children: [/* @__PURE__ */ jsxs("div", {
			className: "flex items-baseline justify-between gap-2 text-[13px] leading-5",
			children: [/* @__PURE__ */ jsx("span", {
				className: "flex-none text-(--dsw-alias-label-primary)",
				children: label
			}), !showTicks && /* @__PURE__ */ jsx("span", {
				className: "min-w-0 truncate text-(--dsw-alias-label-tertiary)",
				"aria-live": "polite",
				children: displayOption.label
			})]
		}), /* @__PURE__ */ jsxs("div", {
			className: "relative pt-1",
			children: [/* @__PURE__ */ jsxs("div", {
				ref: trackRef,
				role: "slider",
				tabIndex: disabled ? -1 : 0,
				"aria-label": label,
				"aria-valuemin": 0,
				"aria-valuemax": count - 1,
				"aria-valuenow": activeIndex,
				"aria-valuetext": displayOption.label,
				"aria-disabled": disabled,
				className: "dsh-um-track relative cursor-pointer touch-none rounded-(--dsw-radius-sm) outline-none aria-disabled:cursor-progress",
				"data-follow": following ? "" : void 0,
				style: { height: track },
				onPointerDown,
				onPointerMove,
				onPointerUp,
				onPointerCancel: () => setDragRatio(null),
				onLostPointerCapture: () => setDragRatio(null),
				onKeyDown: onSliderKeyDown,
				children: [
					config.variant !== "block" && /* @__PURE__ */ jsx("span", {
						className: "dsh-um-rail",
						"aria-hidden": "true"
					}),
					/* @__PURE__ */ jsx("span", {
						className: "dsh-um-fill",
						"aria-hidden": "true",
						style: { width: position },
						children: config.effect !== "none" && count > 1 && /* @__PURE__ */ jsx(SliderEffect, {
							config,
							trackRef,
							power: sliderEffectPower(ratio, count, config.effectOptions.maxOnly)
						})
					}),
					options.map((option, index) => /* @__PURE__ */ jsx("span", {
						className: "dsh-um-dot",
						"aria-hidden": "true",
						"data-passed": index <= activeIndex ? "" : void 0,
						style: { left: sliderPosition(ratioForIndex(index, count)) }
					}, option.key)),
					/* @__PURE__ */ jsx("span", {
						className: "dsh-um-thumb",
						"aria-hidden": "true",
						"data-disc": disc ? "" : void 0,
						style: {
							left: position,
							width,
							height
						},
						children: disc && /* @__PURE__ */ jsx("svg", {
							className: "block size-full",
							viewBox: disc.viewBox,
							children: /* @__PURE__ */ jsx("circle", {
								cx: disc.center,
								cy: disc.center,
								r: disc.radius,
								fill: "var(--um-thumb)",
								stroke: "var(--um-ring)",
								strokeWidth: disc.stroke
							})
						})
					})
				]
			}), showTicks && /* @__PURE__ */ jsx("div", {
				className: "relative mt-0.5 h-4 text-[11px] leading-4 text-(--dsw-alias-label-caption)",
				children: tickMode === "ends" ? ["Faster", "Smarter"].map((text, index) => /* @__PURE__ */ jsx("span", {
					"aria-hidden": "true",
					className: "dsh-um-tick pointer-events-none truncate",
					style: { left: sliderPosition(index) },
					children: text
				}, text)) : options.map((option, index) => /* @__PURE__ */ jsx("button", {
					type: "button",
					tabIndex: -1,
					disabled,
					className: "dsh-um-tick cursor-pointer truncate border-0 bg-transparent p-0 disabled:cursor-default",
					"data-active": index === activeIndex ? "" : void 0,
					style: { left: sliderPosition(ratioForIndex(index, count)) },
					onClick: (event) => {
						event.stopPropagation();
						commitIndex(index);
					},
					children: option.label
				}, option.key))
			})]
		})]
	});
}
//#endregion
//#region src/client/components/variant-badges.tsx
const MULTIPLIER_TONE_CLASS = {
	discount: "border-[color-mix(in_srgb,var(--dsw-alias-state-success-primary,#1a7f37)_40%,transparent)] text-[var(--dsw-alias-state-success-primary,#1a7f37)]",
	neutral: "border-[color-mix(in_srgb,var(--dsw-alias-label-tertiary)_40%,transparent)] text-(--dsw-alias-label-tertiary)",
	surcharge: "border-[color-mix(in_srgb,var(--dsw-alias-state-warn-label,#9a6700)_40%,transparent)] text-[var(--dsw-alias-state-warn-label,#9a6700)]"
};
/** Colored capsule displaying a parsed bracket variant tag. */
function VariantTagChip({ tag }) {
	return /* @__PURE__ */ jsx("span", {
		className: "inline-flex h-4 flex-none items-center justify-center rounded-[4px] bg-[hsl(var(--tag-hue)_70%_45%/12%)] px-[5px] text-[10px] leading-none font-medium whitespace-nowrap text-[hsl(var(--tag-hue)_62%_36%)] [body[data-ds-dark-theme]_&]:bg-[hsl(var(--tag-hue)_70%_60%/18%)] [body[data-ds-dark-theme]_&]:text-[hsl(var(--tag-hue)_75%_76%)]",
		style: { "--tag-hue": tag.hue },
		children: tag.text
	});
}
/** Toned pill displaying a parsed billing multiplier (`<1` discount, `=1` neutral, `>1` surcharge). */
function MultiplierChip({ multiplier }) {
	return /* @__PURE__ */ jsx("span", {
		className: `box-border inline-flex h-4 flex-none items-center justify-center rounded-full border border-solid px-1.5 text-[10px] leading-none whitespace-nowrap tabular-nums ${MULTIPLIER_TONE_CLASS[multiplier.tone]}`,
		children: multiplier.label
	});
}
/** Variant row layout displaying tags, group or model display name, multiplier, and optional badge. */
function VariantRowContent({ renderTag, modelName, displayName, label, parsed, multiplier, badge, showLabels = true, showRatio = true, fallbackText }) {
	const hasVariant = parsed.variantText !== void 0;
	const labelText = label ?? (hasVariant && parsed.groupName !== "" ? parsed.groupName : fallbackText ?? displayName ?? modelName);
	return /* @__PURE__ */ jsxs("span", {
		className: "inline-flex max-w-full min-w-0 items-center gap-1 whitespace-nowrap",
		children: [
			hasVariant && showLabels && parsed.tags.map((tag, index) => /* @__PURE__ */ jsx(Fragment, { children: renderTag?.(tag) ?? /* @__PURE__ */ jsx(VariantTagChip, { tag }) }, `${tag.text}-${index}`)),
			labelText !== "" && /* @__PURE__ */ jsx("span", {
				className: "min-w-0 truncate text-[13px] leading-[18px] font-normal text-inherit",
				children: labelText
			}),
			showRatio && multiplier !== void 0 && /* @__PURE__ */ jsx(MultiplierChip, { multiplier }),
			badge !== void 0 && /* @__PURE__ */ jsx(Tag, {
				className: "flex-none",
				tone: badge.tone,
				children: badge.text
			})
		]
	});
}
/** Compact trigger button content placing optional tags to the left of the display name and multiplier to the right. */
function TriggerModelContent({ renderTag, displayName, parsed, multiplier, badge, showLabels = false, showRatio = true }) {
	const label = displayName ?? parsed.baseName;
	return /* @__PURE__ */ jsxs("span", {
		className: "inline-flex max-w-full min-w-0 items-center gap-1 whitespace-nowrap",
		children: [
			showLabels && parsed.tags.map((tag, index) => /* @__PURE__ */ jsx(Fragment, { children: renderTag?.(tag) ?? /* @__PURE__ */ jsx(VariantTagChip, { tag }) }, `${tag.text}-${index}`)),
			badge !== void 0 && /* @__PURE__ */ jsx(Tag, {
				className: "flex-none",
				tone: badge.tone,
				children: badge.text
			}),
			/* @__PURE__ */ jsx("span", {
				className: "min-w-0 truncate",
				children: label
			}),
			showRatio && multiplier !== void 0 && /* @__PURE__ */ jsx(MultiplierChip, { multiplier })
		]
	});
}
//#endregion
//#region src/client/host-model.ts
const EMPTY_CATALOG = {
	groups: [],
	failures: []
};
let snapshot = {
	catalog: null,
	defaultSelection: null,
	metadata: null,
	loading: false,
	error: null,
	saving: null
};
const listeners$2 = /* @__PURE__ */ new Set();
let inflightLoad = null;
let inflightMetadata = null;
function publish(next) {
	snapshot = next;
	for (const listener of listeners$2) listener();
}
function subscribe(listener) {
	listeners$2.add(listener);
	return () => {
		listeners$2.delete(listener);
	};
}
async function fetchJson(url, init) {
	const response = await fetch(url, {
		credentials: "same-origin",
		...init,
		headers: {
			accept: "application/json",
			...init?.body ? { "content-type": "application/json" } : {},
			...init?.headers
		}
	});
	if (!response.ok) {
		let message = `HTTP ${response.status}`;
		try {
			const payload = await response.json();
			if (typeof payload.message === "string" && payload.message !== "") message = payload.message;
		} catch {}
		throw new Error(message);
	}
	return response.json();
}
function useStartupDefault(enabled) {
	const [selection, setSelection] = useState();
	useEffect(() => {
		if (!enabled) return;
		const controller = new AbortController();
		const { signal } = controller;
		fetchJson("/api/unified-model/default", { signal }).then((result) => {
			if (!signal.aborted) setSelection(result.selection);
		}, () => {
			if (!signal.aborted) setSelection(void 0);
		});
		return () => {
			controller.abort();
			setSelection(void 0);
		};
	}, [enabled]);
	return enabled ? selection : void 0;
}
/** Refresh the cached DSH host model catalog and optionally the host default selection. */
async function refreshHostModelData(includeDefault) {
	if (inflightLoad !== null) return inflightLoad;
	publish({
		...snapshot,
		loading: true,
		error: null
	});
	const task = (async () => {
		try {
			const catalog = await fetchJson("/api/unified-model/catalog");
			let defaultSelection = snapshot.defaultSelection ?? catalog.default ?? null;
			if (includeDefault) try {
				defaultSelection = (await fetchJson("/api/unified-model/default")).selection;
			} catch {
				defaultSelection = catalog.default ?? defaultSelection;
			}
			publish({
				...snapshot,
				catalog,
				defaultSelection,
				loading: false,
				error: null
			});
		} catch (error) {
			publish({
				...snapshot,
				loading: false,
				error: error instanceof Error ? error.message : String(error)
			});
		} finally {
			inflightLoad = null;
		}
	})();
	inflightLoad = task;
	return task;
}
/** Persist a new default model selection to the DSH host via `PATCH /api/unified-model/default`. */
async function saveHostDefaultModel(selection) {
	publish({
		...snapshot,
		saving: selection,
		error: null
	});
	try {
		const result = await fetchJson("/api/unified-model/default", {
			method: "PATCH",
			body: JSON.stringify(selection)
		});
		publish({
			...snapshot,
			defaultSelection: result.selection,
			catalog: snapshot.catalog ? {
				...snapshot.catalog,
				default: result.selection
			} : snapshot.catalog,
			saving: null,
			error: null
		});
		return true;
	} catch (error) {
		publish({
			...snapshot,
			saving: null,
			error: error instanceof Error ? error.message : String(error)
		});
		return false;
	}
}
/** Fetch `@earendil-works/pi-ai` display-name and family-group metadata once from `/api/unified-model/metadata`. */
async function refreshHostModelMetadata() {
	if (snapshot.metadata !== null || inflightMetadata !== null) return inflightMetadata ?? Promise.resolve();
	const task = (async () => {
		try {
			const payload = await fetchJson("/api/unified-model/metadata");
			publish({
				...snapshot,
				metadata: payload.models ?? {}
			});
		} catch {
			publish({
				...snapshot,
				metadata: {}
			});
		} finally {
			inflightMetadata = null;
		}
	})();
	inflightMetadata = task;
	return task;
}
/** Subscribe to host-served `@earendil-works/pi-ai` display metadata when no custom table is passed. */
function useHostModelMetadata(enabled) {
	const state = useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
	useEffect(() => {
		if (!enabled || state.metadata !== null) return;
		refreshHostModelMetadata();
	}, [enabled, state.metadata]);
	return state.metadata ?? void 0;
}
/** Subscribe to DSH host model catalog and default selection state. */
function useHostModelState(enabledCatalog, enabledDefault) {
	const state = useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
	const [requested, setRequested] = useState(false);
	useEffect(() => {
		if (!enabledCatalog && !enabledDefault) return;
		if (requested && state.catalog !== null && (!enabledDefault || state.defaultSelection !== null)) return;
		setRequested(true);
		refreshHostModelData(enabledDefault);
	}, [
		enabledCatalog,
		enabledDefault,
		requested,
		state.catalog,
		state.defaultSelection
	]);
	const reload = useCallback(() => {
		refreshHostModelData(enabledDefault);
	}, [enabledDefault]);
	return {
		catalog: state.catalog ?? EMPTY_CATALOG,
		defaultSelection: state.defaultSelection,
		loading: state.loading,
		error: state.error,
		saving: state.saving,
		reload,
		saveDefault: saveHostDefaultModel
	};
}
//#endregion
//#region src/client/locale.ts
const LOCALE_DICTS = {
	zh: {
		providerAccount: "DeepSeek 账号",
		triggerFallback: "请选择模型",
		triggerUnset: "未设置（跟随 DSH 默认）",
		triggerLoading: "正在加载模型…",
		triggerAria: "选择模型，当前 {model}",
		triggerAriaEffort: "选择模型，当前 {model}，推理等级 {effort}",
		menuAria: "模型、分组与推理等级",
		menuModel: "模型",
		menuProvider: "提供商",
		settingsGrouping: "分组形式",
		menuGroup: "分组",
		menuEffort: "推理等级",
		settingsSectionLabel: "模型选择器",
		menuTeam: "启用智能体团队协作",
		teamInfoLabel: "关于智能体团队协作",
		teamDescription: "通过共享任务板协调多个智能体的分工与进度，复杂任务表现更佳，token 开销也相应更高。",
		teamSaveFailed: "无法确认智能体团队协作设置已保存，请重试：{message}",
		teamDisableTitle: "确认停用智能体团队协作？",
		teamDisableDescription: "对话过程中停用智能体团队协作，将停止共享任务工具和团队协调指令。",
		teamDisableWarning: "停用后可能影响缓存复用、增加后续 token 用量与开销，并影响当前任务的协作效果。",
		teamDisableCancel: "取消",
		teamDisableConfirm: "确认停用",
		teamDisableClose: "关闭",
		effortDefault: "默认",
		statusLoading: "正在刷新模型列表…",
		catalogSlow: "模型目录响应较慢，仍在等待宿主返回。",
		groupsLoading: "正在读取提供商分组…",
		groupsSlow: "提供商分组尚未返回。",
		sessionLoading: "正在同步会话模型…",
		sessionSlow: "会话模型尚未同步，仍在等待会话数据。",
		searchPlaceholder: "搜索模型或组名…",
		searchClear: "清除搜索",
		searchEmpty: "没有匹配的模型。",
		emptyModels: "暂无可用模型",
		emptyProviders: "当前模型暂无可用分组",
		emptyEfforts: "当前模型未提供推理等级。",
		retry: "重新加载",
		groupFailed: "{name} 加载失败：{message}",
		settingsDescription: "配置主对话模型选择器接管、分组形式和思考强度滑条。",
		settingsSliderDescription: "配置模型列表的分组形式和思考强度滑条。",
		settingsTakeover: "接管主对话模型选择器",
		settingsTakeoverHelp: "开启后使用统一模型选择器替换主对话输入栏的默认模型按钮（默认关闭）。",
		settingsSliderEnabled: "启用思考强度滑条",
		settingsSliderEnabledHelp: "在主对话和默认开启滑条的界面中，将「推理等级」菜单替换为内联离散滑条。",
		settingsSliderVariant: "外观样式",
		settingsVariantCompact: "紧凑",
		settingsVariantBlock: "块面",
		settingsVariantPill: "胶囊",
		settingsDragMode: "拖动方式",
		settingsDragStep: "逐档吸附",
		settingsDragSmooth: "平滑跟手",
		settingsThumbShape: "拇指形状",
		settingsThumbCircle: "圆形",
		settingsThumbRounded: "圆角方",
		settingsThumbSize: "拇指大小",
		settingsSizeStandard: "标准",
		settingsSizeLarge: "大号",
		settingsTicks: "刻度标签",
		settingsTicksAuto: "自动",
		settingsTicksAlways: "全部显示",
		settingsTicksEnds: "仅两端",
		settingsTicksOff: "隐藏",
		settingsEffect: "动效",
		settingsEffectAuto: "跟随外观",
		settingsEffectNone: "关闭",
		settingsEffectFlow: "流光场",
		settingsEffectDust: "密度粒子",
		settingsEffectDustCompactHelp: "紧凑模式下，密度粒子会改为扫光效果。",
		settingsEffectGradient: "渐变",
		settingsEffectGradientReverse: "反向播放渐变",
		settingsEffectMaxOnly: "仅最高档启用动效",
		settingsEffectTrail: "粒子尾迹",
		settingsEffectTrailLength: "尾迹长度",
		settingsTrailShort: "短",
		settingsTrailMedium: "中",
		settingsTrailLong: "长",
		settingsEffectSpeed: "动效速度",
		settingsSpeedSlow: "慢",
		settingsSpeedNormal: "正常",
		settingsSpeedFast: "快",
		settingsPreview: "实时预览",
		settingsReset: "恢复默认"
	},
	en: {
		providerAccount: "DeepSeek Account",
		triggerFallback: "Select model",
		triggerUnset: "Not set (uses DSH default)",
		triggerLoading: "Loading models…",
		triggerAria: "Select model, current {model}",
		triggerAriaEffort: "Select model, current {model}, reasoning effort {effort}",
		menuAria: "Model, group, and reasoning effort",
		menuModel: "Model",
		menuProvider: "Provider",
		settingsGrouping: "Group by",
		menuGroup: "Group",
		menuEffort: "Effort",
		settingsSectionLabel: "Model selector",
		menuTeam: "Enable agent teamwork",
		teamInfoLabel: "About agent teamwork",
		teamDescription: "Coordinate work and progress across agents with a shared task board for better results on complex tasks, with correspondingly higher token costs.",
		teamSaveFailed: "Could not confirm the agent teamwork setting was saved. Try again: {message}",
		teamDisableTitle: "Disable agent teamwork?",
		teamDisableDescription: "Disabling agent teamwork during a conversation stops the use of shared task tools and team coordination instructions.",
		teamDisableWarning: "Disabling it may affect cache reuse, increase subsequent token usage and costs, and affect collaboration on the current task.",
		teamDisableCancel: "Cancel",
		teamDisableConfirm: "Disable",
		teamDisableClose: "Close",
		effortDefault: "Default",
		statusLoading: "Refreshing model list…",
		catalogSlow: "Still waiting for the host model catalog.",
		groupsLoading: "Loading provider groups…",
		groupsSlow: "Provider groups have not responded yet.",
		sessionLoading: "Syncing session model…",
		sessionSlow: "Still waiting for the session model to sync.",
		searchPlaceholder: "Search models or groups…",
		searchClear: "Clear search",
		searchEmpty: "No matching models.",
		emptyModels: "No models available.",
		emptyProviders: "No groups available for this model.",
		emptyEfforts: "This model provides no reasoning effort levels.",
		retry: "Reload",
		groupFailed: "{name} failed to load: {message}",
		settingsDescription: "Configure composer takeover, model list grouping, and the reasoning effort slider.",
		settingsSliderDescription: "Configure model list grouping and the reasoning effort slider.",
		settingsTakeover: "Take over composer model selector",
		settingsTakeoverHelp: "Replace the built-in conversation input model picker with the unified model selector (off by default).",
		settingsSliderEnabled: "Enable reasoning effort slider",
		settingsSliderEnabledHelp: "Replace the effort submenu row with an inline discrete reasoning effort slider.",
		settingsSliderVariant: "Appearance",
		settingsVariantCompact: "Compact",
		settingsVariantBlock: "Block",
		settingsVariantPill: "Pill",
		settingsDragMode: "Drag feel",
		settingsDragStep: "Stepped",
		settingsDragSmooth: "Smooth",
		settingsThumbShape: "Thumb shape",
		settingsThumbCircle: "Circle",
		settingsThumbRounded: "Rounded square",
		settingsThumbSize: "Thumb size",
		settingsSizeStandard: "Standard",
		settingsSizeLarge: "Large",
		settingsTicks: "Tick labels",
		settingsTicksAuto: "Auto",
		settingsTicksAlways: "Always",
		settingsTicksEnds: "Ends only",
		settingsTicksOff: "Hidden",
		settingsEffect: "Effect",
		settingsEffectAuto: "Follow style",
		settingsEffectNone: "Off",
		settingsEffectFlow: "Flow field",
		settingsEffectDust: "Density particles",
		settingsEffectDustCompactHelp: "Compact mode uses a light sweep instead of particles.",
		settingsEffectGradient: "Gradient",
		settingsEffectGradientReverse: "Reverse gradient direction",
		settingsEffectMaxOnly: "Only at highest effort",
		settingsEffectTrail: "Particle trails",
		settingsEffectTrailLength: "Trail length",
		settingsTrailShort: "Short",
		settingsTrailMedium: "Medium",
		settingsTrailLong: "Long",
		settingsEffectSpeed: "Effect speed",
		settingsSpeedSlow: "Slow",
		settingsSpeedNormal: "Normal",
		settingsSpeedFast: "Fast",
		settingsPreview: "Live preview",
		settingsReset: "Reset defaults"
	}
};
function detectLocale(preferred = "auto") {
	if (preferred === "zh" || preferred === "en") return preferred;
	if (typeof document !== "undefined") {
		if ((document.documentElement.lang || navigator.language || "").toLowerCase().startsWith("zh")) return "zh";
	} else if (typeof navigator !== "undefined" && navigator.language.toLowerCase().startsWith("zh")) return "zh";
	return "en";
}
function translate(locale, key, params) {
	const template = LOCALE_DICTS[locale][key];
	if (!params) return template;
	return template.replace(/\{(\w+)\}/gu, (_, name) => String(params[name] ?? ""));
}
//#endregion
//#region src/client/preferences.ts
const STORAGE_KEY = "dsh-unified-model:preferences:v1";
const DEFAULT_PREFERENCES = {
	grouping: "model",
	takeoverComposer: false,
	slider: {
		...DEFAULT_SLIDER_CONFIG,
		enabled: true,
		effect: "flow"
	}
};
const listeners$1 = /* @__PURE__ */ new Set();
let cached = null;
function readStorage() {
	if (typeof window === "undefined" || typeof window.localStorage === "undefined") return DEFAULT_PREFERENCES;
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY);
		if (!raw) return DEFAULT_PREFERENCES;
		const parsed = JSON.parse(raw);
		return {
			grouping: parsed.grouping === "provider" ? "provider" : DEFAULT_PREFERENCES.grouping,
			takeoverComposer: parsed.takeoverComposer === true,
			slider: {
				...DEFAULT_PREFERENCES.slider,
				...typeof parsed.slider === "object" && parsed.slider !== null ? parsed.slider : {}
			}
		};
	} catch {
		return DEFAULT_PREFERENCES;
	}
}
/** Read the current unified-model user preferences from memory/localStorage. */
function getPreferences() {
	if (cached === null) cached = readStorage();
	return cached;
}
/** Persist and broadcast updated unified-model preferences. */
function setPreferences(next) {
	cached = next;
	if (typeof window !== "undefined" && typeof window.localStorage !== "undefined") try {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
	} catch {}
	for (const listener of listeners$1) listener();
}
/** Update unified-model preferences using an immutable updater callback. */
function updatePreferences(updater) {
	setPreferences(updater(getPreferences()));
}
/** Restore unified-model preferences back to their factory defaults. */
function resetPreferences() {
	setPreferences(DEFAULT_PREFERENCES);
}
function subscribePreferences(listener) {
	listeners$1.add(listener);
	return () => {
		listeners$1.delete(listener);
	};
}
/** React hook subscribing to unified-model preferences via `useSyncExternalStore`. */
function useUnifiedModelPreferences() {
	return useSyncExternalStore(subscribePreferences, getPreferences, () => DEFAULT_PREFERENCES);
}
//#endregion
//#region src/utils/effort-label.ts
const EFFORT_KEYS = [
	"off",
	"minimal",
	"low",
	"medium",
	"high",
	"xhigh",
	"max"
];
const ZH_LABELS = {
	off: "关闭",
	minimal: "最低",
	low: "低",
	medium: "中",
	high: "高",
	xhigh: "很高",
	max: "最高"
};
const EN_LABELS = {
	off: "Off",
	minimal: "Minimal",
	low: "Low",
	medium: "Medium",
	high: "High",
	xhigh: "XHigh",
	max: "Max"
};
const EFFORT_ALIASES = {
	none: "off",
	disabled: "off",
	close: "off",
	off: "off",
	不思考: "off",
	关闭: "off",
	最低: "minimal",
	最小: "minimal",
	极低: "minimal",
	minimum: "minimal",
	低: "low",
	较低: "low",
	中: "medium",
	中等: "medium",
	middle: "medium",
	normal: "medium",
	高: "high",
	较高: "high",
	很高: "xhigh",
	极高: "xhigh",
	最高档: "xhigh",
	xhigh: "xhigh",
	extrahigh: "xhigh",
	veryhigh: "xhigh",
	最高: "max",
	maximum: "max"
};
function canonicalEffortKey(raw) {
	if (raw === void 0) return void 0;
	const normalized = raw.trim().toLowerCase().replace(/[\s_-]+/gu, "");
	if (normalized === "") return void 0;
	if (EFFORT_KEYS.includes(normalized)) return normalized;
	return EFFORT_ALIASES[normalized];
}
/** Resolve the display label for one reasoning effort, mapping known provider levels (`off`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`) to the locale's canonical name and keeping unknown names as supplied. */
function resolveEffortLabel(effort, locale) {
	const key = canonicalEffortKey(effort.id) ?? canonicalEffortKey(effort.name);
	if (key === void 0) return effort.name.trim() === "" ? effort.id : effort.name;
	return (locale === "zh" ? ZH_LABELS : EN_LABELS)[key];
}
//#endregion
//#region src/utils/model-label.ts
function providerRowLabel(variant, displayName, variantCount) {
	if (variantCount === 1) return displayName;
	return variant.parsed.groupName || displayName;
}
const VARIANT_SEPARATOR = " @ ";
const TAG_HUES = [
	350,
	160,
	258,
	199,
	38,
	189,
	292,
	239,
	173,
	84,
	25,
	330
];
const KEYWORD_MULTIPLIER_RE = /倍率\s*(?:[:：=]\s*)?(\d+(?:\.\d+)?)\s*[x×](?![\da-z])/iu;
const BARE_MULTIPLIER_RE = /(?<![\w.-])(\d+(?:\.\d+)?)\s*[x×](?![\da-z]|\s+\d)/iu;
function tagHueFor(tag) {
	const normalized = tag.trim();
	let hash = 0;
	for (const char of normalized) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 100003;
	return TAG_HUES[hash % TAG_HUES.length];
}
function parseVariantTags(variantText) {
	const tags = [];
	let rest = variantText.trim();
	while (rest.startsWith("[")) {
		const end = rest.indexOf("]");
		if (end === -1) break;
		const text = rest.slice(1, end).trim();
		if (text === "") break;
		tags.push({
			text,
			hue: tagHueFor(text)
		});
		rest = rest.slice(end + 1).trimStart();
	}
	return {
		tags,
		groupName: rest.trim()
	};
}
function atSeparatorLabelRecognizer(name) {
	const at = name.lastIndexOf(VARIANT_SEPARATOR);
	if (at <= 0) return void 0;
	const baseName = name.slice(0, at).trim();
	const variantText = name.slice(at + 3).trim();
	if (baseName === "" || variantText === "") return void 0;
	const { tags, groupName } = parseVariantTags(variantText);
	return {
		baseName,
		variantText,
		tags,
		groupName
	};
}
const CAPTION_SEPARATOR_RE = /\s*[·•]\s*/u;
const RATIO_SEGMENT_RE = /^(?:(?:分组)?倍率\s*(?:[:：=]\s*)?)?\d+(?:\.\d+)?\s*[x×]$/iu;
const CONTEXT_SEGMENT_RE = /^(?:上下文|context)\s*(?:[:：]\s*)?\d+(?:\.\d+)?\s*k?$/iu;
function normalizeLabelText(value) {
	return value.trim().replace(/\s+/gu, " ").toLowerCase();
}
/**
* Read a provider description such as `低价 · 满血 · 国模 · 0.65x` as variant labels.
*
* Providers that fold a channel group into a model's `description` join its
* leading tags and group name with `·`; the trailing caption segment names the
* group while the leading ones are its tags. Billing multipliers and capacity
* statements are not labels, so they are dropped.
*/
function parseDescriptionCaption(description) {
	if (description === void 0) return void 0;
	const parts = description.split(CAPTION_SEPARATOR_RE).map((part) => part.trim()).filter((part) => part !== "" && !RATIO_SEGMENT_RE.test(part) && !CONTEXT_SEGMENT_RE.test(part));
	if (parts.length === 0) return void 0;
	const { tags, groupName } = parseVariantTags(parts[parts.length - 1]);
	return {
		tags: [...parts.slice(0, -1).map((text) => ({
			text,
			hue: tagHueFor(text)
		})), ...tags],
		groupName,
		text: parts.join(" · ")
	};
}
/**
* Recognize labels for providers that spell a model name as `<model> @ <provider>`
* and carry the channel group in the description instead of the name.
*
* A suffix equal to the provider's own display name names no group, so it is
* stripped; the description then supplies the tags and group label. Names and
* suffixes of any other shape are left to the ordered recognizers.
*/
function captionLabelRecognizer(name, context) {
	const providerName = context?.providerName;
	if (providerName === void 0 || providerName.trim() === "") return void 0;
	const at = name.lastIndexOf(VARIANT_SEPARATOR);
	if (at <= 0) return void 0;
	const baseName = name.slice(0, at).trim();
	const variantText = name.slice(at + 3).trim();
	if (baseName === "" || variantText === "") return void 0;
	const { tags: nameTags, groupName: nameGroup } = parseVariantTags(variantText);
	if (normalizeLabelText(nameGroup) !== normalizeLabelText(providerName)) return void 0;
	const caption = parseDescriptionCaption(context?.description);
	if (caption === void 0) return {
		baseName,
		variantText,
		tags: nameTags,
		groupName: ""
	};
	return {
		baseName,
		variantText: caption.text,
		tags: caption.tags.length > 0 ? caption.tags : nameTags,
		groupName: caption.groupName
	};
}
const DEFAULT_LABEL_RECOGNIZERS = [captionLabelRecognizer, atSeparatorLabelRecognizer];
function parseModelLabel(name, recognizers = DEFAULT_LABEL_RECOGNIZERS, context) {
	for (const recognize of recognizers) {
		const parsed = recognize(name, context);
		if (parsed !== void 0) return parsed;
	}
	return {
		baseName: name,
		tags: [],
		groupName: ""
	};
}
function buildMultiplier(rawNumber) {
	const value = Number(rawNumber);
	if (!Number.isFinite(value) || value < 0) return void 0;
	const tone = value < 1 ? "discount" : value > 1 ? "surcharge" : "neutral";
	return {
		value,
		label: `${value}x`,
		tone
	};
}
function keywordMultiplierRecognizer(text) {
	const match = KEYWORD_MULTIPLIER_RE.exec(text);
	return match?.[1] === void 0 ? void 0 : buildMultiplier(match[1]);
}
function bareMultiplierRecognizer(text) {
	const match = BARE_MULTIPLIER_RE.exec(text);
	return match?.[1] === void 0 ? void 0 : buildMultiplier(match[1]);
}
const DEFAULT_MULTIPLIER_RECOGNIZERS = [keywordMultiplierRecognizer, bareMultiplierRecognizer];
function parseMultiplierFromText(text, recognizers = DEFAULT_MULTIPLIER_RECOGNIZERS) {
	if (text === void 0 || text.trim() === "") return void 0;
	for (const recognize of recognizers) {
		const parsed = recognize(text);
		if (parsed !== void 0) return parsed;
	}
}
function parseModelMultiplier(source, recognizers = DEFAULT_MULTIPLIER_RECOGNIZERS) {
	return parseMultiplierFromText(source.description, recognizers) ?? parseMultiplierFromText(source.badgeText, recognizers);
}
function normalizeModelMergeKey(baseName) {
	return baseName.trim().replace(/\s+/gu, " ").toLowerCase();
}
function resolveBadgeText(text, isZh) {
	if (typeof text === "string") return text;
	return (isZh ? text.zh : text.en) ?? text.en ?? text.zh ?? Object.values(text)[0] ?? "";
}
function mergeCatalogModels(providers, options = {}) {
	const resolveBadge = options.resolveBadgeText ?? ((text) => resolveBadgeText(text, true));
	const labelRecognizers = options.labelRecognizers ?? DEFAULT_LABEL_RECOGNIZERS;
	const multiplierRecognizers = options.multiplierRecognizers ?? DEFAULT_MULTIPLIER_RECOGNIZERS;
	const resolveMergeKey = options.resolveMergeKey;
	const buckets = /* @__PURE__ */ new Map();
	for (const provider of providers) for (const model of provider.models) {
		const label = parseModelLabel(model.name, labelRecognizers, {
			providerName: provider.name,
			...model.description === void 0 ? {} : { description: model.description }
		});
		const billing = model.billingGroup;
		const parsed = billing === void 0 ? label : {
			baseName: label.baseName,
			variantText: billing.group,
			...parseVariantTags(billing.group)
		};
		const badgeText = model.badge === void 0 ? void 0 : resolveBadge(model.badge.text);
		const fromDescription = parseMultiplierFromText(billing === void 0 ? model.description : billing.ratio, multiplierRecognizers);
		const fromBadge = billing === void 0 && fromDescription === void 0 ? parseMultiplierFromText(badgeText, multiplierRecognizers) : void 0;
		const multiplier = fromDescription ?? fromBadge;
		const entry = {
			provider,
			model,
			parsed,
			...multiplier === void 0 ? {} : { multiplier },
			multiplierFromBadge: fromDescription === void 0 && fromBadge !== void 0
		};
		const resolvedKey = resolveMergeKey?.({
			provider,
			model,
			parsed
		})?.trim();
		const normalized = resolvedKey !== void 0 && resolvedKey !== "" ? resolvedKey : normalizeModelMergeKey(parsed.baseName);
		const key = normalized === "" ? `${provider.id}\0${model.id}` : normalized;
		let bucket = buckets.get(key);
		if (bucket === void 0) {
			bucket = {
				name: parsed.baseName,
				variants: [],
				providerBuckets: /* @__PURE__ */ new Map()
			};
			buckets.set(key, bucket);
		}
		bucket.variants.push(entry);
		let providerBucket = bucket.providerBuckets.get(provider.id);
		if (providerBucket === void 0) {
			providerBucket = {
				provider,
				variants: []
			};
			bucket.providerBuckets.set(provider.id, providerBucket);
		}
		providerBucket.variants.push(entry);
	}
	return [...buckets.entries()].map(([key, bucket]) => ({
		key,
		name: bucket.name,
		variants: bucket.variants,
		providers: [...bucket.providerBuckets.values()]
	}));
}
//#endregion
//#region src/utils/model-metadata.ts
const OTHER_MODEL_GROUP = "Others";
const FIRST_PARTY_PROVIDER_GROUPS = {
	"deepseek": "DeepSeek",
	"anthropic": "Anthropic",
	"openai": "OpenAI",
	"openai-codex": "OpenAI",
	"google": "Google",
	"zai": "Z.AI",
	"z-ai": "Z.AI",
	"zai-coding-cn": "Z.AI",
	"moonshotai": "Moonshot",
	"moonshotai-cn": "Moonshot",
	"kimi-coding": "Moonshot",
	"minimax": "MiniMax",
	"minimax-cn": "MiniMax",
	"xai": "xAI",
	"x-ai": "xAI",
	"mistral": "Mistral",
	"mistralai": "Mistral",
	"meta": "Meta",
	"meta-llama": "Meta",
	"qwen": "Qwen",
	"tencent": "Tencent",
	"bytedance": "ByteDance",
	"xiaomi": "Xiaomi",
	"ant-ling": "Ant"
};
const ID_PREFIX_GROUPS = [
	{
		pattern: /(?:^|[/.:-])deepseek/iu,
		group: "DeepSeek"
	},
	{
		pattern: /(?:^|[/.:-])(anthropic|claude)/iu,
		group: "Anthropic"
	},
	{
		pattern: /(?:^|[/.:-])(openai|gpt(?:[-._\d]|$)|o[134](?:[-._]|$)|chatgpt|codex|sora|dall-?e)/iu,
		group: "OpenAI"
	},
	{
		pattern: /(?:^|[/.:-])(google|gemini|gemma|imagen|veo)/iu,
		group: "Google"
	},
	{
		pattern: /(?:^|[/.:-])(zai|zhipu|glm(?:[-._\d]|$)|cogview|cogvideo)/iu,
		group: "Z.AI"
	},
	{
		pattern: /(?:^|[/.:-])(qwen|qwq|qvq|wan\d)/iu,
		group: "Qwen"
	},
	{
		pattern: /(?:^|[/.:-])(moonshot|kimi)/iu,
		group: "Moonshot"
	},
	{
		pattern: /(?:^|[/.:-])(minimax|abab\d)/iu,
		group: "MiniMax"
	},
	{
		pattern: /(?:^|[/.:-])(x-?ai|grok)/iu,
		group: "xAI"
	},
	{
		pattern: /(?:^|[/.:-])(mistral|codestral|pixtral|ministral|devstral|mixtral|magistral)/iu,
		group: "Mistral"
	},
	{
		pattern: /(?:^|[/.:-])(meta|llama|muse-)/iu,
		group: "Meta"
	},
	{
		pattern: /(?:^|[/.:-])(tencent|hunyuan|hy\d)/iu,
		group: "Tencent"
	},
	{
		pattern: /(?:^|[/.:-])(bytedance|doubao|seed(?:[-._\d]|$))/iu,
		group: "ByteDance"
	},
	{
		pattern: /(?:^|[/.:-])(xiaomi|mimo)/iu,
		group: "Xiaomi"
	},
	{
		pattern: /(?:^|[/.:-])(amazon\.|nova-)/iu,
		group: "Amazon"
	},
	{
		pattern: /(?:^|[/.:-])(ant-ling|ling-|bailing)/iu,
		group: "Ant"
	},
	{
		pattern: /(?:^|[/.:-])(stepfun|step-\d)/iu,
		group: "StepFun"
	},
	{
		pattern: /(?:^|[/.:-])(cohere|command-[ar])/iu,
		group: "Cohere"
	},
	{
		pattern: /(?:^|[/.:-])(flux(?:[-._\d]|$)|bfl)/iu,
		group: "Black Forest Labs"
	},
	{
		pattern: /(?:^|[/.:-])(midjourney|mj-)/iu,
		group: "Midjourney"
	},
	{
		pattern: /(?:^|[/.:-])kling/iu,
		group: "Kling"
	},
	{
		pattern: /(?:^|[/.:-])devin/iu,
		group: "Cognition"
	}
];
const MODEL_GROUP_ORDER = [
	"DeepSeek",
	"Anthropic",
	"OpenAI",
	"Google",
	"Z.AI",
	"Qwen",
	"Moonshot",
	"MiniMax",
	"xAI",
	"Mistral",
	"Meta",
	"Tencent",
	"ByteDance",
	"Xiaomi",
	"Amazon",
	"Ant",
	"StepFun",
	"Cohere",
	"Black Forest Labs",
	"Midjourney",
	"Kling",
	"Cognition"
];
function normalizeIdKey(raw) {
	return raw.trim().toLowerCase();
}
function bareIdKey(normalized) {
	const withoutTilde = normalized.startsWith("~") ? normalized.slice(1) : normalized;
	const slash = withoutTilde.lastIndexOf("/");
	const afterSlash = slash >= 0 ? withoutTilde.slice(slash + 1) : withoutTilde;
	const colon = afterSlash.indexOf(":");
	return colon >= 0 ? afterSlash.slice(0, colon) : afterSlash;
}
function compactKey(value) {
	return value.replace(/(?<=\d)[-._\s]+(?=\d)/gu, ":").replace(/[-._\s]/gu, "");
}
function cleanDisplayName(rawName) {
	let cleaned = rawName.trim();
	const colonIndex = cleaned.indexOf(": ");
	if (colonIndex >= 2 && colonIndex <= 24 && /^[\w .-]+$/iu.test(cleaned.slice(0, colonIndex))) cleaned = cleaned.slice(colonIndex + 2).trim();
	cleaned = cleaned.replace(/\s+\((?:Global|US|EU|APAC|India|Japan|TEE)\)$/iu, "").trim();
	return cleaned;
}
function inferModelGroupFromId(id) {
	const normalized = normalizeIdKey(id);
	if (normalized === "") return void 0;
	for (const rule of ID_PREFIX_GROUPS) if (rule.pattern.test(normalized)) return rule.group;
}
/** Infer a canonical model family group across candidate model IDs, preferring bare model IDs over gateway provider prefixes. */
function inferModelGroupFromIds(candidates) {
	for (const raw of candidates) {
		if (raw === void 0) continue;
		const normalized = normalizeIdKey(raw);
		if (normalized === "") continue;
		const bare = bareIdKey(normalized);
		if (bare !== "") {
			const fromBare = inferModelGroupFromId(bare);
			if (fromBare !== void 0) return fromBare;
		}
	}
	for (const raw of candidates) {
		if (raw === void 0) continue;
		const normalized = normalizeIdKey(raw);
		if (normalized === "") continue;
		const slash = normalized.indexOf("/");
		if (slash > 0) {
			const providerPrefix = normalized.slice(0, slash);
			const firstParty = FIRST_PARTY_PROVIDER_GROUPS[providerPrefix];
			if (firstParty !== void 0) return firstParty;
		} else {
			const direct = inferModelGroupFromId(normalized);
			if (direct !== void 0) return direct;
		}
	}
}
/** Build a lookup table of friendly model names and family groups from provider model lists. */
function buildModelMetadataTable(providers) {
	const table = {};
	const ordered = [...providers].sort((left, right) => {
		return (left.id.toLowerCase() in FIRST_PARTY_PROVIDER_GROUPS ? 0 : 1) - (right.id.toLowerCase() in FIRST_PARTY_PROVIDER_GROUPS ? 0 : 1);
	});
	for (const provider of ordered) {
		const providerKey = provider.id.toLowerCase();
		const firstPartyGroup = FIRST_PARTY_PROVIDER_GROUPS[providerKey];
		for (const model of provider.models) {
			const normalized = normalizeIdKey(model.id);
			if (normalized === "") continue;
			const name = cleanDisplayName(model.name ?? "");
			if (name === "") continue;
			const entry = {
				name,
				group: inferModelGroupFromId(model.id) ?? firstPartyGroup ?? "Others"
			};
			const fullKey = `${providerKey}/${normalized}`;
			if (table[fullKey] === void 0) table[fullKey] = entry;
			if (table[normalized] === void 0) table[normalized] = entry;
			const bare = bareIdKey(normalized);
			if (bare !== "" && table[bare] === void 0) table[bare] = entry;
		}
	}
	return table;
}
const compactCache = /* @__PURE__ */ new WeakMap();
function getCompactIndex(table) {
	const cached = compactCache.get(table);
	if (cached !== void 0) return cached;
	const index = /* @__PURE__ */ new Map();
	for (const [key, entry] of Object.entries(table)) {
		if (key.includes("/")) continue;
		for (const alias of [key, normalizeIdKey(entry.name)]) {
			const compacted = compactKey(alias);
			const existing = index.get(compacted);
			if (compacted === "" || existing === null) continue;
			if (existing === void 0) index.set(compacted, entry);
			else if (canonicalModelMergeKey(existing.group, existing.name) !== canonicalModelMergeKey(entry.group, entry.name)) index.set(compacted, null);
		}
	}
	compactCache.set(table, index);
	return index;
}
function stripDateSuffix(bare) {
	return bare.replace(/-(?:20\d{6}|\d{4}-\d{2}-\d{2}|latest)$/u, "");
}
/** Look up model metadata using exact, bare, compact, and undated candidate IDs. */
function lookupModelMetadata(table, candidates) {
	if (table === void 0) return void 0;
	const compact = getCompactIndex(table);
	for (const raw of candidates) {
		if (raw === void 0) continue;
		const normalized = normalizeIdKey(raw);
		if (normalized === "") continue;
		const direct = table[normalized];
		if (direct !== void 0) return direct;
		const bare = bareIdKey(normalized);
		if (bare !== "" && table[bare] !== void 0) return table[bare];
		const compacted = compact.get(compactKey(bare));
		if (compacted != null) return compacted;
		const undated = stripDateSuffix(bare);
		if (undated !== bare && undated !== "") {
			if (table[undated] !== void 0) return table[undated];
			const undatedCompact = compact.get(compactKey(undated));
			if (undatedCompact != null) return undatedCompact;
		}
	}
}
const CANONICAL_TOKEN_CASE = {
	ai: "AI",
	api: "API",
	chatgpt: "ChatGPT",
	deepseek: "DeepSeek",
	glm: "GLM",
	gpt: "GPT",
	hd: "HD",
	minimax: "MiniMax",
	o1: "o1",
	o3: "o3",
	o4: "o4",
	openai: "OpenAI",
	oss: "OSS",
	qvq: "QvQ",
	qwq: "QwQ",
	r1: "R1",
	stt: "STT",
	swe: "SWE",
	tts: "TTS",
	v1: "V1",
	v2: "V2",
	v3: "V3",
	v4: "V4",
	v5: "V5",
	vl: "VL",
	xai: "xAI"
};
function formatFallbackToken(word) {
	if (word === "") return "";
	const lower = word.toLowerCase();
	const canonical = CANONICAL_TOKEN_CASE[lower];
	if (canonical !== void 0) return canonical;
	if (word !== lower && word !== word.toUpperCase()) return word;
	return `${word.charAt(0).toUpperCase()}${word.slice(1)}`;
}
/** Convert a raw hyphenated or vendor-prefixed model ID into a readable fallback label (`grok-4-20-reasoning` -> `Grok 4 20 Reasoning`). */
function formatFallbackModelId(rawId) {
	const trimmed = rawId.trim();
	if (trimmed === "") return "";
	const withoutTilde = trimmed.startsWith("~") ? trimmed.slice(1) : trimmed;
	const slash = withoutTilde.lastIndexOf("/");
	return (slash >= 0 && slash < withoutTilde.length - 1 ? withoutTilde.slice(slash + 1) : withoutTilde).replace(/[-_]+/gu, " ").replace(/\s+/gu, " ").trim().split(" ").map(formatFallbackToken).join(" ");
}
/** Resolve display name and family group following `pi-ai > parsed name > formatted ID` fallback order, inferring known families from model IDs when `pi-ai` has no entry. */
function resolveModelDisplay({ metadata, candidateIds, parsedName, fallbackId }) {
	const inferredGroup = inferModelGroupFromIds([...candidateIds, fallbackId]);
	const hit = lookupModelMetadata(metadata, candidateIds);
	if (hit !== void 0) return {
		displayName: hit.name,
		group: hit.group && hit.group !== "Others" ? hit.group : inferredGroup ?? "Others",
		source: "pi-ai"
	};
	const trimmedParsed = parsedName?.trim() ?? "";
	if (trimmedParsed !== "") return {
		displayName: trimmedParsed,
		group: inferredGroup ?? "Others",
		source: "parsed"
	};
	return {
		displayName: formatFallbackModelId(fallbackId),
		group: inferredGroup ?? "Others",
		source: "raw"
	};
}
function normalizeModelSpelling(displayName) {
	return displayName.replace(/[-._\s]+/gu, " ").trim().toLowerCase();
}
/** Build a canonical merge key from family group and display name so aliases (`deepseek-flash`, `DeepSeek-V4.1-Flash`, `DeepSeek V4.1 Flash`) merge into one row. */
function canonicalModelMergeKey(group, displayName) {
	const normalizedName = normalizeModelSpelling(displayName);
	if (normalizedName === "") return "";
	return `${group.trim().toLowerCase()}\0${normalizedName}`;
}
/** Compare two family group names with known families first and `'Others'` always last. */
function compareModelGroups(left, right) {
	if (left === right) return 0;
	if (left === "Others") return 1;
	if (right === "Others") return -1;
	const leftRank = MODEL_GROUP_ORDER.indexOf(left);
	const rightRank = MODEL_GROUP_ORDER.indexOf(right);
	if (leftRank !== -1 && rightRank !== -1) return leftRank - rightRank;
	if (leftRank !== -1) return -1;
	if (rightRank !== -1) return 1;
	return left.localeCompare(right);
}
//#endregion
//#region src/utils/rank-by-name.ts
function boundaryBonus(name, index) {
	return index === 0 || name.charAt(index - 1) === "-" || name.charAt(index - 1) === "_" ? 8 : 0;
}
/**
* Score the strongest ordered-subsequence alignment in O(name × query).
* Boundary and adjacent matches earn weight; skipped and leading characters cost weight.
*/
function alignmentScore(name, query) {
	if (query.length > name.length) return void 0;
	const noMatch = Number.NEGATIVE_INFINITY;
	let previous = new Float64Array(name.length).fill(noMatch);
	let current = new Float64Array(name.length);
	for (let index = 0; index < name.length; index++) if (name.charAt(index) === query.charAt(0)) previous[index] = 1 + boundaryBonus(name, index) - index;
	for (let queryIndex = 1; queryIndex < query.length; queryIndex++) {
		current.fill(noMatch);
		let left = noMatch;
		let leftLeft = noMatch;
		let bestGapped = noMatch;
		for (let index = 0; index < previous.length; index++) {
			if (leftLeft !== noMatch) bestGapped = Math.max(bestGapped, leftLeft + index - 2);
			if (name.charAt(index) === query.charAt(queryIndex)) {
				const bonus = 1 + boundaryBonus(name, index);
				let score = noMatch;
				if (left !== noMatch) score = left + bonus + 4;
				if (bestGapped !== noMatch) score = Math.max(score, bestGapped + bonus + 1 - index);
				current[index] = score;
			}
			leftLeft = left;
			left = previous[index];
		}
		[previous, current] = [current, previous];
	}
	let best = noMatch;
	for (const score of previous) best = Math.max(best, score);
	return best === noMatch ? void 0 : best;
}
/**
* Rank named items by a menu query: prefix hits first, then alignment score, then source order.
* @param items - candidates in source order, scored by their strongest individual key.
* @param rawQuery - the text typed after the trigger, matched case-insensitively.
* @returns the matching items, or the input list for an empty query.
*/
function rankByName(items, rawQuery) {
	const query = rawQuery.trim().toLowerCase();
	if (query === "") return items;
	const ranked = [];
	items.forEach((item, index) => {
		let prefix = false;
		let score;
		for (const key of item.searchKeys) {
			const lower = key.toLowerCase();
			const keyScore = alignmentScore(lower, query);
			if (keyScore === void 0) continue;
			prefix ||= lower.startsWith(query);
			score = score === void 0 ? keyScore : Math.max(score, keyScore);
		}
		if (score !== void 0) ranked.push({
			item,
			index,
			prefix,
			score
		});
	});
	ranked.sort((left, right) => Number(right.prefix) - Number(left.prefix) || right.score - left.score || left.index - right.index);
	return ranked.map((match) => match.item);
}
//#endregion
//#region src/utils/selector-models.ts
function catalogBase(model, byId, metadata) {
	if (lookupModelMetadata(metadata, [model.id])) return model;
	const { groupName } = parseVariantTags(model.id);
	const untagged = byId.get(groupName);
	if (untagged && groupName !== model.id && model.billingGroup) return untagged;
	const separator = model.id.lastIndexOf("-");
	if (separator <= 0 || model.reasoning) return model;
	const parent = byId.get(model.id.slice(0, separator));
	const suffix = model.id.slice(separator + 1);
	if (parent?.reasoning?.efforts.some((effort) => effort.id === suffix)) return parent;
	return model;
}
function splitChannel(label, normalizedId, metadata) {
	const parts = label.split(/(\s+[·•]\s+)/u);
	if (parts.length === 1) return {
		name: label,
		suffix: ""
	};
	const words = parts.filter((_, index) => index % 2 === 0);
	while (words.length) {
		const candidate = words.join(" ");
		if (` ${normalizedId}`.endsWith(` ${normalizeModelSpelling(candidate)}`) || words.length > 1 && lookupModelMetadata(metadata, [candidate])) return {
			name: candidate,
			suffix: parts.slice(words.length * 2 - 1).join("")
		};
		words.pop();
	}
	return {
		name: label,
		suffix: ""
	};
}
function resolveCatalogDisplay(providerId, id, label, metadata, customLabel, sharedId = false) {
	const bare = id.slice(id.lastIndexOf("/") + 1);
	const normalizedId = normalizeModelSpelling(bare);
	const { name, suffix } = customLabel ? {
		name: label,
		suffix: ""
	} : splitChannel(label, normalizedId, metadata);
	const normalizedName = normalizeModelSpelling(name);
	const idMoreSpecific = !customLabel && normalizedName !== "" && ` ${normalizedId}`.includes(` ${normalizedName} `);
	const nameMoreSpecific = normalizedName.startsWith(`${normalizedId} `);
	const alias = !customLabel && !nameMoreSpecific && !idMoreSpecific && !` ${normalizedId}`.endsWith(` ${normalizedName}`) && (sharedId || inferModelGroupFromId(bare) !== void 0 || lookupModelMetadata(metadata, [id]) !== void 0);
	const useId = idMoreSpecific || alias;
	const resolved = resolveModelDisplay({
		metadata,
		candidateIds: nameMoreSpecific ? [name, name.replace(/\s+/gu, "-")] : [
			useId ? void 0 : name,
			id,
			`${providerId}/${id}`
		],
		fallbackId: useId ? bare : name
	});
	if (alias && label.trim() !== "") return {
		...resolved,
		providerLabel: label
	};
	const providerLabel = resolved.displayName.endsWith(suffix) ? resolved.displayName : resolved.displayName + suffix;
	return {
		...resolved,
		providerLabel
	};
}
function mergeSelectorModels(catalog, metadata, options = {}) {
	const providers = options.providerId === void 0 ? catalog : catalog.filter((provider) => provider.id === options.providerId);
	const catalogs = /* @__PURE__ */ new Map();
	const seenIds = /* @__PURE__ */ new Set();
	const sharedIds = /* @__PURE__ */ new Set();
	const snapshots = /* @__PURE__ */ new Map();
	const displays = /* @__PURE__ */ new Map();
	for (const provider of providers) {
		const byId = /* @__PURE__ */ new Map();
		catalogs.set(provider, byId);
		for (const model of provider.models) {
			if (!byId.has(model.id) && seenIds.has(model.id)) sharedIds.add(model.id);
			seenIds.add(model.id);
			byId.set(model.id, model);
			const suffix = model.billingGroup?.group.match(/\s(\d{4})$/u)?.[1];
			if (!suffix || options.labelRecognizers) continue;
			const { group, displayName } = resolveModelDisplay({
				metadata,
				candidateIds: [model.id],
				fallbackId: model.id
			});
			snapshots.set(canonicalModelMergeKey(group, `${displayName} ${suffix}`), displayName);
		}
	}
	return mergeCatalogModels(providers, {
		...options,
		resolveMergeKey: ({ provider, model, parsed }) => {
			const base = options.labelRecognizers ? model : catalogBase(model, catalogs.get(provider), metadata);
			const label = base === model ? parsed.baseName : parseModelLabel(base.name, options.labelRecognizers, {
				providerName: provider.name,
				...base.description === void 0 ? {} : { description: base.description }
			}).baseName;
			const resolved = resolveCatalogDisplay(provider.id, base.id, label, metadata, options.labelRecognizers !== void 0, sharedIds.has(base.id));
			const displayName = resolved.displayName.replace(/\s+\(latest\)$/iu, "");
			const familyName = snapshots.get(canonicalModelMergeKey(resolved.group, displayName)) ?? displayName;
			const key = canonicalModelMergeKey(resolved.group, familyName) || `${provider.id}\0${model.id}`;
			if (!displays.has(key) || resolved.source === "pi-ai") displays.set(key, {
				displayName: familyName,
				group: resolved.group
			});
			return key;
		}
	}).map((model) => {
		const display = displays.get(model.key);
		const searchKeys = /* @__PURE__ */ new Set([display.displayName, display.group]);
		for (const { parsed, model: variant, provider } of model.variants) {
			searchKeys.add(parsed.baseName);
			searchKeys.add(variant.id);
			searchKeys.add(provider.name);
			if (provider.displayName) searchKeys.add(provider.displayName);
			if (parsed.groupName) searchKeys.add(parsed.groupName);
			if (variant.billingGroup) searchKeys.add(variant.billingGroup.group);
		}
		return {
			...model,
			...display,
			searchKeys: [...searchKeys]
		};
	});
}
//#endregion
//#region src/client/components/model-menu.tsx
function LoadingNotice({ stage, locale, retry }) {
	const [slow, setSlow] = useState(false);
	useEffect(() => {
		if (slow) return;
		const timer = setTimeout(setSlow, 8e3, true);
		return () => clearTimeout(timer);
	}, [slow]);
	return /* @__PURE__ */ jsxs("div", {
		role: "status",
		className: "flex items-center justify-between gap-2 p-2 text-xs leading-[18px] text-(--dsw-alias-label-tertiary)",
		children: [/* @__PURE__ */ jsx("span", { children: translate(locale, stage === "groups" ? slow ? "groupsSlow" : "groupsLoading" : stage === "session" ? slow ? "sessionSlow" : "sessionLoading" : slow ? "catalogSlow" : "statusLoading") }), slow && stage === "groups" && retry && /* @__PURE__ */ jsx(Button, {
			variant: "outline",
			size: "sm",
			onClick: () => {
				setSlow(false);
				retry();
			},
			children: translate(locale, "retry")
		})]
	});
}
function orderModelProviders(groups) {
	return [...groups].sort((left, right) => (left.id === "deepseek-account" ? 0 : left.id === "deepseek-official" ? 1 : 2) - (right.id === "deepseek-account" ? 0 : right.id === "deepseek-official" ? 1 : 2));
}
/** Unified model-first selector with 3-level navigation, variant tags, billing multipliers, and optional reasoning slider. */
function ModelMenu({ default: useDefaultModel = false, catalog: catalogProp, value: valueProp, pending: pendingProp = null, disabled = false, loading: loadingProp = false, loadingStage = "catalog", awaitingSession = false, error: errorProp = null, onReload: onReloadProp, onChange: onChangeProp, showGroup = true, extra = [], showTeam = false, team, showLabels = false, renderTag, showRatio = true, metadata: metadataProp, reasoningSlider, labelRecognizers, multiplierRecognizers, variant = "ghost", triggerVariant = "button", locale: localeProp = "auto", className }) {
	const resolvedLocale = detectLocale(localeProp);
	const isZh = resolvedLocale === "zh";
	const t = (key, params) => translate(resolvedLocale, key, params);
	const preferences = useUnifiedModelPreferences();
	const sliderConfig = useMemo(() => resolveModelSliderConfig(useDefaultModel, reasoningSlider, preferences.slider), [
		useDefaultModel,
		reasoningSlider,
		preferences.slider
	]);
	const needsHostCatalog = catalogProp === void 0;
	const host = useHostModelState(needsHostCatalog, useDefaultModel);
	const hostMetadata = useHostModelMetadata(metadataProp === void 0);
	const metadata = metadataProp ?? hostMetadata;
	const catalog = catalogProp ?? host.catalog ?? EMPTY_CATALOG;
	const current = useDefaultModel ? valueProp !== void 0 ? valueProp : host.defaultSelection : valueProp ?? null;
	const pending = pendingProp ?? (useDefaultModel ? host.saving : null);
	const loading = loadingProp || needsHostCatalog && host.loading;
	const error = errorProp ?? (needsHostCatalog || useDefaultModel ? host.error : null);
	const onReload = onReloadProp ?? host.reload;
	const [open, setOpen] = useState(false);
	const [requestedPane, setPane] = useState("root");
	const [extraTarget, setExtraTarget] = useState(null);
	const submenu = typeof requestedPane === "object" ? requestedPane.extra : void 0;
	const removeMenu = useCallback((id) => {
		setPane((current) => {
			if (typeof current !== "object") return current;
			const index = current.extra.indexOf(id);
			if (index < 0) return current;
			return index === 0 ? "root" : { extra: current.extra.slice(0, index) };
		});
	}, []);
	const [providerOrigin, setProviderOrigin] = useState("model");
	const [providerFilter, setProviderFilter] = useState();
	const [query, setQuery] = useState("");
	const [selectedModelKey, setSelectedModelKey] = useState(null);
	const [highlightedIndex, setHighlightedIndex] = useState(null);
	const [selectionFocus, setSelectionFocus] = useState(false);
	const rootRef = useRef(null);
	const triggerRef = useRef(null);
	const searchRef = useRef(null);
	const menuRef = useRef(null);
	const modelGroupsRef = useRef(null);
	const providerGroupsRef = useRef(null);
	const itemRefs = useRef([]);
	const id = useId();
	const anchorName = `--dsh-um-${id.replaceAll(":", "")}`;
	const accountProviderName = t("providerAccount");
	const scopedProvider = open && (requestedPane === "model" || requestedPane === "provider") ? providerFilter : void 0;
	const groups = useMemo(() => orderModelProviders(catalog.groups).map((group) => ({
		...group,
		displayName: group.id === "deepseek-account" ? accountProviderName : group.name
	})), [catalog.groups, accountProviderName]);
	const mergedModels = useMemo(() => mergeSelectorModels(groups, metadata, {
		providerId: scopedProvider,
		resolveBadgeText: (text) => resolveBadgeText(text, isZh),
		...labelRecognizers === void 0 ? {} : { labelRecognizers },
		...multiplierRecognizers === void 0 ? {} : { multiplierRecognizers }
	}), [
		groups,
		isZh,
		metadata,
		labelRecognizers,
		multiplierRecognizers,
		scopedProvider
	]);
	const currentMatch = useMemo(() => {
		if (current === null) return void 0;
		for (const modelGroup of mergedModels) {
			const variant = modelGroup.variants.find((item) => item.provider.id === current.provider && item.model.id === current.model && (current.group === void 0 || item.model.billingGroup?.group === current.group));
			if (variant !== void 0) return {
				modelGroup,
				variant
			};
		}
	}, [current, mergedModels]);
	const currentModelKey = currentMatch?.modelGroup.key;
	const currentVariant = currentMatch?.variant;
	const pane = requestedPane === "initial" ? currentVariant ? "root" : "model" : requestedPane;
	const decoratedModels = useMemo(() => {
		const displayNameCounts = /* @__PURE__ */ new Map();
		for (const item of mergedModels) {
			const key = item.displayName.trim().toLowerCase();
			displayNameCounts.set(key, (displayNameCounts.get(key) ?? 0) + 1);
		}
		return mergedModels.map((modelGroup) => {
			const { displayName, group, searchKeys } = modelGroup;
			const normalizedDisplay = displayName.trim().toLowerCase();
			return {
				modelGroup,
				displayName,
				group,
				disambiguator: (displayNameCounts.get(normalizedDisplay) ?? 0) > 1 && modelGroup.name.trim().toLowerCase() !== normalizedDisplay ? modelGroup.name : void 0,
				searchKeys
			};
		});
	}, [mergedModels]);
	const showSearch = mergedModels.length > 4 || loading || query !== "";
	const filteredDecorated = useMemo(() => rankByName(decoratedModels, showSearch ? query : ""), [
		decoratedModels,
		query,
		showSearch
	]);
	const groupedModels = useMemo(() => {
		const buckets = /* @__PURE__ */ new Map();
		for (const item of filteredDecorated) {
			const bucket = buckets.get(item.group);
			if (bucket === void 0) buckets.set(item.group, [item]);
			else bucket.push(item);
		}
		return Array.from(buckets.entries()).sort(([left], [right]) => compareModelGroups(left, right)).map(([family, items]) => ({
			family,
			items
		}));
	}, [filteredDecorated]);
	const flatVisibleModels = useMemo(() => groupedModels.flatMap((section) => section.items), [groupedModels]);
	const activeModelGroup = useMemo(() => {
		const key = selectedModelKey ?? currentModelKey ?? null;
		if (key === null) return void 0;
		return mergedModels.find((group) => group.key === key);
	}, [
		mergedModels,
		selectedModelKey,
		currentModelKey
	]);
	const currentVisibleIndex = currentModelKey === void 0 ? -1 : flatVisibleModels.findIndex((item) => item.modelGroup.key === currentModelKey);
	const activeModelIndex = Math.min(highlightedIndex ?? Math.max(0, currentVisibleIndex), flatVisibleModels.length - 1);
	const reasoning = currentVariant?.model.reasoning;
	const effectiveEffort = current?.reasoningEffort ?? reasoning?.defaultEffort;
	const effortLabel = currentVariant === void 0 || reasoning === void 0 ? void 0 : effectiveEffort === void 0 ? t("effortDefault") : resolveEffortLabel(reasoning.efforts.find((level) => level.id === effectiveEffort) ?? {
		id: effectiveEffort,
		name: effectiveEffort
	}, resolvedLocale);
	const effortChoices = useMemo(() => reasoning === void 0 ? [] : [...reasoning.defaultEffort === void 0 ? [{
		key: "provider-default",
		effort: void 0,
		label: t("effortDefault")
	}] : [], ...reasoning.efforts.map((effort) => ({
		key: `effort:${effort.id}`,
		effort: effort.id,
		label: resolveEffortLabel(effort, resolvedLocale)
	}))], [reasoning, resolvedLocale]);
	const busy = pending !== null;
	const cannotSave = busy || disabled || awaitingSession;
	const paneFocus = useRef(null);
	const previousShowSearch = useRef(showSearch);
	const activeMenu = () => typeof pane === "object" ? extraTarget?.querySelector("[role=\"group\"]:not([hidden])") : menuRef.current;
	useEffect(() => {
		if (!open) return;
		const closeOutside = (event) => {
			if (rootRef.current?.contains(event.target) === true) return;
			if (menuRef.current?.contains(event.target) === true) return;
			setOpen(false);
		};
		document.addEventListener("mousedown", closeOutside);
		return () => {
			document.removeEventListener("mousedown", closeOutside);
		};
	}, [open]);
	useLayoutEffect(() => {
		if (!showSearch) {
			setQuery("");
			setHighlightedIndex(null);
		}
	}, [showSearch]);
	useEffect(() => {
		const changedSearchMode = previousShowSearch.current !== showSearch;
		previousShowSearch.current = showSearch;
		const intent = paneFocus.current ?? (changedSearchMode && pane === "model" ? { kind: "drill" } : null);
		paneFocus.current = null;
		if (!open || intent === null) return;
		if (intent.kind === "model-row") {
			const target = intent.index >= 0 ? itemRefs.current[intent.index] : void 0;
			if (target !== null && target !== void 0 && !target.disabled) {
				target.focus();
				return;
			}
			if (showSearch && !isMobileDevice()) {
				searchRef.current?.focus();
				return;
			}
			(itemRefs.current.find((item) => item !== null && !item.disabled) ?? triggerRef.current)?.focus();
			return;
		}
		if (intent.kind === "drill") {
			if (pane === "model" && showSearch && !isMobileDevice()) {
				searchRef.current?.focus();
				return;
			}
			(activeMenu()?.querySelector("[role=\"menuitemradio\"][aria-checked=\"true\"]:not([disabled]), [role=\"menuitem\"][data-current]:not([disabled])") ?? activeMenu()?.querySelector("button[role^=\"menuitem\"]:not([disabled])") ?? triggerRef.current)?.focus();
			return;
		}
		if (intent.kind === "extra") {
			const rows = activeMenu()?.querySelectorAll("button[data-extra-menu]:not([disabled])");
			(Array.from(rows ?? []).find((item) => item.dataset.extraMenu === intent.key) ?? triggerRef.current)?.focus();
			return;
		}
		(menuRef.current?.querySelector(`button[data-root-cell="${intent.target}"]:not([disabled])`) ?? itemRefs.current[0] ?? triggerRef.current)?.focus();
	}, [
		open,
		pane,
		showSearch
	]);
	useEffect(() => {
		const viewport = modelGroupsRef.current;
		if (viewport === null) return;
		return observeStickyMenuGroups(viewport);
	}, [
		open,
		pane,
		groupedModels
	]);
	useEffect(() => {
		const viewport = providerGroupsRef.current;
		if (viewport === null) return;
		return observeStickyMenuGroups(viewport);
	}, [
		open,
		pane,
		activeModelGroup
	]);
	useLayoutEffect(() => {
		if (open && pane === "model" && activeModelIndex >= 0) itemRefs.current[activeModelIndex]?.scrollIntoView({ block: "nearest" });
	}, [
		open,
		pane,
		activeModelIndex,
		flatVisibleModels
	]);
	const show = () => {
		setSelectionFocus(false);
		triggerRef.current?.focus();
		setProviderFilter(void 0);
		setQuery("");
		setSelectedModelKey(null);
		setHighlightedIndex(null);
		if (currentVariant === void 0) paneFocus.current = { kind: "drill" };
		setPane(loading && mergedModels.length === 0 ? "initial" : currentVariant === void 0 ? "model" : "root");
		setOpen(true);
	};
	const changeQuery = (next) => {
		if (requestedPane === "initial") setPane("model");
		setQuery(next);
		setHighlightedIndex(0);
	};
	const close = (restoreFocus = false) => {
		setOpen(false);
		setPane("root");
		setSelectedModelKey(null);
		if (restoreFocus) queueMicrotask(() => {
			triggerRef.current?.focus();
		});
	};
	const closeAfterSelection = () => {
		setSelectionFocus(true);
		close(true);
	};
	const drill = (next, providerId) => {
		if (typeof next === "object") triggerRef.current?.focus();
		setProviderFilter(providerId);
		setQuery("");
		setSelectedModelKey(null);
		setHighlightedIndex(null);
		paneFocus.current = { kind: "drill" };
		setPane(next);
	};
	const openProviders = (modelKey, origin) => {
		setProviderOrigin(origin);
		setSelectedModelKey(modelKey);
		paneFocus.current = { kind: "drill" };
		setPane("provider");
	};
	const backToModel = () => {
		const index = selectedModelKey === null ? -1 : flatVisibleModels.findIndex((item) => item.modelGroup.key === selectedModelKey);
		if (index >= 0) setHighlightedIndex(index);
		paneFocus.current = {
			kind: "model-row",
			index
		};
		setPane("model");
	};
	const backToRoot = (target) => {
		paneFocus.current = {
			kind: "root-cell",
			target
		};
		setPane("root");
	};
	const dispatchSelect = async (selection) => {
		if (useDefaultModel) {
			if (!await host.saveDefault(selection)) return false;
			if (onChangeProp !== void 0) return await onChangeProp(selection) !== false;
			return true;
		}
		if (onChangeProp === void 0) return true;
		return await onChangeProp(selection) !== false;
	};
	const submit = (selection, shouldClose = true) => {
		if (cannotSave) return;
		if (shouldClose) {
			setSelectionFocus(true);
			triggerRef.current?.focus();
		}
		dispatchSelect(selection).then((ok) => {
			if (ok && shouldClose && rootRef.current !== null) closeAfterSelection();
		});
	};
	const choose = (selection) => {
		if (current !== null && current.provider === selection.provider && current.model === selection.model && current.group === selection.group) {
			closeAfterSelection();
			return;
		}
		submit(selection, true);
	};
	const chooseEffort = (effort, shouldClose = true) => {
		if (current === null) return;
		if (effectiveEffort === effort) {
			if (shouldClose) closeAfterSelection();
			return;
		}
		submit({
			provider: current.provider,
			model: current.model,
			...effort === void 0 ? {} : { reasoningEffort: effort }
		}, shouldClose);
	};
	const moveFocus = (offset) => {
		const items = Array.from(activeMenu()?.querySelectorAll("button[role=\"menuitem\"]:not([disabled]), button[role=\"menuitemradio\"]:not([disabled])") ?? []);
		if (items.length === 0) return;
		const active = items.findIndex((item) => item === document.activeElement);
		items[active === -1 ? offset > 0 ? 0 : items.length - 1 : (active + offset + items.length) % items.length]?.focus();
	};
	const handleBackNavigation = () => {
		if (typeof pane === "object") {
			triggerRef.current?.focus();
			paneFocus.current = {
				kind: "extra",
				key: pane.extra.at(-1)
			};
			setPane(pane.extra.length === 1 ? "root" : { extra: pane.extra.slice(0, -1) });
			return;
		}
		if (pane === "provider") {
			if (providerOrigin === "root" && currentVariant !== void 0) {
				backToRoot("group");
				return;
			}
			backToModel();
			return;
		}
		if (pane !== "root" && currentVariant !== void 0) {
			backToRoot(scopedProvider !== void 0 ? "group" : pane);
			return;
		}
		close(true);
	};
	const onRootKeyDown = (event) => {
		if (event.nativeEvent.isComposing) return;
		if (open && (event.key === "Escape" || event.key === "ArrowLeft" && submenu)) {
			event.preventDefault();
			handleBackNavigation();
			return;
		}
		if (!open) return;
		if (pane === "model" && showSearch && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
			event.preventDefault();
			if (!busy && flatVisibleModels.length > 0) {
				const direction = event.key === "ArrowDown" ? 1 : -1;
				setHighlightedIndex((activeModelIndex + direction + flatVisibleModels.length) % flatVisibleModels.length);
				searchRef.current?.focus();
			}
			return;
		}
		if (pane === "model" && showSearch && event.target instanceof HTMLInputElement && (event.key === "Enter" || event.key === "Tab" && !event.shiftKey)) {
			if (event.key === "Tab" && flatVisibleModels.length === 0) return;
			event.preventDefault();
			const highlighted = flatVisibleModels[activeModelIndex];
			if (!busy && highlighted !== void 0) openProviders(highlighted.modelGroup.key, "model");
			return;
		}
		if (event.key === "Tab") {
			if (event.shiftKey) {
				event.preventDefault();
				handleBackNavigation();
				return;
			}
			const focused = document.activeElement;
			const rows = Array.from(activeMenu()?.querySelectorAll("button[role=\"menuitem\"]:not([disabled]), button[role=\"menuitemradio\"]:not([disabled])") ?? []);
			if (focused instanceof HTMLButtonElement && rows.includes(focused)) {
				event.preventDefault();
				focused.click();
				return;
			}
			if (focused !== triggerRef.current) return;
			event.preventDefault();
			if (pane === "model" && showSearch) {
				setHighlightedIndex(null);
				searchRef.current?.focus();
				return;
			}
			(activeMenu()?.querySelector("[role=\"menuitemradio\"][aria-checked=\"true\"]:not([disabled]), [role=\"menuitem\"][data-current]:not([disabled])") ?? rows.find((item) => !item.disabled))?.focus();
			return;
		}
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault();
			moveFocus(event.key === "ArrowDown" ? 1 : -1);
		}
	};
	const onBlur = (event) => {
		if (event.relatedTarget instanceof Node && (rootRef.current?.contains(event.relatedTarget) === true || menuRef.current?.contains(event.relatedTarget) === true)) return;
		close();
	};
	const currentDisplay = useMemo(() => {
		if (currentMatch !== void 0) return currentMatch.modelGroup;
		if (current !== null) return resolveModelDisplay({
			metadata,
			candidateIds: [current.model, `${current.provider}/${current.model}`],
			fallbackId: current.model
		});
	}, [
		currentMatch,
		current,
		metadata
	]);
	const modelLabel = current === null ? t(loading ? "triggerLoading" : "triggerUnset") : currentDisplay?.displayName ?? currentVariant?.model.name ?? current.model;
	const triggerTitle = effortLabel === void 0 ? modelLabel : `${modelLabel} · ${effortLabel}`;
	const triggerAria = current === null ? modelLabel : effortLabel === void 0 ? t("triggerAria", { model: modelLabel }) : t("triggerAriaEffort", {
		model: modelLabel,
		effort: effortLabel
	});
	const currentExtraBadge = currentVariant?.model.badge !== void 0 && !currentVariant.multiplierFromBadge ? {
		text: resolveBadgeText(currentVariant.model.badge.text, isZh),
		tone: currentVariant.model.badge.tone
	} : void 0;
	const rootModelDisplay = currentVariant === void 0 ? modelLabel : `${currentDisplay?.displayName ?? currentVariant.parsed.baseName} @ ${currentVariant.provider.displayName}`;
	const surfaceClassName = variant === "outline" ? "border border-solid border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2) text-(--dsw-alias-label-primary)" : "border-0 bg-transparent text-(--dsw-alias-label-secondary)";
	const triggerClassName = triggerVariant === "composer" ? `inline-flex h-7 max-w-[min(360px,45cqw)] min-w-0 cursor-pointer items-center gap-1 rounded-[var(--dsw-radius-sm)] pr-1.5 pl-2 text-[13px] leading-5 font-normal outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) aria-[expanded=true]:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed) data-[selection-focus]:focus-visible:ring-0 ${surfaceClassName}` : `inline-flex h-8 max-w-[400px] min-w-0 cursor-pointer items-center gap-1.5 rounded-lg pr-2 pl-2.5 text-[13px] leading-5 font-normal outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) aria-[expanded=true]:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed) data-[selection-focus]:focus-visible:ring-0 ${surfaceClassName}`;
	let itemIndex = 0;
	const itemRef = () => {
		const at = itemIndex++;
		return (node) => {
			itemRefs.current[at] = node;
		};
	};
	return /* @__PURE__ */ jsxs("div", {
		ref: rootRef,
		className: `relative min-w-0 ${className ?? ""}`,
		onKeyDown: onRootKeyDown,
		onBlur,
		onMouseDown: (event) => {
			if (event.target instanceof Element && event.target.closest("button") !== null) event.preventDefault();
		},
		children: [/* @__PURE__ */ jsxs("button", {
			ref: triggerRef,
			type: "button",
			className: triggerClassName,
			style: { anchorName },
			"aria-label": triggerAria,
			"aria-haspopup": "menu",
			"aria-expanded": open,
			"aria-controls": open ? `${id}-menu` : void 0,
			title: triggerTitle,
			"aria-busy": busy,
			"data-selection-focus": selectionFocus ? "" : void 0,
			onBlur: () => {
				setSelectionFocus(false);
			},
			disabled,
			onClick: () => {
				if (open) close(true);
				else show();
			},
			children: [
				/* @__PURE__ */ jsx("span", {
					className: "flex min-w-0 items-center overflow-hidden",
					children: currentVariant === void 0 ? /* @__PURE__ */ jsx("span", {
						className: "truncate",
						children: modelLabel
					}) : /* @__PURE__ */ jsx(TriggerModelContent, {
						renderTag: (tag) => renderTag?.(tag, currentVariant.provider.id),
						displayName: currentDisplay?.displayName ?? currentVariant.parsed.baseName,
						parsed: currentVariant.parsed,
						multiplier: currentVariant.multiplier,
						badge: currentExtraBadge,
						showLabels,
						showRatio
					})
				}),
				effortLabel !== void 0 && /* @__PURE__ */ jsx("span", {
					className: "min-w-0 shrink-[1000] truncate text-(--dsw-alias-label-tertiary)",
					children: effortLabel
				}),
				busy ? /* @__PURE__ */ jsx(StateDot, { state: "ongoing" }) : /* @__PURE__ */ jsx(IconChevronDownOutlineRegular, {
					size: 15,
					className: `flex-none translate-y-[0.5px] text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${open ? "rotate-180" : ""}`
				})
			]
		}), open && typeof document !== "undefined" && createPortal(/* @__PURE__ */ jsxs(MenuSurface, {
			ref: menuRef,
			id: `${id}-menu`,
			className: `fixed z-[1100] m-0 box-border flex h-fit max-h-[min(360px,calc(100dvh-96px))] w-max max-w-[min(420px,calc(100vw-32px))] min-w-[min(240px,calc(100vw-32px))] flex-col border-0 p-1 text-(--dsw-alias-label-primary) ${pane === "root" && extra.length > 0 ? "overflow-x-hidden overflow-y-auto [&>*]:shrink-0" : "overflow-hidden"}`,
			style: {
				"position": "fixed",
				"positionAnchor": anchorName,
				"top": "calc(anchor(bottom) + 4px)",
				"right": "anchor(right)",
				"left": "auto",
				"bottom": "auto",
				"positionTryFallbacks": "flip-block",
				"--dsw-elevation-stroke-color": "var(--dsw-alias-border-l1)",
				"boxShadow": "var(--dsw-elevation-prominent)",
				"--dsh-scrollbar-thumb": "var(--dsw-alias-scrollbar-bg-l2)",
				"--dsh-scrollbar-thumb-hover": "var(--dsw-alias-scrollbar-hover-l2)"
			},
			role: pane === "model" || pane === "provider" ? "group" : "menu",
			"aria-label": t("menuAria"),
			"aria-busy": busy,
			children: [
				(pane === "root" || submenu) && /* @__PURE__ */ jsxs("div", {
					hidden: !!submenu,
					className: submenu ? void 0 : "contents [&>*]:shrink-0",
					children: [
						/* @__PURE__ */ jsxs("button", {
							ref: itemRef(),
							type: "button",
							role: "menuitem",
							"data-root-cell": "model",
							className: "box-border flex h-[34px] w-auto min-w-full cursor-pointer items-center gap-1.5 rounded-[var(--dsw-radius-md)] border-0 bg-transparent px-2 text-left text-[13px] leading-5 text-(--dsw-alias-label-primary) outline-none hover:bg-(--dsw-alias-interactive-bg-hover) focus-visible:bg-(--dsw-alias-interactive-bg-hover)",
							onClick: () => {
								drill("model");
							},
							children: [
								/* @__PURE__ */ jsx("span", {
									className: "flex-none whitespace-nowrap",
									children: t("menuModel")
								}),
								/* @__PURE__ */ jsx("span", {
									className: "min-w-0 flex-1 truncate text-right text-(--dsw-alias-label-tertiary)",
									children: rootModelDisplay
								}),
								/* @__PURE__ */ jsx(IconChevronRightOutlineRegular, { className: "size-3 flex-none text-(--dsw-alias-menu-icon)" })
							]
						}),
						showGroup && currentVariant !== void 0 && currentModelKey !== void 0 && /* @__PURE__ */ jsxs("button", {
							ref: itemRef(),
							type: "button",
							role: "menuitem",
							"data-root-cell": "group",
							className: "box-border flex h-[34px] w-auto min-w-full cursor-pointer items-center gap-1.5 rounded-[var(--dsw-radius-md)] border-0 bg-transparent px-2 text-left text-[13px] leading-5 text-(--dsw-alias-label-primary) outline-none hover:bg-(--dsw-alias-interactive-bg-hover) focus-visible:bg-(--dsw-alias-interactive-bg-hover)",
							onClick: () => {
								if (preferences.grouping === "provider") drill("model", currentVariant.provider.id);
								else openProviders(currentModelKey, "root");
							},
							children: [
								/* @__PURE__ */ jsx("span", {
									className: "flex-none whitespace-nowrap",
									children: t("menuGroup")
								}),
								/* @__PURE__ */ jsx("span", {
									className: "min-w-0 flex-1 truncate text-right text-(--dsw-alias-label-tertiary)",
									children: preferences.grouping === "provider" ? currentVariant.provider.displayName : modelLabel
								}),
								/* @__PURE__ */ jsx(IconChevronRightOutlineRegular, { className: "size-3 flex-none text-(--dsw-alias-menu-icon)" })
							]
						}),
						/* @__PURE__ */ jsx(ExtraMenuContext.Provider, {
							value: {
								target: extraTarget,
								path: submenu ?? [],
								disabled: busy || disabled,
								open: (key) => drill({ extra: [...submenu ?? [], key] }),
								remove: removeMenu,
								close: closeAfterSelection
							},
							children: extra
						}),
						showTeam && team !== void 0 && /* @__PURE__ */ jsxs("div", {
							className: "relative box-border flex min-h-[34px] items-center justify-between gap-4 rounded-[var(--dsw-radius-md)] px-2 text-[13px] leading-5 text-(--dsw-alias-label-primary) hover:bg-(--dsw-alias-interactive-bg-hover) focus-within:bg-(--dsw-alias-interactive-bg-hover)",
							children: [/* @__PURE__ */ jsxs("span", {
								className: "inline-flex min-w-0 items-center gap-1",
								children: [/* @__PURE__ */ jsx("span", { children: t("menuTeam") }), /* @__PURE__ */ jsx(Tooltip, {
									label: t("teamDescription"),
									side: "top",
									delayMs: 300,
									maxWidth: 300,
									portal: true,
									openOnClick: true,
									children: /* @__PURE__ */ jsx(Button, {
										variant: "ghost",
										size: "sm",
										className: "relative z-[1] size-5 flex-none p-0 text-(--dsw-alias-label-caption)",
										"aria-label": t("teamInfoLabel"),
										children: /* @__PURE__ */ jsx(IconInfoOutlineRegular, {
											size: 11,
											"aria-hidden": "true"
										})
									})
								})]
							}), /* @__PURE__ */ jsx(Switch, {
								className: "static after:absolute after:inset-0 after:rounded-[var(--dsw-radius-md)] after:content-['']",
								checked: team.enabled,
								disabled: team.disabled ?? false,
								label: t("menuTeam"),
								onChange: (next) => {
									if (team.onToggle(next) === true) close(true);
								}
							})]
						}),
						showTeam && team?.error != null && /* @__PURE__ */ jsx("div", {
							className: "mb-[3px] rounded-[var(--dsw-radius-md)] bg-(--dsw-alias-interactive-bg-hover-danger) px-[7px] py-1.5 text-[11px] leading-4 text-(--dsw-alias-state-error-primary)",
							role: "alert",
							children: team.error
						}),
						error && /* @__PURE__ */ jsx("div", {
							role: "alert",
							className: "px-2 py-1 text-xs text-(--dsw-alias-state-error-primary) break-words",
							children: error
						}),
						reasoning !== void 0 && sliderConfig.enabled && effortChoices.length > 0 && /* @__PURE__ */ jsx(ReasoningSlider, {
							label: t("menuEffort"),
							options: effortChoices,
							value: pending !== null && pending.provider === current?.provider && pending.model === current.model ? pending.reasoningEffort ?? reasoning.defaultEffort : effectiveEffort,
							disabled: cannotSave,
							config: sliderConfig,
							onCommit: (effort) => {
								chooseEffort(effort, sliderConfig.closeOnCommit);
							}
						}, currentModelKey),
						reasoning !== void 0 && !sliderConfig.enabled && /* @__PURE__ */ jsxs("button", {
							ref: itemRef(),
							type: "button",
							role: "menuitem",
							"data-root-cell": "effort",
							className: "box-border flex h-[34px] w-auto min-w-full cursor-pointer items-center gap-1.5 rounded-[var(--dsw-radius-md)] border-0 bg-transparent px-2 text-left text-[13px] leading-5 text-(--dsw-alias-label-primary) outline-none hover:bg-(--dsw-alias-interactive-bg-hover) focus-visible:bg-(--dsw-alias-interactive-bg-hover)",
							onClick: () => {
								drill("effort");
							},
							children: [
								/* @__PURE__ */ jsx("span", {
									className: "flex-none whitespace-nowrap",
									children: t("menuEffort")
								}),
								/* @__PURE__ */ jsx("span", {
									className: "min-w-0 flex-1 truncate text-right text-(--dsw-alias-label-tertiary)",
									children: effortLabel
								}),
								/* @__PURE__ */ jsx(IconChevronRightOutlineRegular, { className: "size-3 flex-none text-(--dsw-alias-menu-icon)" })
							]
						})
					]
				}),
				pane === "model" && /* @__PURE__ */ jsxs(Fragment$1, { children: [
					showSearch && /* @__PURE__ */ jsxs("div", {
						className: "relative mt-0.5 mb-[3px] shrink-0",
						children: [/* @__PURE__ */ jsx(Input, {
							ref: searchRef,
							className: `flex h-auto rounded-[var(--dsw-radius-md)] !border-0 !bg-transparent px-[7px] py-[5px] !text-xs ${query !== "" ? "pr-[34px]" : ""}`,
							type: "text",
							role: "searchbox",
							"aria-label": t("searchPlaceholder"),
							"aria-controls": `${id}-models`,
							"aria-activedescendant": activeModelIndex < 0 ? void 0 : `${id}-model-${activeModelIndex}`,
							placeholder: t("searchPlaceholder"),
							value: query,
							readOnly: busy,
							onChange: (event) => {
								changeQuery(event.target.value);
							}
						}), query !== "" && /* @__PURE__ */ jsx("button", {
							type: "button",
							className: "absolute top-1/2 right-1 inline-flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-(--dsw-alias-label-secondary) outline-none hover:bg-(--dsw-alias-interactive-bg-hover) focus-visible:bg-(--dsw-alias-interactive-bg-hover)",
							"aria-label": t("searchClear"),
							disabled: busy,
							onClick: () => {
								changeQuery("");
								searchRef.current?.focus();
							},
							children: /* @__PURE__ */ jsx(IconCloseFillRegular, {})
						})]
					}),
					loading && error === null && /* @__PURE__ */ jsx(LoadingNotice, {
						stage: loadingStage,
						locale: resolvedLocale,
						retry: onReloadProp
					}, loadingStage),
					error !== null && /* @__PURE__ */ jsxs("div", {
						className: "mb-[3px] flex items-start justify-between gap-1.5 rounded-[var(--dsw-radius-md)] bg-(--dsw-alias-interactive-bg-hover-danger) px-[7px] py-1.5 text-[11px] leading-4 text-(--dsw-alias-state-error-primary)",
						children: [/* @__PURE__ */ jsx("span", { children: error }), /* @__PURE__ */ jsx("button", {
							type: "button",
							className: "flex-none cursor-pointer border-0 bg-transparent p-0 font-[inherit] font-semibold text-inherit",
							onClick: onReload,
							children: t("retry")
						})]
					}),
					catalog.failures.filter((failure) => scopedProvider === void 0 || failure.id === scopedProvider).map((failure) => /* @__PURE__ */ jsxs("div", {
						className: "mb-[3px] flex items-start justify-between gap-1.5 rounded-[var(--dsw-radius-md)] bg-(--dsw-alias-bg-module-platform) px-[7px] py-1.5 text-[11px] leading-4 text-(--dsw-alias-state-warn-label)",
						children: [/* @__PURE__ */ jsx("span", { children: t("groupFailed", {
							name: failure.id === "deepseek-account" ? accountProviderName : failure.name,
							message: failure.message
						}) }), /* @__PURE__ */ jsx("button", {
							type: "button",
							className: "flex-none cursor-pointer border-0 bg-transparent p-0 font-[inherit] font-semibold text-inherit",
							onClick: onReload,
							children: t("retry")
						})]
					}, failure.id)),
					/* @__PURE__ */ jsx("div", {
						ref: modelGroupsRef,
						id: `${id}-models`,
						className: "scrollable min-h-0 overflow-x-hidden overflow-y-auto",
						role: "menu",
						"aria-label": t("menuModel"),
						hidden: flatVisibleModels.length === 0,
						children: (() => {
							let modelRowIndex = 0;
							return groupedModels.map((section) => /* @__PURE__ */ jsx(MenuGroup, {
								label: section.family,
								children: section.items.map(({ modelGroup, displayName, disambiguator }) => {
									const index = modelRowIndex++;
									const selected = currentModelKey === modelGroup.key;
									const hasPending = pending !== null && modelGroup.variants.some((variant) => variant.provider.id === pending.provider && variant.model.id === pending.model);
									const highlighted = index === activeModelIndex;
									const rowTitle = displayName === modelGroup.name ? displayName : `${displayName} (${modelGroup.name})`;
									return /* @__PURE__ */ jsxs("button", {
										ref: itemRef(),
										type: "button",
										role: "menuitem",
										"aria-haspopup": "menu",
										id: `${id}-model-${index}`,
										tabIndex: showSearch ? -1 : 0,
										onFocus: () => {
											setHighlightedIndex(index);
										},
										"data-current": selected ? "" : void 0,
										"data-highlighted": highlighted ? "" : void 0,
										className: `box-border flex min-h-[34px] w-auto max-w-full min-w-full cursor-pointer items-center gap-1.5 rounded-[var(--dsw-radius-md)] border-0 px-[7px] py-[5px] text-left text-inherit outline-none focus-visible:bg-(--dsw-alias-interactive-bg-hover) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed) ${highlighted && !busy ? "bg-(--dsw-alias-interactive-bg-hover)" : "bg-transparent"}`,
										onMouseMove: busy || highlighted ? void 0 : () => {
											if (showSearch) setHighlightedIndex(index);
											else itemRefs.current[index]?.focus();
										},
										title: rowTitle,
										disabled: busy,
										onClick: () => {
											openProviders(modelGroup.key, "model");
										},
										children: [/* @__PURE__ */ jsxs("span", {
											className: "flex min-w-0 flex-1 flex-col",
											children: [/* @__PURE__ */ jsx("span", {
												className: "truncate text-[13px] leading-[18px] font-normal text-inherit",
												children: displayName
											}), disambiguator !== void 0 && /* @__PURE__ */ jsx("span", {
												className: "truncate text-[11px] leading-[15px] text-(--dsw-alias-label-tertiary)",
												children: disambiguator
											})]
										}), /* @__PURE__ */ jsxs("span", {
											className: "flex flex-none items-center gap-1.5",
											children: [modelGroup.variants.length > 1 && /* @__PURE__ */ jsx("span", {
												className: "rounded-full bg-(--dsw-alias-interactive-bg-hover) px-[5px] text-[10px] leading-4 text-(--dsw-alias-label-tertiary) tabular-nums",
												children: modelGroup.variants.length
											}), /* @__PURE__ */ jsx("span", {
												className: "grid w-3.5 flex-none place-items-center text-(--dsw-alias-label-primary) [&_svg]:size-3.5",
												children: hasPending ? /* @__PURE__ */ jsx(StateDot, { state: "ongoing" }) : selected ? /* @__PURE__ */ jsx(IconCheckOutlineRegular, {}) : null
											})]
										})]
									}, modelGroup.key);
								})
							}, section.family));
						})()
					}),
					!loading && error === null && flatVisibleModels.length === 0 && /* @__PURE__ */ jsx("div", {
						className: "p-2 text-xs leading-[18px] text-(--dsw-alias-label-tertiary)",
						role: "status",
						children: t(mergedModels.length === 0 ? "emptyModels" : "searchEmpty")
					})
				] }),
				pane === "provider" && /* @__PURE__ */ jsxs(Fragment$1, { children: [
					loading && error === null && /* @__PURE__ */ jsx(LoadingNotice, {
						stage: loadingStage,
						locale: resolvedLocale,
						retry: onReloadProp
					}, loadingStage),
					error !== null && /* @__PURE__ */ jsxs("div", {
						role: "alert",
						className: "flex items-center justify-between gap-1.5 p-2 text-xs text-(--dsw-alias-state-error-primary)",
						children: [/* @__PURE__ */ jsx("span", { children: error }), /* @__PURE__ */ jsx(Button, {
							variant: "outline",
							onClick: onReload,
							children: t("retry")
						})]
					}),
					/* @__PURE__ */ jsx("div", {
						ref: providerGroupsRef,
						id: `${id}-providers`,
						className: "scrollable min-h-0 overflow-x-hidden overflow-y-auto",
						role: "menu",
						"aria-label": activeModelGroup?.name ?? t("menuGroup"),
						hidden: activeModelGroup === void 0 || activeModelGroup.providers.length === 0,
						children: activeModelGroup?.providers.map(({ provider, variants }) => {
							const prepared = variants.map((variant) => {
								const extraBadge = variant.model.badge !== void 0 && !variant.multiplierFromBadge ? {
									text: resolveBadgeText(variant.model.badge.text, isZh),
									tone: variant.model.badge.tone
								} : void 0;
								const rowLabel = providerRowLabel(variant, resolveCatalogDisplay(provider.id, variant.model.id, variant.parsed.baseName, metadata, labelRecognizers !== void 0).providerLabel, variants.length);
								return {
									variant,
									extraBadge,
									rowLabel,
									signature: [
										variant.parsed.tags.map((tag) => tag.text).join(","),
										rowLabel,
										variant.multiplier?.label ?? "",
										extraBadge?.text ?? ""
									].join("\0").toLowerCase()
								};
							});
							const signatureCounts = /* @__PURE__ */ new Map();
							const signatureBaseCounts = /* @__PURE__ */ new Map();
							for (const entry of prepared) {
								signatureCounts.set(entry.signature, (signatureCounts.get(entry.signature) ?? 0) + 1);
								const baseKey = `${entry.signature}\0${entry.variant.parsed.baseName.toLowerCase()}`;
								signatureBaseCounts.set(baseKey, (signatureBaseCounts.get(baseKey) ?? 0) + 1);
							}
							return /* @__PURE__ */ jsx(MenuGroup, {
								label: provider.displayName,
								children: prepared.map(({ variant, extraBadge, rowLabel, signature }) => {
									const group = variant.model.billingGroup?.group;
									const selected = currentVariant === variant;
									const rowPending = pending?.provider === provider.id && pending.model === variant.model.id && pending.group === group;
									const duplicateRow = (signatureCounts.get(signature) ?? 0) > 1;
									const baseKey = `${signature}\0${variant.parsed.baseName.toLowerCase()}`;
									const duplicateBase = (signatureBaseCounts.get(baseKey) ?? 0) > 1;
									const rowDisambiguator = duplicateRow ? !duplicateBase && variant.parsed.baseName !== "" ? variant.parsed.baseName : variant.model.id : void 0;
									return /* @__PURE__ */ jsxs("button", {
										ref: itemRef(),
										type: "button",
										role: "menuitemradio",
										"aria-checked": selected,
										className: "box-border flex min-h-[34px] w-auto max-w-full min-w-full cursor-pointer items-center gap-1.5 rounded-[var(--dsw-radius-md)] border-0 bg-transparent px-[7px] py-[5px] text-left text-inherit outline-none hover:enabled:bg-(--dsw-alias-interactive-bg-hover) focus-visible:bg-(--dsw-alias-interactive-bg-hover) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)",
										title: variant.model.name,
										disabled: cannotSave,
										onClick: () => {
											choose({
												provider: provider.id,
												model: variant.model.id,
												...group === void 0 ? {} : { group },
												...variant.model.reasoning?.defaultEffort === void 0 ? {} : { reasoningEffort: variant.model.reasoning.defaultEffort }
											});
										},
										children: [/* @__PURE__ */ jsxs("span", {
											className: "flex min-w-0 flex-1 items-center gap-1 overflow-hidden",
											children: [/* @__PURE__ */ jsx(VariantRowContent, {
												renderTag: (tag) => renderTag?.(tag, provider.id),
												modelName: variant.model.name,
												label: rowLabel,
												parsed: variant.parsed,
												multiplier: variant.multiplier,
												badge: extraBadge,
												showLabels: true,
												showRatio
											}), rowDisambiguator !== void 0 && /* @__PURE__ */ jsx("span", {
												className: "truncate text-[11px] leading-[15px] text-(--dsw-alias-label-tertiary)",
												children: rowDisambiguator
											})]
										}), /* @__PURE__ */ jsx("span", {
											className: "grid w-3.5 flex-none place-items-center text-(--dsw-alias-label-primary) [&_svg]:size-3.5",
											children: rowPending ? /* @__PURE__ */ jsx(StateDot, { state: "ongoing" }) : selected ? /* @__PURE__ */ jsx(IconCheckOutlineRegular, {}) : null
										})]
									}, JSON.stringify([
										provider.id,
										variant.model.id,
										group
									]));
								})
							}, provider.id);
						})
					}),
					!loading && error === null && (activeModelGroup === void 0 || activeModelGroup.providers.length === 0) && /* @__PURE__ */ jsx("div", {
						className: "p-2 text-xs leading-[18px] text-(--dsw-alias-label-tertiary)",
						role: "status",
						children: t("emptyProviders")
					})
				] }),
				/* @__PURE__ */ jsx("div", {
					ref: setExtraTarget,
					hidden: !submenu,
					className: "scrollable min-h-0 overflow-x-hidden overflow-y-auto"
				}),
				pane === "effort" && /* @__PURE__ */ jsxs("div", {
					className: "scrollable min-h-0 overflow-x-hidden overflow-y-auto",
					children: [error && /* @__PURE__ */ jsx("div", {
						role: "alert",
						className: "px-2 py-1 text-xs text-(--dsw-alias-state-error-primary) break-words",
						children: error
					}), effortChoices.length === 0 ? /* @__PURE__ */ jsx("div", {
						className: "p-2 text-xs leading-[18px] text-(--dsw-alias-label-tertiary)",
						children: t("emptyEfforts")
					}) : effortChoices.map((level) => /* @__PURE__ */ jsxs("button", {
						ref: itemRef(),
						type: "button",
						role: "menuitemradio",
						"aria-checked": effectiveEffort === level.effort,
						className: "box-border flex min-h-[34px] w-auto min-w-full cursor-pointer items-center gap-1.5 rounded-[var(--dsw-radius-md)] border-0 bg-transparent px-[7px] py-[5px] text-left text-inherit outline-none hover:enabled:bg-(--dsw-alias-interactive-bg-hover) focus-visible:bg-(--dsw-alias-interactive-bg-hover) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)",
						disabled: cannotSave,
						onClick: () => {
							chooseEffort(level.effort, true);
						},
						children: [/* @__PURE__ */ jsx("span", {
							className: "flex min-w-0 flex-1 flex-col",
							children: /* @__PURE__ */ jsx("span", {
								className: "truncate text-[13px] leading-[18px] font-normal text-inherit",
								children: level.label
							})
						}), /* @__PURE__ */ jsx("span", {
							className: "grid w-3.5 flex-none place-items-center text-(--dsw-alias-label-primary) [&_svg]:size-3.5",
							children: pending !== null && pending.provider === current?.provider && pending.model === current.model && pending.reasoningEffort === level.effort ? /* @__PURE__ */ jsx(StateDot, { state: "ongoing" }) : effectiveEffort === level.effort ? /* @__PURE__ */ jsx(IconCheckOutlineRegular, {}) : null
						})]
					}, level.key))]
				})
			]
		}), document.body)]
	});
}
//#endregion
//#region node_modules/.pnpm/@deepseek-ai+dsh-brand@0.4.0-rc.1_@deepseek-ai+cordis@4.3.0/node_modules/@deepseek-ai/dsh-brand/lib/index.js
/**
* Duplicate-install-safe nominal primitive helpers.
*
* A brand makes structurally identical strings or numbers non-interchangeable
* at the type level: a `SessionId` cannot be passed where a `ToolCallId` is
* expected, and an event sequence cannot be passed as a log offset. Comparison,
* logging, and serialization retain the underlying primitive behavior.
*
* This package owns no concrete domain value and keeps no runtime identity or mutable
* state, so independently installed copies produce interchangeable values.
*
* @module @deepseek-ai/dsh-brand
*/
/**
* Apply a compile-time string brand without changing the value.
* @param value - string admitted by the domain that owns the target brand.
* @returns the same string with the requested compile-time brand.
*/
function brandString(value) {
	return value;
}
//#endregion
//#region node_modules/.pnpm/@deepseek-ai+dsh-session@0.4.0-rc.1_@deepseek-ai+cordis@4.3.0_@deepseek-ai+dsh-llm@0.4._f9cbc5412039585d73314c685fc6b76e/node_modules/@deepseek-ai/dsh-session/lib/types/types.js
/**
* Brand a string as a {@link SessionId}.
* @param id - the raw session id string.
* @returns the same string with the session-id brand.
*/
function SessionId(id) {
	return brandString(id);
}
//#endregion
//#region src/client/session-runtime.ts
function sessionPickerStatus({ phase, listed, binding, mode }) {
	if (binding === "removed" || mode !== void 0 && mode !== "continuable") return "unavailable";
	if (listed || binding === "live") return "available";
	return phase === "pending" ? "loading" : "unavailable";
}
function sessionLoadingStage(resolving, hasGroups, hasSelectionSnapshot, externalLoading) {
	if (resolving) return hasGroups && !hasSelectionSnapshot ? "session" : "catalog";
	return externalLoading ? "groups" : void 0;
}
function sessionSelection(next, current, resolving) {
	if (resolving && next && typeof next === "object" && "provider" in next && typeof next.provider === "string" && "model" in next && typeof next.model === "string") return {
		provider: next.provider,
		model: next.model,
		..."reasoningEffort" in next && typeof next.reasoningEffort === "string" ? { reasoningEffort: next.reasoningEffort } : {}
	};
	return current;
}
function bindings() {
	const active = [];
	const listeners = /* @__PURE__ */ new Set();
	const snapshot = () => active.at(-1);
	function notify() {
		for (const listener of listeners) listener();
	}
	function subscribe(listener) {
		listeners.add(listener);
		return () => {
			listeners.delete(listener);
		};
	}
	return {
		bind(value) {
			active.push(value);
			notify();
			return () => {
				const index = active.indexOf(value);
				if (index < 0) return;
				active.splice(index, 1);
				notify();
			};
		},
		useCurrent() {
			return useSyncExternalStore(subscribe, snapshot, () => void 0);
		}
	};
}
function createRegistry() {
	return {
		sessionRuntime: bindings(),
		teamAction: bindings()
	};
}
const registryKey = Symbol.for("dsh-unified-model:session-bindings:v1");
const { sessionRuntime, teamAction } = typeof window === "undefined" ? createRegistry() : window[registryKey] ??= createRegistry();
//#endregion
//#region src/client/components/session-model-select.tsx
function subscribeIdle() {
	return () => {};
}
function SessionModelSelect({ session, ...props }) {
	const runtime = sessionRuntime.useCurrent();
	const sessionId = SessionId(session);
	const sessions = runtime?.sessions;
	const refs = sessions?.retainInfo(sessionId);
	const binding = useSyncExternalStore(refs?.subscribe ?? subscribeIdle, () => sessions?.binding(sessionId));
	const removed = useSyncExternalStore((listener) => binding ? binding.session.subscribe(listener) : subscribeIdle(), () => binding?.session.getSnapshot().removed);
	const status = useSyncExternalStore(sessions?.list.subscribe ?? subscribeIdle, () => {
		if (!sessions) return "loading";
		const { byId, phase } = sessions.list.getSnapshot();
		return sessionPickerStatus({
			phase,
			listed: Object.hasOwn(byId, sessionId),
			binding: binding && (removed ? "removed" : "live"),
			mode: sessions.subagentAddress(sessionId)?.mode
		});
	});
	const [source, setSource] = useState();
	const [error, setError] = useState();
	const [attempt, setAttempt] = useState(0);
	useEffect(() => {
		if (status !== "available" || !runtime || !sessions || !refs) return;
		setError(void 0);
		const controller = new AbortController();
		const { signal } = controller;
		let reference;
		const fail = (reason) => {
			if (!signal.aborted) setError(reason instanceof Error ? reason.message : String(reason));
		};
		try {
			reference = sessions.retain(sessionId, {
				source: "dsh-unified-model",
				signal
			});
			setSource({
				runtime,
				binding: reference.binding,
				directory: runtime.models.directoryFor(sessionId),
				signal
			});
			reference.ready.catch(fail);
		} catch (reason) {
			reference?.release();
			fail(reason);
			return;
		}
		const retained = reference.binding;
		const unsubscribe = refs.subscribe(() => {
			if (sessions.binding(sessionId) !== retained) setAttempt((n) => n + 1);
		});
		return () => {
			unsubscribe();
			controller.abort();
			reference.release();
			setSource(void 0);
		};
	}, [
		runtime,
		sessions,
		sessionId,
		status,
		attempt,
		refs
	]);
	if (status === "unavailable") return null;
	if (status === "available" && error !== void 0) return /* @__PURE__ */ jsx(Button, {
		variant: "ghost",
		disabled: props.disabled,
		title: error,
		onClick: () => setAttempt((n) => n + 1),
		children: translate(detectLocale(props.locale ?? "auto"), "retry")
	});
	const active = status === "available" && source && source.runtime === runtime && source.binding === binding ? source : void 0;
	return /* @__PURE__ */ jsx(SessionModelSeat, {
		...props,
		source: active
	});
}
function SessionModelSeat({ source, ...props }) {
	const directory = source?.directory;
	const session = source?.binding.session;
	const setTeamMode = teamAction.useCurrent();
	const state = useSyncExternalStore(directory?.store.subscribe ?? subscribeIdle, () => directory?.store.getSnapshot());
	const preferences = useUnifiedModelPreferences();
	const locale = detectLocale(props.locale ?? "auto");
	const t = (key, params) => translate(locale, key, params);
	const [failure, setFailure] = useState(null);
	const [reload, setReload] = useState(0);
	useEffect(() => {
		if (!directory) return;
		const status = directory.store.getSnapshot().status;
		if (!reload && status !== "idle" && status !== "loading") return;
		let active = true;
		directory.load().catch((reason) => {
			if (active && directory.store.getSnapshot().error === null) setFailure(String(reason));
		});
		return () => {
			active = false;
		};
	}, [directory, reload]);
	const teamSource = session?.projections.faceOf("agentTeam");
	const teamMode = useSyncExternalStore(teamSource?.subscribe ?? subscribeIdle, () => teamSource?.getSnapshot());
	const [teamPending, setTeamPending] = useState(false);
	const [teamError, setTeamError] = useState(null);
	const [confirmingDisable, setConfirmingDisable] = useState(false);
	const [pending, setPending] = useState(null);
	useEffect(() => {
		if (!source) return;
		const reset = () => {
			setPending(null);
			setFailure(null);
			setTeamPending(false);
			setTeamError(null);
			setConfirmingDisable(false);
		};
		source.signal.addEventListener("abort", reset);
		return () => {
			source.signal.removeEventListener("abort", reset);
			reset();
		};
	}, [source]);
	const selectionSource = session?.projections.faceOf("modelSelection");
	const selection = useSyncExternalStore(selectionSource?.subscribe ?? subscribeIdle, () => selectionSource?.getSnapshot());
	const next = selection && typeof selection === "object" && "next" in selection ? selection.next : void 0;
	const resolving = !state || state.status === "loading" || state.status === "idle";
	const loadingStage = state ? sessionLoadingStage(resolving, state.groups.length > 0, selection !== void 0, !!props.loading) : "session";
	const rootSession = source && !source.runtime.sessions.subagentAddress(source.binding.sessionId);
	const startupDefault = useStartupDefault(!!rootSession && resolving && !state?.current && !props.value && selection != null && next == null);
	const current = sessionSelection(next, state?.current, resolving || state?.status === "selecting") ?? (resolving ? props.value ?? startupDefault : void 0);
	const value = current && props.value?.provider === current.provider && props.value.model === current.model ? {
		...current,
		group: props.value.group
	} : current;
	async function select(selection) {
		if (!directory || !source || source.signal.aborted || source.runtime.sessions.binding(source.binding.sessionId) !== source.binding) return false;
		const { group, ...target } = selection;
		setFailure(null);
		setPending(selection);
		try {
			if (!(group !== void 0 && current?.provider === target.provider && current.model === target.model) && !(await directory.select(target)).ok) return false;
			if (source.signal.aborted) return false;
			return await props.onChange?.(selection) !== false && !source.signal.aborted;
		} catch (error) {
			if (!source.signal.aborted) setFailure(error instanceof Error ? error.message : String(error));
			return false;
		} finally {
			if (!source.signal.aborted) setPending(null);
		}
	}
	const submitTeamMode = (enabled, closeConfirmation = false) => {
		if (!setTeamMode || !source || source.signal.aborted) return;
		setTeamError(null);
		setTeamPending(true);
		setTeamMode(source.binding.sessionId, enabled).then((result) => {
			if (source.signal.aborted) return;
			if (result.ok) {
				if (closeConfirmation) setConfirmingDisable(false);
				return;
			}
			setTeamError(result.error.message);
		}, (error) => {
			if (!source.signal.aborted) setTeamError(error instanceof Error ? error.message : String(error));
		}).finally(() => {
			if (!source.signal.aborted) setTeamPending(false);
		});
	};
	const team = teamMode && typeof teamMode === "object" && "enabled" in teamMode && typeof teamMode.enabled === "boolean" && rootSession ? {
		enabled: teamMode.enabled,
		disabled: !setTeamMode || props.disabled || teamPending,
		error: teamError,
		onToggle: (enabled) => {
			setTeamError(null);
			if (!enabled && selection && typeof selection === "object" && "lastUsed" in selection && selection.lastUsed != null) {
				setConfirmingDisable(true);
				return true;
			}
			submitTeamMode(enabled);
		}
	} : void 0;
	return /* @__PURE__ */ jsxs(Fragment$1, { children: [/* @__PURE__ */ jsx(ModelMenu, {
		...props,
		default: false,
		catalog: props.catalog ?? state ?? EMPTY_CATALOG,
		awaitingSession: !source,
		value,
		pending: pending ?? state?.pending ?? props.pending,
		loading: loadingStage !== void 0,
		loadingStage: loadingStage ?? "catalog",
		error: failure ?? state?.error ?? props.error,
		onReload: () => {
			setFailure(null);
			if (loadingStage !== "groups" || state?.status === "error") setReload((n) => n + 1);
			props.onReload?.();
		},
		triggerVariant: props.triggerVariant ?? "composer",
		showTeam: props.showTeam ?? true,
		team,
		reasoningSlider: props.reasoningSlider ?? preferences.slider,
		onChange: select
	}), /* @__PURE__ */ jsxs(Modal, {
		open: confirmingDisable,
		title: t("teamDisableTitle"),
		closeLabel: t("teamDisableClose"),
		onClose: () => {
			setConfirmingDisable(false);
		},
		className: "w-[min(440px,100%)] max-h-full",
		contentClassName: "min-h-0 overflow-y-auto overscroll-contain",
		footer: /* @__PURE__ */ jsxs(Fragment$1, { children: [/* @__PURE__ */ jsx(Button, {
			variant: "outline",
			disabled: teamPending,
			"data-modal-autofocus": true,
			onClick: () => {
				setConfirmingDisable(false);
			},
			children: t("teamDisableCancel")
		}), /* @__PURE__ */ jsx(Button, {
			variant: "primary",
			disabled: !setTeamMode || teamPending,
			onClick: () => {
				submitTeamMode(false, true);
			},
			children: t("teamDisableConfirm")
		})] }),
		children: [/* @__PURE__ */ jsxs("div", {
			className: "min-w-0 [overflow-wrap:anywhere] text-[14px] leading-[22px] text-(--dsw-alias-label-secondary)",
			children: [/* @__PURE__ */ jsx("p", {
				className: "m-0",
				children: t("teamDisableDescription")
			}), /* @__PURE__ */ jsx("p", {
				className: "mt-3 mb-0",
				children: t("teamDisableWarning")
			})]
		}), teamError !== null && /* @__PURE__ */ jsx("p", {
			role: "alert",
			className: "[overflow-wrap:anywhere] text-(--dsw-alias-state-error-primary)",
			children: t("teamSaveFailed", { message: teamError })
		})]
	})] });
}
//#endregion
//#region src/client/components/model-select.tsx
function ModelSelect({ session, ...props }) {
	if (session === void 0) return /* @__PURE__ */ jsx(ModelMenu, { ...props });
	return /* @__PURE__ */ jsx(SessionModelSelect, {
		session,
		...props
	}, session);
}
//#endregion
//#region src/client/config.ts
let composerEnabled = true;
const listeners = /* @__PURE__ */ new Set();
const config = { composer({ enable }) {
	if (composerEnabled === enable) return;
	composerEnabled = enable;
	for (const listener of listeners) listener();
} };
//#endregion
export { DEFAULT_GRADIENT_COLORS, DEFAULT_LABEL_RECOGNIZERS, DEFAULT_MULTIPLIER_RECOGNIZERS, DEFAULT_SLIDER_CONFIG, EMPTY_CATALOG, ExtraMenu, MODEL_GROUP_ORDER, ModelSelect, MultiplierChip, OTHER_MODEL_GROUP, ReasoningSlider, TriggerModelContent, VariantRowContent, VariantTagChip, atSeparatorLabelRecognizer, bareMultiplierRecognizer, buildModelMetadataTable, canonicalModelMergeKey, captionLabelRecognizer, compareModelGroups, config, formatFallbackModelId, getPreferences, indexForRatio, inferModelGroupFromId, keywordMultiplierRecognizer, lookupModelMetadata, mergeCatalogModels, normalizeModelMergeKey, parseDescriptionCaption, parseModelLabel, parseModelMultiplier, parseMultiplierFromText, parseVariantTags, ratioForIndex, refreshHostModelData, refreshHostModelMetadata, resetPreferences, resolveBadgeText, resolveEffortLabel, resolveModelDisplay, resolveSliderConfig, saveHostDefaultModel, setPreferences, shouldShowTickLabel, subscribePreferences, tagHueFor, updatePreferences, useHostModelMetadata, useHostModelState, useUnifiedModelPreferences };
