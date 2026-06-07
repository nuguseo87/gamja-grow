"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type StatKey = "happiness" | "fullness" | "sleepiness" | "attachment";
type ActionKey = "feed" | "play" | "sleep" | "walk" | "hug";
type EndingKey = "happiness" | "fullness" | "sleepiness" | "attachment" | "happy" | null;
type EndingBook = Record<Exclude<EndingKey, null>, boolean>;
type TalkPhase = "intro" | "choice" | "thinking" | "answer";
type HappySceneStep =
  | "comic-top"
  | "comic-middle"
  | "comic-bottom"
  | "cut4"
  | "blackout"
  | "levelup"
  | "caption-1"
  | "caption-2"
  | "caption-3"
  | "title"
  | "teaser"
  | "thanks";
type GamjaVisualState =
  | "default"
  | "happy"
  | "excited"
  | "playful"
  | "hugging"
  | "hungry"
  | "full"
  | "eating"
  | "refusingFood"
  | "sleepy"
  | "verySleepy"
  | "deepSleep"
  | "lonely"
  | "sad"
  | "hugMe"
  | "walkingHappy"
  | "walkingTired"
  | "potty"
  | "curious"
  | "surprised"
  | "sulky"
  | "angry"
  | "dark"
  | "devil";

type GameState = Record<StatKey, number> & {
  lastTickAt: number;
  lastHeartRecoveredAt: number;
  nextPottyAt: number | null;
  lastFeedAt: number | null;
  lastWorkAt: number | null;
  lastTalkAt: number | null;
  lastActions: Record<ActionKey, number | null>;
  hearts: number;
  money: number;
  pads: number;
  pendingPotty: boolean;
  pendingPottyMessage: string | null;
  allergyMedicine: number;
  allergyShield: boolean;
  sleepMode: boolean;
  growthStage: 1 | 2 | 3 | 4;
  pendingGrowthMessage: string | null;
  happyEndingReadyAt: number | null;
  ending: EndingKey;
  endingBook: EndingBook;
  eventLog: string[];
  lastSpeech: string;
  recentSpeeches: string[];
};

type SavedGameState = Partial<GameState> & {
  hunger?: number;
  lastPlayedAt?: number;
};

const STORAGE_KEY = "gamja-grow-state-v2";
const OLD_STORAGE_KEY = "gamja-grow-state-v1";
const INTRO_STORAGE_KEY = "gamja-intro-seen-v1";
const ONE_MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const HEART_RECOVERY_MS = 5 * 60 * 1000;
const ACTION_COOLDOWNS: Record<ActionKey, number> = {
  feed: 1 * 60 * 1000,
  play: 1 * 60 * 1000,
  sleep: 3 * 60 * 1000,
  walk: 3 * 60 * 1000,
  hug: 1 * 60 * 1000
};
const FEED_COOLDOWN_MS = ACTION_COOLDOWNS.feed;
const WORK_COOLDOWN_MS = HOUR_MS;
const TALK_COOLDOWN_MS = 30 * 1000;
const MEAL_POTTY_DELAY_MS = 10 * 1000;
const BGM_VOLUME = 0.32;
const SFX_VOLUME = 0.65;
const ACTION_FEEDBACK_MS = 4000;
const INTRO_IMAGE = "/gamja/intro-screen.png";
const TALK_SCENE_IMAGE = "/gamja/talk-scene.png";
const HAPPY_ENDING_COMIC_IMAGE = "/gamja/happy-ending-comic.png";
const HAPPY_ENDING_FINAL_IMAGE = "/gamja/happy-ending-final.png";

const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)));
const clampHeart = (value: number) => Math.max(0, Math.min(5, Math.round(value * 2) / 2));
const scalePositiveCare = (value: number) => Math.round(Math.round(value * 0.65) * 0.6);
const pick = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)];
const DEFAULT_GAMJA_IMAGE = "/gamja/states/default.png";

const soundFiles = {
  click: "/sounds/click.mp3",
  feed: "/sounds/feed.mp3",
  play: "/sounds/play.mp3",
  bite: "/sounds/bite.mp3",
  sleep: "/sounds/sleep.mp3",
  walk: "/sounds/walk.mp3",
  hug: "/sounds/hug.mp3",
  badEnding: "/sounds/bad-ending.mp3",
  happyEnding: "/sounds/happy-ending.mp3",
  bgm: "/sounds/bgm.mp3"
};

const gamjaImages: Record<GamjaVisualState, string> = {
  default: DEFAULT_GAMJA_IMAGE,
  happy: "/gamja/states/happy.png",
  excited: "/gamja/states/excited.png",
  playful: "/gamja/states/playful.png",
  hugging: "/gamja/states/hugging.png",
  hungry: "/gamja/states/hungry.png",
  full: "/gamja/states/full.png",
  eating: "/gamja/states/eating.png",
  refusingFood: "/gamja/states/refusing-food.png",
  sleepy: "/gamja/states/sleepy.png",
  verySleepy: "/gamja/states/very-sleepy.png",
  deepSleep: "/gamja/states/deep-sleep.png",
  lonely: "/gamja/states/lonely.png",
  sad: "/gamja/states/sad.png",
  hugMe: "/gamja/states/hug-me.png",
  walkingHappy: "/gamja/states/walking-happy.png",
  walkingTired: "/gamja/states/walking-tired.png",
  potty: "/gamja/states/potty.png",
  curious: "/gamja/states/curious.png",
  surprised: "/gamja/states/surprised.png",
  sulky: "/gamja/states/sulky.png",
  angry: "/gamja/states/angry.png",
  dark: "/gamja/states/dark.png",
  devil: "/gamja/states/devil.png"
};

const endingImages: Record<Exclude<EndingKey, null>, string> = {
  happiness: "/gamja/states/sad.png",
  fullness: "/gamja/states/devil.png",
  sleepiness: "/gamja/states/deep-sleep.png",
  attachment: "/gamja/states/lonely.png",
  happy: "/gamja/states/happy.png"
};

const growthImages: Record<GameState["growthStage"], string> = {
  1: "/gamja/states/default.png",
  2: "/gamja/states/happy.png",
  3: "/gamja/states/playful.png",
  4: "/gamja/states/excited.png"
};

const preloadedImages = Array.from(new Set([
  INTRO_IMAGE,
  HAPPY_ENDING_COMIC_IMAGE,
  HAPPY_ENDING_FINAL_IMAGE,
  ...Object.values(gamjaImages),
  ...Object.values(endingImages),
  ...Object.values(growthImages)
].filter((src): src is string => typeof src === "string" && src.length > 0)));

const visualLabels: Record<GamjaVisualState, string> = {
  default: "기본",
  happy: "행복",
  excited: "신남",
  playful: "놀고싶음",
  hugging: "안기는 중",
  hungry: "배고픔",
  full: "배부름",
  eating: "밥 먹는 중",
  refusingFood: "밥 안먹는 중",
  sleepy: "졸림",
  verySleepy: "매우 졸림",
  deepSleep: "꿀잠 중",
  lonely: "외로움",
  sad: "슬픔",
  hugMe: "안아줘요",
  walkingHappy: "산책 중",
  walkingTired: "산책 힘듦",
  potty: "배변 중",
  curious: "가우뚱",
  surprised: "깜짝 놀람",
  sulky: "삐짐",
  angry: "화남",
  dark: "흑화",
  devil: "악마견 모드"
};

const validEndings = new Set<EndingKey>(["happiness", "fullness", "sleepiness", "attachment", "happy", null]);
const validGrowthStages = new Set([1, 2, 3, 4]);
const validVisualStates = new Set<GamjaVisualState>(Object.keys(gamjaImages) as GamjaVisualState[]);

