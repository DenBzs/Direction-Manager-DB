import { extension_settings, getContext } from "../../../extensions.js";
import { saveSettingsDebounced, eventSource, event_types, characters, this_chid } from "../../../../script.js";
import { Popup } from "../../../popup.js";

const extensionName = "Direction-Manager-DB";
const LOG_PREFIX = "[🪄전개지시M]";

// 입력줄 버튼 아이콘 (설정에서 고름). Phosphor 아이콘은 MIT License — https://phosphoricons.com
const PH_MAGIC_WAND_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M48,64a8,8,0,0,1,8-8H72V40a8,8,0,0,1,16,0V56h16a8,8,0,0,1,0,16H88V88a8,8,0,0,1-16,0V72H56A8,8,0,0,1,48,64ZM184,192h-8v-8a8,8,0,0,0-16,0v8h-8a8,8,0,0,0,0,16h8v8a8,8,0,0,0,16,0v-8h8a8,8,0,0,0,0-16Zm56-48H224V128a8,8,0,0,0-16,0v16H192a8,8,0,0,0,0,16h16v16a8,8,0,0,0,16,0V160h16a8,8,0,0,0,0-16ZM219.31,80,80,219.31a16,16,0,0,1-22.62,0L36.68,198.63a16,16,0,0,1,0-22.63L176,36.69a16,16,0,0,1,22.63,0l20.68,20.68A16,16,0,0,1,219.31,80Zm-54.63,32L144,91.31l-96,96L68.68,208ZM208,68.69,187.31,48l-32,32L176,100.69Z"/></svg>';
const PH_FEATHER_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M221.28,34.75a64,64,0,0,0-90.49,0L60.69,104A15.9,15.9,0,0,0,56,115.31v73.38L26.34,218.34a8,8,0,0,0,11.32,11.32L67.32,200H140.7A15.92,15.92,0,0,0,152,195.32l0,0,69.23-70A64,64,0,0,0,221.28,34.75ZM142.07,46.06A48,48,0,0,1,211.79,112H155.33l34.35-34.34a8,8,0,0,0-11.32-11.32L120,124.69V67.87ZM72,115.35l32-31.67v57l-32,32ZM140.7,184H83.32l56-56h56.74Z"/></svg>';
const BUTTON_ICONS = [
    { id: "wand-sparkles", label: "마법봉", html: '<i class="fa-solid fa-wand-sparkles"></i>' },
    { id: "wand-magic-sparkles", label: "반짝이는 마법봉", html: '<i class="fa-solid fa-wand-magic-sparkles"></i>' },
    { id: "ph-magic-wand", label: "얇은 마법봉", html: `<i class="dm-icon-svg">${PH_MAGIC_WAND_SVG}</i>` },
    { id: "feather", label: "깃털", html: '<i class="fa-solid fa-feather"></i>' },
    { id: "feather-pointed", label: "뾰족 깃털", html: '<i class="fa-solid fa-feather-pointed"></i>' },
    { id: "ph-feather", label: "얇은 깃털", html: `<i class="dm-icon-svg">${PH_FEATHER_SVG}</i>` },
];
const DEFAULT_BUTTON_ICON = "wand-sparkles";

function getButtonIcon(id) {
    return BUTTON_ICONS.find((icon) => icon.id === id) || BUTTON_ICONS.find((icon) => icon.id === DEFAULT_BUTTON_ICON);
}
const extensionFolderUrl = new URL(".", import.meta.url).pathname;

const DEFAULT_DIRECTION_PROMPT_CHAT = `<direction>
- This is the director's instruction for the next reply. Follow it with the highest priority.
- Accept any form of instruction—whether it is continuing the story, answering questions, handling OOC requests, applying specific conditions, or setting tone and style. Do exactly as requested without forcing unnecessary story narration.
- Story drafts: keep dialogue's intent, tone, and key wording, using it as is if it already reads well. Rewrite non-dialogue draft text into natural prose and fill in missing causality.

[Direction(If blank, develop the story as you see fit): {{direction}}]
</direction>`;

const DEFAULT_DIRECTION_PROMPT_GLOBAL = `<format_rules>
- These are standing rules for every reply in this roleplay. Follow them exactly, without exception.

{{direction}}
</format_rules>`;

const DEFAULT_DIRECTION_PROMPT_CHAR = `<character_notes>
- Background knowledge only. Keep in mind while writing.
- Never state, quote, or explain these notes directly. Let them surface indirectly through tone, behavior, and small details only when relevant.

{{direction}}
</character_notes>`;

const DEFAULT_DIRECTION_PROMPT_PLOT_MAIN = `<story_direction>
- The following is the long-term outline of where this story is heading. None of it has happened yet.
- Treat it as background knowledge only. Do not rush toward it, and do not write its ending until the story has genuinely built up to it or the user explicitly directs it.
- Neither rush nor stall: every reply should move the story forward at least a little, without repeating the same situation.
- Never quote or announce this outline.

{{direction}}
</story_direction>`;

const DEFAULT_DIRECTION_PROMPT_PLOT_NEXT = `<next_beats>
- The following are the upcoming events planned for the next few replies, in order. None of them has happened yet.
- Skip any beat already covered in the chat history and continue from the first beat that has not been written yet.
- In a single reply, write only one scene (or part of one) from that first unwritten beat. Never cover several beats in one reply, and never write, hint at, or resolve the beats that come after it.
- End the reply at a natural pause that leaves room for the next beat to follow.
- When every beat has been written, keep moving slowly toward the long-term outline (if one is given), one scene at a time, without jumping ahead.

{{direction}}
</next_beats>`;

const DEFAULT_DIRECTION_PROMPT_AU = `<world_setting>
- The following are established facts and rules of this world. Apply them consistently to how characters think, behave, and interact.
- Show these rules naturally through narration, behavior, and environment rather than lecturing or explaining them directly.
- If a rule conflicts with a character's core personality, keep the character true to themselves while expressing the rule in a subtle, adapted way.

{{direction}}
</world_setting>`;

const LEGACY_CHAR_PROMPT_V5 = `<character_notes>
- The following are ongoing notes about the current situation, emotions, personality, or world details that apply to this conversation for the next several turns.
- Treat them as established fact and weave them naturally into the story; do not quote them directly or announce that you received notes.

{{direction}}
</character_notes>`;

const LEGACY_PROMPTS_V9 = {
    global: `<format_rules>
- These are standing formatting/style rules for every reply in this roleplay. Follow them exactly, without exception, for as long as they are enabled below.
- Do not quote or restate these rules in your reply; just apply them silently.

{{direction}}
</format_rules>`,
    au: `<world_setting>
- The following describes the alternate-universe (AU) rules and worldbuilding of this roleplay (special dynamics, hierarchies, biology, social structure, and so on). Treat them as established facts of this world for as long as they are enabled.
- Several AU settings may be given at once. Treat them as one combined world and keep them consistent with each other.
- Apply them consistently to how characters think, behave, and relate to one another, and to how the world responds to them.
- Never quote, list, or explain these rules in your reply. Let them show only through natural narration, behavior, and small details, as if the world has always worked this way.
- If a rule seems to conflict with a character's established personality, keep the character true to themselves and adapt how the rule is expressed.

{{direction}}
</world_setting>`,
    char: `<character_notes>
- The following are background notes about the characters' current state and the world (situation, emotions, personality, setting).
- Keep them in mind as quiet background knowledge while writing. They do not need to show up in every reply.
- Never state, quote, or explain these notes directly. Let them surface only indirectly, through tone, behavior, and small details, and only when it fits the scene.

{{direction}}
</character_notes>`,
    chat: `<direction>
- Resume the story based on the director's instructions below.
- The director only provides drafts; refine them into natural prose instead of directly quoting the sentences.
- Creatively construct and fill in any parts lacking persuasive causality so that the narrative suggested by the director unfolds smoothly.

[Direction(If blank, develop the story as you see fit): {{direction}}]
</direction>`,
};

const DEFAULT_DIRECTION_PROMPT = DEFAULT_DIRECTION_PROMPT_CHAT;

const DEFAULT_DIRECTION_PROMPTS = {
    global: DEFAULT_DIRECTION_PROMPT_GLOBAL,
    au: DEFAULT_DIRECTION_PROMPT_AU,
    char: DEFAULT_DIRECTION_PROMPT_CHAR,
    plotMain: DEFAULT_DIRECTION_PROMPT_PLOT_MAIN,
    plotNext: DEFAULT_DIRECTION_PROMPT_PLOT_NEXT,
    chat: DEFAULT_DIRECTION_PROMPT_CHAT,
};

function defaultPlaceholderState() {
    return {
        enabled: false,
        entries: [""],
        activeIndex: 0,
        content: "",
    };
}

const SCOPE_LABELS = {
    global: "[Format Rules]",
    au: "[World Setting]",
    char: "[Character Notes]",
    plotMain: "[Story Direction]",
    plotNext: "[Next Beats]",
    chat: "[Director's Note]",
};

const SCOPE_ORDER = ["global", "au", "char", "plotMain", "plotNext", "chat"];

const TAB_ORDER = ["global", "au", "char", "plot", "chat"];
const TAB_SCOPES = {
    global: ["global"],
    au: ["au"],
    char: ["char"],
    plot: ["plotMain", "plotNext"],
    chat: ["chat"],
};

// 숫자가 작을수록 최신 메시지에 가깝다 (0 = 맨 끝)
const DEFAULT_PROMPT_DEPTHS = { global: 0, au: 2, char: 2, plotMain: 4, plotNext: 3, chat: 1 };
const LEGACY_PROMPT_DEPTHS_V7 = { global: 2, char: 5, plotMain: 3, plotNext: 1, chat: 0 };

const SHARED_SCOPES = {
    global: { shared: "global", store: "globals" },
    au: { shared: "au", store: "aus" },
};

function isPresetScope(scope) {
    return Boolean(SHARED_SCOPES[scope]);
}

const PLOT_STORE = { plotMain: "plotMains", plotNext: "plotNexts" };

let lastPlotScope = "plotNext";

function scopeToTab(scope) {
    return TAB_ORDER.find((tab) => TAB_SCOPES[tab].includes(scope)) || "chat";
}

// 설정에서 숨긴 탭은 팝업에 안 보이고 프롬프트에도 들어가지 않는다. 내용은 그대로 남는다.
// 팝업 입력칸 글씨 크기(%)·줄 간격
const POPUP_FONT_SCALE_RANGE = [70, 160];
const POPUP_LINE_HEIGHT_RANGE = [1, 2.4];

function clampNumber(value, [min, max], fallback) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(Math.max(number, min), max) : fallback;
}

function applyPopupTypography() {
    if (!compactUIPopup) return;

    const settings = getSettings();
    compactUIPopup[0].style.setProperty("--dm-font-scale", String((settings.popupFontScale || 100) / 100));
    compactUIPopup[0].style.setProperty("--dm-line-height", String(settings.popupLineHeight || 1.25));
}

function isTabVisible(tab) {
    return getSettings().visibleTabs?.[tab] !== false;
}

function isScopeVisible(scope) {
    return isTabVisible(scopeToTab(scope));
}

function firstVisibleScope() {
    const tab = TAB_ORDER.find((item) => isTabVisible(item)) || "chat";
    return tab === "plot" ? lastPlotScope : TAB_SCOPES[tab][0];
}

function getTabScopes(scope) {
    return TAB_SCOPES[scopeToTab(scope)];
}

function scopeHidesPresets(scope) {
    return !isPresetScope(scope);
}

function usesFreeSize(scope) {
    return scope === "chat" || scope === "char";
}

const HISTORY_TOTAL_MAX = 5;
const HISTORY_MIN_CHARS = 1;
const HISTORY_MAX = HISTORY_TOTAL_MAX - 1;

function defaultScopeState() {
    return {
        direction: defaultPlaceholderState(),
    };
}

const defaultSettings = {
    global: defaultScopeState(),
    au: defaultScopeState(),
    aus: {},
    chars: {},
    chats: {},
    plotMains: {},
    plotNexts: {},
    globals: {},
    presetPins: { global: [], au: [] },
    presets: {
        direction: { global: [], au: [], char: [], plotMain: [], plotNext: [], chat: [] },
    },
    extensionEnabled: true,
    directionPrompt: { ...DEFAULT_DIRECTION_PROMPTS },
    promptDepth: { ...DEFAULT_PROMPT_DEPTHS },
    lastScope: "chat",
    userSendMode: false,
    chatOneShot: false,
    hideSendInput: false,
    visibleTabs: { global: true, au: true, char: true, plot: true, chat: true },
    buttonIcon: DEFAULT_BUTTON_ICON,
    activeIconColor: "",
    wiScanTabs: { global: false, au: false, char: true, plot: true, chat: true },
    backgroundTabs: { global: false, au: false, char: false, plot: false, chat: false },
    popupFontScale: 100,
    popupLineHeight: 1.25,
    dataEpoch: 0,
    _migratedV2: false,
    _migratedV3: false,
    _migratedV4: false,
    _migratedV5: false,
    _migratedV6: false,
    _migratedV7: false,
    _migratedV8: false,
    _migratedV9: false,
    _migratedV10: false,
    _migratedV11: false,
};

let currentScope = "chat";
let cachedPresetRowHeight = 0;
// 입력칸 최대 높이 (화면 크기 기준). 크기 조절 때 모든 탭이 같은 크기로 들어가게 이 안에서만 키운다
let textareaHeightCapPx = 0;

function getScopeTextarea(scope) {
    if (!compactUIPopup) return $();
    return compactUIPopup.find(scope === "plotNext" ? ".dm-compact--textarea-next" : ".dm-compact--textarea-main");
}

function measurePresetRowHeight() {
    if (!compactUIPopup) return 0;

    const presetRow = compactUIPopup.find(".dm-compact--preset-row");

    if (!presetRow.length) return 0;

    const wasHidden = compactUIPopup.hasClass("dm-compact--hide-preset");

    if (wasHidden) {
        compactUIPopup.removeClass("dm-compact--hide-preset");
    }

    const height = presetRow.outerHeight(true) || 0;

    if (wasHidden) {
        compactUIPopup.addClass("dm-compact--hide-preset");
    }

    return height;
}

function defaultTextareaHeightPx() {
    return window.innerWidth <= 480 ? "130px" : "160px";
}

const PLOT_CHROME_PX = 45;
const PLOT_MAIN_HEIGHT_RATIO = 0.4;

function restoreTextareaHeightForCurrentScope() {
    if (!compactUIPopup) return;

    const isPlot = scopeToTab(currentScope) === "plot";
    const textarea = getScopeTextarea(isPlot ? "plotMain" : currentScope);

    if (!textarea.length) return;

    const sharedPx = getPopupTextareaPx();

    if (isPlot) {
        const total = Math.max(PLOT_TEXTAREA_MIN_PX * 2, Math.round(sharedPx + cachedPresetRowHeight - PLOT_CHROME_PX));
        const mainPx = Math.max(PLOT_TEXTAREA_MIN_PX, Math.round(total * PLOT_MAIN_HEIGHT_RATIO));
        textarea[0].style.height = `${mainPx}px`;
        getScopeTextarea("plotNext")[0].style.height = `${total - mainPx}px`;
        return;
    }

    // 프리셋 줄이 없는 탭은 그만큼 입력칸을 키워서, 어느 탭이든 팝업 크기가 같다
    const presetRowPx = isUserView() || usesFreeSize(currentScope) ? cachedPresetRowHeight : 0;
    textarea[0].style.height = `${Math.round(sharedPx + presetRowPx)}px`;
}

function applyTextareaHeightCap() {
    if (!compactUIPopup) return;

    const textarea = compactUIPopup.find(".dm-compact--textarea");

    if (!textarea.length) return;

    const header = compactUIPopup.find(".dm-compact--header");
    const scopeRow = compactUIPopup.find(".dm-compact--scope-row");

    const chromeHeight =
        (header.outerHeight(true) || 0) +
        (scopeRow.outerHeight(true) || 0) +
        cachedPresetRowHeight +
        16;

    const viewportBasis = (window.screen && window.screen.availHeight) || window.innerHeight;
    const viewportBudget = viewportBasis * (window.innerWidth <= 480 ? 0.55 : 0.6);
    const maxTextareaHeight = Math.max(110, Math.round(viewportBudget - chromeHeight));

    textarea.css("max-height", `${maxTextareaHeight}px`);
    textareaHeightCapPx = maxTextareaHeight;
}

// ── 팝업 크기·위치 (모서리 손잡이로 크기, PC에서는 헤더 빈칸을 끌어 위치) ──
// 폰과 PC는 따로 기억한다 (같은 실리태번을 둘 다에서 쓰면 설정 파일이 하나라서)
// 크기는 팝업 너비 + 입력칸 기본 높이 하나로만 저장해서 모든 탭이 같은 크기가 된다
const POPUP_MIN_WIDTH_PX = 260;
// style.css의 입력칸 최소 높이 (기본 90px, 줄거리 두 칸은 각 44px)
const TEXTAREA_MIN_PX = 90;
const PLOT_TEXTAREA_MIN_PX = 44;

// 이보다 작게 줄이면 탭마다 최소 높이에 걸리는 곳이 달라져 크기가 어긋난다
function minPopupTextareaPx() {
    return Math.max(TEXTAREA_MIN_PX, PLOT_TEXTAREA_MIN_PX * 2 + PLOT_CHROME_PX - cachedPresetRowHeight);
}

function isPointerDevice() {
    return window.matchMedia?.("(hover: hover) and (pointer: fine)").matches === true;
}

function getPopupLayout() {
    const all = getSettings().popupLayout;
    const layout = all && typeof all === "object" ? all[isPointerDevice() ? "pc" : "mobile"] : null;
    return layout && typeof layout === "object" ? layout : {};
}

function updatePopupLayout(patch) {
    const settings = getSettings();
    if (!settings.popupLayout || typeof settings.popupLayout !== "object") settings.popupLayout = {};
    settings.popupLayout[isPointerDevice() ? "pc" : "mobile"] = { ...getPopupLayout(), ...patch };
}

function savePopupLayout(patch) {
    updatePopupLayout(patch);
    saveAll();
}

