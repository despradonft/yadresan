"use client";
import { BringToFront, Copy, Dices, Download, Eye, EyeOff, Film, ImagePlus, Music, Pause, Play, Plus, Redo2, RotateCcw, SendToBack, Share2, Shuffle, Trash2, Undo2, X } from "lucide-react";
import { type RefObject, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { deleteCardTemplateAction, saveCardTemplateAction } from "@/app/(app)/actions";
import { ActionButton, ActionForm, CheckboxField, Field, NativeSelect, SubmitButton } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FilePick } from "@/components/file-pick";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { buildCardSvg, cardTitle, LETTER_LOOKS, LETTER_PALETTES, type LetterPalette, GREETINGS, pickCard, renderTemplate, toPersianDigits, type BgFilter, type CardData, type CardLayout, type CardSticker, type CardTextBox, type Relation, type Tone, calendarMonthLength, gregorianToJalali, nextOn, relationGroup, weekdayFromSaturday } from "@/core/index.ts";
import { num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { confetti } from "@/lib/confetti";
import { rasterize, toDataUrl } from "@/lib/card-raster";
import { useT } from "@/lib/i18n/client";
import { renderTune, TUNES, tuneLength, type TuneId } from "@/lib/tunes";
import { STICKER_PACKS, stickerSrc, WISHES, type Wish } from "./sticker-packs";
import { dieCutImage, FX, playScene, recordVideo, videoType, type Fx, type Scene } from "./video";
import type { CardTemplate } from "@/types/domain";

type Tpl = CardTemplate & { background_url: string };
type Music = TuneId | "none" | "custom";
const tuneCache = new Map<TuneId, Promise<AudioBuffer>>();
const tuneBuffer = (id: TuneId) => { let p = tuneCache.get(id); if (!p) tuneCache.set(id, (p = renderTune(id))); return p; };
type Person = { id: string; name: string; age: number | null; month: number; relation: Relation; tone: Tone };

async function renderPng(tpl: Tpl, bgHref: string, layout: CardLayout, data: CardData, rtl: boolean, story = false): Promise<Blob> {
  const canvas = await rasterize(tpl, bgHref, layout, data, rtl);
  const out = story ? toStory(canvas, canvas.getContext("2d")!) : canvas;
  return new Promise((resolve, reject) => out.toBlob((b) => (b ? resolve(b) : reject(new Error("png"))), "image/png"));
}

const ENTRANCE: CardTextBox["bind"][] = ["title", "name", "age", "message"];

/** The card split into layers for the video: art (with photo slot), each text box alone, and the stickers. */
async function buildScene(tpl: Tpl, bgHref: string, layout: CardLayout, data: CardData, rtl: boolean, story: boolean, seconds: number, fx: Fx): Promise<Scene> {
  const plain = { ...data, photo: null, stickers: [] };
  const hideAge = !!data.photo && layout.photo?.hideAge;
  const boxes = (layout.text ?? []).filter((b) => !(b.bind === "age" && hideAge)).sort((a, b) => ENTRANCE.indexOf(a.bind) - ENTRANCE.indexOf(b.bind));
  const [bg, layers, stickers] = await Promise.all([
    rasterize(tpl, bgHref, { ...layout, text: [] }, { ...data, stickers: [] }, rtl),
    Promise.all(boxes.map(async (b) => ({ img: await rasterize(tpl, "", { text: [b] }, plain, rtl), x: b.x, y: b.y, pulse: b.bind === "name" }))),
    Promise.all((data.stickers ?? []).map(async (k) => {
      if (k.text) {
        // Lettering: drawn upright in the middle of a card-sized layer, then cut out around it.
        const S = Math.round(k.size * 1.6), cx = tpl.width / 2, cy = tpl.height / 2;
        const full = await rasterize(tpl, "", {}, { ...plain, stickers: [{ ...k, x: cx, y: cy, rot: 0 }] }, rtl);
        const c = Object.assign(document.createElement("canvas"), { width: S, height: S });
        c.getContext("2d")!.drawImage(full, cx - S / 2, cy - S / 2, S, S, 0, 0, S, S);
        return { img: c, k, scale: S / k.size };
      }
      const img = new Image(); img.src = await toDataUrl(k.href); await img.decode(); return k.outline ? { ...dieCutImage(img, k.size), k } : { img, k }; })),
  ]);
  return { cardW: tpl.width, cardH: tpl.height, story, bg, boxes: layers, stickers, seconds, fx };
}

/** 9:16 for stories and statuses: the card in the middle, its top and bottom edge colors carried out to fill. */
function toStory(card: HTMLCanvasElement, ctx: CanvasRenderingContext2D): HTMLCanvasElement {
  const { width: w, height: h } = card;
  const H = Math.round((w * 16) / 9);
  if (H <= h) return card;
  const px = (y: number) => { const [r, g, b] = ctx.getImageData(Math.floor(w / 2), y, 1, 1).data; return `rgb(${r},${g},${b})`; };
  const s = Object.assign(document.createElement("canvas"), { width: w, height: H });
  const c = s.getContext("2d")!;
  const top = Math.floor((H - h) / 2);
  c.fillStyle = px(2);
  c.fillRect(0, 0, w, top + 1);
  c.fillStyle = px(h - 3);
  c.fillRect(0, top + h - 1, w, H - top - h + 1);
  c.drawImage(card, 0, top);
  return s;
}

/** The user's photo, scaled down so the card SVG stays light. */
function readPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 800 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = Object.assign(document.createElement("canvas"), { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) });
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL("image/jpeg", 0.88));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

type Bind = "title" | "name" | "message";
type Font = "Lalezar" | "Vazirmatn";
type Edits = { colors: Partial<Record<Bind, string>>; scale: { name: number; message: number }; dy: number; shadow: boolean; font: Font; filter: BgFilter | null; hide: { title: boolean; message: boolean; age: boolean } };
const NO_EDITS: Edits = { colors: {}, scale: { name: 1, message: 1 }, dy: 0, shadow: false, font: "Lalezar", filter: null, hide: { title: false, message: false, age: false } };
const FILTERS: BgFilter[] = ["warm", "mono", "vivid", "fade"];
// Lalezar has one weight; headline, name and age numerals use it, the message stays in Vazirmatn for readability.
const DISPLAY: CardTextBox["bind"][] = ["title", "name", "age"];

// Fluent Emoji (MIT), copied into public/stickers by scripts/illustrations.mjs.
const CATS = ["all", "month", "friendly", "formal", "funny", "romantic", "mine"] as const;
type Cat = (typeof CATS)[number];
const inCat = (x: Tpl, c: Cat) => c === "all" || (c === "mine" ? !!x.user_id : c === "month" ? !!x.month : !x.month && !x.user_id && x.tone === c);