function finiteNumber(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function safeStat(value: unknown, fallback = 35) {
  return clamp(finiteNumber(value, fallback));
}

function safeTimestamp(value: unknown, fallback: number) {
  const timestamp = finiteNumber(value, fallback);
  return timestamp > 0 ? timestamp : fallback;
}

function safeNullableTimestamp(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function safeActionTimestamp(value: unknown, now = Date.now()) {
  const timestamp = safeNullableTimestamp(value);
  if (!timestamp) return null;
  if (timestamp > now) return null;
  return timestamp;
}

function safeEventLog(value: unknown, fallback: string[]) {
  if (!Array.isArray(value)) return fallback;
  const messages = value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
  return messages.length > 0 ? messages.slice(0, 12) : fallback;
}

function safeRecentSpeeches(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0).slice(0, 5);
}

function safeEnding(value: unknown): EndingKey {
  return validEndings.has(value as EndingKey) ? value as EndingKey : null;
}

function safeGrowthStage(value: unknown): GameState["growthStage"] {
  return validGrowthStages.has(value as number) ? value as GameState["growthStage"] : 1;
}

function safeVisualState(value: unknown): GamjaVisualState {
  return validVisualStates.has(value as GamjaVisualState) ? value as GamjaVisualState : "default";
}

function safeGamjaImage(value: unknown) {
  const src = gamjaImages[safeVisualState(value)];
  return typeof src === "string" && src.trim().length > 0 ? src : DEFAULT_GAMJA_IMAGE;
}

function safeEndingImage(value: EndingKey) {
  const src = value ? endingImages[value] : null;
  return typeof src === "string" && src.trim().length > 0 ? src : DEFAULT_GAMJA_IMAGE;
}

function safeGrowthImage(value: unknown) {
  const src = growthImages[safeGrowthStage(value)];
  return typeof src === "string" && src.trim().length > 0 ? src : DEFAULT_GAMJA_IMAGE;
}

function safeGrowthCopy(value: unknown) {
  return growthCopy[safeGrowthStage(value)] ?? growthCopy[1];
}

const statLabels: Record<StatKey, { label: string; tone: string }> = {
  happiness: { label: "행복도", tone: "bg-[#ff8fab]" },
  fullness: { label: "포만감", tone: "bg-[#f6bd60]" },
  sleepiness: { label: "졸림", tone: "bg-[#9bb8ed]" },
  attachment: { label: "애착도", tone: "bg-[#8ed0a8]" }
};

const actionLabels: Record<ActionKey, string> = {
  feed: "밥주기",
  play: "놀아주기",
  sleep: "재우기",
  walk: "산책가기",
  hug: "안아주기"
};

const feedRejectLines = [
  "엄마 내가 뚱카롱 되면 좋겠어?",
  "방금 먹었는데 또 먹어?",
  "나를 돼지로 키울 생각이야?",
  "배 안 고픈데...",
  "사료는 좋지만 내 허리는 소중해.",
  "지금 먹으면 나 쿠션이랑 구분 안 돼.",
  "밥그릇도 아직 쉬는 중이래.",
  "나 방금 먹은 기억 있어. 유미는 없어?"
];

const biteLines = [
  "앙!",
  "놀자는 뜻이었어!",
  "손가락이 장난감인 줄 알았어!",
  "이건 공격이 아니라 애정 표현… 아마도.",
  "내 이빨이 먼저 인사했어.",
  "손이 너무 장난감처럼 생겼잖아.",
  "아프면 미안해. 근데 또 놀자.",
  "나는 작고, 이빨은 솔직해."
];

const pottyFailLines = [
  "감자가 바닥에 쉬를 했습니다.",
  "유미는 한숨을 쉽니다.",
  "패드가 없어서 바닥과 합의했습니다.",
  "감자가 모른 척 먼 곳을 바라봅니다.",
  "유미의 청소력이 1 상승했습니다.",
  "감자는 당당합니다. 바닥은 조용합니다.",
  "사건 현장에 작은 발자국이 남았습니다.",
  "감자가 ‘이건 실험이었다’는 표정을 짓습니다."
];

const actionReactionLines = {
  feedSuccess: [
    "냠냠냠!",
    "사료 맛있어. 유미도 조금 맛있어 보이지만 참을게.",
    "밥그릇 비우기 성공! 나 꽤 성실한 감자야."
  ],
  playSuccess: [
    "장난감보다 유미가 더 재밌어!",
    "나 지금 발 네 개로 부족해!",
    "한 번만 더 던져줘. 아니 열 번만."
  ],
  sleepSuccess: [
    "나 졸려... 유미 옆에서 잘래.",
    "쿠션이랑 잠깐 회의하고 올게.",
    "눈 감아도 유미 감시는 계속할 거야."
  ],
  walkSuccess: [
    "목줄 봤어! 나 준비됐어!",
    "바깥 냄새 전공자 감자 출동!",
    "산책 다녀오니까 세상이 조금 더 내 거 같아."
  ],
  walkFail: [
    "목줄은 좋은데 내 다리가 아직 회복 중이야.",
    "나가자고 했지 오래 걷자고는 안 했어.",
    "방금 산책 다녀온 감자는 충전 중이야."
  ],
  hugSuccess: [
    "유미 품 예약 성공!",
    "안기면 내가 조금 녹아.",
    "나 지금 유미 충전 중이야."
  ],
  allergyBlocked: [
    "약 먹은 유미는 꽤 강하네?",
    "오늘은 안아도 괜찮은 유미야!",
    "내 털이 졌다. 하지만 귀여움은 이겼다."
  ],
  feedCooldown: feedRejectLines,
  playCooldown: [
    "장난감은 준비됐는데 내 숨이 아직 돌아오는 중이야.",
    "나 방금 신났던 감자야. 조금만 충전할게.",
    "손가락은 잠깐 쉬게 해줘. 내가 또 솔직해질 수 있어."
  ],
  sleepCooldown: [
    "나 아직 눈만 감고 있는 중이야.",
    "쿠션이랑 회의 중이니까 조금만 기다려줘.",
    "잠은 좋은데 방금 누운 감자의 품위가 있어."
  ],
  walkCooldown: [
    "목줄은 좋은데 내 다리가 아직 회복 중이야.",
    "방금 산책 다녀온 감자는 충전 중이야.",
    "밖은 좋은데 지금은 현관문이랑 거리 두는 중이야."
  ],
  hugCooldown: [
    "안기고 싶은 마음은 있는데 털 정리 중이야.",
    "유미 품은 좋지만 나도 숨은 쉬어야 해.",
    "잠깐만. 지금 귀여운 각도 잡는 중이야."
  ],
  talkCooldown: [
    "나도 말하고 싶은데 생각 정리 중이야.",
    "유미 질문은 소중해서 조금만 기다려줘.",
    "방석한테 먼저 물어보고 올게."
  ]
};

const speechBank = {
  initial: [
    "유미, 나 만족도 30부터 시작이야. 책임져.",
    "유미, 너무너무너무너무 보고싶어쪄ㅜㅜ .",
    "오늘부터 내 이름은 감자, 직업은 유미 감시견이야."
  ],
  darkAttachment: [
    "기다렸어… 아주 오래…",
    "문소리 날 때마다 유미인 줄 알았어.",
    "방석은 이미 내 편이 됐어.",
    "나 혼자 두면 감자가 아니라 고구마가 돼… 속이 탔거든.",
    "유미 냄새 나는 베개랑 협상 중이야.",
    "내가 조용하다고 안심하지 마. 조용히 삐지는 중이야."
  ],
  lowAttachment: [
    "유미, 나 오늘 그림자 모드 꺼졌어… 배터리 부족이야.",
    "나 안 불렀어? 방금 내 이름 들은 것 같은데?",
    "유미가 3걸음 멀어지면 내 세상은 무너져.",
    "현관문이랑 친해지는 중이야. 유미 기다리느라.",
    "나 혼자 있는 연습? 그거 유미가 하는 거 아니었어?",
    "내 마음속 목줄은 아직 유미한테 묶여있어."
  ],
  lowFullness: [
    "나 밥그릇 봤어… 비어있던데?",
    "혹시 내 사료가 투명 사료야?",
    "밥그릇 소리가 들린 것 같은데 기분 탓이야?",
    "배에서 꼬르륵 말고 멍르륵 소리 나.",
    "나 지금 사료 냄새 상상으로 버티는 중이야.",
    "유미, 내 눈이 커진 이유는 배고파서야."
  ],
  highFullness: [
    "나 배불러. 지금 안으면 약간 찹쌀떡이야.",
    "사료는 맛있었고, 나는 잠깐 굴러다닐게.",
    "나 지금 포만감 MAX라서 세상에 관대해.",
    "밥 먹었으니까 이제 유미 옆자리 예약할게.",
    "내 배 만지면 통통 소리 날 수도 있어."
  ],
  lowSleepiness: [
    "나 졸린데 유미 옆에서 잘래.",
    "눈은 감기는데 유미 감시는 해야 해.",
    "나 지금 반쯤 꿈나라, 반쯤 유미 옆이야.",
    "쿠션이 나를 부르고 있어… 멍성으로.",
    "재우지 마… 아니 재워줘… 아니 옆에 있어줘.",
    "잠깐만 잘게. 유미는 움직이면 안 돼."
  ],
  lowHappiness: [
    "유미 어디 갔었어… 나 방석이랑 싸웠어.",
    "오늘 장난감이 재미없어. 유미가 흔들어야 재밌어.",
    "나 지금 슬픈 감자야. 튀기면 눈물 나와.",
    "내 꼬리가 파업했어. 놀아줘야 복귀한대.",
    "기분이 축축해. 패드 말고 내 마음이.",
    "방석 밑으로 들어갈지 말지 회의 중이야."
  ],
  highHappiness: [
    "나 지금 너무 신나서 발이 네 개로 부족해!",
    "유미 봤어? 나 방금 귀여움 성공했어.",
    "오늘의 감자는 꽤 괜찮은 강아지야.",
    "꼬리 흔드는 중인데 속도 제한 없어?",
    "나 지금 기분 좋아서 방석도 용서했어.",
    "유미랑 있으면 내 귀가 자동으로 팔랑거려."
  ],
  lowHearts: [
    "유미 얼굴이 하얘졌어. 그래도 나 안아줄 거야?",
    "유미, 쓰러지면 내가 옆에서 지켜볼게. 아마도.",
    "하트 하나 남았는데 산책… 가능해?",
    "나 사랑하면 하트가 닳는구나. 어려운 시스템이야.",
    "유미 체력은 약하지만 마음은 강아지보다 강해.",
    "괜찮아? 안 괜찮아도 나 귀엽지?"
  ],
  noPads: [
    "패드 없으면 나도 계획이 없어.",
    "나 지금 바닥이랑 눈 마주쳤어.",
    "패드 재고 0개? 그럼 운명에 맡기자.",
    "유미, 패드 없는 집은 모험이야.",
    "내가 참을 수 있을 것 같아? 나도 나를 못 믿어.",
    "패드가 없으면 바닥이 후보가 돼."
  ],
  lowMoney: [
    "패드값 벌러 갈 시간이야. 나는 응원만 할게.",
    "50원 있어? 없으면 내 귀여움 팔까?",
    "돈이 없으면 패드도 없고, 패드가 없으면… 알지?",
    "유미, 경제관념은 패드 재고에서 시작해.",
    "나는 작지만 유지비는 작지 않아."
  ],
  default: [
    "나 지금 유미 위치 확인 중이야.",
    "내 장난감 봤어? 내가 숨겼는데 나도 몰라.",
    "유미, 나 착한 감자인 척 잘하지?",
    "방석이랑 화해할까 말까 고민 중이야.",
    "방금 소리 뭐야? 내가 먼저 짖고 생각할게.",
    "유미가 웃으면 나도 꼬리로 박수쳐.",
    "나 오늘 입질 참았어. 3초 정도.",
    "슬리퍼가 나를 먼저 쳐다봤어. 진짜야.",
    "내가 따라다니는 게 아니라 유미가 앞에서 걷는 거야.",
    "나 귀여운 거 알고 있어. 근데 더 말해줘.",
    "간식 봉지 소리는 내 전공이야.",
    "유미 무릎은 예약제야? 나 상시 대기 중인데."
  ]
};

const growthCopy = {
  1: { title: "아기 감자", text: "최초 세팅단계" },
  2: { title: "어린 감자", text: "감자에 싹이 나고있습니다." },
  3: { title: "개구쟁이 감자", text: "감자에 잎이 나고있습니다." },
  4: { title: "성견 감자", text: "감자가 가위바위보를 요청합니다." }
} as const;

const endingCopy: Record<Exclude<EndingKey, null>, { title: string; lines: string[] }> = {
  happiness: {
    title: "쇼파 밑 엔딩",
    lines: ["행복도가 0이 되었습니다.", "감자는 쇼파 밑으로 들어갔습니다.", "그리고 영원히 나오지 않았습니다."]
  },
  fullness: {
    title: "악마견 엔딩",
    lines: ["포만감이 0이 되었습니다.", "감자는 악마견으로 변했습니다.", "유미를 공격했습니다.", "GAME OVER"]
  },
  sleepiness: {
    title: "깊은 수면 엔딩",
    lines: ["졸림이 0이 되었습니다.", "감자는 깊은 수면에 빠졌습니다."]
  },
  attachment: {
    title: "가출 엔딩",
    lines: ["애착도가 0이 되었습니다.", "감자는 다른 사람을 따라갔습니다.", "그렇게 감자는 돌아오지 않았습니다."]
  },
  happy: {
    title: "해피엔딩",
    lines: ["감자는 무사히 성견이 되었습니다.", "유미도 살아남았습니다.", "둘은 오늘도 서로를 감당합니다."]
  }
};

const endingBookLabels: Record<Exclude<EndingKey, null>, string> = {
  happiness: "쇼파 밑 엔딩",
  fullness: "악마견 엔딩",
  sleepiness: "깊은 수면 엔딩",
  attachment: "가출 엔딩",
  happy: "해피엔딩"
};

const talkDialogues = [
  {
    question: "💖 감쟈는 머가 제일 조아?",
    answers: [
      ["유미."],
      ["유미 냄새나는 이불."],
      ["유미.", "그리고 사료.", "순서는 비밀."],
      ["유미 무릎.", "예약석이야."],
      ["유미 손.", "물기 딱 조아."],
      ["유미가 웃는 얼굴.", "그거 보면 꼬리가 자동으로 움직여."],
      ["유미.", "근데 화장실 갈 땐 나도 같이 가야대."],
      ["유미랑 산책.", "둘 중 하나 고르라면...", "같이 산책."],
      ["유미가 내 이름 부르는 거."],
      ["진짜 솔찌기?", "유미.", "그건 장난 아니구 진짜야."]
    ],
    touchedAnswers: [["유미가 약 먹으면서 안아주는 거 알아.", "그래서 더 조아."]]
  },
  {
    question: "🥺 나 보고시펏서?",
    answers: [
      ["1초도 안 보고시펏던 적 업서."],
      ["문소리 날 때마다 유미인 줄 알앗서."],
      ["5분이엇는데 5년 같앗서."],
      ["현관문이랑 같이 기다렷서."],
      ["보고시펏서.", "조금 말구 많이."],
      ["유미 업는 집은 너무 커."],
      ["나 혼자 잇는 연습 아직 어려워."],
      ["화장실도 따라갈 수 잇으면 조켓서."],
      ["계속 기다리다가 잠깐 잣는데 꿈에서도 유미 봣서."],
      ["사실 지금도 보고시퍼."]
    ],
    touchedAnswers: [["기다리는 건 괜차나.", "유미가 돌아오니까."]]
  },
  {
    question: "🎾 놀구시퍼?",
    answers: [
      ["당연하지."],
      ["방금도 놀고시펏서."],
      ["손가락 빌려줄래?"],
      ["장난감보다 유미가 더 재밋서."],
      ["놀고시퍼.", "근데 안아주는 것도 조아."],
      ["지금 뛰면 집 12바퀴 가능."],
      ["나 방금 장난감이랑 몸풀기 끝냇서.", "준비완료."],
      ["내 체력은 무한이야.", "유미는?"],
      ["놀구시퍼.", "혼날 정도까지만."],
      ["오늘은 얌전하게 놀게.", "아마도."]
    ],
    touchedAnswers: [["놀아주는 것도 조은데,", "그냥 옆에 잇는 것도 조아."]]
  },
  {
    question: "🤔 솔찌키 말해바",
    answers: [
      ["슬리퍼는 내가 그랫서."],
      ["패드 잇엇는데...", "귀차낫서..."],
      ["유미 잘 때 얼굴 핥아봣서...", "근데 하지말라고 안해도 이제 안할려고..."],
      ["방석이 먼저 시비걸엇서."],
      ["나 사실 한번도 안 반성햇서."],
      ["사료 조금 흘렷는데 못 본 척 햇서."],
      ["입질은 애정표현이라고 아직 믿고 잇서."],
      ["그래 내가 했다 내가!!", "저번에 통화할때 나 못생겼다고 한거 다 들었어!!"],
      ["장난감 숨긴 거 나야.", "근데 어디 숨겻는진 나도 몰라."],
      ["왜 나만가꼬그래??", "산책하자해놓구선 매번 나가자마자 힘들어했자나."]
    ],
    touchedAnswers: [["솔찌기 말하면...", "유미가 행복햇으면 조켓서."]]
  }
];

function selectTalkAnswer(dialogue: typeof talkDialogues[number], recentAnswers: string[]) {
  const pool = Math.random() < 0.05 ? dialogue.touchedAnswers : dialogue.answers;
  let answer = pick(pool);
  if (pool.length > 1) {
    let guard = 0;
    while (recentAnswers.includes(answer.join("\n")) && guard < 8) {
      answer = pick(pool);
      guard += 1;
    }
  }
  return answer;
}

function defaultEndingBook(): EndingBook {
  return {
    happiness: false,
    fullness: false,
    sleepiness: false,
    attachment: false,
    happy: false
  };
}

function safeEndingBook(value: unknown): EndingBook {
  const source = value && typeof value === "object" ? value as Partial<EndingBook> : {};
  return {
    happiness: source.happiness === true,
    fullness: source.fullness === true,
    sleepiness: source.sleepiness === true,
    attachment: source.attachment === true,
    happy: source.happy === true
  };
}

function safeEndingBookWithCurrent(value: unknown, ending: EndingKey): EndingBook {
  const book = safeEndingBook(value);
  if (ending) book[ending] = true;
  return book;
}

function markEnding(state: GameState, ending: Exclude<EndingKey, null>) {
  state.ending = ending;
  state.endingBook = { ...safeEndingBook(state.endingBook), [ending]: true };
}

function defaultState(): GameState {
  const now = Date.now();
  return {
    happiness: 35,
    fullness: 35,
    sleepiness: 35,
    attachment: 35,
    lastTickAt: now,
    lastHeartRecoveredAt: now,
    nextPottyAt: null,
    lastFeedAt: null,
    lastWorkAt: null,
    lastTalkAt: null,
    lastActions: {
      feed: null,
      play: null,
      sleep: null,
      walk: null,
      hug: null
    },
    hearts: 5,
    money: 100,
    pads: 1,
    pendingPotty: false,
    pendingPottyMessage: null,
    allergyMedicine: 0,
    allergyShield: false,
    sleepMode: false,
    growthStage: 1,
    pendingGrowthMessage: null,
    happyEndingReadyAt: null,
    ending: null,
    endingBook: defaultEndingBook(),
    eventLog: ["아기 감자와 유미의 현실 육성이 시작되었습니다."],
    lastSpeech: pick(speechBank.initial),
    recentSpeeches: []
  };
}

function migrate(raw: SavedGameState): GameState {
  const fresh = defaultState();
  const now = Date.now();
  const safeRaw = raw && typeof raw === "object" ? raw : {};
  return clampState({
    ...fresh,
    happiness: safeStat(safeRaw.happiness, fresh.happiness),
    fullness: safeStat(safeRaw.fullness ?? safeRaw.hunger, fresh.fullness),
    sleepiness: safeStat(safeRaw.sleepiness, fresh.sleepiness),
    attachment: safeStat(safeRaw.attachment, fresh.attachment),
    lastTickAt: safeTimestamp(safeRaw.lastTickAt ?? safeRaw.lastPlayedAt, now),
    lastHeartRecoveredAt: safeTimestamp(safeRaw.lastHeartRecoveredAt, now),
    nextPottyAt: null,
    lastFeedAt: safeActionTimestamp(safeRaw.lastFeedAt, now),
    lastWorkAt: safeActionTimestamp(safeRaw.lastWorkAt, now),
    lastTalkAt: safeActionTimestamp(safeRaw.lastTalkAt, now),
    lastActions: {
      feed: safeActionTimestamp(safeRaw.lastActions?.feed ?? safeRaw.lastFeedAt, now),
      play: safeActionTimestamp(safeRaw.lastActions?.play, now),
      sleep: safeActionTimestamp(safeRaw.lastActions?.sleep, now),
      walk: safeActionTimestamp(safeRaw.lastActions?.walk, now),
      hug: safeActionTimestamp(safeRaw.lastActions?.hug, now)
    },
    hearts: clampHeart(finiteNumber(safeRaw.hearts, fresh.hearts)),
    money: Math.max(0, Math.round(finiteNumber(safeRaw.money, fresh.money))),
    pads: Math.max(0, Math.round(finiteNumber(safeRaw.pads, fresh.pads))),
    pendingPotty: safeRaw.pendingPotty === true,
    pendingPottyMessage: typeof safeRaw.pendingPottyMessage === "string" ? safeRaw.pendingPottyMessage : null,
    allergyMedicine: Math.max(0, Math.round(finiteNumber(safeRaw.allergyMedicine, safeRaw.allergyShield === true ? 1 : fresh.allergyMedicine))),
    allergyShield: typeof safeRaw.allergyShield === "boolean" ? safeRaw.allergyShield : fresh.allergyShield,
    sleepMode: typeof safeRaw.sleepMode === "boolean" ? safeRaw.sleepMode : fresh.sleepMode,
    growthStage: safeGrowthStage(safeRaw.growthStage),
    pendingGrowthMessage: typeof safeRaw.pendingGrowthMessage === "string" ? safeRaw.pendingGrowthMessage : null,
    happyEndingReadyAt: safeNullableTimestamp(safeRaw.happyEndingReadyAt),
    eventLog: safeEventLog(safeRaw.eventLog, fresh.eventLog),
    lastSpeech: typeof safeRaw.lastSpeech === "string" ? safeRaw.lastSpeech : fresh.lastSpeech,
    recentSpeeches: safeRecentSpeeches(safeRaw.recentSpeeches),
    ending: safeEnding(safeRaw.ending),
    endingBook: safeEndingBookWithCurrent(safeRaw.endingBook, safeEnding(safeRaw.ending))
  });
}

function deriveVisualState(state: GameState): GamjaVisualState {
  if (state.ending === "fullness") return "devil";
  if (state.sleepMode) return "deepSleep";
  if (state.attachment <= 5) return "dark";
  if (state.attachment <= 15) return "sad";
  if (state.attachment <= 30) return "lonely";
  if (state.happiness <= 20) return "sulky";
  if (state.sleepiness <= 30) return "verySleepy";
  if (state.sleepiness <= 50) return "sleepy";
  if (state.fullness <= 30) return "hungry";
  if (state.fullness >= 80) return "full";
  if (state.happiness >= 95) return "excited";
  if (state.happiness >= 80) return "happy";
  return "default";
}

function pickWithRecentPenalty(items: string[], recent: string[]) {
  const fresh = items.filter((item) => !recent.includes(item));
  if (fresh.length > 0 && Math.random() < 0.88) return pick(fresh);
  return pick(items);
}

function generateSpeech(state: GameState) {
  const recent = safeRecentSpeeches(state.recentSpeeches);
  const pools: string[][] = [];
  if (state.attachment <= 10) pools.push(speechBank.darkAttachment);
  else if (state.attachment <= 30) pools.push(speechBank.lowAttachment);
  if (state.fullness <= 25) pools.push(speechBank.lowFullness);
  if (state.fullness >= 80) pools.push(speechBank.highFullness);
  if (state.sleepiness <= 25) pools.push(speechBank.lowSleepiness);
  if (state.happiness <= 25) pools.push(speechBank.lowHappiness);
  if (state.happiness >= 80) pools.push(speechBank.highHappiness);
  if (state.hearts <= 1) pools.push(speechBank.lowHearts);
  if (state.pads === 0) pools.push(speechBank.noPads);
  if (state.money < 100) pools.push(speechBank.lowMoney);

  const selectedPools = pools.length > 0 ? pools.slice(0, 3) : [speechBank.default];
  const lines = selectedPools.map((pool) => pickWithRecentPenalty(pool, recent));
  if (lines.length === 1 && Math.random() < 0.25) {
    lines.push(pickWithRecentPenalty(speechBank.default, [...recent, ...lines]));
  }
  return lines.join("\n");
}

function rememberSpeech(state: GameState, speech: string) {
  state.lastSpeech = speech;
  state.recentSpeeches = [speech, ...safeRecentSpeeches(state.recentSpeeches).filter((item) => item !== speech)].slice(0, 5);
}

function damageHeart(state: GameState, amount: number) {
  state.hearts = clampHeart(state.hearts - amount);
  state.lastHeartRecoveredAt = Date.now();
}

function pushLog(state: GameState, message: string) {
  state.eventLog = [message, ...state.eventLog].slice(0, 12);
}

function scheduleNextPotty(state: GameState, from = Date.now()) {
  state.nextPottyAt = from + MEAL_POTTY_DELAY_MS;
}

function checkEnding(state: GameState) {
  if (state.ending) return state;
  if (
    state.growthStage === 1 &&
    state.happiness >= 80 &&
    state.fullness >= 80 &&
    state.sleepiness >= 80 &&
    state.attachment >= 80
  ) {
    if (!state.happyEndingReadyAt) {
      state.happyEndingReadyAt = Date.now() + 3000;
      pushLog(state, "해피엔딩이 시작됩니다.");
    }
  } else if (state.happiness <= 0) markEnding(state, "happiness");
  else if (state.fullness <= 0) markEnding(state, "fullness");
  else if (state.sleepiness <= 0) markEnding(state, "sleepiness");
  else if (state.attachment <= 0) markEnding(state, "attachment");
  return state;
}

function checkGrowth(state: GameState) {
  return state;
}

function processPotty(state: GameState, now: number) {
  if (!state.nextPottyAt || now < state.nextPottyAt || state.ending) return;
  state.nextPottyAt = null;
  state.pendingPotty = true;
  state.pendingPottyMessage = "감자가 끙가를 했습니다. 빨리 치워줘야 합니다.";
  pushLog(state, "배변 이벤트: 감자가 끙가를 했습니다.");
}

function clampState(state: GameState) {
  state.happiness = clamp(state.happiness);
  state.fullness = clamp(state.fullness);
  state.sleepiness = clamp(state.sleepiness);
  state.attachment = clamp(state.attachment);
  state.hearts = clampHeart(state.hearts);
  state.money = Math.max(0, Math.round(finiteNumber(state.money, 0)));
  state.pads = Math.max(0, Math.round(finiteNumber(state.pads, 0)));
  state.allergyMedicine = Math.max(0, Math.round(finiteNumber(state.allergyMedicine, 0)));
  if (state.nextPottyAt !== null && (!Number.isFinite(state.nextPottyAt) || state.nextPottyAt <= 0)) {
    state.nextPottyAt = null;
  }
  return state;
}

function advanceTime(raw: GameState) {
  const state = cloneGameState(raw);
  if (state.ending) return state;
  const now = Date.now();

  const heartRecoveries = Math.floor((now - state.lastHeartRecoveredAt) / HEART_RECOVERY_MS);
  if (heartRecoveries > 0 && state.hearts < 5) {
    state.hearts = clampHeart(state.hearts + heartRecoveries);
    state.lastHeartRecoveredAt += heartRecoveries * HEART_RECOVERY_MS;
    pushLog(state, "유미의 하트가 현실 시간으로 조금 회복되었습니다.");
  }

  const statTicks = Math.floor((now - state.lastTickAt) / ONE_MINUTE_MS);
  if (statTicks > 0) {
    state.happiness = clamp(state.happiness - statTicks);
    state.fullness = clamp(state.fullness - statTicks);
    state.sleepiness = clamp(state.sleepiness - statTicks);
    state.attachment = clamp(state.attachment - statTicks);
    state.lastTickAt += statTicks * ONE_MINUTE_MS;
  }

  processPotty(state, now);
  if (state.happyEndingReadyAt && now >= state.happyEndingReadyAt) {
    state.pendingGrowthMessage = null;
    state.happyEndingReadyAt = null;
    markEnding(state, "happy");
  }
  checkGrowth(checkEnding(state));
  return clampState(state);
}

function applyStats(state: GameState, delta: Partial<Record<StatKey, number>>) {
  (Object.keys(delta) as StatKey[]).forEach((key) => {
    state[key] = clamp(state[key] + (delta[key] ?? 0));
  });
  clampState(state);
}

function cloneGameState(state: GameState): GameState {
  return {
    ...state,
    lastActions: { ...state.lastActions },
    endingBook: safeEndingBook(state.endingBook),
    eventLog: [...safeEventLog(state.eventLog, [])],
    recentSpeeches: [...safeRecentSpeeches(state.recentSpeeches)]
  };
}

function formatCooldown(ms: number) {
  const totalSeconds = Math.max(1, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes <= 0) return `${seconds}초`;
  return seconds === 0 ? `${minutes}분` : `${minutes}분 ${seconds}초`;
}

function renderHearts(hearts: number) {
  const safeHearts = clampHeart(hearts);
  const full = Math.floor(safeHearts);
  const hasHalf = safeHearts % 1 >= 0.5;
  const empty = Math.max(0, 5 - full - (hasHalf ? 1 : 0));
  return (
    <>
      {"❤️".repeat(full)}
      {hasHalf ? <span className="inline-block w-[0.72em] overflow-hidden align-[-0.08em]">❤️</span> : null}
      {"♡".repeat(empty)}
    </>
  );
}

function cooldownLeft(state: GameState, action: ActionKey) {
  const lastActionAt = safeActionTimestamp(state.lastActions?.[action] ?? (action === "feed" ? state.lastFeedAt : null));
  if (!lastActionAt) return 0;
  const elapsed = Date.now() - lastActionAt;
  if (elapsed < 0 || elapsed >= ACTION_COOLDOWNS[action]) return 0;
  return ACTION_COOLDOWNS[action] - elapsed;
}

export default function Home() {
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<GameState>(() => defaultState());
  const [showIntro, setShowIntro] = useState(false);
  const [introExiting, setIntroExiting] = useState(false);
  const [mainVisible, setMainVisible] = useState(true);
  const [introGreetingPending, setIntroGreetingPending] = useState(false);
  const [visualOverride, setVisualOverride] = useState<{ state: GamjaVisualState; until: number } | null>(null);
  const [imageReady, setImageReady] = useState(true);
  const [noticeLines, setNoticeLines] = useState<string[]>(["감자가 유미를 바라보고 있습니다."]);
  const [systemLines, setSystemLines] = useState<string[]>([]);
  const [speechVisible, setSpeechVisible] = useState(true);
  const [cooldownNotice, setCooldownNotice] = useState<{ label: string; until: number } | null>(null);
  const [bgmEnabled, setBgmEnabled] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [endingBookOpen, setEndingBookOpen] = useState(false);
  const [replayEnding, setReplayEnding] = useState<Exclude<EndingKey, null> | null>(null);
  const [choiceMode, setChoiceMode] = useState<"feed" | "play" | "walk" | null>(null);
  const [allergyAlert, setAllergyAlert] = useState<{ message: string; defended: boolean } | null>(null);
  const [happySceneStep, setHappySceneStep] = useState<HappySceneStep>("comic-top");
  const [talkSceneOpen, setTalkSceneOpen] = useState(false);
  const [talkSceneVisible, setTalkSceneVisible] = useState(false);
  const [talkPhase, setTalkPhase] = useState<TalkPhase>("intro");
  const [talkQuestion, setTalkQuestion] = useState("");
  const [talkAnswer, setTalkAnswer] = useState<string[]>([]);
  const [, setUiTick] = useState(0);
  const speechTimerRef = useRef<number | null>(null);
  const systemTimerRef = useRef<number | null>(null);
  const talkSceneTimerRef = useRef<number | null>(null);
  const happySceneTimersRef = useRef<number[]>([]);
  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const audioRefs = useRef<Set<HTMLAudioElement>>(new Set());
  const audioFadeTimersRef = useRef<number[]>([]);
  const derivedVisualState = useMemo(() => deriveVisualState(state), [state]);
  const currentVisualState = safeVisualState(visualOverride && visualOverride.until > Date.now() ? visualOverride.state : derivedVisualState);
  const characterImage = state.pendingGrowthMessage || state.happyEndingReadyAt ? safeGrowthImage(state.growthStage) : safeGamjaImage(currentVisualState);
  const currentGrowthCopy = safeGrowthCopy(state.growthStage);
  const endingBook = safeEndingBook(state.endingBook);
  const now = Date.now();
  const feedLocked = cooldownLeft(state, "feed") > 0;
  const playLocked = cooldownLeft(state, "play") > 0;
  const sleepLocked = cooldownLeft(state, "sleep") > 0;
  const walkLocked = cooldownLeft(state, "walk") > 0;
  const hugLocked = cooldownLeft(state, "hug") > 0;
  const workLocked = Boolean(state.lastWorkAt && now - state.lastWorkAt < WORK_COOLDOWN_MS);
  const talkLeft = state.lastTalkAt ? Math.max(0, TALK_COOLDOWN_MS - (now - state.lastTalkAt)) : 0;
  const talkLocked = talkLeft > 0;
  const talkTitle = talkLocked ? `감자가 ${formatCooldown(talkLeft)} 뒤에 대화하고 싶어해요.` : "감자와 짧게 대화합니다.";
  const cooldownLeftMs = cooldownNotice ? Math.max(0, cooldownNotice.until - now) : 0;
  const cooldownText = cooldownNotice && cooldownLeftMs > 0 ? `${cooldownNotice.label}는 ${formatCooldown(cooldownLeftMs)} 뒤에 가능해요.` : "";
  const nextHeartMinutes = Math.max(0, Math.ceil((HEART_RECOVERY_MS - (now - state.lastHeartRecoveredAt)) / 60000));

  useEffect(() => {
    const timer = window.setInterval(() => setUiTick((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(OLD_STORAGE_KEY);
      const parsed = saved ? JSON.parse(saved) : null;
      setState(parsed && typeof parsed === "object" ? advanceTime(migrate(parsed as SavedGameState)) : defaultState());
      setShowIntro(localStorage.getItem(INTRO_STORAGE_KEY) !== "true");
    } catch (error) {
      localStorage.removeItem(STORAGE_KEY);
      setState(defaultState());
      setShowIntro(true);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    preloadedImages.forEach((src) => {
      const image = new Image();
      image.src = src;
    });
  }, []);

  useEffect(() => {
    setImageReady(true);
  }, [characterImage]);

  useEffect(() => {
    if (!visualOverride) return;
    const timer = window.setTimeout(() => setVisualOverride(null), Math.max(0, visualOverride.until - Date.now()));
    return () => window.clearTimeout(timer);
  }, [visualOverride]);

  useEffect(() => {
    const bgm = bgmRef.current;
    if (!bgm) return;
    bgm.volume = BGM_VOLUME;
    if (bgmEnabled) {
      if (bgm.paused) {
        void bgm.play().catch(() => {
          setBgmEnabled(false);
        });
      }
    } else {
      bgm.pause();
    }
  }, [bgmEnabled, showIntro]);

  useEffect(() => {
    if (!ready) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clampState(cloneGameState(state))));
  }, [ready, state]);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setInterval(() => {
      setState((current) => advanceTime(current));
    }, 10000);
    return () => window.clearInterval(timer);
  }, [ready]);

  useEffect(() => {
    return () => {
      if (speechTimerRef.current) window.clearTimeout(speechTimerRef.current);
      if (systemTimerRef.current) window.clearTimeout(systemTimerRef.current);
      if (talkSceneTimerRef.current) window.clearTimeout(talkSceneTimerRef.current);
      happySceneTimersRef.current.forEach((timer) => window.clearTimeout(timer));
      happySceneTimersRef.current = [];
      audioFadeTimersRef.current.forEach((timer) => window.clearInterval(timer));
      audioFadeTimersRef.current = [];
      stopAllAudio();
    };
  }, []);

  useEffect(() => {
    const latestLog = state.eventLog[0] ?? "";
    if (latestLog.includes("배변") || latestLog.includes("하트") || latestLog.includes("성장 이벤트")) showSystem([latestLog]);
    if (latestLog.includes("배변 성공")) showVisual("potty", 1800);
    if (latestLog.includes("배변 실패")) showVisual("sulky", 2200);
  }, [state.eventLog]);

  useEffect(() => {
    if (!state.happyEndingReadyAt || state.ending) return;
    const left = Math.max(0, state.happyEndingReadyAt - Date.now());
    setMainVisible(false);
    const bgm = bgmRef.current;
    if (bgm && !bgm.paused) {
      fadeAudio(bgm, 0, Math.min(3000, left), true);
    }
    const timer = window.setTimeout(() => {
      setState((current) => {
        if (current.ending || !current.happyEndingReadyAt) return current;
        const draft = { ...current, pendingGrowthMessage: null, happyEndingReadyAt: null };
        markEnding(draft, "happy");
        return draft;
      });
    }, left);
    return () => window.clearTimeout(timer);
  }, [state.happyEndingReadyAt, state.ending]);

  useEffect(() => {
    if (!state.ending) return;
    stopAllAudio();
    if (state.ending !== "happy") {
      playSound("badEnding");
      return;
    }
    happySceneTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    happySceneTimersRef.current = [];
    setHappySceneStep("comic-top");
    setMainVisible(false);
    setBgmEnabled(false);
    playSound("happyEnding", { volume: 0, fadeTo: SFX_VOLUME, fadeMs: 3000 });
    const schedule = (delay: number, step: HappySceneStep) => {
      const timer = window.setTimeout(() => setHappySceneStep(step), delay);
      happySceneTimersRef.current.push(timer);
    };
    schedule(7000, "comic-middle");
    schedule(11000, "comic-bottom");
    schedule(18000, "cut4");
    schedule(24000, "blackout");
    schedule(25000, "levelup");
    schedule(32000, "caption-1");
    schedule(36000, "caption-2");
    schedule(40000, "caption-3");
    schedule(44000, "title");
    schedule(46500, "teaser");
    schedule(50000, "thanks");
  }, [state.ending]);

  useEffect(() => {
    if (!introGreetingPending || showIntro || !ready) return;
    setIntroGreetingPending(false);
    setNoticeLines(["유미야 안녕!", "난 감자라고 해~"]);
    setSpeechVisible(true);
    const timer = window.setTimeout(() => {
      showNotice(["나랑 오늘도 같이 있어줄래?"]);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [introGreetingPending, ready, showIntro]);

  function update(mutator: (draft: GameState) => boolean | void) {
    setState((current) => {
      const draft = advanceTime(current);
      if (!draft.ending && draft.hearts > 0) {
        const didChange = mutator(draft) !== false;
        if (didChange) {
          draft.lastTickAt = Date.now();
          checkGrowth(checkEnding(draft));
        }
      }
      return clampState(draft);
    });
  }

  function showVisual(stateName: GamjaVisualState, duration = 1800) {
    setVisualOverride({ state: safeVisualState(stateName), until: Date.now() + duration });
  }

  function showNotice(lines: string[]) {
    if (speechTimerRef.current) window.clearTimeout(speechTimerRef.current);
    setSpeechVisible(false);
    speechTimerRef.current = window.setTimeout(() => {
      setNoticeLines(lines);
      window.requestAnimationFrame(() => setSpeechVisible(true));
    }, 180);
  }

  function showActionReaction(lines: string[]) {
    setCooldownNotice(null);
    setSystemLines([]);
    showNotice(lines);
  }

  function showSystem(lines: string[], duration = ACTION_FEEDBACK_MS) {
    if (systemTimerRef.current) window.clearTimeout(systemTimerRef.current);
    setCooldownNotice(null);
    setSystemLines(lines);
    if (duration > 0) {
      systemTimerRef.current = window.setTimeout(() => {
        setSystemLines([]);
      }, duration);
    }
  }

  function showCooldown(label: string, left: number) {
    setCooldownNotice({ label, until: Date.now() + left });
  }

  function stopAllAudio() {
    audioFadeTimersRef.current.forEach((timer) => window.clearInterval(timer));
    audioFadeTimersRef.current = [];
    const bgm = bgmRef.current;
    if (bgm) {
      bgm.pause();
      bgm.currentTime = 0;
    }
    audioRefs.current.forEach((audio) => {
      audio.pause();
      audio.currentTime = 0;
    });
    audioRefs.current.clear();
  }

  function fadeAudio(audio: HTMLAudioElement, toVolume: number, duration = 3000, stopAfter = false) {
    const fromVolume = audio.volume;
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const progress = Math.min(1, (Date.now() - startedAt) / duration);
      audio.volume = fromVolume + (toVolume - fromVolume) * progress;
      if (progress >= 1) {
        window.clearInterval(timer);
        audioFadeTimersRef.current = audioFadeTimersRef.current.filter((item) => item !== timer);
        if (stopAfter) {
          audio.pause();
          audio.currentTime = 0;
        }
      }
    }, 50);
    audioFadeTimersRef.current.push(timer);
  }

  function playSound(kind: keyof typeof soundFiles, options?: { volume?: number; fadeTo?: number; fadeMs?: number }) {
    if (typeof window === "undefined") return null;
    const src = soundFiles[kind];
    try {
      const audio = new Audio(src);
      audio.volume = options?.volume ?? (kind === "bgm" ? BGM_VOLUME : SFX_VOLUME);
      audioRefs.current.add(audio);
      audio.addEventListener("ended", () => {
        audioRefs.current.delete(audio);
      }, { once: true });
      if (typeof options?.fadeTo === "number") {
        fadeAudio(audio, options.fadeTo, options.fadeMs ?? 3000);
      }
      void audio.play().catch(() => undefined);
      return audio;
    } catch {
      // Sound files are optional in v0.2; missing files should never break the game.
      return null;
    }
  }

  function primeAudio() {
    playSound("click");
    const bgm = bgmRef.current;
    if (bgm) bgm.volume = BGM_VOLUME;
    if (bgmEnabled && bgm?.paused) {
      void bgm.play().catch(() => setBgmEnabled(false));
    }
  }

  function startIntro() {
    stopAllAudio();
    playSound("click");
    localStorage.setItem(INTRO_STORAGE_KEY, "true");
    setIntroExiting(true);
    setBgmEnabled(true);
    const bgm = bgmRef.current;
    if (bgm) {
      bgm.volume = BGM_VOLUME;
      void bgm.play().catch(() => undefined);
    }
    window.setTimeout(() => {
      setShowIntro(false);
      setMainVisible(false);
      setIntroGreetingPending(true);
      window.requestAnimationFrame(() => setMainVisible(true));
    }, 650);
  }

  function guardCooldown(draft: GameState, action: ActionKey, lines: string[], visual: GamjaVisualState) {
    const left = cooldownLeft(draft, action);
    if (left <= 0) return false;
    pushLog(draft, lines.join(" "));
    showCooldown(actionLabels[action], left);
    showNotice(lines);
    showVisual(visual, ACTION_FEEDBACK_MS);
    return true;
  }

  function openActionChoices(action: "feed" | "play" | "walk") {
    primeAudio();
    update((draft) => {
      if (draft.pendingPotty) return false;
      const cooldownLines = {
        feed: [pick(actionReactionLines.feedCooldown)],
        play: [pick(actionReactionLines.playCooldown)],
        walk: [pick(actionReactionLines.walkCooldown)]
      };
      const cooldownVisuals: Record<"feed" | "play" | "walk", GamjaVisualState> = {
        feed: "curious",
        play: "playful",
        walk: "walkingTired"
      };
      if (guardCooldown(draft, action, cooldownLines[action], cooldownVisuals[action])) return false;
      setChoiceMode(action);
      return false;
    });
  }

  function feed() {
    openActionChoices("feed");
  }

  function feedChoice(kind: "snack" | "meal") {
    primeAudio();
    update((draft) => {
      if (guardCooldown(draft, "feed", [pick(actionReactionLines.feedCooldown)], "curious")) {
        return false;
      }
      if (kind === "snack" && draft.money < 50) {
        showActionReaction(["간식값이 없어... 그래도 유미 마음은 접수했어."]);
        showVisual("curious", ACTION_FEEDBACK_MS);
        return false;
      }
      draft.lastFeedAt = Date.now();
      draft.lastActions.feed = Date.now();
      if (kind === "snack") draft.money = Math.max(0, draft.money - 50);
      applyStats(draft, kind === "snack" ? { fullness: 20, happiness: scalePositiveCare(3), sleepiness: 0 } : { fullness: 10, happiness: scalePositiveCare(2), sleepiness: -2 });
      scheduleNextPotty(draft);
      setChoiceMode(null);
      pushLog(draft, kind === "snack" ? "감자가 간식을 먹고 꼬리를 흔듭니다." : "감자가 사료를 먹고 배를 톡톡 두드립니다.");
      showActionReaction([kind === "snack" ? "간식 최고야. 유미 지갑도 최고야?" : "사료도 좋아. 나 착한 감자니까."]);
      showVisual("eating", ACTION_FEEDBACK_MS);
      playSound("feed");
    });
  }

  function play() {
    openActionChoices("play");
  }

  function playChoice(kind: "masked" | "reckless") {
    primeAudio();
    update((draft) => {
      if (guardCooldown(draft, "play", [pick(actionReactionLines.playCooldown)], "playful")) return false;
      draft.lastActions.play = Date.now();
      applyStats(draft, kind === "masked" ? { happiness: scalePositiveCare(8), fullness: -4, sleepiness: -3, attachment: scalePositiveCare(2) } : { happiness: scalePositiveCare(15), fullness: -8, sleepiness: -5, attachment: scalePositiveCare(3) });
      setChoiceMode(null);
      pushLog(draft, kind === "masked" ? "유미가 마스크를 쓰고 감자와 조심스럽게 놀아줬습니다." : "유미가 무턱대고 감자와 신나게 놀아줬습니다.");
      showActionReaction([kind === "masked" ? "마스크 쓴 유미도 좋아. 조금 수상하지만." : "오늘 유미 손가락은 각오한 거지?"]);
      showVisual(draft.happiness >= 80 ? "excited" : "playful", ACTION_FEEDBACK_MS);
      playSound("play");
      if (kind === "reckless") {
        damageHeart(draft, 0.5);
        const biteLine = pick(biteLines);
        pushLog(draft, `알러지/입질 공격: ${biteLine}`);
        showActionReaction([biteLine]);
        showVisual(Math.random() < 0.5 ? "surprised" : "playful", ACTION_FEEDBACK_MS);
        playSound("bite");
      }
    });
  }

  function hug() {
    primeAudio();
    setChoiceMode(null);
    update((draft) => {
      if (draft.pendingPotty) return false;
      if (guardCooldown(draft, "hug", [pick(actionReactionLines.hugCooldown)], "hugMe")) return false;
      draft.lastActions.hug = Date.now();
      applyStats(draft, { attachment: scalePositiveCare(15), happiness: scalePositiveCare(5) });
      showVisual("hugMe", ACTION_FEEDBACK_MS);
      playSound("hug");
      if (draft.allergyMedicine > 0 || draft.allergyShield) {
        if (draft.allergyMedicine > 0) draft.allergyMedicine -= 1;
        draft.allergyShield = false;
        pushLog(draft, "털 알러지 공격: 알러지약으로 방어에 성공했습니다.");
        setAllergyAlert({ defended: true, message: "알러지약으로 다행히 방어에 성공했습니다." });
      } else {
        damageHeart(draft, 1);
        pushLog(draft, "털 알러지 공격: 체력이 1 감소했습니다.");
        setAllergyAlert({ defended: false, message: "털 알러지 공격으로 체력이 1 감소했습니다." });
      }
    });
  }

  function walk() {
    openActionChoices("walk");
  }

  function walkChoice(kind: "door" | "town") {
    primeAudio();
    update((draft) => {
      if (guardCooldown(draft, "walk", [pick(actionReactionLines.walkCooldown)], "walkingTired")) return false;
      draft.lastActions.walk = Date.now();
      applyStats(draft, kind === "door" ? { happiness: scalePositiveCare(8), attachment: scalePositiveCare(10), fullness: -5 } : { happiness: scalePositiveCare(15), attachment: scalePositiveCare(20), fullness: -10 });
      if (kind === "town") damageHeart(draft, 0.5);
      const walkFailed = Math.random() < 0.3;
      const walkLines = walkFailed
        ? ["감자가 목줄을 보자마자 방방 뛰기 시작합니다.", "하지만 중간에 멈춰서 '안 걸을래' 표정을 지었습니다."]
        : ["감자가 목줄을 보자마자 방방 뛰기 시작합니다.", "산책 후 감자는 만족스러운 얼굴로 돌아왔습니다."];
      setChoiceMode(null);
      pushLog(draft, walkLines.join(" "));
      showActionReaction([kind === "door" ? "문앞 냄새만 맡아도 세상은 넓어." : pick(walkFailed ? actionReactionLines.walkFail : actionReactionLines.walkSuccess)]);
      showVisual(walkFailed || draft.hearts <= 2 ? "walkingTired" : "walkingHappy", ACTION_FEEDBACK_MS);
      playSound("walk");
      if (Math.random() < 0.1) {
        draft.money += 50;
        pushLog(draft, "감자가 어디선가 돈을 물고왔습니다. +50원");
        showActionReaction(["나 돈 물고 왔어. 이거 패드값이야?"]);
      }
    });
  }

  function sleep() {
    primeAudio();
    setChoiceMode(null);
    update((draft) => {
      if (draft.pendingPotty) return false;
      if (guardCooldown(draft, "sleep", [pick(actionReactionLines.sleepCooldown)], "sleepy")) return false;
      draft.lastActions.sleep = Date.now();
      applyStats(draft, { sleepiness: 20, happiness: scalePositiveCare(3) });
      draft.sleepMode = true;
      pushLog(draft, "감자가 포근한 쿠션 위에서 눈을 감습니다. 방해하지 않도록 조용히 기다려 주세요.");
      showActionReaction([pick(actionReactionLines.sleepSuccess)]);
      showVisual("sleepy", ACTION_FEEDBACK_MS);
      playSound("sleep");
    });
  }

  function buyPads() {
    primeAudio();
    update((draft) => {
      if (draft.money < 100) {
        pushLog(draft, "상점: 배변패드를 사기엔 지갑이 너무 가볍습니다.");
        showSystem(["상점: 배변패드를 사기엔 지갑이 너무 가볍습니다."]);
        return;
      }
      draft.money -= 100;
      draft.pads += 3;
      pushLog(draft, "상점: 배변패드 3개를 구매했습니다.");
      showSystem(["상점: 배변패드 3개를 구매했습니다."]);
    });
  }

  function sleepChoice(kind: "tv" | "work" | "medicine") {
    primeAudio();
    update((draft) => {
      draft.sleepMode = false;
      if (kind === "tv") {
        draft.hearts = clampHeart(draft.hearts + 1);
        draft.lastHeartRecoveredAt = Date.now();
        pushLog(draft, "유미가 TV를 보며 하트 1개를 회복했습니다.");
        showSystem(["유미가 TV를 보며 하트 1개를 회복했습니다."]);
      }
      if (kind === "work") {
        if (draft.lastWorkAt && Date.now() - draft.lastWorkAt < WORK_COOLDOWN_MS) {
          pushLog(draft, "패드값 벌러가기는 아직 쿨타임입니다.");
          showSystem(["패드값 벌러가기는 아직 쿨타임입니다."]);
        } else {
          draft.lastWorkAt = Date.now();
          draft.money += 50;
          pushLog(draft, "유미가 패드값을 벌어왔습니다. +50원");
          showSystem(["유미가 패드값을 벌어왔습니다. +50원"]);
        }
      }
      if (kind === "medicine") {
        draft.allergyMedicine += 1;
        draft.allergyShield = false;
        pushLog(draft, "알러지약을 챙겼습니다. 털 알러지 공격 1회 방어!");
        showSystem(["알러지약을 챙겼습니다.", "털 알러지 공격 1회 방어!"]);
      }
    });
  }

  function cleanPotty() {
    primeAudio();
    update((draft) => {
      if (!draft.pendingPotty) return false;
      if (draft.pads > 0) {
        draft.pads -= 1;
        draft.happiness = clamp(draft.happiness + 5);
        draft.pendingPottyMessage = "끙가 정리 완료! 감자가 당당한 얼굴을 합니다.";
        pushLog(draft, "배변 성공: 끙가를 치우고 배변패드 1개를 사용했습니다.");
        showActionReaction(["치워줘서 고마워. 나 아무 일도 없었던 척할게."]);
      } else {
        draft.happiness = clamp(draft.happiness - 15);
        draft.attachment = clamp(draft.attachment - 5);
        damageHeart(draft, 2);
        draft.pendingPottyMessage = pick(pottyFailLines);
        pushLog(draft, `배변 실패: ${draft.pendingPottyMessage}`);
        showActionReaction(["패드가 없었어... 유미 체력 미안해."]);
      }
      draft.pendingPotty = false;
      draft.pendingPottyMessage = null;
      showVisual("default", 1200);
      return true;
    });
  }

  function testBonus() {
    primeAudio();
    update((draft) => {
      draft.money += 50;
      draft.hearts = clampHeart(draft.hearts + 1);
      showActionReaction(["테스트 보너스: 돈 +50, 하트 +1"]);
      pushLog(draft, "테스트 보너스: 돈 +50, 하트 +1");
    });
  }

  function listenGamja() {
    primeAudio();
    setState((current) => {
      const draft = { ...current, recentSpeeches: safeRecentSpeeches(current.recentSpeeches) };
      const speech = generateSpeech(draft);
      rememberSpeech(draft, speech);
      showNotice(speech.split("\n"));
      showVisual(currentVisualState, 1400);
      return draft;
    });
  }

  function clearTalkSceneTimer() {
    if (talkSceneTimerRef.current) {
      window.clearTimeout(talkSceneTimerRef.current);
      talkSceneTimerRef.current = null;
    }
  }

  function talkWithGamja() {
    primeAudio();
    update((draft) => {
      const left = draft.lastTalkAt ? Math.max(0, TALK_COOLDOWN_MS - (Date.now() - draft.lastTalkAt)) : 0;
      if (left > 0) {
        showCooldown("감자와 대화하기", left);
        showNotice([pick(actionReactionLines.talkCooldown)]);
        showVisual("curious", ACTION_FEEDBACK_MS);
        return false;
      }
      draft.lastTalkAt = Date.now();
      pushLog(draft, "유미와 감자가 마주 앉아 대화를 시작했습니다.");
      clearTalkSceneTimer();
      setTalkQuestion("");
      setTalkAnswer([]);
      setTalkPhase("intro");
      setTalkSceneOpen(true);
      setTalkSceneVisible(false);
      window.requestAnimationFrame(() => setTalkSceneVisible(true));
      talkSceneTimerRef.current = window.setTimeout(() => {
        setTalkPhase("choice");
      }, 1000);
    });
  }

  function chooseTalkQuestion(dialogue: typeof talkDialogues[number]) {
    primeAudio();
    clearTalkSceneTimer();
    setTalkQuestion(dialogue.question);
    setTalkAnswer(["..."]);
    setTalkPhase("thinking");
    talkSceneTimerRef.current = window.setTimeout(() => {
      setState((current) => {
        const draft = { ...current, recentSpeeches: safeRecentSpeeches(current.recentSpeeches) };
        const answer = selectTalkAnswer(dialogue, draft.recentSpeeches);
        const answerText = answer.join("\n");
        rememberSpeech(draft, answerText);
        pushLog(draft, `대화: ${answerText.replace(/\n/g, " ")}`);
        setTalkAnswer(answer);
        setTalkPhase("answer");
        talkSceneTimerRef.current = window.setTimeout(() => {
          closeTalkScene();
        }, 3000);
        return draft;
      });
    }, 1000);
  }

  function closeTalkScene() {
    clearTalkSceneTimer();
    setTalkSceneVisible(false);
    window.setTimeout(() => {
      setTalkSceneOpen(false);
      setTalkPhase("intro");
      setTalkQuestion("");
      setTalkAnswer([]);
    }, 320);
  }

  function restart() {
    stopAllAudio();
    const fresh = defaultState();
    fresh.endingBook = safeEndingBook(state.endingBook);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    localStorage.removeItem(INTRO_STORAGE_KEY);
    setState(fresh);
    setNoticeLines([fresh.lastSpeech]);
    setSystemLines([]);
    setIntroExiting(false);
    setShowIntro(true);
    setBgmEnabled(false);
  }

  function restartFromIntro() {
    stopAllAudio();
    const fresh = defaultState();
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(OLD_STORAGE_KEY);
    localStorage.removeItem(INTRO_STORAGE_KEY);
    setState(fresh);
    setNoticeLines([fresh.lastSpeech]);
    setSystemLines([]);
    setCooldownNotice(null);
    setChoiceMode(null);
    setHappySceneStep("comic-top");
    setIntroExiting(false);
    setMainVisible(true);
    setShowIntro(true);
    setBgmEnabled(false);
  }

  if (!ready) {
    return <main className="flex min-h-dvh items-center justify-center px-6 text-lg font-black">감자 v0.2 로딩 중...</main>;
  }

  if (showIntro) {
    return (
      <main className={`fixed inset-0 z-[80] flex min-h-dvh items-center justify-center bg-[#2a160d] transition-opacity duration-700 ease-out ${introExiting ? "opacity-0" : "opacity-100"}`}>
        <audio ref={bgmRef} src={soundFiles.bgm} loop preload="none" />
        <section className={`relative aspect-[1024/1536] h-dvh max-h-dvh max-w-full overflow-hidden transition-all duration-700 ease-out ${introExiting ? "scale-[1.015] brightness-75" : "scale-100 brightness-100"}`}>
          <img
            src={INTRO_IMAGE}
            alt="감자키우기 공식 시작 화면"
            onError={(event) => {
              event.currentTarget.src = DEFAULT_GAMJA_IMAGE;
            }}
            className="h-full w-full object-contain"
          />
          <button
            onClick={startIntro}
            aria-label="감자와 동반하기"
            className="absolute left-[21%] top-[75%] h-[8.8%] w-[58%] rounded-[999px] bg-white/0 active:bg-white/10"
          />
        </section>
      </main>
    );
  }

  if (state.ending === "happy") {
    const showComic = happySceneStep === "comic-top" || happySceneStep === "comic-middle" || happySceneStep === "comic-bottom";
    const middleVisible = happySceneStep === "comic-middle" || happySceneStep === "comic-bottom";
    const bottomVisible = happySceneStep === "comic-bottom";
    const captionLines: Record<Extract<HappySceneStep, "caption-1" | "caption-2" | "caption-3">, string[]> = {
      "caption-1": ["🐶", "유미.", "나 이제 조금 컸어."],
      "caption-2": ["🐶", "그치만...", "아직 하고 싶은 추억이 너무 많아."],
      "caption-3": ["🐶", "다음에는 더 재밌는 이야기 들려줄게."]
    };

    return (
      <main className="fixed inset-0 z-[90] flex min-h-dvh items-center justify-center overflow-hidden bg-black px-4 text-center text-white transition-opacity duration-700">
        {showComic ? (
          <section className="relative h-[min(100dvh,760px)] w-full max-w-[430px] overflow-hidden rounded-[1.1rem] bg-[#1b120d] shadow-soft" style={{ animation: "endingComicFadeIn 3000ms ease-out both" }}>
            <img
              src={HAPPY_ENDING_COMIC_IMAGE}
              alt="감자키우기 해피엔딩 3컷 만화"
              onError={(event) => {
                event.currentTarget.src = "/gamja/states/happy.png";
              }}
              className="h-full w-full object-contain"
            />
            <div className={`absolute bottom-0 left-1/3 top-0 w-1/3 bg-black/78 transition-opacity duration-1000 ${middleVisible ? "opacity-0" : "opacity-100"}`} />
            <div className={`absolute bottom-0 left-2/3 top-0 w-1/3 bg-black/78 transition-opacity duration-1000 ${bottomVisible ? "opacity-0" : "opacity-100"}`} />
            <style>{`@keyframes endingComicFadeIn { from { opacity: 0; } to { opacity: 1; } }`}</style>
          </section>
        ) : null}

        {happySceneStep === "cut4" ? (
          <img
            src={HAPPY_ENDING_FINAL_IMAGE}
            alt="그렇게 우리는 떨어질 수 없는 사이가 되었다"
            onError={(event) => {
              event.currentTarget.src = "/gamja/states/happy.png";
            }}
            className="h-dvh max-h-dvh w-full max-w-[430px] object-contain"
          />
        ) : null}

        {happySceneStep === "blackout" ? (
          <section className="h-dvh w-full bg-black" />
        ) : null}

        {happySceneStep === "levelup" ? (
          <section className="flex w-full max-w-[360px] flex-col items-center">
            <p className="mb-4 text-sm font-black tracking-[0.28em] text-[#ffcf70]">LEVEL UP</p>
            <img
              src={safeGrowthImage(2)}
              alt="LV2 어린 감자"
              onError={(event) => {
                event.currentTarget.src = "/gamja/states/default.png";
              }}
              className="aspect-[198/222] w-full max-w-[250px] rounded-[1.5rem] object-cover shadow-soft"
            />
            <h1 className="mt-4 text-3xl font-black text-[#fff1d0]">LV2 어린 감자</h1>
          </section>
        ) : null}

        {(happySceneStep === "caption-1" || happySceneStep === "caption-2" || happySceneStep === "caption-3") ? (
          <section className="space-y-3 text-2xl font-black leading-10 text-[#fff1d0]">
            {captionLines[happySceneStep].map((line) => <p key={line}>{line}</p>)}
          </section>
        ) : null}

        {happySceneStep === "title" ? (
          <section className="space-y-4 text-[#fff1d0]">
            <h1 className="text-3xl font-black">감자키우기 1</h1>
            <p className="text-xl font-black tracking-[0.2em]">* END -</p>
          </section>
        ) : null}

        {happySceneStep === "teaser" ? (
          <section className="space-y-5 text-[#fff1d0]">
            <p className="text-4xl">🐾</p>
            <h1 className="text-2xl font-black leading-9">LV2 감자 이야기<br />제작 예정...</h1>
          </section>
        ) : null}

        {happySceneStep === "thanks" ? (
          <section className="space-y-6 text-[#fff1d0]">
            <p className="text-5xl">🐶</p>
            <h1 className="text-2xl font-black">고마워 유미.</h1>
            <button onClick={restartFromIntro} className="rounded-2xl bg-[#ffcf70] px-7 py-3 text-base font-black text-[#392923] shadow-soft active:scale-95">
              다시 하기
            </button>
          </section>
        ) : null}
      </main>
    );
  }

  if (state.ending) {
    const endingKey = safeEnding(state.ending);
    const ending = endingKey ? endingCopy[endingKey] : endingCopy.happiness;
    return (
      <main className="safe-bottom mx-auto flex min-h-dvh w-full max-w-[430px] flex-col items-center justify-center px-5 py-8 text-center">
        <section className="w-full rounded-[2rem] bg-white/80 p-5 shadow-soft">
          <img
            src={safeEndingImage(endingKey)}
            alt={ending.title}
            onError={(event) => {
              event.currentTarget.src = "/gamja/states/default.png";
            }}
            className="mx-auto aspect-[198/222] w-full max-w-[320px] rounded-[1.5rem] object-cover"
          />
          <p className="mt-4 text-sm font-black tracking-[0.18em] text-[#9b6c5c]">{endingKey === "happy" ? "HAPPY ENDING" : "BAD ENDING"}</p>
          <h1 className="mt-2 text-3xl font-black">{ending.title}</h1>
          <div className="mt-4 space-y-2 text-lg font-bold leading-8">
            {ending.lines.map((line) => <p key={line}>{line}</p>)}
          </div>
          <div className="mt-5 rounded-2xl bg-[#fff8f0] px-4 py-3 text-left">
            <h2 className="text-base font-black text-[#5d3e34]">📖 엔딩 도감</h2>
            <div className="mt-3 grid gap-2 text-sm font-bold text-[#6e4b40]">
              {(Object.keys(endingBookLabels) as Array<Exclude<EndingKey, null>>).map((key) => (
                <p key={key}>{endingBook[key] ? "☑" : "☐"} {endingBookLabels[key]}</p>
              ))}
            </div>
          </div>
          <button onClick={restart} className="mt-7 w-full rounded-2xl bg-[#8f5d43] px-5 py-4 text-lg font-black text-white shadow-soft active:scale-95">
            감자 달래기
          </button>
        </section>
      </main>
    );
  }

  if (state.hearts <= 0) {
    return (
      <main className="safe-bottom mx-auto flex min-h-dvh w-full max-w-[430px] flex-col items-center justify-center px-5 py-8 text-center">
        <section className="w-full rounded-[2rem] bg-white/82 p-6 shadow-soft">
          <img
            src="/gamja/states/sulky.png"
            alt="지친 유미와 감자"
            onError={(event) => {
              event.currentTarget.src = "/gamja/states/default.png";
            }}
            className="mx-auto aspect-[198/222] w-full max-w-[280px] rounded-[1.5rem] object-cover"
          />
          <h1 className="mt-5 text-2xl font-black">당신은 더 이상 체력이 남아있지 않습니다.</h1>
          <p className="mt-4 text-base font-bold leading-7 text-[#6e4b40]">하트는 현실시간 기준 5분에 1개씩 회복됩니다.</p>
          <p className="mt-3 rounded-2xl bg-[#fff8f0] px-4 py-3 text-sm font-black text-[#8f5d43]">다음 회복까지 약 {nextHeartMinutes}분</p>
          <button onClick={() => setState((current) => advanceTime(current))} className="mt-6 rounded-2xl bg-[#8f5d43] px-5 py-3 text-sm font-black text-white shadow-soft">
            회복 확인
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className={`safe-bottom mx-auto flex min-h-dvh w-full max-w-[430px] flex-col overflow-y-auto px-3 pb-3 pt-1 transition-opacity ease-out ${state.happyEndingReadyAt ? "duration-[3000ms]" : "duration-500"} ${mainVisible ? "opacity-100" : "opacity-0"}`}>
      <audio ref={bgmRef} src={soundFiles.bgm} loop preload="none" />
      <header className="grid grid-cols-[minmax(0,1fr)_auto_minmax(7.4rem,auto)] items-start gap-2 py-0">
        <div className="min-w-0">
          <button
            type="button"
            onClick={state.growthStage < 4 ? testBonus : undefined}
            className="block text-left active:scale-[0.99]"
            aria-label="성장 단계"
          >
            <p className="text-sm font-black tracking-[0.18em] text-[#9b6c5c]">LV.{state.growthStage}</p>
            <h1 className="text-2xl font-black tracking-normal">{currentGrowthCopy.title}</h1>
          </button>
          <p className="mt-0.5 text-left text-[0.68rem] font-bold leading-4 text-[#8a7a72]">감자는 각 상태에 따라 대화내용이 달라집니다.</p>
          {cooldownText && (
            <p className="mt-1 text-[0.72rem] font-black leading-4 text-[#d84a3a]">{cooldownText}</p>
          )}
        </div>
        <div className="mt-1 grid gap-1">
          <button
            onClick={() => setGuideOpen(true)}
            className="whitespace-nowrap rounded-full bg-[#fffaf4] px-3 py-2 text-[0.72rem] font-black text-[#5d3e34] shadow-soft active:scale-95"
          >
            게임 가이드
          </button>
          <button
            onClick={() => {
              primeAudio();
              setBgmEnabled((current) => !current);
            }}
            className="rounded-full bg-[#8f5d43] px-3 py-1.5 text-[0.62rem] font-black text-white shadow-soft active:scale-95"
          >
            BGM {bgmEnabled ? "ON" : "OFF"}
          </button>
        </div>
        <div className="space-y-1 rounded-2xl bg-white/78 px-2.5 py-2 text-right text-xs font-black shadow-soft">
          <p>{renderHearts(state.hearts)}</p>
          <p>💰 {state.money}원</p>
          <p>🧻 배변패드 x {state.pads}</p>
          <p>💊 알러지약 x {state.allergyMedicine}</p>
          <button
            onClick={buyPads}
            disabled={state.sleepMode || state.pendingPotty || Boolean(allergyAlert)}
            className="mt-2 w-full rounded-xl bg-[#ffcf70] px-3 py-2 text-[0.72rem] font-black text-[#392923] shadow-soft active:scale-95 disabled:opacity-45"
          >
            패드 3개 100원
          </button>
        </div>
      </header>

      <section className="mt-1">
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(statLabels) as StatKey[]).map((key) => (
            <div key={key} className="rounded-2xl bg-white/78 p-2 shadow-soft">
              <div className="flex items-center justify-between text-[0.72rem] font-black">
                <span>{statLabels[key].label}</span>
                <span>{state[key]}</span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#f1ded3]">
                <div className={`h-full rounded-full ${statLabels[key].tone}`} style={{ width: `${state[key]}%` }} />
              </div>
            </div>
          ))}
        </div>
        {systemLines.length > 0 && (
          <div className="mt-2 rounded-2xl bg-white/62 px-3 py-2 text-center text-[0.72rem] font-bold leading-4 text-[#7a5a4f]">
            {systemLines.map((line) => <p key={line}>{line}</p>)}
          </div>
        )}
      </section>

      <section className="mt-2 grid grid-cols-2 gap-2">
        <button
          onClick={listenGamja}
          disabled={state.sleepMode || state.pendingPotty || Boolean(allergyAlert)}
          className="rounded-2xl bg-[#fffaf4] px-3 py-2.5 text-sm font-black text-[#5d3e34] shadow-soft active:scale-95 disabled:opacity-45"
        >
          💭 감자 말 듣기
        </button>
        <button
          onClick={talkWithGamja}
          disabled={state.sleepMode || state.pendingPotty || Boolean(allergyAlert)}
          title={talkTitle}
          aria-label={talkTitle}
          className="rounded-2xl bg-[#fffaf4] px-3 py-2.5 text-sm font-black text-[#5d3e34] shadow-soft active:scale-95 disabled:opacity-45"
        >
          {talkLocked ? "⏳" : "💬"} 감자와 대화하기
        </button>
      </section>

      <section className={`relative mt-2 overflow-hidden rounded-[1.6rem] border border-white/80 bg-white/70 p-3 shadow-soft ${state.sleepMode ? "bg-[#2b2529]/90 text-white" : ""}`}>
        <div className="grid grid-cols-[minmax(0,1fr)_5.8rem] gap-2">
          <div className="min-w-0">
            <div className={`relative mx-auto mb-2 max-w-[16rem] rounded-[1.15rem] bg-white px-3 py-2.5 text-center text-[0.8rem] font-black leading-5 text-[#5d3e34] shadow-soft transition-opacity duration-300 ease-out after:absolute after:left-1/2 after:top-full after:h-0 after:w-0 after:-translate-x-1/2 after:border-x-[9px] after:border-t-[10px] after:border-x-transparent after:border-t-white ${speechVisible ? "opacity-100" : "opacity-0"}`}>
              {noticeLines.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
            <img
              key={characterImage}
              src={characterImage || DEFAULT_GAMJA_IMAGE}
              alt="감자 표정"
              onLoad={() => setImageReady(true)}
              onError={(event) => {
                event.currentTarget.src = DEFAULT_GAMJA_IMAGE;
                setImageReady(true);
              }}
              decoding="async"
              className={`mx-auto aspect-[198/222] w-full max-w-[245px] rounded-[1.35rem] object-cover shadow-soft transition-opacity duration-300 ease-out will-change-opacity opacity-100 ${imageReady ? "" : ""} ${state.sleepMode ? "brightness-75" : ""}`}
            />
            <p className="mx-auto mt-1.5 w-fit rounded-full bg-white/78 px-3 py-1 text-[0.62rem] font-black text-[#8f5d43]">
              {visualLabels[currentVisualState] ?? visualLabels.default}
            </p>
          </div>
          <div className="grid content-start gap-1.5">
            {([
              ["feed", "🍚", "밥", feedLocked],
              ["play", "🎾", "놀기", playLocked],
              ["sleep", "🌙", "잠", sleepLocked],
              ["walk", "🦮", "산책", walkLocked],
              ["hug", "🫶", "안기", hugLocked || state.allergyMedicine > 0]
            ] as Array<[ActionKey, string, string, boolean]>).map(([key, icon, label, badge]) => (
              <button
                key={key}
                onClick={{ feed, play, sleep, walk, hug }[key]}
                disabled={state.sleepMode || state.pendingPotty || Boolean(allergyAlert)}
                className="relative flex min-h-14 flex-col items-center justify-center rounded-2xl bg-[#fffaf4] px-1 py-1.5 text-center shadow-soft active:scale-95 disabled:opacity-45"
              >
                {badge && <span className="absolute right-1 top-1 rounded-full bg-[#ffcf70] px-1 text-[0.5rem] font-black">!</span>}
                <span className="text-xl" aria-hidden>{icon}</span>
                <span className="text-[0.62rem] font-black leading-3">{label}</span>
              </button>
            ))}
            <button
              onClick={() => {
                setReplayEnding(null);
                setEndingBookOpen(true);
              }}
              className="flex min-h-12 flex-col items-center justify-center rounded-2xl bg-[#fff8f0] px-1 py-1.5 text-center text-[#5d3e34] shadow-soft active:scale-95"
            >
              <span className="text-lg" aria-hidden>🏆</span>
              <span className="text-[0.58rem] font-black leading-3">엔딩도감</span>
            </button>
          </div>
        </div>
        {state.pendingGrowthMessage && (
          <button
            onClick={() => setState((current) => ({ ...current, pendingGrowthMessage: null }))}
            className="mt-3 w-full rounded-2xl bg-[#ffcf70] px-4 py-3 text-sm font-black text-[#392923] shadow-soft"
          >
            {state.pendingGrowthMessage}
          </button>
        )}
        {choiceMode ? (
          <div className="mt-4 grid grid-cols-1 gap-2">
            {choiceMode === "feed" ? (
              <>
                <button onClick={() => feedChoice("snack")} className="rounded-2xl bg-white px-4 py-3 text-sm font-black text-[#392923]">🍪 간식 주기 · 돈 -50 · 든든하게</button>
                <button onClick={() => feedChoice("meal")} className="rounded-2xl bg-white px-4 py-3 text-sm font-black text-[#392923]">🥣 사료 주기 · 돈 소모 없음 · 가볍게</button>
              </>
            ) : null}
            {choiceMode === "play" ? (
              <>
                <button onClick={() => playChoice("masked")} className="rounded-2xl bg-white px-4 py-3 text-sm font-black text-[#392923]">😷 마스크 쓰고 놀기 · 하트 소모 없음</button>
                <button onClick={() => playChoice("reckless")} className="rounded-2xl bg-white px-4 py-3 text-sm font-black text-[#392923]">🎾 무턱대고 놀아주기 · 하트 -0.5</button>
              </>
            ) : null}
            {choiceMode === "walk" ? (
              <>
                <button onClick={() => walkChoice("door")} className="rounded-2xl bg-white px-4 py-3 text-sm font-black text-[#392923]">🚪 문앞까지 산책 · 하트 소모 없음</button>
                <button onClick={() => walkChoice("town")} className="rounded-2xl bg-white px-4 py-3 text-sm font-black text-[#392923]">🐾 동네 산책 · 하트 -0.5</button>
              </>
            ) : null}
            <button onClick={() => setChoiceMode(null)} className="rounded-2xl bg-[#fff8f0] px-4 py-2 text-xs font-black text-[#6e4b40]">취소</button>
          </div>
        ) : state.sleepMode ? (
          <div className="mt-4 grid grid-cols-1 gap-2">
            <button onClick={() => sleepChoice("tv")} className="rounded-2xl bg-white px-4 py-3 text-sm font-black text-[#392923]">📺 나가서 TV 보기 · 하트 +1</button>
            <button onClick={() => sleepChoice("work")} className="rounded-2xl bg-white px-4 py-3 text-sm font-black text-[#392923]">💰 패드값 벌러가기 · +50원{workLocked ? " (쿨타임)" : ""}</button>
            <button onClick={() => sleepChoice("medicine")} className="rounded-2xl bg-white px-4 py-3 text-sm font-black text-[#392923]">💊 알레르기 약 먹기 · 1회 방어</button>
          </div>
        ) : null}
      </section>
      {talkSceneOpen && (
        <div
          className={`fixed inset-0 z-[60] flex items-center justify-center bg-[#1f140f]/92 p-2 transition-opacity duration-500 ease-out ${talkSceneVisible ? "opacity-100" : "opacity-0"}`}
        >
          <section
            className={`relative aspect-[1216/861] w-full max-w-[min(100vw,calc(100dvh*1.412))] overflow-hidden rounded-[1.2rem] shadow-soft transition-all duration-500 ease-out ${talkSceneVisible ? "scale-100 opacity-100" : "scale-[0.985] opacity-0"}`}
          >
            <img
              src={TALK_SCENE_IMAGE}
              alt="유미와 감자가 마주 앉아 대화하는 장면"
              onError={(event) => {
                event.currentTarget.src = DEFAULT_GAMJA_IMAGE;
              }}
              className="absolute inset-0 h-full w-full object-cover"
            />

            <div className="absolute left-[23%] top-[12%] w-[28%] max-w-[28%] -translate-x-1/2 -translate-y-[82%] text-center text-[clamp(0.78rem,2.1vw,1.5rem)] font-black leading-tight text-[#3f2a20]">
              {talkQuestion && <p>{talkQuestion}</p>}
            </div>

            <div className="absolute left-[78%] top-[23%] w-[30%] max-w-[30%] -translate-x-[82%] -translate-y-[82%] text-center text-[clamp(0.76rem,1.85vw,1.35rem)] font-black leading-tight text-[#3f2a20]">
              {talkPhase === "thinking" && <p className="animate-pulse">...</p>}
              {talkPhase === "answer" && (
                <div>
                  {talkAnswer.map((line) => <p key={line}>{line}</p>)}
                </div>
              )}
            </div>

            <div className={`absolute inset-x-[5%] bottom-[4%] grid grid-cols-2 gap-2 rounded-[1.2rem] bg-[#fff8f0]/82 p-2 shadow-soft backdrop-blur-sm transition-all duration-500 ${talkPhase === "choice" ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"}`}>
              {talkDialogues.map((dialogue) => (
                <button
                  key={dialogue.question}
                  onClick={() => chooseTalkQuestion(dialogue)}
                  className="min-h-14 rounded-2xl bg-white/95 px-3 py-3 text-center text-[clamp(0.72rem,1.9vw,1.05rem)] font-black leading-tight text-[#5d3e34] shadow-soft active:scale-95"
                >
                  {dialogue.question}
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
      {state.pendingPotty && (
        <div className="fixed inset-0 z-[58] flex items-center justify-center bg-[#1f140f]/72 px-5">
          <div className="pointer-events-none absolute inset-0 bg-red-500/20" style={{ animation: "pottyWarning 1.7s ease-in-out infinite" }} />
          <section className="relative w-full max-w-[360px] rounded-[1.6rem] bg-[#fff8f0] p-5 text-center shadow-soft">
            <img
              src="/gamja/states/potty.png"
              alt="배변 중인 감자"
              onError={(event) => {
                event.currentTarget.src = "/gamja/states/default.png";
              }}
              className="mx-auto aspect-[198/222] w-full max-w-[240px] rounded-[1.3rem] object-cover shadow-soft"
            />
            <h2 className="mt-4 text-2xl font-black text-[#392923]">아 또 끙가했네!</h2>
            <p className="mt-2 text-sm font-bold leading-6 text-[#6e4b40]">{state.pendingPottyMessage ?? "감자가 끙가를 했습니다. 빨리 치워줘야 합니다."}</p>
            {state.pads <= 0 ? (
              <div className="mt-4 rounded-2xl bg-[#ffe2dc] px-4 py-3 text-sm font-black leading-6 text-[#b33a2d]">
                <p>⚠️ 패드가 부족합니다.</p>
                <p>패드 없이 끙가를 치우면</p>
                <p>체력 2가 소진됩니다.</p>
              </div>
            ) : (
              <p className="mt-4 rounded-2xl bg-white px-4 py-3 text-sm font-black text-[#8f5d43]">배변패드 1개를 사용해서 치울 수 있어요.</p>
            )}
            <button onClick={cleanPotty} className="mt-5 w-full rounded-2xl bg-[#8f5d43] px-5 py-4 text-lg font-black text-white shadow-soft active:scale-95">
              끙가치우기
            </button>
          </section>
          <style>{`@keyframes pottyWarning { 0%, 100% { opacity: 0.1; } 50% { opacity: 0.34; } }`}</style>
        </div>
      )}
      {allergyAlert && (
        <div className="fixed inset-0 z-[59] flex items-center justify-center bg-[#1f140f]/68 px-5">
          <section className="w-full max-w-[340px] rounded-[1.6rem] bg-white p-5 text-center shadow-soft">
            <h2 className="text-2xl font-black text-[#b33a2d]">🚨 털 알러지 공격!</h2>
            <p className="mt-4 text-base font-bold leading-7 text-[#5d3e34]">{allergyAlert.message}</p>
            <button
              onClick={() => setAllergyAlert(null)}
              className="mt-6 w-full rounded-2xl bg-[#8f5d43] px-5 py-3 text-base font-black text-white shadow-soft active:scale-95"
            >
              확인
            </button>
          </section>
        </div>
      )}
      {guideOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#392923]/45 px-5">
          <section className="max-h-[86dvh] w-full max-w-[370px] overflow-y-auto rounded-[1.6rem] bg-white p-5 shadow-soft">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-black text-[#392923]">감자키우기 안내서</h2>
              <button onClick={() => setGuideOpen(false)} className="rounded-full bg-[#fff8f0] px-3 py-1 text-sm font-black text-[#5d3e34]">닫기</button>
            </div>
            <div className="mt-4 space-y-3 text-sm font-bold leading-6 text-[#6e4b40]">
              <p>감자는 시간이 지나면 조금씩 배고프고, 심심하고, 졸리고, 외로워집니다.</p>
              <p>밥을 주고, 놀아주고, 재워주고, 산책하고, 안아주면서 감자의 상태를 돌봐주세요.</p>
              <p>하지만 같은 행동을 너무 자주 하려고 하면 감자가 거부할 수 있습니다.</p>
              <p>감자의 상태에 따라 감자 말 듣기 대사가 달라집니다.</p>
              <p>감자와 대화하기에서는 유미가 질문을 고르면 감자가 랜덤으로 대답합니다.</p>
              <p>감자를 잘 돌보면 하루하루 성장합니다.</p>
              <p>충분히 성장하면 해피엔딩을 볼 수 있습니다.</p>
              <p>반대로 감자의 상태가 너무 나빠지면 배드엔딩이 발생할 수 있습니다.</p>
              <p>행복하지 않으면 감자는 숨어버릴 수 있습니다.</p>
              <p>너무 배고프면 감자가 무서운 모습으로 변할 수 있습니다.</p>
              <p>너무 졸리면 감자는 깊은 잠에 빠질 수 있습니다.</p>
              <p>너무 외로우면 감자가 유미 곁을 떠날 수 있습니다.</p>
              <p>엔딩도감에서는 이미 본 엔딩을 다시 확인할 수 있습니다.</p>
            </div>
          </section>
        </div>
      )}
      {endingBookOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#392923]/45 px-5">
          <section className="w-full max-w-[360px] rounded-[1.6rem] bg-white p-5 shadow-soft">
            {replayEnding ? (
              <>
                <div className="flex items-center justify-between">
                  <button onClick={() => setReplayEnding(null)} className="rounded-full bg-[#fff8f0] px-3 py-1 text-sm font-black text-[#5d3e34]">← 뒤로가기</button>
                  <button onClick={() => setEndingBookOpen(false)} className="rounded-full bg-[#fff8f0] px-3 py-1 text-sm font-black text-[#5d3e34]">닫기</button>
                </div>
                <img
                  src={safeEndingImage(replayEnding)}
                  alt={endingCopy[replayEnding].title}
                  onError={(event) => {
                    event.currentTarget.src = DEFAULT_GAMJA_IMAGE;
                  }}
                  className="mx-auto mt-4 aspect-[198/222] w-full max-w-[230px] rounded-[1.3rem] object-cover shadow-soft"
                />
                <h2 className="mt-3 text-center text-2xl font-black text-[#392923]">{endingCopy[replayEnding].title}</h2>
                <div className="mt-3 space-y-1 rounded-2xl bg-[#fff8f0] px-4 py-3 text-center text-sm font-bold leading-6 text-[#6e4b40]">
                  {endingCopy[replayEnding].lines.map((line) => <p key={line}>{line}</p>)}
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-black text-[#392923]">🏆 엔딩도감</h2>
                  <button onClick={() => setEndingBookOpen(false)} className="rounded-full bg-[#fff8f0] px-3 py-1 text-sm font-black text-[#5d3e34]">닫기</button>
                </div>
                <div className="mt-4 grid gap-2 text-sm font-black text-[#6e4b40]">
                  {(Object.keys(endingBookLabels) as Array<Exclude<EndingKey, null>>).map((key) => (
                    <button
                      key={key}
                      onClick={() => endingBook[key] && setReplayEnding(key)}
                      disabled={!endingBook[key]}
                      className="rounded-2xl bg-[#fff8f0] px-3 py-3 text-left disabled:opacity-45"
                    >
                      {endingBook[key] ? "🏆" : "🔒"} {endingBookLabels[key]}
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