function getPopupTextareaPx() {
    const saved = Number(getPopupLayout().textareaPx);
    return Number.isFinite(saved) && saved > 0
        ? Math.max(minPopupTextareaPx(), saved)
        : parseFloat(defaultTextareaHeightPx());
}

// 지금 크기에서 팝업이 화면 밖으로 나가지 않는 이동 거리 (팝업 기본 자리 = 입력줄 위 오른쪽 기준)
function clampPopupOffset(dx, dy) {
    const el = compactUIPopup[0];
    const anchor = el.parentElement.getBoundingClientRect();
    const left = anchor.right - el.offsetWidth;
    const top = anchor.top - el.offsetHeight;

    return {
        dx: Math.round(Math.min(Math.max(dx, -left), window.innerWidth - anchor.right)),
        dy: Math.round(Math.min(Math.max(dy, -top), window.innerHeight - anchor.top)),
    };
}

function setPopupOffset(dx, dy) {
    const el = compactUIPopup[0];

    if (!dx && !dy) {
        el.style.removeProperty("--dm-dx");
        el.style.removeProperty("--dm-dy");
        return;
    }

    el.style.setProperty("--dm-dx", `${dx}px`);
    el.style.setProperty("--dm-dy", `${dy}px`);
}

// 저장된 너비·위치를 팝업에 적용한다 (입력칸 높이는 restoreTextareaHeightForCurrentScope가 맡는다)
function applyPopupLayout() {
    if (!compactUIPopup) return;

    const layout = getPopupLayout();
    const width = Number(layout.width);
    const el = compactUIPopup[0];

    if (Number.isFinite(width) && width > 0) el.style.width = `${Math.max(POPUP_MIN_WIDTH_PX, width)}px`;
    else el.style.removeProperty("width");

    // 위치 이동은 PC에서만. 폰은 늘 입력줄 바로 위 (키보드 처리와 겹치지 않게)
    const offset = isPointerDevice()
        ? clampPopupOffset(Number(layout.dx) || 0, Number(layout.dy) || 0)
        : { dx: 0, dy: 0 };
    setPopupOffset(offset.dx, offset.dy);
}

// 팝업을 끌어서 옮긴다 (PC만, 헤더의 빈 곳)
function startPopupMove(e) {
    const layout = getPopupLayout();
    const startX = e.clientX;
    const startY = e.clientY;
    const startDx = Number(layout.dx) || 0;
    const startDy = Number(layout.dy) || 0;
    let offset = { dx: startDx, dy: startDy };

    trackPointerDrag(e, (ev) => {
        offset = clampPopupOffset(startDx + ev.clientX - startX, startDy + ev.clientY - startY);
        setPopupOffset(offset.dx, offset.dy);
    }, () => savePopupLayout(offset));
}

// 왼쪽 위 모서리 손잡이로 크기를 바꾼다. 팝업은 오른쪽 아래가 고정이라 위·왼쪽으로 끌면 커진다
function startPopupResize(e) {
    const el = compactUIPopup[0];
    const rect = el.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const startWidth = parseFloat(getComputedStyle(el).width) || el.offsetWidth; // 테두리 뺀 너비 (style.width와 같은 기준)
    const startPx = getPopupTextareaPx();
    const maxWidth = Math.min(startWidth + rect.left, window.innerWidth * 0.9);
    const minPx = minPopupTextareaPx();
    const maxPx = Math.max(minPx, Math.min(startPx + rect.top - 8, textareaHeightCapPx - cachedPresetRowHeight));
    let size = { width: startWidth, textareaPx: startPx };

    trackPointerDrag(e, (ev) => {
        size = {
            width: Math.round(Math.min(Math.max(startWidth + startX - ev.clientX, POPUP_MIN_WIDTH_PX), maxWidth)),
            textareaPx: Math.round(Math.min(Math.max(startPx + startY - ev.clientY, minPx), maxPx)),
        };
        el.style.width = `${size.width}px`;
        updatePopupLayout(size);
        restoreTextareaHeightForCurrentScope();
    }, () => savePopupLayout(size));
}

function trackPointerDrag(e, onMove, onEnd) {
    e.preventDefault();
    const el = compactUIPopup[0];
    const target = e.currentTarget;
    el.classList.add("dm-compact--dragging");
    target.setPointerCapture?.(e.pointerId);

    const move = (ev) => {
        if (ev.pointerId === e.pointerId) onMove(ev);
    };
    const end = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        target.removeEventListener("pointermove", move);
        target.removeEventListener("pointerup", end);
        target.removeEventListener("pointercancel", end);
        el.classList.remove("dm-compact--dragging");
        onEnd();
    };

    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", end);
    target.addEventListener("pointercancel", end);
}

function resetPopupLayout() {
    delete getSettings().popupLayout;
    saveAll();

    if (!compactUIPopup) return;

    applyPopupLayout();
    restoreTextareaHeightForCurrentScope();
}
let sessionSnapshot = null;

function isMeaningfulHistoryText(text) {
    return typeof text === "string" && text.replace(/\s/g, "").length >= HISTORY_MIN_CHARS;
}

function capEntries(entries) {
    if (entries.length > HISTORY_TOTAL_MAX) {
        entries.splice(0, entries.length - HISTORY_TOTAL_MAX);
    }
    return entries;
}

function beginHistorySession(scopedValue) {
    const lastIndex = scopedValue.entries.length - 1;
    sessionSnapshot = scopedValue.activeIndex === lastIndex ? scopedValue.entries[lastIndex] : null;
}

function flushHistorySession() {
    if (sessionSnapshot === null) return;

    if (!compactUIPopup) {
        sessionSnapshot = null;
        return;
    }

    const placeholder = getPopupCurrentPlaceholder();
    const scopedValue = getCurrentScopeState(placeholder.key);
    const lastIndex = scopedValue.entries.length - 1;

    if (scopedValue.activeIndex === lastIndex) {
        const currentText = scopedValue.entries[lastIndex];

        if (currentText !== sessionSnapshot && isMeaningfulHistoryText(sessionSnapshot)) {
            scopedValue.entries.splice(lastIndex, 0, sessionSnapshot);
            capEntries(scopedValue.entries);
            scopedValue.activeIndex = scopedValue.entries.length - 1;
            scopedValue.content = scopedValue.entries[scopedValue.activeIndex];

            if (setCurrentScopeState(placeholder.key, scopedValue)) {
                saveAll();
            }
        }
    }

    sessionSnapshot = null;
}

function navigateHistory(direction) {
    if (!compactUIPopup) return;

    const placeholder = getPopupCurrentPlaceholder();
    const scopedValue = getCurrentScopeState(placeholder.key);
    const target = scopedValue.activeIndex + direction;

    if (target < 0 || target >= scopedValue.entries.length) return;

    scopedValue.activeIndex = target;
    scopedValue.content = scopedValue.entries[target];

    if (!setCurrentScopeState(placeholder.key, scopedValue)) {
        console.warn(`${LOG_PREFIX} 현재 범위에 값을 저장하지 못했습니다.`);
        return;
    }

    getScopeTextarea(currentScope).val(scopedValue.content);
    beginHistorySession(scopedValue);
    applyPlaceholderToSystem(placeholder);
    saveAll();
    updateAppliedIndicator();
    refreshPresetControls();
}
// ── 채팅탭 길게 누르기: user 전송 모드 ──
// 채팅탭을 꾹 누르면 팝업 입력칸이 "user로 보낼 메시지" 입력칸으로 바뀐다.
// 입력한 내용은 확장 안에 따로 들고 있다가, 원래 있던 보내기 버튼을 누르는 순간 채팅 입력칸(#send_textarea)에 옮겨 보낸다.
const USER_SEND_LONG_PRESS_MS = 500;
const CHAT_TAB_HTML = '<span class="dm-compact--scope-emoji">🗨️</span>채팅';
const USER_TAB_HTML = '<span class="dm-compact--scope-emoji">✨</span>user';
const USER_SEND_TITLE = "✨user로 전송";
// 채팅탭 자리를 user 전송 탭으로 바꿔 둔 상태인지. 꾹 눌러서 바꾸고, 다시 꾹 누를 때까지 유지된다(설정에 저장).
let userSendMode = false;

let isNativePopupOpen = false;
let compactUIApplyDebounceTimer = null;
let promptEditorScope = "global";
let promptDrafts = {};

const placeholders = [
    { key: "direction", name: "🪄전개지시M", isCustom: true },
];

let compactUIButton = null;
let compactUIPopup = null;

function cloneSettings(obj) {
    return JSON.parse(JSON.stringify(obj));
}

function getSettings() {
    extension_settings[extensionName] = extension_settings[extensionName] || {};
    return extension_settings[extensionName];
}

// ── 채팅방별 데이터 저장소: 채팅 파일의 chat_metadata ──
// 채팅 파일에 같이 저장되므로 이름을 바꾸거나, 분기하거나, 내보내도 따라가고, 새로 만든 채팅에는 아무것도 없다.
const META_KEY = extensionName;
const CHAT_STORES = ["globals", "aus", "chars", "chats", "plotMains", "plotNexts"];
const SCOPE_STORE = { global: "globals", au: "aus", char: "chars", plotMain: "plotMains", plotNext: "plotNexts", chat: "chats" };
const META_SAVE_DELAY_MS = 1000;
// 팝업에 글을 쓰는 중에는 저장(채팅 파일 전체 전송)을 더 모아서 한다. 팝업을 닫을 때·화면을 벗어날 때는 바로 저장한다.
const META_SAVE_TYPING_DELAY_MS = 3000;

let metaDirty = false;
let metaSaveTimer = null;
let metaSaveKey = null;

function getChatMetadataObject() {
    const md = getContext()?.chatMetadata;
    return md && typeof md === "object" ? md : null;
}

// create=true면 없을 때 만든다. "모든 채팅방 데이터 삭제" 이전에 저장된 데이터(epoch가 낮음)는 없는 것으로 친다.
function getChatMeta(create = false) {
    if (!getCurrentChatKey()) return null;

    const md = getChatMetadataObject();
    if (!md) return null;

    const epoch = getSettings().dataEpoch || 0;
    let meta = md[META_KEY];

    if (meta && (typeof meta !== "object" || (Number(meta.epoch) || 0) < epoch)) {
        if (!create) return null;
        meta = null;
    }

    if (!meta) {
        if (!create) return null;
        meta = { epoch };
        md[META_KEY] = meta;
    }

    if (create) metaDirty = true;
    return meta;
}

function getChatEntry(storeKey) {
    const entry = getChatMeta(false)?.[storeKey];
    return entry && typeof entry === "object" ? entry : null;
}

function ensureChatEntry(storeKey, init) {
    const meta = getChatMeta(true);
    if (!meta) return null;

    if (!meta[storeKey] || typeof meta[storeKey] !== "object") {
        meta[storeKey] = init ? init() : {};
    }

    meta[storeKey] = sanitizeScopeState(meta[storeKey]);
    return meta[storeKey];
}

function deleteChatEntry(storeKey) {
    const meta = getChatMeta(false);

    if (meta && meta[storeKey]) {
        delete meta[storeKey];
        metaDirty = true;
    }

    // 예전 버전이 extension_settings에 남긴 데이터도 같이 지운다
    const key = getCurrentChatKey();
    const legacy = getSettings()[storeKey];
    if (key && legacy && legacy[key]) delete legacy[key];
}

// ── 저장 사본 (이 기기의 localStorage) ──
// 채팅 파일 저장은 취소되거나(저장 직전에 채팅방이 바뀜) 실패하거나 앱이 꺼져서 못 끝날 수 있는데, 확장은 결과를 알 수 없다.
// 그래서 고칠 때마다 사본을 바로 남기고, 그 채팅방을 다시 열었을 때 파일에 들어간 것을 확인한 뒤에만 지운다.
// 글자를 칠 때마다 쓰므로 채팅방마다 키를 나눠 지금 채팅방 것만 쓴다
const META_BACKUP_PREFIX = `${extensionName}-meta-backup:`;
const USER_DRAFT_KEY = `${extensionName}-user-draft`;
const META_BACKUP_MAX = 30;

function readStored(key) {
    try {
        return JSON.parse(localStorage.getItem(key));
    } catch {
        return null;
    }
}

function writeStored(key, value) {
    try {
        if (value) localStorage.setItem(key, JSON.stringify(value));
        else localStorage.removeItem(key);
    } catch (error) {
        console.warn(`${LOG_PREFIX} 이 기기에 사본을 남기지 못했습니다:`, error);
    }
}

function metaBackupKeys() {
    return Object.keys(localStorage).filter((key) => key.startsWith(META_BACKUP_PREFIX));
}

// 오래된 사본 정리. 채팅방을 열 때만 한다
function pruneMetaBackups() {
    const keys = metaBackupKeys();
    if (keys.length <= META_BACKUP_MAX) return;

    keys.map((key) => ({ key, rev: Number(readStored(key)?.rev) || 0 }))
        .sort((x, y) => y.rev - x.rev)
        .slice(META_BACKUP_MAX)
        .forEach(({ key }) => writeStored(key, null));
}

// 사본이 채팅 파일보다 새것이면 되살리고, 아니면(파일에 잘 저장됨) 버린다
function restoreMetaBackup() {
    const key = getCurrentChatKey();
    const md = getChatMetadataObject();
    const backupKey = META_BACKUP_PREFIX + key;
    const backup = key && md ? readStored(backupKey) : null;
    if (!backup) return false;

    const isStale = (Number(backup.epoch) || 0) < (getSettings().dataEpoch || 0)
        || (Number(backup.rev) || 0) <= (Number(md[META_KEY]?.rev) || 0);

    if (isStale) {
        // 지금 막 고친 내용을 저장하는 중이면 아직 파일에 들어간 것이 아니다
        if (!metaSaveTimer) writeStored(backupKey, null);
        return false;
    }

    md[META_KEY] = backup;
    metaDirty = true;
    console.log(`${LOG_PREFIX} 저장되지 못했던 이 채팅방의 내용을 되살렸습니다.`);
    return true;
}

function flushMetaSave() {
    if (!metaSaveTimer) return;

    clearTimeout(metaSaveTimer);
    metaSaveTimer = null;

    // 그사이 채팅방이 바뀌었으면 엉뚱한 채팅에 저장하지 않는다. 내용은 사본에 있어서 그 채팅방을 다시 열 때 되살아난다
    if (getCurrentChatKey() !== metaSaveKey) return;

    const context = getContext();

    try {
        const result = typeof context.saveMetadata === "function"
            ? context.saveMetadata()
            : context.saveMetadataDebounced?.();
        result?.catch?.((error) => console.warn(`${LOG_PREFIX} 채팅 메타데이터 저장 실패:`, error));
    } catch (error) {
        console.warn(`${LOG_PREFIX} 채팅 메타데이터 저장 실패:`, error);
    }
}

function scheduleMetaSave(delay = META_SAVE_DELAY_MS) {
    const meta = getChatMetadataObject()?.[META_KEY];
    const key = getCurrentChatKey();
    if (!key) return;

    if (meta) {
        meta.rev = Date.now();
        writeStored(META_BACKUP_PREFIX + key, meta);
    }

    clearTimeout(metaSaveTimer);
    metaSaveKey = key;
    metaSaveTimer = setTimeout(flushMetaSave, delay);
}

// settings: 실리태번 설정 파일도 저장할지, metaDelay: 채팅 파일 저장을 얼마나 모아서 할지
function saveAll({ settings = true, metaDelay } = {}) {
    if (settings) saveSettingsDebounced();

    if (metaDirty) {
        metaDirty = false;
        scheduleMetaSave(metaDelay);
    }
}

// 다른 앱으로 넘어가거나 탭을 닫을 때, 모아 두던 채팅 파일 저장을 바로 한다
document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushMetaSave();
});

// 예전 버전(extension_settings에 채팅 키로 저장)의 데이터를 지금 채팅 파일로 옮긴다. 채팅방을 열 때마다 한 번씩.
function migrateLegacyChatData() {
    const key = getCurrentChatKey();
    if (!key || !getChatMetadataObject()) return false;

    const settings = getSettings();
    let moved = false;

    CHAT_STORES.forEach((store) => {
        const legacy = settings[store]?.[key];
        if (!legacy) return;

        const meta = getChatMeta(true);
        if (!meta) return;

        if (!meta[store]) meta[store] = sanitizeScopeState(legacy);
        delete settings[store][key];
        moved = true;
    });

    if (moved) console.log(`${LOG_PREFIX} 이 채팅방의 데이터를 채팅 파일로 옮겼습니다.`);
    return moved;
}

// 프리셋을 열 때 보여 줄 내용: 저장하지 않고 다른 프리셋으로 넘어갔던 글이 있으면 그것, 없으면 저장된 내용.
// 열린 프리셋의 글은 입력칸(direction)이 들고 있으므로 보관함에서는 뺀다.
function takePresetText(scoped, preset) {
    if (!preset) return "";

    const { [preset.id]: draft, ...rest } = scoped.drafts || {};
    if (draft === undefined) return preset.content;

    scoped.drafts = rest;
    return draft;
}

// 다른 채팅방에서 프리셋을 저장/삭제한 결과를 지금 채팅방에 반영한다.
// presetBase = 이 채팅방이 마지막으로 본 프리셋 내용. 지금 내용이 그대로면(고치는 중이 아니면) 새 내용으로 바꾼다.
function syncPresetEntries() {
    const meta = getChatMeta(false);
    if (!meta) return false;

    let changed = false;

    Object.keys(SHARED_SCOPES).forEach((scope) => {
        const entry = meta[SHARED_SCOPES[scope].store];
        if (!entry || typeof entry !== "object") return;

        const list = getPresetList("direction", scope);

        if (entry.presetId) {
            const direction = sanitizePlaceholderValue(entry.direction);
            const preset = list.find((item) => item.id === entry.presetId);

            if (!preset) {
                const fallback = getFirstPinnedPreset(scope);
                entry.presetId = fallback ? fallback.id : "";
                entry.direction = sanitizePlaceholderValue({ entries: [takePresetText(entry, fallback)], activeIndex: 0 });
                if (fallback) entry.presetBase = fallback.content;
                else delete entry.presetBase;
                changed = true;
            } else if (direction.content === preset.content) {
                if (entry.presetBase !== preset.content) {
                    entry.presetBase = preset.content;
                    changed = true;
                }
            } else if (typeof entry.presetBase === "string" && direction.content === entry.presetBase) {
                const entries = direction.entries.slice();
                entries[direction.activeIndex] = preset.content;
                entry.direction = sanitizePlaceholderValue({ ...direction, entries });
                entry.presetBase = preset.content;
                changed = true;
            }
        }

        Object.entries(entry.drafts || {}).forEach(([id, text]) => {
            const preset = list.find((item) => item.id === id);

            if (!preset || preset.content === text) {
                delete entry.drafts[id];
                changed = true;
            }
        });

        if (Array.isArray(entry.onIds)) {
            const ids = new Set(list.map((item) => item.id));
            const kept = entry.onIds.filter((id) => ids.has(id));

            if (kept.length !== entry.onIds.length) {
                entry.onIds = kept;
                changed = true;
            }
        }
    });

    if (changed) metaDirty = true;
    return changed;
}