/** Photo cards: the photo fills the card, a dark fade at the bottom carries light text, the age sits in a badge. */
function fullPhotoLayout(w: number, h: number): CardLayout {
  const x = w / 2;
  return {
    scrim: true,
    text: [
      { bind: "age", x: w - 150, y: 200, size: 96, color: "#ffffff", weight: 900, align: "center", badge: "#ce2854" },
      { bind: "title", x, y: Math.round(h * 0.7), size: 56, color: "#ffd27a", weight: 700, align: "center", shadow: true },
      { bind: "name", x, y: Math.round(h * 0.795), size: 124, color: "#ffffff", weight: 900, align: "center", maxWidth: w - 200, lines: 1, shadow: true },
      { bind: "message", x, y: Math.round(h * 0.865), size: 38, color: "#f3f3f3", weight: 400, align: "center", maxWidth: w - 240, lines: 3, shadow: true },
    ],
  };
}

/** The template's layout with the user's tweaks: colors, sizes, a vertical shift and hidden fields. */
function applyEdits(layout: CardLayout, e: Edits): CardLayout {
  return {
    ...layout,
    bgFilter: e.filter ?? undefined,
    text: (layout.text ?? [])
      .filter((b) => !(b.bind === "title" || b.bind === "message" || b.bind === "age") || !e.hide[b.bind])
      .map((b) => ({
        ...b,
        color: e.colors[b.bind as Bind] ?? b.color,
        size: Math.round(b.size * (b.bind === "name" || b.bind === "message" ? e.scale[b.bind] : 1)),
        y: b.bind === "age" ? b.y : b.y + e.dy,
        shadow: b.shadow || (e.shadow && b.bind !== "age"),
        // Built-in templates are already Lalezar; choosing Vazirmatn puts back its heavy weights.
        ...(DISPLAY.includes(b.bind) && (e.font === "Lalezar" ? { font: "Lalezar", weight: 400 } : b.font === "Lalezar" ? { font: "Vazirmatn", weight: b.bind === "title" ? 700 : 900 } : {})),
      })),
  };
}

const randInt = (n: number) => Math.floor(Math.random() * n);

// Invitation cards: the same studio, with the headline and text written from these fields.
const INVITES = ["birthday", "wedding", "graduation", "farewell", "baby", "party", "other"] as const;
type Invite = { occasion: (typeof INVITES)[number]; y: number; m: number; d: number; time: string; place: string; note: string };