function sanitizePlaceholderValue(value) {
    let entries;

    if (Array.isArray(value?.entries) && value.entries.length) {
        entries = value.entries.filter((item) => typeof item === "string");
    } else {
        let oldHistory = [];

        if (Array.isArray(value?.history)) {
            oldHistory = value.history.filter((item) => typeof item === "string" && item).slice(-HISTORY_MAX);
        } else if (typeof value?.previousContent === "string" && value.previousContent) {
            oldHistory = [value.previousContent];
        }

        entries = [...oldHistory, typeof value?.content === "string" ? value.content : ""];
    }

    if (!entries.length) entries = [""];
    capEntries(entries);

    let activeIndex = Number.isInteger(value?.activeIndex) ? value.activeIndex : entries.length - 1;
    activeIndex = Math.min(Math.max(activeIndex, 0), entries.length - 1);

    return {
        enabled: Boolean(value?.enabled),
        entries,
        activeIndex,
        content: entries[activeIndex],
    };
}

function sanitizeScopeState(scopeState) {
    const source = scopeState || {};
    const state = {
        direction: sanitizePlaceholderValue(source.direction),
        presetId: typeof source.presetId === "string" ? source.presetId : "",
    };

    if (Array.isArray(source.onIds)) {
        state.onIds = source.onIds.filter((id) => typeof id === "string");
    }

    if (typeof source.presetBase === "string") {
        state.presetBase = source.presetBase;
    }

    if (source.drafts && typeof source.drafts === "object") {
        const drafts = Object.entries(source.drafts).filter(([, text]) => typeof text === "string");
        if (drafts.length) state.drafts = Object.fromEntries(drafts);
    }

    return state;
}

function toIdArray(value) {
    if (Array.isArray(value)) return value.filter((id) => typeof id === "string" && id);
    return typeof value === "string" && value ? [value] : [];
}

function sanitizePresetList(arr) {
    return Array.isArray(arr)
        ? arr
            .filter(item => item && typeof item.content === "string")
            .map(item => ({
                id: typeof item.id === "string" && item.id ? item.id : `${Date.now()}-${Math.random()}`,
                name: typeof item.name === "string" && item.name.trim() ? item.name.trim() : "이름 없는 프리셋",
                content: item.content,
            }))
        : [];
}

function sanitizeScopePresets(scopePresets) {
    const src = scopePresets || {};

    return {
        global: sanitizePresetList(src.global),
        au: sanitizePresetList(src.au),
        char: sanitizePresetList(src.char),
        plotMain: sanitizePresetList(src.plotMain),
        plotNext: sanitizePresetList(src.plotNext),
        chat: sanitizePresetList(src.chat),
    };
}

function sanitizePresets(presets) {
    const src = presets || {};

    return {
        direction: sanitizeScopePresets(src.direction),
    };
}

function pruneRemovedPlaceholders() {
    const settings = getSettings();
    let changed = false;

    const dropLegacyKeys = (obj) => {
        if (!obj || typeof obj !== "object") return;

        ["char", "user"].forEach((key) => {
            if (key in obj) {
                delete obj[key];
                changed = true;
            }
        });
    };

    dropLegacyKeys(settings.global);
    Object.values(settings.chars || {}).forEach(dropLegacyKeys);
    Object.values(settings.chats || {}).forEach(dropLegacyKeys);
    dropLegacyKeys(settings.presets);
    dropLegacyKeys(settings);

    return changed;
}

function normalizePromptDepth(raw) {
    if (Number.isInteger(raw)) {
        return {
            ...DEFAULT_PROMPT_DEPTHS,
            global: raw,
            char: raw,
            chat: raw,
        };
    }

    const src = raw && typeof raw === "object" ? raw : {};
    const result = {};

    SCOPE_ORDER.forEach((scope) => {
        result[scope] = Number.isInteger(src[scope]) ? src[scope] : DEFAULT_PROMPT_DEPTHS[scope];
    });

    return result;
}

function getScopeDepth(scope) {
    const depth = getSettings().promptDepth;
    return Number.isInteger(depth?.[scope]) ? depth[scope] : DEFAULT_PROMPT_DEPTHS[scope];
}

function normalizeDirectionPromptObject(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const result = {};

    SCOPE_ORDER.forEach((scope) => {
        result[scope] = typeof src[scope] === "string" ? src[scope] : DEFAULT_DIRECTION_PROMPTS[scope];
    });

    return result;
}

function isGroupContext(context) {
    return Boolean(context?.groupId ?? context?.selected_group ?? context?.group?.id ?? context?.is_group);
}

function getCharAvatarKey() {
    const context = getContext();

    if (isGroupContext(context)) {
        return null;
    }

    if (this_chid != null && Array.isArray(characters) && characters[this_chid]) {
        return characters[this_chid].avatar || null;
    }

    return null;
}

function getCurrentCharKey() {
    return getCurrentChatKey();
}

function getCurrentChatName(context) {
    if (!context) return null;

    const candidates = [
        context.chatId,
        context.chatFileName,
        context.chatName,
        context.chat_id,
        context.chat_file,
        context.chat_file_name,
        context.chatMetadata?.file_name,
        context.metadata?.chat_file,
    ];

    for (const candidate of candidates) {
        if (candidate !== undefined && candidate !== null && String(candidate).trim() !== "") {
            return String(candidate);
        }
    }

    return null;
}

function getCurrentChatKey() {
    const context = getContext();
    const chatName = getCurrentChatName(context);

    if (!chatName) {
        return null;
    }

    const groupId = context?.groupId ?? context?.selected_group ?? context?.group?.id;

    if (groupId != null) {
        return `group::${groupId}::${chatName}`;
    }

    const charKey = getCharAvatarKey();

    if (!charKey) {
        return null;
    }

    return `${charKey}::${chatName}`;
}

function getScopeAvailability(scope) {
    if (isPresetScope(scope)) {
        return { available: true, reason: "" };
    }

    if (!getCurrentChatKey()) {
        return { available: false, reason: "현재 채팅을 찾을 수 없습니다" };
    }

    return { available: true, reason: "" };
}

function normalizeSettings() {
    const settings = getSettings();

    settings.global = sanitizeScopeState(settings.global);
    settings.au = sanitizeScopeState(settings.au);
    settings.aus = settings.aus && typeof settings.aus === "object" ? settings.aus : {};
    settings.chars = settings.chars && typeof settings.chars === "object" ? settings.chars : {};
    settings.chats = settings.chats && typeof settings.chats === "object" ? settings.chats : {};
    Object.values(PLOT_STORE).forEach((storeKey) => {
        settings[storeKey] = settings[storeKey] && typeof settings[storeKey] === "object" ? settings[storeKey] : {};
    });
    settings.presets = sanitizePresets(settings.presets);
    settings.globals = settings.globals && typeof settings.globals === "object" ? settings.globals : {};
    const pins = settings.presetPins && typeof settings.presetPins === "object" ? settings.presetPins : {};
    settings.presetPins = {
        global: toIdArray(pins.global),
        au: toIdArray(pins.au),
    };
    settings.extensionEnabled = typeof settings.extensionEnabled === "boolean" ? settings.extensionEnabled : defaultSettings.extensionEnabled;
    settings.directionPrompt = normalizeDirectionPromptObject(settings.directionPrompt);
    settings.promptDepth = normalizePromptDepth(settings.promptDepth);
    settings.lastScope = SCOPE_ORDER.includes(settings.lastScope) ? settings.lastScope : "chat";
    settings.userSendMode = Boolean(settings.userSendMode);
    settings.chatOneShot = Boolean(settings.chatOneShot);
    settings.hideSendInput = Boolean(settings.hideSendInput);
    const visible = settings.visibleTabs && typeof settings.visibleTabs === "object" ? settings.visibleTabs : {};
    settings.visibleTabs = {};
    TAB_ORDER.forEach((tab) => {
        settings.visibleTabs[tab] = visible[tab] !== false;
    });
    const wiScan = settings.wiScanTabs && typeof settings.wiScanTabs === "object" ? settings.wiScanTabs : {};
    settings.wiScanTabs = {};
    TAB_ORDER.forEach((tab) => {
        settings.wiScanTabs[tab] = typeof wiScan[tab] === "boolean" ? wiScan[tab] : defaultSettings.wiScanTabs[tab];
    });
    const background = settings.backgroundTabs && typeof settings.backgroundTabs === "object" ? settings.backgroundTabs : {};
    settings.backgroundTabs = {};
    TAB_ORDER.forEach((tab) => {
        settings.backgroundTabs[tab] = background[tab] === true;
    });
    settings.buttonIcon = BUTTON_ICONS.some((icon) => icon.id === settings.buttonIcon) ? settings.buttonIcon : DEFAULT_BUTTON_ICON;
    settings.popupFontScale = clampNumber(settings.popupFontScale, POPUP_FONT_SCALE_RANGE, defaultSettings.popupFontScale);
    settings.popupLineHeight = clampNumber(settings.popupLineHeight, POPUP_LINE_HEIGHT_RANGE, defaultSettings.popupLineHeight);
    if (!TAB_ORDER.some((tab) => settings.visibleTabs[tab])) {
        settings.visibleTabs.chat = true;
    }
    settings.dataEpoch = Number.isInteger(settings.dataEpoch) && settings.dataEpoch > 0 ? settings.dataEpoch : 0;
    settings._migratedV2 = Boolean(settings._migratedV2);
    settings._migratedV3 = Boolean(settings._migratedV3);
    settings._migratedV4 = Boolean(settings._migratedV4);
    settings._migratedV5 = Boolean(settings._migratedV5);
    settings._migratedV6 = Boolean(settings._migratedV6);
    settings._migratedV7 = Boolean(settings._migratedV7);
    settings._migratedV8 = Boolean(settings._migratedV8);
    settings._migratedV9 = Boolean(settings._migratedV9);
    settings._migratedV10 = Boolean(settings._migratedV10);
    settings._migratedV11 = Boolean(settings._migratedV11);

    Object.keys(settings.aus).forEach((key) => {
        settings.aus[key] = sanitizeScopeState(settings.aus[key]);
    });

    Object.keys(settings.globals).forEach((key) => {
        settings.globals[key] = sanitizeScopeState(settings.globals[key]);
    });

    Object.keys(settings.chars).forEach((key) => {
        settings.chars[key] = sanitizeScopeState(settings.chars[key]);
    });

    Object.keys(settings.chats).forEach((key) => {
        settings.chats[key] = sanitizeScopeState(settings.chats[key]);
    });

    Object.values(PLOT_STORE).forEach((storeKey) => {
        Object.keys(settings[storeKey]).forEach((key) => {
            settings[storeKey][key] = sanitizeScopeState(settings[storeKey][key]);
        });
    });
}

function migrateV1SettingsIfNeeded() {
    const settings = getSettings();

    if (settings._migratedV2) {
        return false;
    }

    const hasLegacy = ["direction", "char", "user"].some((key) => settings[key] !== undefined);

    if (!hasLegacy) {
        settings._migratedV2 = true;
        return true;
    }

    settings.global = sanitizeScopeState(settings.global);

    if (settings.direction !== undefined) {
        settings.global.direction = sanitizePlaceholderValue(settings.direction);
        delete settings.direction;
    }

    delete settings.char;
    delete settings.user;

    settings._migratedV2 = true;
    console.log(`${LOG_PREFIX} v1 설정을 v2 global 스코프로 마이그레이션했습니다. {{char}}/{{user}} 값은 제거했습니다.`);
    return true;
}

function migrateV3PresetsIfNeeded() {
    const settings = getSettings();

    if (settings._migratedV3) {
        return false;
    }

    const legacyList = Array.isArray(settings.presets?.direction) ? settings.presets.direction : null;

    if (legacyList && legacyList.length > 0) {
        const cloneWithNewIds = () => legacyList.map((item) => ({
            id: `${Date.now()}-${Math.random()}`,
            name: typeof item?.name === "string" && item.name.trim() ? item.name.trim() : "이름 없는 프리셋",
            content: typeof item?.content === "string" ? item.content : "",
        }));

        settings.presets = {
            direction: {
                global: cloneWithNewIds(),
                char: cloneWithNewIds(),
                chat: cloneWithNewIds(),
            },
        };

        console.log(`${LOG_PREFIX} 기존 프리셋 ${legacyList.length}개를 전역/캐릭터/채팅 범위 각각에 복사했습니다.`);
    }

    settings._migratedV3 = true;
    return true;
}

function migrateV4LegacyCharScopeIfNeeded() {
    const settings = getSettings();

    if (settings._migratedV4) {
        return false;
    }

    let removed = 0;

    Object.keys(settings.chars || {}).forEach((key) => {
        if (!key.includes("::")) {
            delete settings.chars[key];
            removed += 1;
        }
    });

    settings._migratedV4 = true;

    if (removed > 0) {
        console.log(`${LOG_PREFIX} 캐릭터 범위가 채팅 단위로 바뀌면서, 캐릭터 전체 공용으로 저장돼 있던 예전 데이터 ${removed}개를 정리했습니다.`);
    }

    return true;
}

function migrateV5DirectionPromptIfNeeded() {
    const settings = getSettings();

    if (settings._migratedV5) {
        return false;
    }

    if (typeof settings.directionPrompt === "string") {
        const legacy = settings.directionPrompt;
        settings.directionPrompt = { ...DEFAULT_DIRECTION_PROMPTS };

        if (legacy && legacy.trim() !== "" && legacy !== DEFAULT_DIRECTION_PROMPT) {
            settings.directionPrompt.chat = legacy;
        }

        console.log(`${LOG_PREFIX} Direction 프롬프트가 범위별 템플릿으로 나뉘었습니다. 기존 프롬프트는 "채팅" 범위로 옮겼습니다.`);
    }

    settings._migratedV5 = true;
    return true;
}

function migrateV6PlotScopesIfNeeded() {
    const settings = getSettings();

    if (settings._migratedV6) {
        return false;
    }

    const prompts = settings.directionPrompt;

    if (prompts && typeof prompts === "object" && prompts.char === LEGACY_CHAR_PROMPT_V5) {
        prompts.char = DEFAULT_DIRECTION_PROMPT_CHAR;
    }

    const depth = settings.promptDepth;

    if (depth && typeof depth === "object"
        && depth.global === 1 && depth.char === 1 && depth.chat === 1
        && depth.plotMain === undefined && depth.plotNext === undefined) {
        settings.promptDepth = { ...DEFAULT_PROMPT_DEPTHS };
    }

    settings._migratedV6 = true;
    console.log(`${LOG_PREFIX} 줄거리 탭이 추가되었습니다. (예전 기본값을 쓰던 캐릭터 프롬프트/Depth는 새 기본값으로 교체)`);
    return true;
}

function migrateV7DefaultPresetIfNeeded() {
    const settings = getSettings();

    if (settings._migratedV7) {
        return false;
    }

    const list = settings.presets.direction.global;
    const legacyContent = sanitizePlaceholderValue(settings.global?.direction).content || "";
    let pinned = list.find((preset) => preset.content === legacyContent);

    if (!pinned) {
        pinned = { id: generatePresetId(), name: "기본", content: legacyContent };
        list.unshift(pinned);
    }

    settings.presetPins.global = [pinned.id];
    settings._migratedV7 = true;
    console.log(`${LOG_PREFIX} 전역 "기본" 프리셋을 만들고 고정했습니다.`);
    return true;
}

function migrateV8DepthDefaultsIfNeeded() {
    const settings = getSettings();

    if (settings._migratedV8) {
        return false;
    }

    const depth = settings.promptDepth;
    const isLegacyDefault = depth && typeof depth === "object"
        && Object.keys(LEGACY_PROMPT_DEPTHS_V7).every((scope) => depth[scope] === LEGACY_PROMPT_DEPTHS_V7[scope]);

    if (isLegacyDefault) {
        settings.promptDepth = { ...DEFAULT_PROMPT_DEPTHS };
        console.log(`${LOG_PREFIX} 삽입 위치(Depth)를 새 기본값으로 바꿨습니다.`);
    }

    settings._migratedV8 = true;
    return true;
}

function migrateV9AuScopeIfNeeded() {
    const settings = getSettings();

    if (settings._migratedV9) {
        return false;
    }

    const lists = settings.presets.direction;

    if (lists.char.length > 0 && lists.au.length === 0) {
        lists.au = lists.char;
        lists.char = [];
        console.log(`${LOG_PREFIX} 캐릭터 프리셋 ${lists.au.length}개를 AU 프리셋으로 옮겼습니다.`);
    }

    Object.keys(settings.globals).forEach((key) => {
        const entry = settings.globals[key];

        if (Array.isArray(entry.onIds)) return;

        const selectedId = resolveSelectedId("global", entry);
        entry.onIds = selectedId ? [selectedId] : [];
    });

    settings._migratedV9 = true;
    return true;
}

function migrateV10ShortPromptsIfNeeded() {
    const settings = getSettings();

    if (settings._migratedV10) {
        return false;
    }

    const prompts = settings.directionPrompt;

    if (prompts && typeof prompts === "object") {
        Object.keys(LEGACY_PROMPTS_V9).forEach((scope) => {
            if (prompts[scope] === LEGACY_PROMPTS_V9[scope]) {
                prompts[scope] = DEFAULT_DIRECTION_PROMPTS[scope];
            }
        });
    }

    settings._migratedV10 = true;
    console.log(`${LOG_PREFIX} 기본 프롬프트를 짧은 버전으로 교체했습니다. (직접 고친 프롬프트는 그대로)`);
    return true;
}

function migrateV11MergeCharPresetsIfNeeded() {
    const settings = getSettings();

    if (settings._migratedV11) {
        return false;
    }

    const lists = settings.presets.direction;
    const leftover = lists.char;

    if (leftover.length > 0) {
        settings.presetBackupV11 = { char: cloneSettings(leftover) };

        const seen = new Set(lists.au.map((preset) => `${preset.name}\n${preset.content}`));
        const usedIds = new Set(lists.au.map((preset) => preset.id));
        let moved = 0;

        leftover.forEach((preset) => {
            const signature = `${preset.name}\n${preset.content}`;

            if (seen.has(signature)) return;

            seen.add(signature);
            lists.au.push({ ...preset, id: usedIds.has(preset.id) ? generatePresetId() : preset.id });
            moved += 1;
        });

        lists.char = [];
        console.log(`${LOG_PREFIX} 캐릭터 프리셋 ${leftover.length}개 중 ${moved}개를 AU 프리셋에 합쳤습니다. (원본은 presetBackupV11에 보관)`);
    }

    settings._migratedV11 = true;
    return true;
}

async function loadSettings() {
    const settings = getSettings();

    if (Object.keys(settings).length === 0) {
        Object.assign(settings, cloneSettings(defaultSettings));
    }

    const migrated = migrateV1SettingsIfNeeded();
    const migratedV3 = migrateV3PresetsIfNeeded();
    const migratedV4 = migrateV4LegacyCharScopeIfNeeded();
    const migratedV5 = migrateV5DirectionPromptIfNeeded();
    const migratedV6 = migrateV6PlotScopesIfNeeded();
    const pruned = pruneRemovedPlaceholders();
    normalizeSettings();
    userSendMode = Boolean(getSettings().userSendMode);
    const migratedV7 = migrateV7DefaultPresetIfNeeded();
    const migratedV8 = migrateV8DepthDefaultsIfNeeded();
    const migratedV9 = migrateV9AuScopeIfNeeded();
    const migratedV10 = migrateV10ShortPromptsIfNeeded();
    const migratedV11 = migrateV11MergeCharPresetsIfNeeded();

    if (migrated || migratedV3 || migratedV4 || migratedV5 || migratedV6 || migratedV7 || migratedV8 || migratedV9 || migratedV10 || migratedV11 || pruned) {
        saveAll();
    }
}

function getSharedScoped(scope) {
    const settings = getSettings();
    const { shared: sharedKey, store: storeKey } = SHARED_SCOPES[scope];
    const shared = sanitizeScopeState(settings[sharedKey]);

    if (!getCurrentChatKey()) {
        return shared;
    }

    const entry = getChatEntry(storeKey);
    let direction;
    let presetId = "";
    let onIds;
    const drafts = entry?.drafts;

    if (entry) {
        direction = sanitizePlaceholderValue(entry.direction);
        presetId = typeof entry.presetId === "string" ? entry.presetId : "";
        onIds = Array.isArray(entry.onIds) ? entry.onIds : undefined;
    } else {
        const pinned = getFirstPinnedPreset(scope);

        if (pinned) {
            direction = sanitizePlaceholderValue({ entries: [pinned.content], activeIndex: 0 });
            presetId = pinned.id;
        } else {
            direction = shared.direction;
        }
    }

    return sanitizeScopeState({
        direction: { ...direction, enabled: shared.direction.enabled },
        presetId,
        onIds,
        drafts,
    });
}

function ensureSharedScoped(scope) {
    const settings = getSettings();
    const { shared: sharedKey, store: storeKey } = SHARED_SCOPES[scope];
    settings[sharedKey] = sanitizeScopeState(settings[sharedKey]);

    if (!getCurrentChatKey()) {
        return settings[sharedKey];
    }

    const entry = ensureChatEntry(storeKey, () => {
        const current = getSharedScoped(scope);
        return {
            direction: current.direction,
            presetId: current.presetId,
            onIds: getEffectiveOnIds(scope, current),
            presetBase: current.presetId ? current.direction.content : undefined,
        };
    });

    if (!entry) {
        return settings[sharedKey];
    }

    return {
        get direction() {
            return { ...entry.direction, enabled: settings[sharedKey].direction.enabled };
        },
        set direction(value) {
            const next = sanitizePlaceholderValue(value);
            settings[sharedKey].direction = sanitizePlaceholderValue({ ...settings[sharedKey].direction, enabled: next.enabled });
            entry.direction = { ...next };
        },
        get presetId() {
            return entry.presetId;
        },
        set presetId(value) {
            entry.presetId = typeof value === "string" ? value : "";
        },
        get onIds() {
            return entry.onIds;
        },
        set onIds(value) {
            entry.onIds = toIdArray(value);
        },
        get drafts() {
            return entry.drafts;
        },
        set drafts(value) {
            entry.drafts = value;
        },
        set presetBase(value) {
            entry.presetBase = value;
        },
    };
}

function ensureScopedSettings(scope) {
    if (isPresetScope(scope)) {
        return ensureSharedScoped(scope);
    }

    return ensureChatEntry(SCOPE_STORE[scope] || "chats");
}

function getScopedSettings(scope) {
    if (isPresetScope(scope)) {
        return getSharedScoped(scope);
    }

    if (!getCurrentChatKey()) return null;
    return sanitizeScopeState(getChatEntry(SCOPE_STORE[scope] || "chats"));
}

function getScopedPlaceholder(scope, placeholderKey) {
    const scoped = getScopedSettings(scope);
    if (!scoped) return null;
    return sanitizePlaceholderValue(scoped[placeholderKey]);
}

function isValidEnabledContent(value) {
    return Boolean(value?.enabled && typeof value?.content === "string" && value.content.trim() !== "");
}

function getInjectionPlaceholder(scope, placeholderKey) {
    if (!isScopeVisible(scope)) return null;

    const value = getScopedPlaceholder(scope, placeholderKey);

    if (!value || !isPresetScope(scope)) return value;

    return { ...value, content: composePresetContent(scope) };
}

function resolveCombinedContent(placeholderKey) {
    const parts = [];
    const activeScopes = [];

    SCOPE_ORDER.forEach((scope) => {
        const value = getInjectionPlaceholder(scope, placeholderKey);

        if (isValidEnabledContent(value)) {
            parts.push(`${SCOPE_LABELS[scope]}\n${value.content.trim()}`);
            activeScopes.push(scope);
        }
    });

    return {
        content: parts.join("\n\n"),
        activeScopes,
    };
}

function commitDirectionContentNow(placeholder) {
    clearTimeout(compactUIApplyDebounceTimer);
    compactUIApplyDebounceTimer = null;
    applyPlaceholderToSystem(placeholder);
    updateAppliedIndicator();
}

function applyPlaceholderToSystem(placeholder) {
    // 확장이 꺼져 있으면 채팅방을 옮기거나 새로고침해도 {{direction}} 매크로를 다시 등록하지 않는다
    updateWorldInfoScan();

    if (!getSettings().extensionEnabled) {
        removePlaceholderFromSystem(placeholder.key);
        updateButtonGlow(false);
        return;
    }

    const combined = resolveCombinedContent(placeholder.key);
    updateButtonGlow(combined.activeScopes.length > 0);

    if (combined.activeScopes.length === 0) {
        removePlaceholderFromSystem(placeholder.key);
        return;
    }

    registerCustomPlaceholder(placeholder.key, combined.content);
}

// 무언가 프롬프트에 들어가고 있으면 입력줄 버튼이 은은하게 빛난다
// (classList 대신 data 속성: 서드파티 UI 스크립트가 버튼 위치를 초기화하지 않게)
function updateButtonGlow(lit) {
    if (!compactUIButton) return;

    if (lit) compactUIButton.attr("data-dm-lit", "true");
    else compactUIButton.removeAttr("data-dm-lit");
}

// ── 월드인포 키워드 발동 ──
// 전개지시M은 월드인포 검사가 끝난 뒤에 프롬프트에 끼워 넣기 때문에, 그냥 두면 내용 속 키워드로는 월드인포가 켜지지 않는다.
// 그래서 같은 내용을 "프롬프트에는 넣지 않고(NONE) 월드인포 검사에만 포함(scan)"되는 확장 프롬프트로 따로 등록한다.
const WI_SCAN_KEY = `${extensionName}-wi-scan`;
const EXTENSION_PROMPT_NONE = -1;

function isWorldInfoScanTab(tab) {
    return getSettings().wiScanTabs?.[tab] === true;
}

function updateWorldInfoScan() {
    const context = getContext();
    if (typeof context?.setExtensionPrompt !== "function") return;

    let text = "";

    if (getSettings().extensionEnabled) {
        text = SCOPE_ORDER
            .filter((scope) => isWorldInfoScanTab(scopeToTab(scope)))
            .map((scope) => getInjectionPlaceholder(scope, "direction"))
            .filter((value) => isValidEnabledContent(value))
            .map((value) => value.content.trim())
            .join("\n\n");
    }

    try {
        context.setExtensionPrompt(WI_SCAN_KEY, text, EXTENSION_PROMPT_NONE, 0, Boolean(text));
    } catch (error) {
        console.warn(`${LOG_PREFIX} 월드인포 검사용 등록 실패:`, error);
    }
}

function registerCustomPlaceholder(key, content) {
    try {
        const context = getContext();

        if (context && context.registerMacro) {
            if (context.unregisterMacro) {
                context.unregisterMacro(key);
            }

            context.registerMacro(key, content || "", `🪄전개지시M: ${key}`);
        }
    } catch (error) {
        console.warn(`${LOG_PREFIX} Failed to register custom placeholder:`, error);
    }
}

function removePlaceholderFromSystem(key) {
    try {
        const context = getContext();

        if (context && context.unregisterMacro) {
            context.unregisterMacro(key);
        }
    } catch (error) {
        console.warn(`${LOG_PREFIX} Failed to remove placeholder from system:`, error);
    }
}

function applyAllPlaceholders() {
    placeholders.forEach((placeholder) => {
        applyPlaceholderToSystem(placeholder);
    });
}

function removeAllPlaceholders() {
    placeholders.forEach((placeholder) => {
        removePlaceholderFromSystem(placeholder.key);
    });
}

function getPopupCurrentPlaceholder() {
    return placeholders[0];
}

function getScopeButtonTitle(scope) {
    const availability = getScopeAvailability(scope);

    if (availability.available) {
        return "";
    }

    return availability.reason;
}

function getCurrentScopeState(placeholderKey) {
    const scoped = getScopedSettings(currentScope);

    if (!scoped) {
        return defaultPlaceholderState();
    }

    return sanitizePlaceholderValue(scoped[placeholderKey]);
}

function setCurrentScopeState(placeholderKey, value) {
    const scoped = ensureScopedSettings(currentScope);

    if (!scoped) {
        return false;
    }

    scoped[placeholderKey] = sanitizePlaceholderValue(value);
    return true;
}

function ensureUsableCurrentScope() {
    if (!isScopeVisible(currentScope)) {
        currentScope = firstVisibleScope();
    }

    if (getScopeAvailability(currentScope).available) {
        return;
    }

    const fallbackOrder = ["chat", "char", "plotNext", "global", "au"];

    for (const scope of fallbackOrder) {
        if (isScopeVisible(scope) && getScopeAvailability(scope).available) {
            currentScope = scope;
            return;
        }
    }

    // 채팅이 없으면 보이는 탭 중 규칙/AU, 그것도 없으면 보이는 첫 탭(비활성 상태로 표시)
    currentScope = ["global", "au"].find((scope) => isScopeVisible(scope)) || firstVisibleScope();
}

function refreshScopeButtons() {
    if (!compactUIPopup) return;

    const activeTab = scopeToTab(currentScope);

    TAB_ORDER.forEach((tab) => {
        const btn = compactUIPopup.find(`.dm-compact--scope-btn[data-tab="${tab}"]`);
        const firstScope = TAB_SCOPES[tab][0];
        const availability = getScopeAvailability(firstScope);
        btn.prop("disabled", !availability.available);
        btn.attr("title", getScopeButtonTitle(firstScope));
        btn.toggleClass("dm-compact--scope-btn--active", tab === activeTab);

        if (isTabVisible(tab)) btn.removeAttr("data-dm-hidden");
        else btn.attr("data-dm-hidden", "true");
    });
}

function refreshHistoryButtons() {
    if (!compactUIPopup) return;

    const placeholder = getPopupCurrentPlaceholder();
    const scopedValue = getCurrentScopeState(placeholder.key);
    const total = scopedValue.entries.length;
    const idx = scopedValue.activeIndex;

    compactUIPopup.find(".dm-compact--history-prev").prop("disabled", idx <= 0);
    compactUIPopup.find(".dm-compact--history-next").prop("disabled", idx >= total - 1);
    compactUIPopup.find(".dm-compact--history-count").text(`${idx + 1}/${total}`);
}

function getPresetList(placeholderKey, scope) {
    const settings = getSettings();

    if (!settings.presets?.[placeholderKey]?.[scope]) {
        settings.presets = sanitizePresets(settings.presets);
    }

    return settings.presets[placeholderKey]?.[scope] || [];
}

function getPinnedIds(scope) {
    return toIdArray(getSettings().presetPins?.[scope]);
}

function getFirstPinnedPreset(scope) {
    const ids = getPinnedIds(scope);
    if (!ids.length) return null;
    return getPresetList("direction", scope).find((preset) => ids.includes(preset.id)) || null;
}

function resolveSelectedId(scope, scoped) {
    const list = getPresetList("direction", scope);
    const storedId = scoped?.presetId || "";

    if (storedId && list.some((preset) => preset.id === storedId)) {
        return storedId;
    }

    const pinned = getFirstPinnedPreset(scope);
    if (pinned) return pinned.id;

    const content = scoped ? sanitizePlaceholderValue(scoped.direction).content : "";

    if (content) {
        const matched = list.find((preset) => preset.content === content);
        if (matched) return matched.id;
    }

    return "";
}

function getSelectedPresetId(scope) {
    return resolveSelectedId(scope, getScopedSettings(scope));
}

function getEffectiveOnIds(scope, scoped) {
    const ids = Array.isArray(scoped?.onIds) ? scoped.onIds : getPinnedIds(scope);
    const set = new Set(ids);
    return getPresetList("direction", scope).filter((preset) => set.has(preset.id)).map((preset) => preset.id);
}

function setSelectedPresetId(scope, presetId) {
    const scoped = ensureScopedSettings(scope);
    if (scoped) scoped.presetId = presetId;
}

function setPresetOn(scope, presetId, on) {
    const scoped = ensureScopedSettings(scope);
    if (!scoped) return false;

    const next = new Set(getEffectiveOnIds(scope, getScopedSettings(scope)));

    if (on) next.add(presetId);
    else next.delete(presetId);

    scoped.onIds = getPresetList("direction", scope).filter((preset) => next.has(preset.id)).map((preset) => preset.id);
    return true;
}

function composePresetContent(scope) {
    const scoped = getScopedSettings(scope);
    if (!scoped) return "";

    const draft = typeof scoped.direction.content === "string" ? scoped.direction.content : "";
    const currentId = resolveSelectedId(scope, scoped);
    const onIds = new Set(getEffectiveOnIds(scope, scoped));
    const parts = [];

    getPresetList("direction", scope).forEach((preset) => {
        if (!onIds.has(preset.id)) return;

        const text = preset.id === currentId ? draft : scoped.drafts?.[preset.id] ?? preset.content;
        if (typeof text === "string" && text.trim()) parts.push(text.trim());
    });

    if (!currentId && draft.trim()) parts.push(draft.trim());

    return parts.join("\n\n");
}

function presetStoreOf(scope) {
    return SHARED_SCOPES[scope]?.store || "";
}

function propagatePresetContent(scope, presetId, oldContent, newContent) {
    const store = getSettings()[presetStoreOf(scope)];

    Object.values(store || {}).forEach((entry) => {
        if (!entry || entry.presetId !== presetId) return;

        const direction = sanitizePlaceholderValue(entry.direction);
        if (direction.content !== oldContent) return;

        const entries = direction.entries.slice();
        entries[direction.activeIndex] = newContent;
        entry.direction = sanitizePlaceholderValue({ ...direction, entries });
    });
}

function purgeDeletedPreset(scope, presetId, deletedContent) {
    const settings = getSettings();
    const storeKey = presetStoreOf(scope);
    const store = settings[storeKey];
    const sharedKey = SHARED_SCOPES[scope]?.shared;
    const hasContent = typeof deletedContent === "string" && deletedContent.trim() !== "";

    // ★에서 먼저 빼야 되돌아갈 프리셋에 지운 프리셋이 끼지 않는다
    if (settings.presetPins) {
        settings.presetPins[scope] = getPinnedIds(scope).filter((id) => id !== presetId);
    }

    const fallback = getFirstPinnedPreset(scope);
    const fallbackId = fallback ? fallback.id : "";
    const fallbackContent = fallback ? fallback.content : "";
    const freshDirection = (text = fallbackContent) => sanitizePlaceholderValue({ entries: [text], activeIndex: 0 });

    // 예전 저장소(extension_settings)와 지금 채팅방. 다른 채팅방은 열 때 syncPresetEntries가 정리한다.
    const currentEntry = getChatEntry(storeKey);
    if (currentEntry) metaDirty = true;

    [...Object.values(store || {}), currentEntry].forEach((entry) => {
        if (!entry) return;

        const content = typeof entry.direction?.content === "string" ? entry.direction.content : "";
        const wasOpen = entry.presetId === presetId || (!entry.presetId && hasContent && content === deletedContent);

        if (wasOpen) {
            entry.presetId = fallbackId;
            entry.direction = freshDirection(takePresetText(entry, fallback));
            if (fallback) entry.presetBase = fallbackContent;
            else delete entry.presetBase;
        }

        if (Array.isArray(entry.onIds)) entry.onIds = entry.onIds.filter((id) => id !== presetId);
        if (entry.drafts) delete entry.drafts[presetId];
    });

    const shared = sharedKey ? settings[sharedKey] : null;
    const sharedContent = typeof shared?.direction?.content === "string" ? shared.direction.content : "";

    if (shared && hasContent && sharedContent === deletedContent) {
        shared.direction = { ...freshDirection(), enabled: Boolean(shared.direction.enabled) };
    }
}