export function CardStudio({ templates, people, initialPersonId, sender }: { templates: Tpl[]; people: Person[]; initialPersonId?: string; sender?: string | null }) {
  const { t, locale } = useT();
  const initial = people.find((x) => x.id === initialPersonId);
  const [tplId, setTplId] = useState((initial && pickCard(templates, initial.tone, initial.id, initial.month)?.id) ?? templates[0]?.id ?? "");
  const [personId, setPersonId] = useState(initial?.id ?? "");
  const [name, setName] = useState(initial?.name ?? t.cards.sampleName);
  const [title, setTitle] = useState(cardTitle(locale, initial?.tone ?? "friendly"));
  const [textIdx, setTextIdx] = useState(0);
  // Texts that fit the person: same tone, their relation or general; no {age} when the age is unknown.
  const textsFor = (p?: Person) => GREETINGS.filter((g) => g.locale === locale && g.tone === (p?.tone ?? "friendly") && (!g.relation || (!!p && (g.relation === p.relation || g.relation === relationGroup(p.relation)))) && (p?.age != null || !g.body.includes("{age}")));
  const textOf = (p: Person | undefined, i: number) => {
    const list = textsFor(p);
    return list.length ? renderTemplate(list[i % list.length].body, { name: p?.name ?? t.cards.sampleName, age: p?.age, sender }, locale) : t.cards.sampleMessage;
  };
  const [message, setMessage] = useState(initial ? textOf(initial, 0) : t.cards.sampleMessage);
  const person = people.find((x) => x.id === personId);
  const [age, setAge] = useState(initial?.age == null ? "" : locale === "fa" ? toPersianDigits(initial.age) : String(initial.age));
  const tpl = templates.find((x) => x.id === tplId);
  const rtl = locale === "fa";
  const cal = rtl ? "jalali" : "gregorian";
  const [kind, setKind] = useState<"greeting" | "invite">("greeting");
  const [inv, setInv] = useState<Invite | null>(null);
  const inviteText = (v: Invite) => [
    `${t.weekdaysLong[weekdayFromSaturday(cal, v)]} ${num(v.d, locale)} ${(rtl ? t.jalaliMonths : t.gregorianMonths)[v.m - 1]}`,
    v.time && t.cards.inviteAt.replace("{t}", num(v.time, locale)),
    v.place.trim(),
    v.note.trim(),
  ].filter(Boolean).join("\n");
  const [edits, setEdits] = useState<Edits>(NO_EDITS);
  const [photo, setPhoto] = useState<string | null>(null);
  const [story, setStory] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const [fullPhoto, setFullPhoto] = useState(false);
  const [stickers, setStickers] = useState<CardSticker[]>([]);
  // Undo history: changes less than 600 ms apart (a drag, a slider) count as one step.
  type Snap = { stickers: CardSticker[]; edits: Edits; photo: string | null; fullPhoto: boolean; tplId: string; personId: string; name: string; title: string; message: string; age: string; kind: "greeting" | "invite"; inv: Invite | null };
  // Stacks live in refs (touched only in handlers); `hist` holds their sizes for rendering the buttons.
  const past = useRef<Snap[]>([]);
  const future = useRef<Snap[]>([]);
  const now = useRef<Snap | null>(null);
  const [hist, setHist] = useState({ undo: 0, redo: 0 });
  useEffect(() => { now.current = { stickers, edits, photo, fullPhoto, tplId, personId, name, title, message, age, kind, inv }; });
  const burst = useRef<ReturnType<typeof setTimeout>>(undefined);
  const syncHist = () => setHist({ undo: past.current.length, redo: future.current.length });
  const remember = () => {
    if (!burst.current && now.current) { past.current = [...past.current.slice(-29), now.current]; future.current = []; syncHist(); }
    clearTimeout(burst.current);
    burst.current = setTimeout(() => (burst.current = undefined), 600);
  };
  const editStickers = (f: (ks: CardSticker[]) => CardSticker[]) => { remember(); setStickers(f); };
  const editEdits: typeof setEdits = (v) => { remember(); setEdits(v); };
  const editPhoto: typeof setPhoto = (v) => { remember(); setPhoto(v); };
  const editFull: typeof setFullPhoto = (v) => { remember(); setFullPhoto(v); };
  // Moves one step from one stack to the other, keeping the current state on the far side.
  const step = (from: RefObject<Snap[]>, to: RefObject<Snap[]>) => {
    const s = from.current.pop();
    if (!s || !now.current) return;
    to.current.push(now.current);
    clearTimeout(burst.current);
    burst.current = undefined;
    setStickers(s.stickers); setEdits(s.edits); setPhoto(s.photo); setFullPhoto(s.fullPhoto); setTplId(s.tplId);
    setPersonId(s.personId); setName(s.name); setTitle(s.title); setMessage(s.message); setAge(s.age); setKind(s.kind); setInv(s.inv);
    setSel(null);
    syncHist();
  };
  const editInvite = (patch: Partial<Invite>) => {
    if (!inv) return;
    remember();
    const v = { ...inv, ...patch };
    setInv(v);
    setMessage(inviteText(v));
    if (patch.occasion) setTitle(t.cards.inviteTitles[v.occasion]);
  };
  const switchKind = (k: "greeting" | "invite") => {
    if (k === kind) return;
    remember();
    setKind(k);
    if (k === "greeting") { setTitle(cardTitle(locale, person?.tone ?? "friendly")); setTextIdx(0); setMessage(textOf(person, 0)); return; }
    const n = new Date();
    n.setDate(n.getDate() + 7); // a week ahead is a sensible first guess
    const g = { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() };
    const v: Invite = inv ?? { occasion: "birthday", ...(rtl ? gregorianToJalali(g) : g), time: "19:00", place: "", note: t.cards.inviteNoteDefault };
    setInv(v);
    setTitle(t.cards.inviteTitles[v.occasion]);
    setMessage(inviteText(v));
  };
  const pickDay = (m: number, d: number) => { const n = new Date(); editInvite(nextOn(cal, { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() }, m, d)); };
  const undo = () => step(past, future);
  const redo = () => step(future, past);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).closest("input,textarea,[contenteditable]")) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
      else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); redo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const [cat, setCat] = useState<Cat>("all");
  const [pack, setPack] = useState("wishes");
  const [dieCut, setDieCut] = useState(true);
  const [music, setMusic] = useState<Music>("hb-piano");
  const [song, setSong] = useState<AudioBuffer | null>(null);
  const [playing, setPlaying] = useState<Music | null>(null);
  const [rec, setRec] = useState<number | null>(null);
  const [video, setVideo] = useState<{ url: string; file: File } | null>(null);
  const [videoErr, setVideoErr] = useState<"failed" | "left" | null>(null);
  const [fx, setFx] = useState<Fx>("confetti");
  const [live, setLive] = useState(false);
  const liveCanvas = useRef<HTMLCanvasElement>(null);
  const liveStop = useRef<(() => void) | null>(null);
  const liveRun = useRef(0); // bumps on every start/stop, so a preview still loading can tell it was cancelled
  useEffect(() => () => liveStop.current?.(), []);
  const player = useRef<{ ac: AudioContext; src: AudioBufferSourceNode } | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ i: number; dx: number; dy: number } | { startY: number; dy0: number } | null>(null);
  // false on the server, real value after hydration (sharing files needs the Web Share API, mostly phones)
  const canShare = useSyncExternalStore(() => () => {}, () => typeof navigator.canShare === "function", () => false);
  // Colors belong to a template's palette, so they reset when the template changes; the rest carries over.
  const chooseTpl = (id: string) => { remember(); setTplId(id); editEdits((e) => ({ ...e, colors: {} })); };
  const photoCard = fullPhoto && !!photo;
  const layout = useMemo(() => {
    if (!tpl) return undefined;
    const base = photoCard ? fullPhotoLayout(tpl.width, tpl.height) : tpl.layout;
    // a template's own words ("born in Azar") belong to greetings, not to an invitation
    return applyEdits(kind === "invite" ? { ...base, text: base.text?.filter((b) => b.bind !== "custom") } : base, edits);
  }, [tpl, edits, photoCard, kind]);
  // On a photo card the photo is the background, not the round slot.
  const bgHref = photoCard ? photo! : tpl?.background_url ?? "";
  const placed = useMemo(() => stickers.map((k) => ({ ...k, outline: dieCut })), [stickers, dieCut]);
  const data: CardData = { name, message, age, title, photo: photoCard ? null : photo, stickers: placed };
  const colorOf = (b: Bind) => edits.colors[b] ?? tpl?.layout.text?.find((x) => x.bind === b)?.color ?? "#000000";

  const svg = useMemo(
    () => tpl && layout && buildCardSvg({ width: tpl.width, height: tpl.height, layout, data: { name, message, age, title, photo: photoCard ? null : photo, stickers: placed }, backgroundHref: bgHref, rtl }),
    [tpl, layout, name, message, age, title, photo, photoCard, placed, bgHref, rtl],
  );
  const share = async () => {
    if (!tpl || !layout) return;
    const file = new File([await renderPng(tpl, bgHref, layout, data, rtl, story)], `card-${name}.png`, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) { confetti(); await navigator.share({ files: [file], text: message }).catch(() => {}); }
  };
  const download = async () => {
    if (!tpl || !layout) return;
    const url = URL.createObjectURL(await renderPng(tpl, bgHref, layout, data, rtl, story));
    Object.assign(document.createElement("a"), { href: url, download: `card-${name}.png` }).click();
    confetti();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const stopPreview = () => { player.current?.src.stop(); player.current?.ac.close(); player.current = null; setPlaying(null); };
  const bufferOf = async (m: Music) => (m === "none" ? null : m === "custom" ? song : tuneBuffer(m));
  // Tapping a tune selects it and plays it; tapping the playing one stops it.
  const pickMusic = async (m: Music, buf?: AudioBuffer | null) => {
    setMusic(m);
    if (live) { if (m !== "custom" || buf) startLive(m, fx); return; }
    const wasPlaying = playing === m;
    stopPreview();
    const b = buf ?? (await bufferOf(m));
    if (wasPlaying || !b) return;
    const ac = new AudioContext();
    const src = Object.assign(ac.createBufferSource(), { buffer: b });
    src.connect(ac.destination);
    src.onended = () => { if (player.current?.src === src) stopPreview(); };
    src.start();
    player.current = { ac, src };
    setPlaying(m);
  };
  const loadSong = async (f: File) => {
    const ac = new AudioContext();
    try {
      const b = await ac.decodeAudioData(await f.arrayBuffer());
      setSong(b);
      await pickMusic("custom", b);
    } catch { setVideoErr("failed"); } finally { ac.close(); }
  };
  // The scene as currently set up, with its music; as long as the music (a chosen song is cut at 15 s), 8 s silent.
  const sceneNow = async (m: Music, f: Fx) => {
    const audio = await bufferOf(m);
    const seconds = m === "none" || !audio ? 8 : m === "custom" ? Math.min(audio.duration, 15) : tuneLength(m as TuneId);
    return { scene: await buildScene(tpl!, bgHref, layout!, data, rtl, story, seconds, f), audio };
  };
  const stopLive = () => { liveRun.current++; liveStop.current?.(); liveStop.current = null; setLive(false); };
  // Live preview: the same animation and music, looping on screen, nothing recorded.
  const startLive = async (m: Music, f: Fx) => {
    if (!tpl || !layout) return;
    stopPreview();
    liveStop.current?.();
    liveStop.current = null;
    const run = ++liveRun.current;
    setLive(true);
    const { scene, audio } = await sceneNow(m, f);
    if (run === liveRun.current && liveCanvas.current) liveStop.current = playScene(liveCanvas.current, scene, audio);
  };
  const chooseFx = (f: Fx) => { setFx(f); if (live) startLive(music, f); };
  const makeVideo = async () => {
    if (!tpl || !layout || rec != null) return;
    stopPreview();
    stopLive();
    setVideoErr(null);
    setRec(0);
    try {
      const { scene, audio } = await sceneNow(music, fx);
      const { blob, ext } = await recordVideo(scene, audio, setRec);
      if (video) URL.revokeObjectURL(video.url);
      setVideo({ url: URL.createObjectURL(blob), file: new File([blob], `birthday-${name}.${ext}`, { type: blob.type }) });
      confetti();
    } catch (e) { setVideoErr(e instanceof Error && e.message === "left" ? "left" : "failed"); } finally { setRec(null); }
  };
  const saveVideo = () => video && Object.assign(document.createElement("a"), { href: video.url, download: video.file.name }).click();
  const shareVideo = () => video && navigator.canShare?.({ files: [video.file] }) && navigator.share({ files: [video.file], text: message }).catch(() => {});
  const canVideo = useSyncExternalStore(() => () => {}, () => !!videoType(), () => true);

  // Drag on the preview: a sticker moves itself, anywhere else moves the text block up or down.
  const toCard = (e: React.PointerEvent) => {
    const r = previewRef.current!.querySelector("svg")!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * (tpl?.width ?? 1080), y: ((e.clientY - r.top) / r.height) * (tpl?.height ?? 1350) };
  };
  const onDown = (e: React.PointerEvent) => {
    const p = toCard(e);
    const i = stickers.findLastIndex((k) => Math.hypot(p.x - k.x, p.y - k.y) < k.size / 2);
    setSel(i >= 0 ? i : null);
    drag.current = i >= 0 ? { i, dx: p.x - stickers[i].x, dy: p.y - stickers[i].y } : { startY: p.y, dy0: edits.dy };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = toCard(e);
    if ("i" in d) editStickers((ks) => ks.map((k, j) => (j === d.i ? { ...k, x: p.x - d.dx, y: p.y - d.dy } : k)));
    else { const h = tpl?.height ?? 1350; editEdits((x) => ({ ...x, dy: Math.max(-h / 2, Math.min(h / 2, Math.round(d.dy0 + p.y - d.startY))) })); }
  };
  const addSticker = (n: string) => {
    const w = tpl?.width ?? 1080, h = tpl?.height ?? 1350;
    editStickers((ks) => [...ks, { href: stickerSrc(n), x: w * (0.25 + Math.random() * 0.5), y: h * (0.15 + Math.random() * 0.25), size: Math.round(w * 0.2), rot: Math.round((Math.random() - 0.5) * 30) }]);
    setSel(stickers.length);
  };
  const addWish = (wsh: Wish) => {
    const w = tpl?.width ?? 1080, h = tpl?.height ?? 1350;
    editStickers((ks) => [...ks, { href: "", text: wsh.text, palette: wsh.palette, look: wsh.look, x: w / 2, y: h * (0.2 + Math.random() * 0.15), size: Math.round(w * (wsh.size ?? 0.6)), rot: Math.round((Math.random() - 0.5) * 14) }]);
    setSel(stickers.length);
  };
  const [ownText, setOwnText] = useState("");
  const setSticker = (patch: Partial<CardSticker>) => sel != null && editStickers((ks) => ks.map((k, j) => (j === sel ? { ...k, ...patch } : k)));
  const shown = templates.filter((x) => inCat(x, cat));
  const surprise = () => {
    remember();
    const pool = shown.length ? shown : templates;
    const pick = pool[randInt(pool.length)];
    if (pick) chooseTpl(pick.id);
    const i = randInt(50);
    setTextIdx(i);
    setMessage(textOf(person, i));
  };
  const selK = sel != null ? stickers[sel] : null;
  const removeSel = () => {
    if (sel == null) return;
    editStickers((ks) => ks.filter((_, j) => j !== sel));
    setSel(null);
    toast(t.cards.stickerRemoved, { action: { label: t.cards.undo, onClick: undo } });
  };
  useEffect(() => {
    if (sel == null) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if ((e.key === "Delete" || e.key === "Backspace") && !el.closest("input,textarea,[contenteditable]")) { e.preventDefault(); removeSel(); }
      if (e.key === "Escape") setSel(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  // Later stickers draw on top, so layer order is array order.
  const moveSticker = (to: number) => {
    if (sel == null) return;
    editStickers((ks) => { const rest = ks.filter((_, j) => j !== sel); rest.splice(to, 0, ks[sel]); return rest; });
    setSel(to);
  };

  return (
    <div className="grid gap-6">
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardContent className="grid gap-3">
            <div className="grid grid-cols-2 rounded-lg bg-muted p-1 text-sm" role="radiogroup" aria-label={t.cards.kind}>
              {(["greeting", "invite"] as const).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => switchKind(k)}
                  className={cn("rounded-md py-1.5", kind === k && "bg-background font-medium shadow-sm")}>
                  {k === "greeting" ? t.cards.kindGreeting : t.cards.kindInvite}
                </button>
              ))}
            </div>
            <Field label={t.cards.contact}>
              <NativeSelect
                value={personId}
                onChange={(e) => {
                  remember();
                  setPersonId(e.target.value);
                  const p = people.find((x) => x.id === e.target.value);
                  if (p) {
                    setName(p.name);
                    setAge(p.age == null ? "" : rtl ? toPersianDigits(p.age) : String(p.age));
                    if (kind === "greeting") {
                      setTitle(cardTitle(locale, p.tone));
                      setTextIdx(0);
                      setMessage(textOf(p, 0));
                    }
                    const auto = pickCard(templates, p.tone, p.id, p.month);
                    if (auto) chooseTpl(auto.id);
                  }
                }}
              >
                <option value="">—</option>
                {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </NativeSelect>
            </Field>
            <Field label={t.cards.fieldName}><Input value={name} onChange={(e) => { remember(); setName(e.target.value); }} maxLength={60} /></Field>
            <Field label={t.cards.headline}><Input value={title} onChange={(e) => { remember(); setTitle(e.target.value); }} maxLength={40} /></Field>
            {kind === "invite" && inv && (
              <>
                <Field label={t.cards.inviteOccasion}>
                  <NativeSelect value={inv.occasion} onChange={(e) => editInvite({ occasion: e.target.value as Invite["occasion"] })}>
                    {INVITES.map((o) => <option key={o} value={o}>{t.cards.inviteTitles[o]}</option>)}
                  </NativeSelect>
                </Field>
                <div className="grid grid-cols-[1fr_5rem_6.5rem] gap-2">
                  <Field label={t.cards.inviteDate}>
                    <NativeSelect value={inv.m} onChange={(e) => pickDay(Number(e.target.value), inv.d)}>
                      {(rtl ? t.jalaliMonths : t.gregorianMonths).map((mn, i) => <option key={mn} value={i + 1}>{mn}</option>)}
                    </NativeSelect>
                  </Field>
                  <Field label={t.cards.inviteDay}>
                    <NativeSelect value={inv.d} onChange={(e) => pickDay(inv.m, Number(e.target.value))}>
                      {Array.from({ length: calendarMonthLength(cal, inv.y, inv.m) }, (_, i) => <option key={i} value={i + 1}>{num(i + 1, locale)}</option>)}
                    </NativeSelect>
                  </Field>
                  <Field label={t.cards.inviteTime}><Input type="time" dir="ltr" value={inv.time} onChange={(e) => editInvite({ time: e.target.value })} /></Field>
                </div>
                <Field label={t.cards.invitePlace}><Input value={inv.place} onChange={(e) => editInvite({ place: e.target.value })} placeholder={t.cards.invitePlacePh} maxLength={90} /></Field>
                <Field label={t.cards.inviteNote}><Input value={inv.note} onChange={(e) => editInvite({ note: e.target.value })} maxLength={60} /></Field>
              </>
            )}
            <Field label={t.cards.message}>
              <Textarea rows={3} value={message} onChange={(e) => { remember(); setMessage(e.target.value); }} maxLength={300} />
              {kind === "greeting" && (
                <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => { remember(); const i = textIdx + 1; setTextIdx(i); setMessage(textOf(person, i)); }}>
                  <Shuffle /> {t.cards.anotherText}
                </Button>
              )}
            </Field>
            <Field label={t.cards.fieldAge}><Input value={age} onChange={(e) => { remember(); setAge(e.target.value); }} maxLength={4} className="w-24" /></Field>
            <details className="group rounded-lg border">
              <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-sm font-medium">
                {t.cards.moreEdits}<Plus className="size-4 transition-transform group-open:rotate-45" />
              </summary>
              <div className="grid gap-4 border-t p-3">
                <Field label={t.cards.photo} hint={tpl?.layout.photo ? t.cards.photoHint : t.cards.noPhotoSlot}>
                  <div className="flex items-center gap-2">
                    <FilePick accept="image/*" className="flex-1" onChange={async (e) => { const f = e.target.files?.[0]; if (f) editPhoto(await readPhoto(f)); }} />
                    {photo && <Button type="button" variant="ghost" size="icon-sm" onClick={() => editPhoto(null)} aria-label={t.cards.removePhoto}><X /></Button>}
                  </div>
                </Field>
                <CheckboxField label={t.cards.textShadow} checked={edits.shadow} onChange={(e) => editEdits({ ...edits, shadow: e.target.checked })} />
                <div className="grid grid-cols-3 gap-2">
                  {(["title", "name", "message"] as const).map((b) => (
                    <Field key={b} label={t.cards[`${b}Color`]}>
                      <Input type="color" value={colorOf(b)} onChange={(e) => editEdits({ ...edits, colors: { ...edits.colors, [b]: e.target.value } })} className="p-0.5" />
                    </Field>
                  ))}
                </div>
                {(["name", "message"] as const).map((b) => (
                  <Field key={b} label={`${t.cards[`${b}Size`]} · ${Math.round(edits.scale[b] * 100)}٪`}>
                    <input type="range" min={60} max={140} step={5} value={edits.scale[b] * 100} className="accent-primary" onChange={(e) => editEdits({ ...edits, scale: { ...edits.scale, [b]: Number(e.target.value) / 100 } })} />
                  </Field>
                ))}
                <Field label={t.cards.moveText}>
                  <input type="range" min={-300} max={300} step={10} value={edits.dy} className="accent-primary" onChange={(e) => editEdits({ ...edits, dy: Number(e.target.value) })} />
                </Field>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {(["title", "message", "age"] as const).map((b) => (
                    <CheckboxField key={b} label={t.cards[b === "title" ? "fieldTitle" : b === "message" ? "fieldMessage" : "fieldAge"]} checked={!edits.hide[b]} onChange={(e) => editEdits({ ...edits, hide: { ...edits.hide, [b]: !e.target.checked } })} />
                  ))}
                </div>
                <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => { editEdits(NO_EDITS); editPhoto(null); editFull(false); editStickers(() => []); setSel(null); }}><RotateCcw /> {t.cards.reset}</Button>
              </div>
            </details>
            {tpl && (
              <div className="flex w-fit rounded-lg border p-0.5 text-sm" role="radiogroup" aria-label={t.cards.format}>
                {([false, true] as const).map((v) => (
                  <button key={String(v)} type="button" role="radio" aria-checked={story === v} onClick={() => setStory(v)}
                    className={cn("rounded-md px-3 py-1 transition-colors", story === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                    {v ? t.cards.formatStory : t.cards.formatPost}
                  </button>
                ))}
              </div>
            )}
            {tpl && (
              <div className="flex flex-wrap gap-2">
                <Button onClick={download}><Download /> {t.cards.downloadPng}</Button>
                {canShare && <Button variant="outline" onClick={share}><Share2 /> {t.cards.share}</Button>}
              </div>
            )}
            {tpl && (
              <section className="grid gap-3 rounded-2xl border bg-muted/30 p-3" aria-labelledby="video-h">
                <div>
                  <h3 id="video-h" className="flex items-center gap-2 font-bold"><Film className="size-4 text-primary" /> {t.cards.video}</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">{t.cards.videoHint}</p>
                </div>
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t.cards.music}>
                  {(["none", ...TUNES] as const).map((m) => (
                    <button key={m} type="button" role="radio" aria-checked={music === m} onClick={() => pickMusic(m)}
                      className={cn("inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors", music === m ? "border-primary bg-primary/10 text-primary" : "bg-card text-muted-foreground hover:text-foreground")}>
                      {m !== "none" && (playing === m ? <Pause className="size-3.5" /> : <Play className="size-3.5" />)}
                      {t.cards.tunes[m]}
                    </button>
                  ))}
                  <label className={cn("inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs transition-colors", music === "custom" ? "border-primary bg-primary/10 text-primary" : "bg-card text-muted-foreground hover:text-foreground")}>
                    <Music className="size-3.5" /> {t.cards.tunes.custom}
                    <input type="file" accept="audio/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) loadSong(f); e.target.value = ""; }} />
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t.cards.effect}>
                  {FX.map((f) => (
                    <button key={f} type="button" role="radio" aria-checked={fx === f} onClick={() => chooseFx(f)}
                      className={cn("h-8 rounded-full border px-3 text-xs transition-colors", fx === f ? "border-primary bg-primary/10 text-primary" : "bg-card text-muted-foreground hover:text-foreground")}>
                      {t.cards.effects[f]}
                    </button>
                  ))}
                </div>
                <canvas ref={liveCanvas} hidden={!live} className={cn("mx-auto max-h-[60vh] w-full rounded-xl bg-black object-contain", story && "max-w-[34vh]")} />
                <Button type="button" variant="outline" onClick={() => (live ? stopLive() : startLive(music, fx))} disabled={rec != null}>
                  {live ? <><EyeOff /> {t.cards.stopPreview}</> : <><Eye /> {t.cards.livePreview}</>}
                </Button>
                {canVideo ? (
                  <Button onClick={makeVideo} disabled={rec != null} className="relative overflow-hidden">
                    {rec != null && <span aria-hidden className="absolute inset-y-0 start-0 bg-white/20 transition-[width]" style={{ width: `${Math.round(rec * 100)}%` }} />}
                    <Film /> {rec != null ? `${t.cards.recording} ${rtl ? toPersianDigits(Math.round(rec * 100)) : Math.round(rec * 100)}٪` : t.cards.makeVideo}
                  </Button>
                ) : <p className="text-xs text-muted-foreground">{t.cards.videoUnsupported}</p>}
                {videoErr && <p className="text-xs text-destructive">{videoErr === "left" ? t.cards.videoLeft : t.cards.videoFailed}</p>}
                {rec != null && <p className="text-xs text-muted-foreground">{t.cards.keepOpen}</p>}
                {video && (
                  <div className="grid gap-2">
                    <video src={video.url} controls playsInline className={cn("mx-auto max-h-[60vh] rounded-xl bg-black", story ? "aspect-[9/16]" : "")} />
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" onClick={saveVideo}><Download /> {t.cards.downloadVideo}</Button>
                      {canShare && <Button variant="outline" onClick={shareVideo}><Share2 /> {t.cards.share}</Button>}
                    </div>
                  </div>
                )}
              </section>
            )}
            {tpl?.user_id && (
              <ActionButton action={deleteCardTemplateAction.bind(null, tpl.id)} variant="ghost" confirmText={t.common.confirmDelete}>
                <Trash2 /> {t.common.delete}
              </ActionButton>
            )}
          </CardContent>
        </Card>
        {/* Preview first on phones, so edits below are made with the card in view. */}
        <Card className="order-first lg:order-none lg:col-span-3">
          <CardHeader><CardTitle>{t.cards.preview}</CardTitle></CardHeader>
          <CardContent className="grid gap-4">
            {svg && tpl && (
              <div className="relative mx-auto w-full max-w-md">
                <div
                  ref={previewRef}
                  className="cursor-grab touch-none overflow-hidden rounded-xl shadow-xl ring-1 ring-foreground/10 select-none active:cursor-grabbing [&>svg]:h-auto [&>svg]:w-full"
                  onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}
                  dangerouslySetInnerHTML={{ __html: svg }}
                />
                {selK && (
                  <div
                    className="pointer-events-none absolute aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-primary"
                    style={{ left: `${(selK.x / tpl.width) * 100}%`, top: `${(selK.y / tpl.height) * 100}%`, width: `${(selK.size / tpl.width) * 100}%` }}
                  >
                    {/* sits on the circle at 45°: 14.6% in from the box corner */}
                    <button type="button" aria-label={t.cards.removeSticker} onClick={removeSel}
                      className="pointer-events-auto absolute top-[14.6%] right-[14.6%] grid size-8 translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-destructive text-white shadow-md ring-2 ring-background">
                      <X className="size-4" />
                    </button>
                  </div>
                )}
              </div>
            )}
            <p className="text-center text-xs text-muted-foreground">{t.cards.dragHint}</p>
            {(hist.undo > 0 || hist.redo > 0) && (
              <div className="flex justify-center gap-2">
                <Button type="button" variant="outline" size="sm" disabled={!hist.undo} onClick={undo}><Undo2 /> {t.cards.undo}</Button>
                <Button type="button" variant="outline" size="sm" disabled={!hist.redo} onClick={redo}><Redo2 /> {t.cards.redo}</Button>
              </div>
            )}

            {/* Photo card switch: only when there's a photo to fill the card with */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <label className={cn("inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm", photoCard && "border-primary bg-primary/10 text-primary")}>
                <ImagePlus className="size-4" />
                {photo ? t.cards.fullPhoto : t.cards.addPhoto}
                {photo
                  ? <input key="full" type="checkbox" className="sr-only" checked={fullPhoto} onChange={(e) => editFull(e.target.checked)} />
                  : <input key="pick" type="file" accept="image/*" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { editPhoto(await readPhoto(f)); editFull(true); } }} />}
              </label>
              <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={surprise}><Dices /> {t.cards.surprise}</Button>
            </div>

            {/* Headline font, and color filters once the photo fills the card */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <div className="flex rounded-full border p-0.5" role="radiogroup" aria-label={t.cards.font}>
                {(["Lalezar", "Vazirmatn"] as const).map((f) => (
                  <button key={f} type="button" role="radio" aria-checked={edits.font === f} onClick={() => editEdits({ ...edits, font: f })}
                    style={{ fontFamily: f }}
                    className={cn("h-8 rounded-full px-4 text-sm transition-colors", edits.font === f ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>
                    {t.cards.fonts[f]}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap justify-center gap-1" role="radiogroup" aria-label={t.cards.photoFilter}>
                {([null, ...FILTERS] as const).map((f) => (
                  <button key={f ?? "none"} type="button" role="radio" aria-checked={edits.filter === f} onClick={() => editEdits({ ...edits, filter: f })}
                    className={cn("h-8 rounded-full border px-3 text-xs transition-colors", edits.filter === f ? "border-primary bg-primary/10 text-primary" : "bg-card text-muted-foreground")}>
                    {t.cards.filters[f ?? "none"]}
                  </button>
                ))}
              </div>
            </div>

            {/* Stickers: tap to add, then drag on the card */}
            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">{t.cards.stickers}</span>
                <CheckboxField label={t.cards.dieCut} checked={dieCut} onChange={(e) => setDieCut(e.target.checked)} />
              </div>
              {/* Packs: a tab per pack with its first sticker as the cover, then the pack's stickers */}
              <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" role="tablist" aria-label={t.cards.stickers}>
                <button type="button" role="tab" aria-selected={pack === "wishes"} onClick={() => setPack("wishes")}
                  className={cn("inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border pe-3 ps-1.5 text-xs font-medium transition-colors", pack === "wishes" ? "border-primary bg-primary/10 text-primary" : "bg-card text-muted-foreground hover:text-foreground")}>
                  <img src={stickerSrc("love-letter")} alt="" className="size-6" />
                  {t.cards.wishes}
                </button>
                {STICKER_PACKS.map((p) => (
                  <button key={p.id} type="button" role="tab" aria-selected={pack === p.id} onClick={() => setPack(p.id)}
                    className={cn("inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border pe-3 ps-1.5 text-xs font-medium transition-colors", pack === p.id ? "border-primary bg-primary/10 text-primary" : "bg-card text-muted-foreground hover:text-foreground")}>
                    <img src={stickerSrc(p.items[0])} alt="" className="size-6" />
                    {locale === "fa" ? p.fa : p.en}
                  </button>
                ))}
              </div>
              {pack === "wishes" ? (
                <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-muted/40 p-2 sm:grid-cols-3" role="tabpanel">
                  {/* Any words the user wants, as a lettering sticker they can then restyle */}
                  <form className="col-span-full flex gap-1.5" onSubmit={(e) => { e.preventDefault(); if (ownText.trim()) { addWish({ text: ownText.trim(), palette: "pink" }); setOwnText(""); } }}>
                    <Input value={ownText} onChange={(e) => setOwnText(e.target.value)} maxLength={40} placeholder={t.cards.ownTextHint} aria-label={t.cards.ownText} className="h-9 flex-1 bg-card" />
                    <Button type="submit" size="sm" className="h-9" disabled={!ownText.trim()}><Plus /> {t.cards.ownText}</Button>
                  </form>
                  {WISHES.map((x) => (
                    <button key={x.text + x.palette + x.look} type="button" onClick={() => addWish(x)} aria-label={x.text.replace(/\n/g, " ")}
                      className="aspect-[2/1] rounded-xl transition hover:scale-105 hover:bg-card active:scale-95 [&>svg]:size-full"
                      dangerouslySetInnerHTML={{ __html: buildCardSvg({ width: 600, height: 300, layout: {}, data: { name: "", message: "", age: "", stickers: [{ href: "", text: x.text, palette: x.palette, look: x.look, x: 300, y: 150, size: 520, outline: dieCut }] }, backgroundHref: "", rtl }) }} />
                  ))}
                </div>
              ) : (
              <div className="grid grid-cols-6 gap-1.5 rounded-2xl bg-muted/40 p-2 sm:grid-cols-8" role="tabpanel">
                {STICKER_PACKS.find((p) => p.id === pack)!.items.map((n) => (
                  <button key={n} type="button" onClick={() => addSticker(n)} aria-label={n.replace(/-/g, " ")}
                    className="grid aspect-square place-items-center rounded-xl transition hover:scale-110 hover:bg-card active:scale-95">
                    <img src={stickerSrc(n)} alt="" loading="lazy" className="size-4/5 drop-shadow-sm" />
                  </button>
                ))}
              </div>
              )}
              {selK && (
                <div className="grid gap-2 rounded-xl border bg-muted/40 p-3">
                  {selK.text != null && (
                    <>
                      <Textarea rows={2} value={selK.text} maxLength={60} aria-label={t.cards.ownText} onChange={(e) => setSticker({ text: e.target.value })} className="min-h-0 bg-card" />
                      {/* A wish sticker can change its finish and its colors in place */}
                      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t.cards.letterLook}>
                        {LETTER_LOOKS.map((l) => (
                          <button key={l} type="button" role="radio" aria-checked={(selK.look ?? "pop") === l} onClick={() => setSticker({ look: l })}
                            className={cn("h-8 rounded-full border px-3 text-xs font-medium transition-colors", (selK.look ?? "pop") === l ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground")}>
                            {t.cards.letterLooks[l]}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t.cards.letterColor}>
                        {(Object.keys(LETTER_PALETTES) as LetterPalette[]).map((c) => (
                          <button key={c} type="button" role="radio" aria-checked={(selK.palette ?? "pink") === c} aria-label={c} onClick={() => setSticker({ palette: c })}
                            className={cn("size-8 rounded-full ring-offset-2 ring-offset-background transition", (selK.palette ?? "pink") === c ? "ring-2 ring-primary" : "hover:scale-110")}
                            style={{ background: `linear-gradient(${LETTER_PALETTES[c][0]}, ${LETTER_PALETTES[c][1]})` }} />
                        ))}
                      </div>
                    </>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={t.cards.stickerSize}>
                      <input type="range" min={60} max={selK.text ? 1000 : 420} step={10} value={selK.size} className="accent-primary" onChange={(e) => setSticker({ size: Number(e.target.value) })} />
                    </Field>
                    <Field label={t.cards.stickerRotate}>
                      <input type="range" min={-180} max={180} step={5} value={selK.rot ?? 0} className="accent-primary" onChange={(e) => setSticker({ rot: Number(e.target.value) })} />
                    </Field>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => { editStickers((ks) => [...ks, { ...selK, x: selK.x + 30, y: selK.y + 30 }]); setSel(stickers.length); }}>
                      <Copy /> {t.cards.duplicate}
                    </Button>
                    <Button type="button" variant="outline" size="sm" disabled={sel === stickers.length - 1} onClick={() => moveSticker(stickers.length - 1)}>
                      <BringToFront /> {t.cards.toFront}
                    </Button>
                    <Button type="button" variant="outline" size="sm" disabled={sel === 0} onClick={() => moveSticker(0)}>
                      <SendToBack /> {t.cards.toBack}
                    </Button>
                    <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={removeSel}>
                      <Trash2 /> {t.cards.removeSticker}
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* Template browser */}
            <nav className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" aria-label={t.cards.template}>
              {CATS.filter((c) => c !== "mine" || templates.some((x) => x.user_id)).map((c) => (
                <button key={c} type="button" onClick={() => setCat(c)} aria-pressed={cat === c}
                  className={cn("h-8 shrink-0 rounded-full border px-3 text-xs font-medium transition-colors", cat === c ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground")}>
                  {t.cards.cats[c]}
                </button>
              ))}
            </nav>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" role="radiogroup" aria-label={t.cards.template}>
              {shown.map((x) => (
                <button
                  key={x.id} type="button" role="radio" aria-checked={x.id === tplId} onClick={() => chooseTpl(x.id)}
                  className={cn("grid gap-1 rounded-xl border p-1 text-xs transition hover:border-primary/60", x.id === tplId && "border-primary ring-2 ring-primary/30")}
                >
                  {/* The whole card (art + this person's name). The art is a small lazy-loaded thumbnail, the text an SVG layer on top. */}
                  <div className="relative aspect-[4/5] w-full overflow-hidden rounded-lg bg-muted">
                    <img
                      src={x.user_id ? x.background_url : x.background_url.replace(/\.png$/, ".thumb.webp")}
                      alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover"
                      // No thumbnail uploaded yet: fall back to the full background.
                      onError={(e) => { if (e.currentTarget.src !== x.background_url) e.currentTarget.src = x.background_url; }}
                    />
                    <div
                      className="absolute inset-0 [&>svg]:h-full [&>svg]:w-full"
                      dangerouslySetInnerHTML={{ __html: buildCardSvg({ width: x.width, height: x.height, layout: x.layout, data: { name, message: "", age, title, photo }, backgroundHref: "", rtl }).replace("<svg ", '<svg preserveAspectRatio="xMidYMid slice" ') }}
                    />
                  </div>
                  <span className="truncate">{x.name}{x.user_id ? ` (${t.common.mine})` : ""}</span>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
      <NewTemplate />
    </div>
  );
}

const DEFAULT_BOXES: CardTextBox[] = [
  { bind: "name", x: 540, y: 520, size: 88, color: "#111827", weight: 800, align: "center" },
  { bind: "message", x: 540, y: 660, size: 40, color: "#374151", weight: 400, align: "center", maxWidth: 880 },
];

function NewTemplate() {
  const { t } = useT();
  const [boxes, setBoxes] = useState<CardTextBox[]>(DEFAULT_BOXES);
  const [bgPreview, setBgPreview] = useState<string | null>(null);
  const [size, setSize] = useState({ width: 1080, height: 1080 });
  const layout: CardLayout = { text: boxes };
  const set = (i: number, patch: Partial<CardTextBox>) => setBoxes(boxes.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  const preview = buildCardSvg({ ...size, layout, data: { name: t.cards.sampleName, message: t.cards.sampleMessage, age: "30" }, backgroundHref: bgPreview, rtl: true });

  return (
    <Card>
      <CardHeader><CardTitle>{t.cards.newTemplate}</CardTitle></CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-2">
        <ActionForm action={saveCardTemplateAction} className="grid gap-3" onDone={(r) => r.ok && setBgPreview(null)}>
          <input type="hidden" name="layout" value={JSON.stringify(layout)} />
          <Field label={t.cards.name}><Input name="name" required maxLength={80} /></Field>
          <Field label={t.cards.background}>
            <FilePick
              name="background" accept="image/jpeg,image/png,image/webp" required
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setBgPreview(URL.createObjectURL(f));
                const img = new Image();
                img.onload = () => setSize({ width: Math.min(4096, img.naturalWidth), height: Math.min(4096, img.naturalHeight) });
                img.src = URL.createObjectURL(f);
              }}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t.cards.width}><Input name="width" type="number" value={size.width} onChange={(e) => setSize({ ...size, width: Number(e.target.value) })} dir="ltr" /></Field>
            <Field label={t.cards.height}><Input name="height" type="number" value={size.height} onChange={(e) => setSize({ ...size, height: Number(e.target.value) })} dir="ltr" /></Field>
          </div>
          <div className="grid gap-2">
            <span className="text-sm font-medium">{t.cards.layout}</span>
            {boxes.map((b, i) => (
              <div key={i} className="flex flex-wrap items-end gap-2 rounded-lg border p-2">
                <Field label={t.cards.field} className="w-24">
                  <NativeSelect value={b.bind} onChange={(e) => set(i, { bind: e.target.value as CardTextBox["bind"] })}>
                    <option value="name">{t.cards.fieldName}</option>
                    <option value="message">{t.cards.fieldMessage}</option>
                    <option value="age">{t.cards.fieldAge}</option>
                    <option value="title">{t.cards.fieldTitle}</option>
                  </NativeSelect>
                </Field>
                {(["x", "y", "size"] as const).map((k) => (
                  <Field key={k} label={t.cards[k]} className="w-20">
                    <Input type="number" value={b[k]} onChange={(e) => set(i, { [k]: Number(e.target.value) })} dir="ltr" />
                  </Field>
                ))}
                <Field label={t.cards.color} className="w-16">
                  <Input type="color" value={b.color} onChange={(e) => set(i, { color: e.target.value })} className="p-0.5" />
                </Field>
                <Button type="button" variant="ghost" size="icon-sm" onClick={() => setBoxes(boxes.filter((_, j) => j !== i))} aria-label={t.common.delete}>
                  <Trash2 />
                </Button>
              </div>
            ))}
            {boxes.length < 10 && (
              <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => setBoxes([...boxes, { bind: "age", x: size.width / 2, y: size.height / 3, size: 120, color: "#ce2854", weight: 900, align: "center" }])}>
                <Plus /> {t.common.add}
              </Button>
            )}
          </div>
          <SubmitButton>{t.common.save}</SubmitButton>
        </ActionForm>
        <div className="overflow-hidden rounded-xl border [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: preview }} />
      </CardContent>
    </Card>
  );
}