function refreshPresetControls() {
    if (!compactUIPopup || scopeHidesPresets(currentScope)) return;

    const placeholder = getPopupCurrentPlaceholder();
    const selectedId = getSelectedPresetId(currentScope);
    const preset = selectedId ? getPresetList(placeholder.key, currentScope).find((item) => item.id === selectedId) : null;
    const dirty = Boolean(preset) && getCurrentScopeState(placeholder.key).content !== preset.content;

    compactUIPopup.find(".dm-compact--preset-save").toggleClass("dm-compact--preset-dirty", dirty);
    compactUIPopup.find(".dm-compact--preset-rename, .dm-compact--preset-delete").prop("disabled", !preset);
}

let presetControlsTimer = null;

function schedulePresetControlsRefresh() {
    clearTimeout(presetControlsTimer);
    presetControlsTimer = setTimeout(refreshPresetControls, 150);
}

let presetListOpen = false;
let presetReorderMode = false;

function presetScopeEmptyLabel(scope) {
    return scope === "au" ? "🌐 어떤 AU로 할까?" : "✨️ 어떤 지시를 내릴까?";
}

function buildPresetListHtml() {
    const placeholder = getPopupCurrentPlaceholder();
    const presets = getPresetList(placeholder.key, currentScope);
    const pinnedIds = new Set(getPinnedIds(currentScope));
    const onIds = new Set(getEffectiveOnIds(currentScope, getScopedSettings(currentScope)));
    const selectedId = getSelectedPresetId(currentScope);
    const scoped = getScopedSettings(currentScope);

    const rows = presets.map((preset, index) => {
        const isSelected = preset.id === selectedId;
        const isPinned = pinnedIds.has(preset.id);
        const isOn = onIds.has(preset.id);
        const move = presetReorderMode
            ? `<span class="dm-compact--move${index === 0 ? " dm-compact--move-off" : ""}" data-act="up">▲</span>`
                + `<span class="dm-compact--move${index === presets.length - 1 ? " dm-compact--move-off" : ""}" data-act="down">▼</span>`
                + `<span class="dm-compact--move dm-compact--move-del" data-act="del" title="프리셋 삭제"><i class="fa-solid fa-trash"></i></span>`
            : "";
        const star = `<span class="dm-compact--star${isPinned ? " dm-compact--star-on" : ""}" data-act="pin" title="새 채팅방에서 처음부터 켜짐">${isPinned ? "★" : "☆"}</span>`;
        const isDirty = isSelected ? scoped.direction.content !== preset.content : scoped.drafts?.[preset.id] !== undefined;
        const dirty = isDirty ? '<span class="dm-compact--draft-dot" title="고친 내용이 아직 저장되지 않았어요"></span>' : "";
        const led = `<span class="dm-compact--led-hit" data-act="toggle" title="${isOn ? "끄기" : "켜기"}"><span class="dm-compact--led${isOn ? " dm-compact--led-on" : ""}"></span></span>`;

        return `<div class="dm-compact--preset-item${isSelected ? " dm-compact--preset-item-sel" : ""}" data-id="${preset.id}">`
            + `${led}<span class="dm-compact--preset-item-name">${escapeHtml(preset.name)}</span>${dirty}${move}${star}</div>`;
    }).join("");

    const head = `<div class="dm-compact--preset-list-head"><span>프리셋 ${presets.length}개 · 켜짐 ${onIds.size}개</span>`
        + `<button type="button" data-act="reorder">${presetReorderMode ? "✔ 완료" : "↕ 순서 편집"}</button></div>`;

    return head + (rows || '<div class="dm-compact--preset-empty">저장된 프리셋이 없어요</div>');
}

function renderPresetList() {
    if (!compactUIPopup) return;

    const list = compactUIPopup.find(".dm-compact--preset-list");
    const scrollTop = list.scrollTop();
    list.html(buildPresetListHtml()).scrollTop(scrollTop);
}

function setPresetListOpen(open) {
    if (!compactUIPopup) return;

    presetListOpen = open;
    if (!open) presetReorderMode = false;

    compactUIPopup.toggleClass("dm-compact--list-open", open);
    compactUIPopup.find(".dm-compact--preset-list").toggleClass("dm-compact--open", open);
    if (open) renderPresetList();
}

function renderPresetSelect() {
    if (!compactUIPopup) return;

    const placeholder = getPopupCurrentPlaceholder();
    const selectedId = getSelectedPresetId(currentScope);
    const preset = selectedId ? getPresetList(placeholder.key, currentScope).find((item) => item.id === selectedId) : null;
    const isPinned = Boolean(preset) && getPinnedIds(currentScope).includes(preset.id);
    const isOn = Boolean(preset) && getEffectiveOnIds(currentScope, getScopedSettings(currentScope)).includes(preset.id);
    const star = isPinned ? '<span class="dm-compact--star dm-compact--star-on">★</span>' : "";
    const led = preset ? `<span class="dm-compact--led dm-compact--led-inline${isOn ? " dm-compact--led-on" : ""}"></span>` : "";

    compactUIPopup.find(".dm-compact--preset-current-name").html(preset ? `${led}${star}${escapeHtml(preset.name)}` : presetScopeEmptyLabel(currentScope));

    if (presetListOpen) renderPresetList();
    refreshPresetControls();
}

function updateAppliedIndicator() {
    if (!compactUIPopup) return;

    const placeholder = getPopupCurrentPlaceholder();
    const combined = resolveCombinedContent(placeholder.key);
    const activeScopes = new Set(combined.activeScopes);

    TAB_ORDER.forEach((tab) => {
        const isOn = !(tab === "chat" && userSendMode) && TAB_SCOPES[tab].some((scope) => activeScopes.has(scope));
        compactUIPopup
            .find(`.dm-compact--scope-btn[data-tab="${tab}"]`)
            .toggleClass("dm-compact--scope-btn--on", isOn);
    });

    // 채팅탭 ↔ user탭은 한 버튼의 양면: 안 보이는 쪽에 내용이 있으면 모서리에 작은 점
    const otherSideHasContent = userSendMode ? activeScopes.has("chat") : getUserDraft().trim() !== "";
    compactUIPopup
        .find('.dm-compact--scope-btn[data-tab="chat"]')
        .toggleClass("dm-compact--scope-btn--other", otherSideHasContent);

    refreshHistoryButtons();
}

function updateActiveFieldHighlight() {
    if (!compactUIPopup) return;

    compactUIPopup.find(".dm-compact--textarea, .dm-compact--plot-label").each(function () {
        $(this).toggleClass("dm-compact--field-active", $(this).attr("data-scope") === currentScope);
    });
}

function switchActiveField(scope) {
    if (!compactUIPopup || scope === currentScope) return;

    flushHistorySession();

    currentScope = scope;

    if (scopeToTab(scope) === "plot") {
        lastPlotScope = scope;
    }

    getSettings().lastScope = scope;
    saveAll();

    const state = getCurrentScopeState(getPopupCurrentPlaceholder().key);
    beginHistorySession(state);
    compactUIPopup.find(".dm-compact--radio").prop("checked", state.enabled);

    updateActiveFieldHighlight();
    updateAppliedIndicator();
}

function syncPopupByCurrentState() {
    if (!compactUIPopup) return;

    ensureUsableCurrentScope();
    setPresetListOpen(false);

    const currentPlaceholder = getPopupCurrentPlaceholder();
    const settings = getCurrentScopeState(currentPlaceholder.key);
    const isPlot = scopeToTab(currentScope) === "plot";
    beginHistorySession(settings);

    compactUIPopup.find(".dm-compact--radio").prop("checked", settings.enabled);
    compactUIPopup.toggleClass("dm-compact--plot-tab", isPlot);
    compactUIPopup.toggleClass("dm-compact--scope-off", !settings.enabled);

    [
        { slot: "main", scope: isPlot ? "plotMain" : currentScope },
        { slot: "next", scope: "plotNext" },
    ].forEach(({ slot, scope }) => {
        const state = getScopedPlaceholder(scope, currentPlaceholder.key) || defaultPlaceholderState();

        compactUIPopup
            .find(`.dm-compact--textarea-${slot}`)
            .attr("data-scope", scope)
            .val(state.content || "")
            .prop("disabled", !settings.enabled);
    });

    compactUIPopup.toggleClass("dm-compact--hide-preset", scopeHidesPresets(currentScope));

    updateChatTabLabel();

    const userView = isUserView();
    compactUIPopup.toggleClass("dm-compact--user-mode", userView);
    compactUIPopup.find(".dm-compact--title").text(userView ? USER_SEND_TITLE : "🪄전개지시M");

    if (userView) {
        compactUIPopup
            .find(".dm-compact--textarea-main")
            .attr("data-scope", "")
            .val(getUserDraft())
            .prop("disabled", false);
    }

    refreshScopeButtons();
    renderPresetSelect();
    updateAppliedIndicator();
    updateActiveFieldHighlight();
}

function generatePresetId() {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
        return globalThis.crypto.randomUUID();
    }

    return `${Date.now()}-${Math.random()}`;
}

async function showNativeConfirm(header, text, popupOptions = {}) {
    isNativePopupOpen = true;

    try {
        return await Popup.show.confirm(header, text, popupOptions);
    } finally {
        isNativePopupOpen = false;
    }
}

async function showNativeInput(header, text, defaultValue = "", popupOptions = {}) {
    isNativePopupOpen = true;

    try {
        return await Popup.show.input(header, text, defaultValue, popupOptions);
    } finally {
        isNativePopupOpen = false;
    }
}

function escapeHtml(value) {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

// 지금 화면이 user 전송 입력칸인지 (user 전송 탭 자리가 켜져 있고, 그 탭을 보고 있을 때)
function isUserView() {
    return userSendMode && scopeToTab(currentScope) === "chat";
}

function setUserSendMode(value) {
    userSendMode = Boolean(value);
    getSettings().userSendMode = userSendMode;
    saveAll();
}

// ── 실리태번 기본 입력칸 숨기기 (설정, 기본 꺼짐) ──
// 꺼짐: 예전과 같다. user 탭에 쓰는 글이 채팅 입력칸(#send_textarea)에 그대로 들어간다.
// 켜짐: 확장이 입력칸을 숨기고, user 탭 글은 확장 안에 들고 있다가 보내기 버튼을 누르는 순간에만 입력칸으로 옮긴다.
//       (숨긴 입력칸에 글이 들어가면 내용만큼 키가 커져서 하단바가 같이 늘어나기 때문)
// 새로고침해도 남도록 쓰던 글은 이 기기에도 남겨 둔다
let userDraft = readStored(USER_DRAFT_KEY) || "";

// ✨user 탭을 쓸 수 없는 상태(확장 꺼짐, 채팅 탭 숨김, 열린 채팅 없음)에서는 글 쓸 곳이 없어지므로 숨기지 않는다
function isSendInputHidden() {
    const settings = getSettings();
    return settings.hideSendInput === true && settings.extensionEnabled && isTabVisible("chat") && Boolean(getCurrentChatKey());
}

function applySendInputVisibility() {
    const hidden = isSendInputHidden();
    document.body.classList.toggle("dm-hide-send-input", hidden);

    // 입력칸이 다시 보이면 확장이 들고 있던 글을 돌려준다
    if (!hidden && userDraft) {
        if (!getSendInput()) $("#send_textarea").val(userDraft);
        userDraft = "";
    }

    // 숨길 때 입력칸에 남은 글은 ✨user 탭으로 가져온다
    if (hidden && userSendMode && !userDraft && getSendInput()) setUserDraft(getSendInput());
}

function getSendInput() {
    return String($("#send_textarea").val() ?? "");
}

// 입력칸 숨김 모드에서는 확장이 들고 있는 글, 아니면 입력칸 그 자체
function getUserDraft() {
    return isSendInputHidden() ? (userDraft || getSendInput()) : getSendInput();
}

// user 탭에 쓴 글을 저장한다
function setUserDraft(value) {
    if (!isSendInputHidden()) {
        // input 이벤트는 일부러 보내지 않는다 (예전 동작 그대로)
        $("#send_textarea").val(value);
        return;
    }

    userDraft = value;
    writeStored(USER_DRAFT_KEY, value);

    // 입력칸에 남아 있던 글은 user 탭으로 넘어왔으니 비우고, 높이도 원래대로 돌려놓는다
    if (getSendInput()) $("#send_textarea").val("").trigger("input");
}

// 보내기 버튼을 누르는 순간(실리태번이 입력칸을 읽기 직전, 캡처 단계)에 user 탭 글을 입력칸으로 옮긴다.
// input 이벤트는 보내지 않는다: 입력칸 높이가 바뀌지 않게. 실리태번은 보내고 나서 입력칸을 비운다.
function handleSendButtonCapture(e) {
    if (!e.isTrusted || !userSendMode || !isSendInputHidden() || !userDraft.trim()) return;
    if (!(e.target instanceof Element) || !e.target.closest("#send_but")) return;

    const sendTextarea = document.getElementById("send_textarea");
    if (!sendTextarea || sendTextarea.value.trim()) return;

    sendTextarea.value = userDraft;
    userDraft = "";
    writeStored(USER_DRAFT_KEY, null);
}

document.addEventListener("click", handleSendButtonCapture, true);

function applyChatTabLabel(btn, toUser) {
    btn.attr("data-mode", toUser ? "user" : "chat")
        .html(toUser ? USER_TAB_HTML : CHAT_TAB_HTML)
        .toggleClass("dm-compact--scope-btn--user", toUser);
}

// 탭 라벨을 애니메이션 없이 현재 모드에 맞춘다 (팝업을 열 때 등)
function updateChatTabLabel() {
    if (!compactUIPopup) return;

    const btn = compactUIPopup.find('.dm-compact--scope-btn[data-tab="chat"]');

    if (!btn.length || btn.attr("data-mode") === (userSendMode ? "user" : "chat")) return;

    applyChatTabLabel(btn, userSendMode);
}

// 꾹 눌러 모드가 바뀔 때 버튼이 휘릭 뒤집히며 라벨이 바뀐다
function flipChatTab(toUser) {
    if (!compactUIPopup) return;

    const btn = compactUIPopup.find('.dm-compact--scope-btn[data-tab="chat"]');

    if (!btn.length) return;

    btn.attr("data-mode", toUser ? "user" : "chat").addClass("dm-compact--flip-out");

    setTimeout(() => {
        applyChatTabLabel(btn, toUser);
        btn.removeClass("dm-compact--flip-out");
    }, 130);
}

// 채팅탭 꾹 누르기: 채팅탭 자리를 user 전송 탭 ↔ 원래 채팅탭으로 바꾼다. 다시 꾹 누르기 전까지 유지된다.
function toggleUserSendMode() {
    if (!compactUIPopup) return;

    setUserSendMode(!userSendMode);
    flipChatTab(userSendMode);
    switchToTab("chat");
}

// 탭 전환 (탭 버튼 짧게 누르기)
function switchToTab(nextTab) {
    if (!isTabVisible(nextTab)) return;

    const nextScope = nextTab === "plot" ? lastPlotScope : TAB_SCOPES[nextTab][0];
    const availability = getScopeAvailability(nextScope);

    if (!availability.available) {
        return;
    }

    flushHistorySession();

    currentScope = nextScope;
    getSettings().lastScope = nextScope;
    saveAll();
    syncPopupByCurrentState();

    restoreTextareaHeightForCurrentScope();
}

// user 메시지가 실제로 전송되면 팝업을 닫는다 (입력칸 내용은 SillyTavern이 비운다)
function handleMessageSent() {
    writeStored(USER_DRAFT_KEY, userDraft);

    if (!isUserView() || !compactUIPopup) return;

    closeCompactUIPopup();
}

// ── 화면 키보드 (VirtualKeyboard API, 지원하는 브라우저에서만) ──
// 보통은 키보드가 페이지 전체를 줄여서 화면이 덜컹거린다. 팝업 입력칸에 포커스가 있는 동안은
// 키보드를 페이지 위에 덮이게 하고(overlaysContent), 팝업만 키보드 높이만큼 부드럽게 올린다.
const virtualKeyboard = navigator.virtualKeyboard;
let keyboardOwned = false;
let keyboardRelease = 0;

function isEditableElement(el) {
    return el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type !== "range" && el.type !== "file");
}

function setKeyboardOverlay(on) {
    if (!virtualKeyboard) return;

    clearTimeout(keyboardRelease);
    if (on === keyboardOwned) return;

    keyboardOwned = on;

    try {
        virtualKeyboard.overlaysContent = on;
    } catch (error) {
        console.warn(`${LOG_PREFIX} 키보드 덮기 설정 실패:`, error);
    }

    if (!on) liftPopup(0);
}

// 키보드 높이가 바뀔 때만(이벤트) 한 번 계산한다. 움직임은 CSS transition이 맡는다.
function liftPopup(keyboardHeight) {
    if (!compactUIPopup) return;

    const el = compactUIPopup[0];

    if (!keyboardHeight) {
        el.classList.remove("dm-compact--kb");
        el.style.removeProperty("--dm-lift");
        el.style.removeProperty("--dm-room");
        return;
    }

    const anchorTop = el.parentElement.getBoundingClientRect().top;
    const spaceBelow = window.innerHeight - anchorTop;
    const lift = Math.max(0, Math.round(keyboardHeight - spaceBelow + 8));
    const topBarBottom = document.getElementById("top-bar")?.getBoundingClientRect().bottom ?? 0;
    const room = Math.max(120, Math.round(anchorTop - lift - topBarBottom - 8));

    el.classList.add("dm-compact--kb");
    el.style.setProperty("--dm-lift", `${lift}px`);
    el.style.setProperty("--dm-room", `${room}px`);
}

function onKeyboardGeometry() {
    if (!keyboardOwned) return;

    const height = virtualKeyboard.boundingRect?.height ?? 0;
    liftPopup(height);

    if (height === 0 && !compactUIPopup?.[0].contains(document.activeElement)) {
        setKeyboardOverlay(false);
    }
}

function onPopupFieldFocus(e) {
    if (virtualKeyboard && isEditableElement(e.target)) setKeyboardOverlay(true);
}

function onPopupFieldBlur(e) {
    if (!keyboardOwned) return;

    const next = e.relatedTarget;
    if (next && compactUIPopup?.[0].contains(next)) return;
    if (next && isEditableElement(next)) {
        setKeyboardOverlay(false);
        return;
    }

    // 키보드가 다 내려간 뒤에 페이지에 레이아웃을 돌려준다. 내려가는 중에 돌려주면 화면이 중간에 다시 줄어든다
    clearTimeout(keyboardRelease);
    keyboardRelease = setTimeout(() => setKeyboardOverlay(false), 700);
}

virtualKeyboard?.addEventListener("geometrychange", onKeyboardGeometry);

function closeCompactUIPopup() {
    if (compactUIApplyDebounceTimer) {
        commitDirectionContentNow(getPopupCurrentPlaceholder());
    }

    flushHistorySession();
    // 팝업 바깥(채팅 목록 등)을 눌러 닫는 경우가 많으니, 채팅방이 바뀌기 전에 바로 저장해 둔다
    saveAll();
    flushMetaSave();

    if (compactUIPopup) {
        compactUIPopup.removeClass("dm-compact--active");

        setTimeout(() => {
            if (compactUIPopup) {
                compactUIPopup.remove();
                compactUIPopup = null;
            }
        }, 200);
    }

    if (compactUIButton) {
        // classList 대신 data 속성 사용: 서드파티 UI 스크립트가 버튼 위치를 초기화하지 않게
        compactUIButton.removeAttr("data-dm-popup-open");
    }

    clearTimeout(presetControlsTimer);
    presetListOpen = false;
    presetReorderMode = false;

    document.removeEventListener("click", handleOutsideClick, true);
    setKeyboardOverlay(false);
}

function showCompactUIPopup() {
    if (compactUIPopup) {
        return closeCompactUIPopup();
    }

    const settings = getSettings();
    currentScope = settings.lastScope || "chat";
    ensureUsableCurrentScope();

    if (scopeToTab(currentScope) === "plot") {
        lastPlotScope = currentScope;
    }

    compactUIButton.attr("data-dm-popup-open", "true");

    const popupHtml = `
        <div class="dm-compact--popup">
            <div class="dm-compact--resize-handle" title="끌어서 크기 조절"></div>
            <div class="dm-compact--header">
                <input type="checkbox" class="dm-compact--radio" title="이 범위 켜기/끄기">
                <div class="dm-compact--title" title="꾹 누르면 프롬프트 미리보기">🪄전개지시M</div>
                <div class="dm-compact--header-spacer"></div>
                <button class="dm-compact--history-btn dm-compact--history-prev" type="button" title="이전 내용 보기">
                    <i class="fa-solid fa-arrow-left"></i>
                </button>
                <span class="dm-compact--history-count"></span>
                <button class="dm-compact--history-btn dm-compact--history-next" type="button" title="다음 내용 보기">
                    <i class="fa-solid fa-arrow-right"></i>
                </button>
                <button class="dm-compact--nav dm-compact--clear" title="내용 지우기" type="button">
                    <i class="fa-solid fa-eraser"></i>
                </button>
            </div>

            <div class="dm-compact--scope-row">
                <button class="dm-compact--scope-btn" data-tab="global" type="button"><span class="dm-compact--scope-emoji">📜</span>규칙</button>
                <button class="dm-compact--scope-btn" data-tab="au" type="button"><span class="dm-compact--scope-emoji">🌐</span>AU</button>
                <button class="dm-compact--scope-btn" data-tab="char" type="button"><span class="dm-compact--scope-emoji">🎭</span>캐릭터</button>
                <button class="dm-compact--scope-btn" data-tab="plot" type="button"><span class="dm-compact--scope-emoji">📖</span>줄거리</button>
                <button class="dm-compact--scope-btn" data-tab="chat" type="button" title="꾹 누르면 user로 전송 모드">${CHAT_TAB_HTML}</button>
            </div>

            <div class="dm-compact--preset-row">
                <button class="dm-compact--preset-current" type="button" title="프리셋 목록 열기">
                    <span class="dm-compact--preset-current-name"></span>
                    <i class="fa-solid fa-caret-down"></i>
                </button>
                <button class="dm-compact--preset-btn dm-compact--preset-save" type="button" title="이 프리셋에 저장 (내용이 바뀌면 불이 켜져요)">
                    <i class="fa-solid fa-floppy-disk"></i>
                </button>
                <button class="dm-compact--preset-btn dm-compact--preset-new" type="button" title="새 프리셋으로 저장">
                    <i class="fa-solid fa-plus"></i>
                </button>
                <button class="dm-compact--preset-btn dm-compact--preset-rename" type="button" title="프리셋 이름 변경">
                    <i class="fa-solid fa-pen"></i>
                </button>
                <button class="dm-compact--preset-btn dm-compact--preset-delete" type="button" title="프리셋 삭제">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </div>
            <div class="dm-compact--preset-anchor">
                <div class="dm-compact--preset-list"></div>
            </div>

            <div class="dm-compact--content">
                <div class="dm-compact--plot-label dm-compact--plot-only" data-scope="plotMain">📖 큰 줄거리</div>
                <textarea class="dm-compact--textarea dm-compact--textarea-main"></textarea>
                <div class="dm-compact--plot-label dm-compact--plot-only" data-scope="plotNext">🎬 작은 줄거리</div>
                <textarea class="dm-compact--textarea dm-compact--textarea-next dm-compact--plot-only"></textarea>
            </div>
        </div>
    `;

    compactUIPopup = $(popupHtml);
    $("#nonQRFormItems").append(compactUIPopup);

    setTimeout(() => {
        if (compactUIPopup) {
            compactUIPopup.addClass("dm-compact--active");
        }
    }, 10);

    setupCompactUIEventListeners();
    applyPopupTypography();
    syncPopupByCurrentState();

    applyPopupLayout(); // 너비를 먼저 정해야 줄 높이 측정이 맞다
    cachedPresetRowHeight = measurePresetRowHeight();
    restoreTextareaHeightForCurrentScope();
    applyTextareaHeightCap();
    applyPopupLayout(); // 높이가 정해진 뒤 위치를 화면 안으로 다시 맞춘다
}

function setupCompactUIEventListeners() {
    if (!compactUIPopup) return;

    // touchstart에서 직접 처리해 키보드가 닫히지 않게 하고, 뒤따르는 click은 무시한다
    function bindTapAction(selector, handler) {
        let suppressNextClick = false;

        compactUIPopup.on("touchstart", selector, function (e) {
            if ($(this).prop("disabled")) return;
            e.preventDefault();
            suppressNextClick = true;
            setTimeout(() => { suppressNextClick = false; }, 400);
            handler.call(this, e);
        });

        compactUIPopup.on("mousedown", selector, (e) => {
            e.preventDefault();
        });

        compactUIPopup.on("click", selector, function (e) {
            if (suppressNextClick) {
                suppressNextClick = false;
                return;
            }
            handler.call(this, e);
        });
    }

    bindTapAction('.dm-compact--scope-btn:not([data-tab="chat"])', function () {
        switchToTab(String($(this).data("tab")));
    });

    // 채팅탭: 짧게 누르면 채팅 탭으로, 꾹 누르면 user 전송 모드로 (이미 모드 안이면 원래대로)
    (function bindChatTabLongPress() {
        const chatTabSelector = '.dm-compact--scope-btn[data-tab="chat"]';
        let pressTimer = null;

        const cancelPress = () => {
            clearTimeout(pressTimer);
            pressTimer = null;
        };

        const pressStart = (el) => {
            if ($(el).prop("disabled")) return;

            cancelPress();
            pressTimer = setTimeout(() => {
                pressTimer = null;

                toggleUserSendMode();
            }, USER_SEND_LONG_PRESS_MS);
        };

        // 타이머가 남아 있으면 꾹 누르기 전에 뗀 것 = 짧은 탭
        const pressEnd = () => {
            if (pressTimer === null) return;

            cancelPress();
            switchToTab("chat");
        };

        // 터치: 키보드가 닫히지 않게 touchstart/touchend에서 기본 동작을 막는다 (텍스트 선택·메뉴도 같이 막힘)
        compactUIPopup.on("touchstart", chatTabSelector, function (e) {
            e.preventDefault();
            pressStart(this);
        });
        compactUIPopup.on("touchend", chatTabSelector, function (e) {
            e.preventDefault();
            pressEnd();
        });
        compactUIPopup.on("touchcancel", chatTabSelector, cancelPress);

        // 마우스
        compactUIPopup.on("mousedown", chatTabSelector, function (e) {
            e.preventDefault();
            pressStart(this);
        });
        compactUIPopup.on("mouseup", chatTabSelector, pressEnd);
        compactUIPopup.on("mouseleave", chatTabSelector, cancelPress);
        compactUIPopup.on("contextmenu", chatTabSelector, (e) => e.preventDefault());
    })();

    // 제목 꾹 누르기: 지금 들어갈 프롬프트 미리보기 (섹션별 토큰 수 포함)
    (function bindTitleLongPress() {
        const titleSelector = ".dm-compact--title";
        let pressTimer = null;

        const cancelPress = () => {
            clearTimeout(pressTimer);
            pressTimer = null;
        };

        const pressStart = () => {
            cancelPress();
            pressTimer = setTimeout(() => {
                pressTimer = null;
                showPromptPreview();
            }, USER_SEND_LONG_PRESS_MS);
        };

        compactUIPopup.on("touchstart", titleSelector, (e) => {
            e.preventDefault();
            pressStart();
        });
        compactUIPopup.on("touchend touchcancel", titleSelector, (e) => {
            e.preventDefault();
            cancelPress();
        });
        compactUIPopup.on("mousedown", titleSelector, (e) => {
            e.preventDefault();
            pressStart();
        });
        compactUIPopup.on("mouseup mouseleave", titleSelector, cancelPress);
        compactUIPopup.on("contextmenu", titleSelector, (e) => e.preventDefault());
    })();

    bindTapAction(".dm-compact--history-prev", () => navigateHistory(-1));
    bindTapAction(".dm-compact--history-next", () => navigateHistory(1));

    compactUIPopup.find(".dm-compact--radio").on("change", function () {
        const isEnabled = $(this).is(":checked");
        const currentPlaceholder = getPopupCurrentPlaceholder();
        const scopedValue = getCurrentScopeState(currentPlaceholder.key);
        scopedValue.enabled = isEnabled;

        if (!setCurrentScopeState(currentPlaceholder.key, scopedValue)) {
            console.warn(`${LOG_PREFIX} 현재 스코프에 값을 저장하지 못했습니다.`);
            return;
        }

        getTabScopes(currentScope).forEach((scope) => {
            if (scope === currentScope) return;

            const sibling = ensureScopedSettings(scope);

            if (sibling) {
                sibling[currentPlaceholder.key] = sanitizePlaceholderValue({
                    ...sanitizePlaceholderValue(sibling[currentPlaceholder.key]),
                    enabled: isEnabled,
                });
            }
        });

        const textarea = compactUIPopup.find(".dm-compact--textarea");
        textarea.prop("disabled", !isEnabled);
        compactUIPopup.toggleClass("dm-compact--scope-off", !isEnabled);

        applyPlaceholderToSystem(currentPlaceholder);
        saveAll();
        updateAppliedIndicator();
    });

    compactUIPopup.on("touchstart", ".dm-compact--radio", function (e) {
        e.preventDefault();
        const checkbox = $(this);
        checkbox.prop("checked", !checkbox.prop("checked")).trigger("change");
    });

    compactUIPopup.on("mousedown", ".dm-compact--radio", (e) => {
        e.preventDefault();
    });

    // 크기 조절: 왼쪽 위 모서리 손잡이 (폰·PC)
    compactUIPopup.find(".dm-compact--resize-handle").on("pointerdown", (e) => startPopupResize(e.originalEvent));

    // 위치 이동: 헤더의 빈 곳을 끌기 (PC만)
    compactUIPopup.find(".dm-compact--header").on("pointerdown", (e) => {
        const ev = e.originalEvent;
        if (!isPointerDevice() || ev.button !== 0) return;
        if (ev.target !== ev.currentTarget && !ev.target.classList.contains("dm-compact--header-spacer")) return;
        startPopupMove(ev);
    });

    bindTapAction(".dm-compact--clear", function () {
        if (isUserView()) {
            getScopeTextarea(currentScope).val("");
            setUserDraft("");
            return;
        }

        const currentPlaceholder = getPopupCurrentPlaceholder();
        const scopedValue = getCurrentScopeState(currentPlaceholder.key);

        // 이미 비어 있으면 빈 기록을 쌓지 않는다 (이전 내용이 밀려나 사라진다)
        if (!scopedValue.content) return;

        scopedValue.entries.push("");
        capEntries(scopedValue.entries);
        scopedValue.activeIndex = scopedValue.entries.length - 1;
        scopedValue.content = "";
        sessionSnapshot = null;

        if (!setCurrentScopeState(currentPlaceholder.key, scopedValue)) {
            console.warn(`${LOG_PREFIX} 현재 범위에 값을 저장하지 못했습니다.`);
            return;
        }

        getScopeTextarea(currentScope).val("");
        applyPlaceholderToSystem(currentPlaceholder);
        saveAll();
        updateAppliedIndicator();
        refreshPresetControls();
    });

    compactUIPopup[0].addEventListener("focusin", onPopupFieldFocus);
    compactUIPopup[0].addEventListener("focusout", onPopupFieldBlur);

    compactUIPopup.on("focusin", ".dm-compact--textarea", function () {
        const fieldScope = $(this).attr("data-scope");

        if (fieldScope) {
            switchActiveField(fieldScope);
        }
    });

    compactUIPopup.find(".dm-compact--textarea").on("input", function () {
        // user 전송 탭: 전개지시에는 저장하지 않는다
        if (isUserView()) {
            setUserDraft(String($(this).val()));
            return;
        }

        const fieldScope = $(this).attr("data-scope");

        if (fieldScope && fieldScope !== currentScope) {
            switchActiveField(fieldScope);
        }

        const newContent = String($(this).val());
        const currentPlaceholder = getPopupCurrentPlaceholder();
        const scopedValue = getCurrentScopeState(currentPlaceholder.key);
        const lastIndex = scopedValue.entries.length - 1;

        if (scopedValue.activeIndex !== lastIndex) {
            scopedValue.entries.push(newContent);
            capEntries(scopedValue.entries);
            scopedValue.activeIndex = scopedValue.entries.length - 1;
            sessionSnapshot = null;
        } else {
            scopedValue.entries[lastIndex] = newContent;
        }

        scopedValue.content = scopedValue.entries[scopedValue.activeIndex];

        if (!setCurrentScopeState(currentPlaceholder.key, scopedValue)) {
            console.warn(`${LOG_PREFIX} 현재 범위에 값을 저장하지 못했습니다.`);
            return;
        }

        clearTimeout(compactUIApplyDebounceTimer);
        compactUIApplyDebounceTimer = setTimeout(() => {
            commitDirectionContentNow(currentPlaceholder);
        }, 250);

        // 채팅방이 열려 있으면 쓴 내용은 채팅 파일에만 들어가므로 설정 파일은 저장하지 않는다
        saveAll({ settings: !getCurrentChatKey(), metaDelay: META_SAVE_TYPING_DELAY_MS });
        schedulePresetControlsRefresh();
    });

    function selectPreset(preset) {
        const placeholder = getPopupCurrentPlaceholder();
        const scoped = ensureScopedSettings(currentScope);
        const direction = sanitizePlaceholderValue(scoped.direction);
        const text = direction.content;
        const openId = scoped.presetId;
        const openPreset = getPresetList(placeholder.key, currentScope).find((item) => item.id === openId);
        const reverting = openId === preset.id && text !== preset.content;

        if (openPreset && !reverting) {
            // 저장하지 않은 글은 그 프리셋 몫으로 보관해 두고, 다시 열 때 꺼낸다
            if (text !== openPreset.content) scoped.drafts = { ...scoped.drafts, [openId]: text };
        } else if (isMeaningfulHistoryText(text) && text !== preset.content) {
            // 프리셋 없이 쓴 글이거나, 열린 프리셋을 다시 눌러 저장된 내용으로 되돌리는 경우: ←로 되살릴 수 있게 남긴다
            direction.entries.push("");
            capEntries(direction.entries);
            direction.activeIndex = direction.entries.length - 1;
            scoped.direction = direction;
            sessionSnapshot = null;
            if (reverting) toastr.info("저장된 내용으로 되돌렸어요. 고치던 글은 ←로 볼 수 있어요.");
        }

        const nextText = takePresetText(scoped, preset);
        scoped.presetId = preset.id;
        scoped.presetBase = preset.content;
        getScopeTextarea(currentScope).val(nextText).trigger("input");
        syncPresetEntries();
        commitDirectionContentNow(placeholder);
        saveAll();
        setPresetListOpen(false);
        renderPresetSelect();
    }

    compactUIPopup.find(".dm-compact--preset-current").on("click", () => setPresetListOpen(!presetListOpen));

    compactUIPopup.find(".dm-compact--preset-list").on("click", (e) => {
        // 목록을 다시 그리면 눌린 요소가 사라져 바깥 클릭으로 오해받으므로 여기서 이벤트를 끝낸다
        e.stopPropagation();

        const placeholder = getPopupCurrentPlaceholder();
        const settings = getSettings();
        const list = getPresetList(placeholder.key, currentScope);
        const actEl = $(e.target).closest("[data-act]");
        const act = actEl.length ? String(actEl.data("act")) : "";
        const itemEl = $(e.target).closest(".dm-compact--preset-item");
        const id = itemEl.length ? String(itemEl.data("id")) : "";
        const index = list.findIndex((item) => item.id === id);

        if (act === "reorder") {
            presetReorderMode = !presetReorderMode;
            renderPresetList();
        } else if (act === "toggle" && index >= 0) {
            const isOn = getEffectiveOnIds(currentScope, getScopedSettings(currentScope)).includes(id);

            if (setPresetOn(currentScope, id, !isOn)) {
                commitDirectionContentNow(placeholder);
                saveAll();
                renderPresetSelect();
            }
        } else if (act === "pin" && index >= 0) {
            const pins = getPinnedIds(currentScope);
            settings.presetPins[currentScope] = pins.includes(id) ? pins.filter((pinId) => pinId !== id) : [...pins, id];
            saveAll();
            renderPresetSelect();
        } else if (act === "del" && index >= 0) {
            deletePresetById(id);
        } else if ((act === "up" || act === "down") && index >= 0) {
            const swapWith = index + (act === "up" ? -1 : 1);

            if (swapWith < 0 || swapWith >= list.length) return;

            [list[index], list[swapWith]] = [list[swapWith], list[index]];
            saveAll();
            renderPresetList();
        } else if (index >= 0 && !presetReorderMode) {
            selectPreset(list[index]);
        }
    });

    compactUIPopup.on("click", (e) => {
        if (presetListOpen && !$(e.target).closest(".dm-compact--preset-list, .dm-compact--preset-current").length) {
            setPresetListOpen(false);
        }
    });

    async function saveCurrentAsNewPreset() {
        const placeholder = getPopupCurrentPlaceholder();
        const textareaValue = String(getScopeTextarea(currentScope).val() || "");
        const name = await showNativeInput("새 프리셋", "새 프리셋 이름을 입력하세요:", "새 프리셋");

        if (!name || !name.trim()) {
            return;
        }

        const preset = { id: generatePresetId(), name: name.trim(), content: textareaValue };
        getPresetList(placeholder.key, currentScope).push(preset);
        setSelectedPresetId(currentScope, preset.id);
        setPresetOn(currentScope, preset.id, true);
        syncPresetEntries();
        commitDirectionContentNow(placeholder);
        saveAll();
        renderPresetSelect();
    }

    compactUIPopup.find(".dm-compact--preset-save").on("click", async () => {
        const placeholder = getPopupCurrentPlaceholder();
        const selectedId = getSelectedPresetId(currentScope);
        const preset = selectedId ? getPresetList(placeholder.key, currentScope).find((item) => item.id === selectedId) : null;

        if (!preset) {
            await saveCurrentAsNewPreset();
            return;
        }

        const textareaValue = String(getScopeTextarea(currentScope).val() || "");

        if (textareaValue === preset.content) {
            toastr.info("바뀐 내용이 없어요.");
            return;
        }

        const oldContent = preset.content;
        preset.content = textareaValue;
        propagatePresetContent(currentScope, preset.id, oldContent, textareaValue);
        setSelectedPresetId(currentScope, preset.id);
        syncPresetEntries();
        saveAll();
        applyAllPlaceholders();
        renderPresetSelect();
        toastr.success(`"${preset.name}" 프리셋에 저장했어요.`);
    });

    compactUIPopup.find(".dm-compact--preset-new").on("click", saveCurrentAsNewPreset);

    compactUIPopup.find(".dm-compact--preset-rename").on("click", async () => {
        const placeholder = getPopupCurrentPlaceholder();
        const list = getPresetList(placeholder.key, currentScope);
        const target = list.find((item) => item.id === getSelectedPresetId(currentScope));

        if (!target) return;

        const newName = await showNativeInput("프리셋 이름 변경", "새 프리셋 이름을 입력하세요:", target.name);

        if (!newName || !newName.trim()) return;

        target.name = newName.trim();
        saveAll();
        renderPresetSelect();
    });

    async function deletePresetById(presetId) {
        const placeholder = getPopupCurrentPlaceholder();
        const scope = currentScope;
        const list = getPresetList(placeholder.key, scope);
        const index = list.findIndex((item) => item.id === presetId);

        if (index < 0) return;

        const target = list[index];
        const confirmed = await showNativeConfirm("프리셋 삭제", `"${target.name}" 프리셋을 삭제하시겠습니까? (이 프리셋을 쓰던 모든 채팅방에서도 이 프리셋의 내용이 함께 사라져요)`);

        if (!confirmed || !compactUIPopup || scope !== currentScope) return;

        const at = list.findIndex((item) => item.id === presetId);
        if (at < 0) return;

        const deletedContent = list[at].content;
        const textarea = getScopeTextarea(scope);
        const before = String(textarea.val() || "");

        list.splice(at, 1);
        purgeDeletedPreset(scope, presetId, deletedContent);

        const state = getCurrentScopeState(placeholder.key);

        if (state.content !== before) {
            textarea.val(state.content);
            sessionSnapshot = null;
            beginHistorySession(state);
        }

        commitDirectionContentNow(placeholder);
        saveAll();
        renderPresetSelect();
    }

    compactUIPopup.find(".dm-compact--preset-delete").on("click", () => {
        const selectedId = getSelectedPresetId(currentScope);
        if (selectedId) deletePresetById(selectedId);
    });

    // 캡처 단계에서 듣는다: 다른 확장 버튼(예: 페르소나QL)이 클릭 전파를 멈춰도 바깥 클릭으로 알아채고 닫힌다
    document.removeEventListener("click", handleOutsideClick, true);
    document.addEventListener("click", handleOutsideClick, true);
}

function handleOutsideClick(e) {
    if (!compactUIPopup || isNativePopupOpen) return;

    // 다시 그려져 사라진 요소를 누른 경우는 바깥 클릭이 아니다
    if (!e.target.isConnected) return;

    // user 전송 모드에서는 하단 입력줄(보내기 버튼 등)을 눌러도 닫지 않는다. 전송되면 handleMessageSent가 닫는다
    if (isUserView() && $(e.target).closest("#send_form").length) return;

    if (!$(e.target).closest(".dm-compact--popup, .dm-compact--button").length) {
        closeCompactUIPopup();
    }
}

function refreshPopupIfOpened() {
    if (!compactUIPopup) {
        return;
    }

    syncPopupByCurrentState();
}

function addCompactUIButton() {
    const ta = document.querySelector("#send_textarea");

    if (!ta) {
        setTimeout(addCompactUIButton, 1000);
        return;
    }

    if (compactUIButton) {
        compactUIButton.remove();
        compactUIButton = null;
    }

    const buttonHtml = `
        <div class="dm-compact--button interactable" title="🪄전개지시M 빠른 편집">
            <span class="dm-compact--icon">${getButtonIcon(getSettings().buttonIcon).html}</span>
        </div>
    `;

    compactUIButton = $(buttonHtml);
    $(ta).after(compactUIButton);
    syncActiveIconColor();

    const settings = getSettings();

    if (settings && settings.extensionEnabled) {
        compactUIButton.show();
    } else {
        compactUIButton.hide();
    }

    compactUIButton.on("click", showCompactUIPopup);
    applyAllPlaceholders();
}

async function initializeExtensionMenu() {
    try {
        let html;

        try {
            html = await $.get(`${extensionFolderUrl}settings.html`);
        } catch (folderError) {
            html = await $.get(`/scripts/extensions/third-party/${extensionName}/settings.html`);
        }

        $("#extensions_settings").append(html);

        updateExtensionMenuUI();

        setupExtensionMenuEventHandlers();

        console.log(`${LOG_PREFIX} 확장 메뉴 초기화 완료`);
    } catch (error) {
        console.error(`${LOG_PREFIX} 확장 메뉴 초기화 실패:`, error);
    }
}

function getSavedPrompt(scope) {
    return normalizeDirectionPromptObject(getSettings().directionPrompt)[scope] ?? "";
}

function refreshPromptEditorState() {
    SCOPE_ORDER.forEach((scope) => {
        $(`.dm-prompt-tab-btn[data-scope="${scope}"]`).toggleClass("dm-prompt-tab-btn--dirty", promptDrafts[scope] !== undefined);
    });

    // 접어 둬도 저장하지 않은 프롬프트가 있는 걸 알 수 있게
    $("#direction_prompt_section").toggleClass("dm-prompt-section--dirty", Object.keys(promptDrafts).length > 0);

    const dirty = promptDrafts[promptEditorScope] !== undefined;
    $("#direction_prompt_save").toggleClass("dm-prompt-save--dirty", dirty).prop("disabled", !dirty);
    $("#direction_prompt_revert").prop("disabled", !dirty);
}

function renderIconChoices() {
    const box = $("#direction_icon_choices");
    if (!box.length) return;

    const current = getSettings().buttonIcon;

    if (!box.children().length) {
        box.html(BUTTON_ICONS.map((icon) => `
            <button type="button" class="menu_button dm-icon-choice" data-icon="${icon.id}" title="${escapeHtml(icon.label)}" aria-label="${escapeHtml(icon.label)}">
                <span class="dm-icon-choice-glyph">${icon.html}</span>
            </button>`).join(""));
    }

    box.find(".dm-icon-choice").each(function () {
        const selected = $(this).attr("data-icon") === current;
        $(this).toggleClass("dm-icon-choice--selected", selected).attr("aria-pressed", String(selected));
    });
}

function applyButtonIcon() {
    if (!compactUIButton) return;
    compactUIButton.find(".dm-compact--icon").html(getButtonIcon(getSettings().buttonIcon).html);
}

function syncActiveIconColor() {
    const saved = getSettings().activeIconColor;
    const color = /^#[0-9a-f]{6}$/i.test(saved) ? saved : "";
    compactUIButton?.[0].style.setProperty("--dm-active-color", color);
    $("#direction_active_color").val(color || "#bb8855");
    $("#direction_active_theme").prop("checked", !color);
    $("#direction_active_custom").prop("checked", Boolean(color));
}

function updateExtensionMenuUI() {
    syncActiveIconColor();
    const settings = getSettings();

    $("#direction_manager_enabled").prop("checked", settings.extensionEnabled);
    $("#direction_chat_oneshot").prop("checked", settings.chatOneShot);
    $("#direction_hide_send_input").prop("checked", settings.hideSendInput);
    renderIconChoices();
    TAB_ORDER.forEach((tab) => {
        $(`#direction_wi_scan_${tab}`).prop("checked", isWorldInfoScanTab(tab));
        $(`#direction_background_${tab}`).prop("checked", isBackgroundTab(tab));
    });
    $("#direction_popup_font_scale").val(settings.popupFontScale);
    $("#direction_popup_font_scale_value").text(`${settings.popupFontScale}%`);
    $("#direction_popup_line_height").val(settings.popupLineHeight);
    $("#direction_popup_line_height_value").text(Number(settings.popupLineHeight).toFixed(2));

    TAB_ORDER.forEach((tab) => {
        const visible = isTabVisible(tab);
        $(`#direction_tab_visible_${tab}`).prop("checked", visible);
        $(`.dm-settings [data-tab="${tab}"]`).not("input").each(function () {
            if (visible) $(this).removeAttr("data-dm-hidden");
            else $(this).attr("data-dm-hidden", "true");
        });
    });

    if (!isScopeVisible(promptEditorScope)) {
        promptEditorScope = SCOPE_ORDER.find((scope) => isScopeVisible(scope)) || "chat";
    }

    $(".dm-prompt-tab-btn")
        .removeClass("dm-prompt-tab-btn--active")
        .filter(`[data-scope="${promptEditorScope}"]`)
        .addClass("dm-prompt-tab-btn--active");

    const draft = promptDrafts[promptEditorScope];
    $("#direction_prompt_text").val(draft !== undefined ? draft : getSavedPrompt(promptEditorScope));

    SCOPE_ORDER.forEach((scope) => {
        $(`#direction_prompt_depth_${scope}`).val(settings.promptDepth?.[scope] ?? DEFAULT_PROMPT_DEPTHS[scope]);
    });

    refreshPromptEditorState();
}

async function clearCurrentCharScopeData() {
    const key = getCurrentCharKey();

    if (!key) {
        toastr.warning("현재 캐릭터를 찾을 수 없습니다.");
        return;
    }

    const confirmed = await showNativeConfirm("캐릭터 데이터 삭제", "이 채팅방의 캐릭터 칸 저장 내용을 삭제하시겠습니까? (프리셋은 지워지지 않아요)");

    if (!confirmed) {
        return;
    }

    deleteChatEntry("chars");
    applyAllPlaceholders();
    saveAll();
    refreshPopupIfOpened();
}

async function clearAllScopeData() {
    const first = await showNativeConfirm("모든 채팅방 데이터 삭제", "모든 채팅방의 규칙·AU·캐릭터·줄거리·채팅 칸 내용을 전부 삭제합니다. 프리셋과 프롬프트·Depth 설정은 그대로예요. 되돌릴 수 없어요. 계속할까요?");

    if (!first) {
        return;
    }

    const second = await showNativeConfirm("정말 삭제할까요?", "마지막 확인이에요. 모든 채팅방에 저장된 칸 내용이 사라집니다.", { okButton: "전부 삭제", cancelButton: "취소" });

    if (!second) {
        return;
    }

    const settings = getSettings();
    const enabled = Boolean(settings.global?.direction?.enabled);

    const auEnabled = Boolean(settings.au?.direction?.enabled);

    settings.global = sanitizeScopeState({ direction: { enabled, entries: [""], activeIndex: 0 } });
    settings.globals = {};
    settings.au = sanitizeScopeState({ direction: { enabled: auEnabled, entries: [""], activeIndex: 0 } });
    settings.aus = {};
    settings.chars = {};
    settings.chats = {};
    Object.values(PLOT_STORE).forEach((storeKey) => {
        settings[storeKey] = {};
    });

    // 다른 채팅방 파일은 지금 고칠 수 없으므로, 번호를 올려서 이전에 저장된 데이터는 열 때 없는 것으로 친다
    settings.dataEpoch = (Number(settings.dataEpoch) || 0) + 1;
    metaBackupKeys().forEach((key) => writeStored(key, null));
    const md = getChatMetadataObject();
    if (md && md[META_KEY]) {
        delete md[META_KEY];
        metaDirty = true;
    }

    applyAllPlaceholders();
    saveAll();
    refreshPopupIfOpened();
    toastr.success("모든 채팅방의 저장 내용을 삭제했어요.");
}

async function clearCurrentGlobalScopeData() {
    const key = getCurrentChatKey();

    if (!key) {
        toastr.warning("현재 채팅을 찾을 수 없습니다.");
        return;
    }

    const confirmed = await showNativeConfirm("규칙 데이터 삭제", "이 채팅방의 규칙 칸을 처음 상태(★ 프리셋만 켜진 상태)로 되돌리시겠습니까? (프리셋은 지워지지 않아요)");

    if (!confirmed) {
        return;
    }

    deleteChatEntry("globals");
    applyAllPlaceholders();
    saveAll();
    refreshPopupIfOpened();
}

async function clearCurrentAuScopeData() {
    const key = getCurrentChatKey();

    if (!key) {
        toastr.warning("현재 채팅을 찾을 수 없습니다.");
        return;
    }

    const confirmed = await showNativeConfirm("AU 데이터 삭제", "이 채팅방의 AU 칸을 처음 상태(★ 프리셋만 켜진 상태)로 되돌리시겠습니까? (프리셋은 지워지지 않아요)");

    if (!confirmed) {
        return;
    }

    deleteChatEntry("aus");
    applyAllPlaceholders();
    saveAll();
    refreshPopupIfOpened();
}

async function clearCurrentChatScopeData() {
    const key = getCurrentChatKey();

    if (!key) {
        toastr.warning("현재 채팅을 찾을 수 없습니다.");
        return;
    }

    const confirmed = await showNativeConfirm("채팅 데이터 삭제", "이 채팅방의 채팅 칸 저장 내용을 삭제하시겠습니까?");

    if (!confirmed) {
        return;
    }

    deleteChatEntry("chats");
    applyAllPlaceholders();
    saveAll();
    refreshPopupIfOpened();
}

async function clearCurrentPlotScopeData() {
    const key = getCurrentChatKey();

    if (!key) {
        toastr.warning("현재 채팅을 찾을 수 없습니다.");
        return;
    }

    const confirmed = await showNativeConfirm("줄거리 데이터 삭제", "현재 채팅의 줄거리(큰 줄거리·작은 줄거리) 저장 내용을 삭제하시겠습니까?");

    if (!confirmed) {
        return;
    }

    Object.values(PLOT_STORE).forEach((storeKey) => deleteChatEntry(storeKey));

    applyAllPlaceholders();
    saveAll();
    refreshPopupIfOpened();
}

function setupExtensionMenuEventHandlers() {
    $("#direction_manager_enabled").on("change", function () {
        const isEnabled = $(this).is(":checked");
        getSettings().extensionEnabled = isEnabled;

        if (isEnabled) {
            if (compactUIButton) {
                compactUIButton.show();
            }

            applyAllPlaceholders();
        } else {
            if (compactUIButton) {
                compactUIButton.hide();

                if (compactUIPopup) {
                    closeCompactUIPopup();
                }
            }

            removeAllPlaceholders();
        }

        applySendInputVisibility();
        saveAll();
    });

    $(".dm-tab-table input[data-tab]").on("change", function () {
        const tab = String($(this).data("tab"));
        const checked = $(this).is(":checked");
        const settings = getSettings();

        if (!checked && TAB_ORDER.filter((item) => item !== tab && isTabVisible(item)).length === 0) {
            $(this).prop("checked", true);
            toastr.warning("탭은 최소 하나는 보여야 해요.");
            return;
        }

        settings.visibleTabs = { ...settings.visibleTabs, [tab]: checked };
        applySendInputVisibility();
        applyAllPlaceholders();
        saveAll();
        updateExtensionMenuUI();
        refreshPopupIfOpened();
    });

    $(".dm-tab-table input[data-wi-tab]").on("change", function () {
        const settings = getSettings();
        settings.wiScanTabs = { ...settings.wiScanTabs, [String($(this).attr("data-wi-tab"))]: $(this).is(":checked") };
        updateWorldInfoScan();
        saveAll();
    });

    $(".dm-tab-table input[data-bg-tab]").on("change", function () {
        const settings = getSettings();
        settings.backgroundTabs = { ...settings.backgroundTabs, [String($(this).attr("data-bg-tab"))]: $(this).is(":checked") };
        saveAll();
    });

    $("#direction_icon_choices").on("click", ".dm-icon-choice", function () {
        getSettings().buttonIcon = String($(this).attr("data-icon"));
        applyButtonIcon();
        renderIconChoices();
        saveAll();
    });

    $("#direction_active_color, input[name='dm_active_mode']").on("input", function () {
        getSettings().activeIconColor = this.id === "direction_active_theme" ? "" : $("#direction_active_color").val();
        syncActiveIconColor();
        saveSettingsDebounced();
    });

    $("#direction_popup_font_scale").on("input", function () {
        const settings = getSettings();
        settings.popupFontScale = clampNumber($(this).val(), POPUP_FONT_SCALE_RANGE, defaultSettings.popupFontScale);
        $("#direction_popup_font_scale_value").text(`${settings.popupFontScale}%`);
        applyPopupTypography();
        saveAll();
    });

    $("#direction_popup_line_height").on("input", function () {
        const settings = getSettings();
        settings.popupLineHeight = clampNumber($(this).val(), POPUP_LINE_HEIGHT_RANGE, defaultSettings.popupLineHeight);
        $("#direction_popup_line_height_value").text(Number(settings.popupLineHeight).toFixed(2));
        applyPopupTypography();
        saveAll();
    });

    $("#direction_popup_layout_reset").on("click", resetPopupLayout);

    $("#direction_popup_text_reset").on("click", function () {
        const settings = getSettings();
        settings.popupFontScale = defaultSettings.popupFontScale;
        settings.popupLineHeight = defaultSettings.popupLineHeight;
        applyPopupTypography();
        updateExtensionMenuUI();
        saveAll();
    });

    $("#direction_hide_send_input").on("change", function () {
        const on = $(this).is(":checked");

        getSettings().hideSendInput = on;
        applySendInputVisibility();
        refreshPopupIfOpened();
        saveAll();
    });

    $("#direction_chat_oneshot").on("change", function () {
        getSettings().chatOneShot = $(this).is(":checked");
        saveAll();
    });

    $(".dm-prompt-tab-btn").on("click", function () {
        promptEditorScope = String($(this).data("scope"));
        updateExtensionMenuUI();
    });

    $("#direction_prompt_text").on("input", function () {
        const value = String($(this).val() ?? "");

        if (value === getSavedPrompt(promptEditorScope)) {
            delete promptDrafts[promptEditorScope];
        } else {
            promptDrafts[promptEditorScope] = value;
        }

        refreshPromptEditorState();
    });

    $("#direction_prompt_save").on("click", function () {
        const draft = promptDrafts[promptEditorScope];

        if (draft === undefined) return;

        const settings = getSettings();
        settings.directionPrompt = normalizeDirectionPromptObject(settings.directionPrompt);
        settings.directionPrompt[promptEditorScope] = draft;
        delete promptDrafts[promptEditorScope];
        saveAll();
        refreshPromptEditorState();
        toastr.success("프롬프트를 저장했어요.");
    });

    $("#direction_prompt_revert").on("click", function () {
        delete promptDrafts[promptEditorScope];
        updateExtensionMenuUI();
    });

    const bindScopeDepthInput = (scope, elementId) => {
        $(elementId).on("input", function () {
            const value = parseInt(String($(this).val()), 10);
            const settings = getSettings();
            settings.promptDepth = normalizePromptDepth(settings.promptDepth);
            settings.promptDepth[scope] = Number.isNaN(value) ? DEFAULT_PROMPT_DEPTHS[scope] : value;
            saveAll();
        });
    };

    SCOPE_ORDER.forEach((scope) => {
        bindScopeDepthInput(scope, `#direction_prompt_depth_${scope}`);
    });

    $("#direction_reset_prompt").on("click", async function () {
        const confirmed = await showNativeConfirm("기본값으로 초기화", "모든 범위의 프롬프트와 삽입 위치(Depth)를 기본값으로 되돌립니다. 저장해 둔 내용(프리셋, 각 채팅방 내용)은 그대로예요. 계속할까요?");

        if (!confirmed) return;

        const settings = getSettings();
        settings.directionPrompt = { ...DEFAULT_DIRECTION_PROMPTS };
        settings.promptDepth = { ...DEFAULT_PROMPT_DEPTHS };
        promptDrafts = {};
        updateExtensionMenuUI();
        saveAll();
    });

    $("#direction_clear_global").on("click", clearCurrentGlobalScopeData);
    $("#direction_clear_au").on("click", clearCurrentAuScopeData);
    $("#direction_clear_all").on("click", clearAllScopeData);
    $("#direction_clear_char").on("click", clearCurrentCharScopeData);
    $("#direction_clear_chat").on("click", clearCurrentChatScopeData);
    $("#direction_clear_plot").on("click", clearCurrentPlotScopeData);
}

function handleContextChanged() {
    const restored = restoreMetaBackup();
    pruneMetaBackups();
    const migrated = migrateLegacyChatData();
    const synced = syncPresetEntries();

    if (restored || migrated || synced) {
        saveAll();
    }

    applySendInputVisibility();
    applyAllPlaceholders();
    refreshPopupIfOpened();
}

// {{char}}·{{user}} 등 실리태번 매크로를 실제 값으로 바꾼다 (이 시점엔 ST가 이미 치환을 끝낸 뒤라 직접 해야 한다)
function substituteMacros(text) {
    const context = getContext();

    try {
        if (typeof context?.substituteParams === "function") {
            return context.substituteParams(text);
        }
    } catch (error) {
        console.warn(`${LOG_PREFIX} 매크로 치환 실패:`, error);
    }

    return text
        .replace(/\{\{char\}\}/gi, () => context?.name2 || "")
        .replace(/\{\{user\}\}/gi, () => context?.name1 || "");
}

// 실제로 들어갈 프롬프트 목록 (주입과 미리보기가 함께 쓴다)
function buildInjections() {
    const settings = getSettings();
    const templates = normalizeDirectionPromptObject(settings.directionPrompt);
    const injections = [];

    SCOPE_ORDER.forEach((scope) => {
        const value = getInjectionPlaceholder(scope, "direction");

        if (!isValidEnabledContent(value)) {
            return;
        }

        const template = templates[scope];

        if (!template || template.trim() === "") {
            return;
        }

        const rawContent = value.content.trim();
        const processedPrompt = substituteMacros(template.replace(/\{\{direction\}\}/g, () => rawContent));

        injections.push({
            scope,
            rawContent,
            depth: getScopeDepth(scope),
            content: processedPrompt,
        });
    });

    return injections;
}

// ── 채팅 칸 1회용 모드 ──
// 응답을 받으면 휴지통 버튼을 대신 눌러 준다: 그 응답에 쓰인 채팅 칸 내용을 바로 비운다.
// 지운 내용은 스와이프·재생성 때도 들어가지 않고, 필요하면 ←로 되살린다.
const ONE_SHOT_CONSUMING_TYPES = new Set(["normal", "swipe", "regenerate", "continue"]);
// 지금 생성 중인 응답에 들어간 채팅 칸 내용 { chatKey, content }
let pendingOneShot = null;
// 방금 비운 채팅 칸 { chatKey, content }. 도구 호출 단계였다면 되돌린다
let lastOneShotClear = null;

function oneShotLog(...args) {
    console.info(`${LOG_PREFIX} [1회용]`, ...args);
}

function clearScopeContent(scope) {
    const scoped = ensureScopedSettings(scope);
    if (!scoped) return false;

    const value = sanitizePlaceholderValue(scoped.direction);
    value.entries.push("");
    capEntries(value.entries);
    value.activeIndex = value.entries.length - 1;
    value.content = "";
    scoped.direction = sanitizePlaceholderValue(value);
    return true;
}

function handleGenerationStarted(type, _options, dryRun) {
    // 월드인포 검사는 생성이 시작된 뒤에 돌아가므로, 직전에 한 번 더 최신 내용으로 맞춘다
    updateWorldInfoScan();

    if (dryRun) return;

    // 요약 등 백그라운드 생성은 응답이 아니므로 건드리지 않는다
    if (ONE_SHOT_CONSUMING_TYPES.has(type || "normal")) {
        pendingOneShot = null;
        lastOneShotClear = null;
    }
}

function markChatDirectionUsed() {
    if (!getSettings().chatOneShot) return;

    const state = getScopedPlaceholder("chat", "direction");
    const chatKey = getCurrentChatKey();

    if (state && chatKey) {
        pendingOneShot = { chatKey, content: state.content, before: replySignature() };
        oneShotLog("이번 응답에 채팅 칸이 들어감. 응답이 끝나면 비울 예정");
    }
}

// 마지막 메시지 상태. 생성이 끝났을 때 실제로 새 응답이 생겼는지 확인하는 데 쓴다
function replySignature() {
    const chat = getContext()?.chat;
    const last = Array.isArray(chat) ? chat[chat.length - 1] : null;
    if (!last) return "";
    return `${chat.length}|${last.is_user ? "u" : "a"}|${last.swipe_id ?? 0}|${String(last.mes ?? "")}`;
}

function hasNewReply(before) {
    const chat = getContext()?.chat;
    const last = Array.isArray(chat) ? chat[chat.length - 1] : null;
    return Boolean(last && !last.is_user && String(last.mes ?? "").trim() && replySignature() !== before);
}

// 응답이 끝나면 휴지통 버튼을 대신 누른다.
// 보통은 MESSAGE_RECEIVED로 처리하고, 그걸 놓쳤을 때는 GENERATION_ENDED에서 새 응답이 실제로 생겼을 때만 처리한다.
function consumeOneShot(source, requireNewReply = false) {
    const pending = pendingOneShot;
    if (!pending) return;

    if (requireNewReply && !hasNewReply(pending.before)) {
        pendingOneShot = null;
        oneShotLog("새 응답이 없어서(오류·중단) 남겨 둠");
        return;
    }

    pendingOneShot = null;

    if (!getSettings().chatOneShot) return;

    if (getCurrentChatKey() !== pending.chatKey) {
        oneShotLog("채팅방이 바뀌어서 건너뜀");
        return;
    }

    const state = getScopedPlaceholder("chat", "direction");

    if (!state || !state.content.trim()) return;

    if (state.content !== pending.content) {
        oneShotLog("생성 중에 채팅 칸을 고쳐서 남겨 둠");
        return;
    }

    clearScopeContent("chat");
    lastOneShotClear = pending;
    applyAllPlaceholders();
    saveAll();
    refreshPopupIfOpened();
    oneShotLog(`채팅 칸을 비움 (${source})`);
}

// 모델이 도구를 부르면 진짜 답변은 그다음 요청에서 나온다. 도구 단계에서 비운 채팅 칸을 되돌려 최종 답변에도 들어가게 한다.
function handleToolCallsPerformed() {
    const cleared = lastOneShotClear;
    lastOneShotClear = null;
    if (!cleared || getCurrentChatKey() !== cleared.chatKey) return;

    const scoped = ensureScopedSettings("chat");
    const value = sanitizePlaceholderValue(scoped?.direction);
    const lastIndex = value.entries.length - 1;

    // 그사이 사용자가 새로 썼거나 ←로 옮겼으면 그대로 둔다
    if (!scoped || value.content !== "" || value.activeIndex !== lastIndex || value.entries[lastIndex - 1] !== cleared.content) return;

    value.entries.pop();
    value.activeIndex = lastIndex - 1;
    scoped.direction = sanitizePlaceholderValue(value);
    applyAllPlaceholders();
    saveAll();
    refreshPopupIfOpened();
    oneShotLog("도구 호출 단계라서 채팅 칸을 되돌림. 최종 답변 뒤에 비울 예정");
}

function handleMessageReceived() {
    consumeOneShot("응답 받음");
}

function handleGenerationEnded() {
    consumeOneShot("생성 끝남", true);
}

// ── 백그라운드 요청 (번역·요약 등 다른 확장이 뒤에서 AI를 부르는 것) ──
// 프롬프트를 끼우는 시점에는 어떤 요청인지 알 수 없다. 전송 직전 이벤트에는 종류(type)가 있고 백그라운드 요청은 모두 "quiet"이므로,
// 거기서 설정에서 켜지 않은 탭을 도로 뺀다.
let injectedScopes = new Map();

function isBackgroundTab(tab) {
    return getSettings().backgroundTabs?.[tab] === true;
}

function handleRequestReady(data) {
    if (!Array.isArray(data?.messages)) return;

    const scopeOf = (message) => (message?.role === "system" ? injectedScopes.get(message.content) : undefined);

    if (data.type === "quiet") {
        data.messages = data.messages.filter((message) => {
            const scope = scopeOf(message);
            return !scope || isBackgroundTab(scopeToTab(scope));
        });
        return;
    }

    if (ONE_SHOT_CONSUMING_TYPES.has(data.type || "normal") && data.messages.some((message) => scopeOf(message) === "chat")) {
        markChatDirectionUsed();
    }
}

function injectDirectionPrompt(eventData) {
    const settings = getSettings();

    if (!settings.extensionEnabled) {
        return;
    }

    const messages = eventData.chat || eventData.messages;

    if (!messages || !Array.isArray(messages)) {
        return;
    }

    const injections = buildInjections();

    if (injections.length === 0) {
        return;
    }

    if (!eventData.dryRun) {
        injectedScopes = new Map(injections.map((item) => [item.content, item.scope]));
    }

    // 깊은 것(앞쪽)부터 삽입하고, 이미 끼운 개수만큼 인덱스를 보정한다
    const originalLength = messages.length;
    let inserted = 0;

    injections
        .slice()
        .sort((a, b) => b.depth - a.depth)
        .forEach(({ depth, content }) => {
            let index = Math.max(originalLength - depth, 0) + inserted;
            // 도구 호출과 그 결과는 붙어 있어야 하므로, 사이에 걸리면 도구 호출 앞으로 옮긴다
            while (index > 0 && messages[index]?.role === "tool") index -= 1;
            messages.splice(index, 0, { role: "system", content });
            inserted += 1;
        });
}

// ── 프롬프트 미리보기 (팝업 제목 꾹 누르기) ──
const SCOPE_DISPLAY_NAMES = {
    global: "📜 규칙",
    au: "🌐 AU",
    char: "🎭 캐릭터",
    plotMain: "📖 큰 줄거리",
    plotNext: "🎬 작은 줄거리",
    chat: "🗨️ 채팅",
};

async function countTokens(text) {
    const context = getContext();

    try {
        if (typeof context?.getTokenCountAsync === "function") {
            return { count: await context.getTokenCountAsync(text), estimated: false };
        }

        if (typeof context?.getTokenCount === "function") {
            return { count: context.getTokenCount(text), estimated: false };
        }
    } catch (error) {
        console.warn(`${LOG_PREFIX} 토큰 계산 실패:`, error);
    }

    return { count: Math.ceil(text.length / 3), estimated: true };
}

async function showPromptPreview() {
    const settings = getSettings();
    // 고치는 중인 내용도 바로 보이게 먼저 반영
    if (compactUIApplyDebounceTimer) {
        commitDirectionContentNow(getPopupCurrentPlaceholder());
    }

    const items = buildInjections().sort((a, b) => b.depth - a.depth);
    const counts = await Promise.all(items.map((item) => countTokens(item.content)));
    const total = counts.reduce((sum, item) => sum + item.count, 0);
    const approx = counts.some((item) => item.estimated) ? "≈" : "";

    const notes = [];
    if (!settings.extensionEnabled) notes.push("⚠️ 확장이 꺼져 있어서 지금은 아무것도 들어가지 않아요.");
    if (settings.chatOneShot) notes.push("🗨️ 채팅 칸은 1회용이에요. 응답을 받으면 바로 비워져요.");

    const sections = items.map((item, index) => `
        <div class="dm-preview--section">
            <div class="dm-preview--section-head">
                <span class="dm-preview--section-name">${escapeHtml(SCOPE_DISPLAY_NAMES[item.scope] || item.scope)}</span>
                <span class="dm-preview--section-meta">Depth ${item.depth} · ${approx}${counts[index].count} 토큰</span>
            </div>
            <pre class="dm-preview--section-body">${escapeHtml(item.content)}</pre>
        </div>`).join("");

    const html = `
        <div class="dm-preview">
            <div class="dm-preview--summary">
                <b>${items.length}개 섹션 · 합계 ${approx}${total} 토큰</b>
                <span>프롬프트에 들어가는 순서(Depth가 큰 것 = 앞쪽)</span>
            </div>
            ${notes.map((note) => `<div class="dm-preview--note">${escapeHtml(note)}</div>`).join("")}
            ${sections || '<div class="dm-preview--empty">지금 켜져 있고 내용이 있는 칸이 없어요.</div>'}
        </div>`;

    isNativePopupOpen = true;

    try {
        if (typeof Popup.show.text === "function") {
            await Popup.show.text("🪄 프롬프트 미리보기", html, { wide: true, allowVerticalScrolling: true });
        } else {
            await Popup.show.confirm("🪄 프롬프트 미리보기", html);
        }
    } finally {
        isNativePopupOpen = false;
    }
}

jQuery(async () => {
    await loadSettings();
    applySendInputVisibility();
    applyAllPlaceholders();

    await initializeExtensionMenu();

    addCompactUIButton();

    eventSource.on(event_types.CHAT_COMPLETION_PROMPT_READY, injectDirectionPrompt);
    eventSource.on(event_types.CHAT_COMPLETION_SETTINGS_READY, handleRequestReady);
    eventSource.on(event_types.CHAT_CHANGED, handleContextChanged);

    if (event_types.TOOL_CALLS_PERFORMED) {
        eventSource.on(event_types.TOOL_CALLS_PERFORMED, handleToolCallsPerformed);
    }

    if (event_types.GENERATION_STARTED) {
        eventSource.on(event_types.GENERATION_STARTED, handleGenerationStarted);
    }

    if (event_types.MESSAGE_RECEIVED) {
        eventSource.on(event_types.MESSAGE_RECEIVED, handleMessageReceived);
    }

    if (event_types.GENERATION_ENDED) {
        eventSource.on(event_types.GENERATION_ENDED, handleGenerationEnded);
    }

    if (event_types.MESSAGE_SENT) {
        eventSource.on(event_types.MESSAGE_SENT, handleMessageSent);
    }

    if (event_types.APP_READY) {
        eventSource.on(event_types.APP_READY, handleContextChanged);
    }
});
