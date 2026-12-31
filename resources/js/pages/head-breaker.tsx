import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    ArrowDown,
    ArrowUp,
    ArrowUpRight,
    ChevronLeft,
    ChevronRight,
    Gamepad2,
    Gift,
    LogOut,
    Play,
    RotateCcw,
    Smile,
    Trash2,
    Trophy,
    Upload,
    Volume2,
    VolumeX,
} from 'lucide-react';
import {
    useCallback,
    useEffect,
    useRef,
    useState,
    useId,
    type ChangeEvent,
    type PointerEvent as ReactPointerEvent,
} from 'react';
import {
    TripLogo,
    TripNavigation,
    tripBrand,
} from '@/components/trip-navigation';
import { logout } from '@/routes';
import { edit as profile } from '@/routes/profile';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import '../../css/head-breaker.css';
import '../../css/trip-dashboard.css';

type LeaderboardEntry = {
    rank: number;
    playerKey: string;
    name: string;
    score: number;
    highestLevel: number | null;
    badgeStars: number;
    badgeName: string;
    headImageUrl: string | null;
    accessories: CharacterAccessory[];
};

type HeadCharacter = {
    id: number;
    name: string;
    imageUrl: string;
};

type BuiltInAccessoryType = 'flower' | 'glasses' | 'mustache' | 'crown';
type AccessoryType = BuiltInAccessoryType | `custom-${number}`;

type CharacterAccessory = {
    type: AccessoryType;
    label: string;
    imageUrl: string | null;
    x: number;
    y: number;
    color: string;
    scale: number;
    rotation: number;
};

type AccessoryOption = Omit<CharacterAccessory, 'color'> & {
    color: string;
};

type CustomAccessoryOption = {
    id: number;
    name: string;
    imageUrl: string;
};

const CHARACTER_ACCESSORY_OPTIONS: {
    type: BuiltInAccessoryType;
    label: string;
    color: string;
    imageUrl: null;
    x: number;
    y: number;
    scale: number;
    rotation: number;
}[] = [
    {
        type: 'flower',
        label: 'Bunga',
        color: '#ef476f',
        imageUrl: null,
        x: 76,
        y: 28,
        scale: 100,
        rotation: 0,
    },
    {
        type: 'glasses',
        label: 'Kacamata',
        color: '#293241',
        imageUrl: null,
        x: 50,
        y: 48,
        scale: 100,
        rotation: 0,
    },
    {
        type: 'mustache',
        label: 'Kumis',
        color: '#5b3928',
        imageUrl: null,
        x: 50,
        y: 68,
        scale: 100,
        rotation: 0,
    },
    {
        type: 'crown',
        label: 'Mahkota',
        color: '#f4b942',
        imageUrl: null,
        x: 50,
        y: 20,
        scale: 100,
        rotation: 0,
    },
];

function isBuiltInAccessoryType(type: string): type is BuiltInAccessoryType {
    return CHARACTER_ACCESSORY_OPTIONS.some((option) => option.type === type);
}

type RewardOption = {
    slot: number;
    name: string;
    imageUrl: string | null;
};
type RewardClaim = {
    id: number;
    playerName: string;
    reward: string;
    claimedAt: string;
    fulfilledAt: string | null;
};
type RewardCompletionResult = {
    eligible: boolean;
    winnerPosition: number | null;
};

type RescueQuestion = {
    id: number;
    question: string;
    isActive: boolean;
};

type RescueChallenge = {
    id: number;
    question: string;
    expiresAt: number;
    serverTime: number;
};

type Props = {
    bestScore: number;
    canManageCharacter: boolean;
    cheatEnabled: boolean;
    characters: HeadCharacter[];
    headImageUrl: string | null;
    accessories: CharacterAccessory[];
    customAccessories: CustomAccessoryOption[];
    leaderboard: LeaderboardEntry[];
    leaderboardPage: number;
    leaderboardPageCount: number;
    selectedCharacterId: number | null;
    rewardOptions: RewardOption[];
    rewardClaim: {
        slot: number | null;
        reward: string;
        fulfilledAt: string | null;
    } | null;
    rewardClaims: RewardClaim[];
    rescueQuestions: RescueQuestion[];
};

function isCharacterAccessoryList(
    value: unknown,
): value is CharacterAccessory[] {
    return (
        Array.isArray(value) &&
        value.length <= MAX_CHARACTER_ACCESSORIES &&
        value.every(
            (accessory) =>
                typeof accessory === 'object' &&
                accessory !== null &&
                'type' in accessory &&
                typeof accessory.type === 'string' &&
                (CHARACTER_ACCESSORY_OPTIONS.some(
                    (option) => option.type === accessory.type,
                ) ||
                    /^custom-\d+$/.test(accessory.type)) &&
                'label' in accessory &&
                typeof accessory.label === 'string' &&
                'imageUrl' in accessory &&
                (typeof accessory.imageUrl === 'string' ||
                    accessory.imageUrl === null) &&
                'x' in accessory &&
                typeof accessory.x === 'number' &&
                accessory.x >= 13 &&
                accessory.x <= 87 &&
                'y' in accessory &&
                typeof accessory.y === 'number' &&
                accessory.y >= 13 &&
                accessory.y <= 87 &&
                'color' in accessory &&
                typeof accessory.color === 'string' &&
                /^#[0-9A-Fa-f]{6}$/.test(accessory.color) &&
                'scale' in accessory &&
                typeof accessory.scale === 'number' &&
                accessory.scale >= 50 &&
                accessory.scale <= 200 &&
                'rotation' in accessory &&
                typeof accessory.rotation === 'number' &&
                accessory.rotation >= -180 &&
                accessory.rotation <= 180 &&
                (accessory.type.startsWith('custom-')
                    ? typeof accessory.imageUrl === 'string'
                    : accessory.imageUrl === null),
        )
    );
}

function isCustomAccessoryOptionList(
    value: unknown,
): value is CustomAccessoryOption[] {
    return (
        Array.isArray(value) &&
        value.every(
            (option) =>
                typeof option === 'object' &&
                option !== null &&
                'id' in option &&
                typeof option.id === 'number' &&
                'name' in option &&
                typeof option.name === 'string' &&
                'imageUrl' in option &&
                typeof option.imageUrl === 'string',
        )
    );
}

function accessorySvgDataUrl(accessory: CharacterAccessory): string {
    if (accessory.imageUrl !== null) return accessory.imageUrl;
    const color = /^#[0-9A-Fa-f]{6}$/.test(accessory.color)
        ? accessory.color
        : '#315d46';
    if (!isBuiltInAccessoryType(accessory.type)) {
        return '';
    }
    const artworkByType: Record<BuiltInAccessoryType, string> = {
        flower: `<g fill="${color}"><ellipse cx="50" cy="17" rx="13" ry="20"/><ellipse cx="50" cy="83" rx="13" ry="20"/><ellipse cx="17" cy="50" rx="20" ry="13"/><ellipse cx="83" cy="50" rx="20" ry="13"/><ellipse cx="27" cy="27" rx="13" ry="20" transform="rotate(-45 27 27)"/><ellipse cx="73" cy="27" rx="13" ry="20" transform="rotate(45 73 27)"/><ellipse cx="27" cy="73" rx="13" ry="20" transform="rotate(45 27 73)"/><ellipse cx="73" cy="73" rx="13" ry="20" transform="rotate(-45 73 73)"/></g><circle cx="50" cy="50" r="16" fill="#ffd166"/>`,
        glasses: `<g fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round" stroke-width="8"><circle cx="28" cy="51" r="19"/><circle cx="72" cy="51" r="19"/><path d="M47 49c2-4 4-4 6 0M8 46H2m96 0h-6"/></g>`,
        mustache: `<path fill="${color}" d="M50 46c-8-14-21-18-31-10-13 10-13 31 2 39 13 7 24-2 29-14 5 12 16 21 29 14 15-8 15-29 2-39-10-8-23-4-31 10Z"/>`,
        crown: `<path fill="${color}" d="M8 75 3 28l25 20 22-36 22 36 25-20-5 47H8Zm2 8h80v10H10z"/><circle cx="50" cy="27" r="5" fill="#fff3c4"/>`,
    };
    const artwork = artworkByType[accessory.type];

    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${artwork}</svg>`,
    )}`;
}

const GAME_WIDTH = 900;
const GAME_HEIGHT = 500;
const PADDLE_CHEAT_TAP_COUNT = 10;
const MAX_CHARACTER_ACCESSORIES = 4;
const POINTS_PER_DIFFICULTY_LEVEL = 50;
const POINTS_PER_PADDLE_SHRINK = 200;
const SPEED_INCREASE_PER_LEVEL = 0.1;
const PADDLE_SHRINK_PER_LEVEL = 0.08;
const MIN_PADDLE_WIDTH_RATIO = 0.4;
const BALL_SPLIT_COUNTS = [3, 5, 10] as const;
const LEVEL_3_SUPPORT_HEAD_COUNT = 2;
const LEVEL_3_TOTAL_HEAD_COUNT = LEVEL_3_SUPPORT_HEAD_COUNT + 1;
const LEVEL_3_ACTIVE_POCKET_COUNT = 2;
const LEVEL_3_ZOOM_SPAWN_LIMIT = 3;
const LEVEL_3_ZOOM_FIRST_SPAWN_SECONDS = 30;
const LEVEL_3_ZOOM_SPAWN_INTERVAL_SECONDS = 60;
const LEVEL_3_ZOOM_MULTIPLIER = 3;
const LEVEL_3_POWERUP_FIRST_SPAWN_SECONDS = 18;
const LEVEL_3_POWERUP_MIN_INTERVAL_SECONDS = 20;
const LEVEL_3_POWERUP_INTERVAL_VARIANCE_SECONDS = 10;
const LEVEL_3_SPEED_POWERUP_CHANCE = 0.25;
const LEVEL_3_SLOW_MULTIPLIER = 0.65;
const LEVEL_3_SLOW_DURATION_SECONDS = 8;
const TOP_SPEED_MULTIPLIER = 2;
const TOP_SPEED_DURATION_SECONDS = 5;
const RESCUE_CHANCES_PER_GAME = 2;
const LEVEL_3_DURATION_SECONDS = 180;
const LEVEL_3_ATTEMPTS_PER_GAME = 2;
const LEVEL_3_MAX_SPEED_MULTIPLIER = 1.75;
const LEVEL_3_RETRY_SCORE = 1000;
const LEVEL_3_HELP_USES = 5;
const LEVEL_3_HELP_COST = 100;
const LEVEL_3_HELP_DURATION_SECONDS = 7;
const LEVEL_3_HELP_PADDLE_MULTIPLIER = 5.5;
const LEVEL_3_HELP_MAX_PADDLE_WIDTH_RATIO = 0.92;
const COIN_SCORE = 50;
const NOTE_SCORE = 200;
const COIN_MIN_SPAWN_SECONDS = 8;
const COIN_SPAWN_VARIANCE_SECONDS = 5;
const NOTE_MIN_SPAWN_SECONDS = 14;
const NOTE_SPAWN_VARIANCE_SECONDS = 8;

function getPaddleWidth(gameWidth: number, score: number): number {
    const baseWidth = Math.min(
        gameWidth * 0.52,
        Math.max(110, gameWidth * 0.165),
    );
    const shrinkLevel = Math.floor(score / POINTS_PER_PADDLE_SHRINK);

    return Math.max(
        baseWidth * MIN_PADDLE_WIDTH_RATIO,
        baseWidth * (1 - shrinkLevel * PADDLE_SHRINK_PER_LEVEL),
    );
}

function isLeaderboard(value: unknown): value is LeaderboardEntry[] {
    return (
        Array.isArray(value) &&
        value.every(
            (entry) =>
                typeof entry === 'object' &&
                entry !== null &&
                'rank' in entry &&
                typeof entry.rank === 'number' &&
                'playerKey' in entry &&
                typeof entry.playerKey === 'string' &&
                'name' in entry &&
                typeof entry.name === 'string' &&
                'score' in entry &&
                typeof entry.score === 'number' &&
                'highestLevel' in entry &&
                (entry.highestLevel === null ||
                    (typeof entry.highestLevel === 'number' &&
                        Number.isInteger(entry.highestLevel) &&
                        entry.highestLevel >= 1 &&
                        entry.highestLevel <= 3)) &&
                'badgeStars' in entry &&
                typeof entry.badgeStars === 'number' &&
                Number.isInteger(entry.badgeStars) &&
                entry.badgeStars >= 1 &&
                entry.badgeStars <= 5 &&
                'badgeName' in entry &&
                typeof entry.badgeName === 'string' &&
                'headImageUrl' in entry &&
                (typeof entry.headImageUrl === 'string' ||
                    entry.headImageUrl === null) &&
                'accessories' in entry &&
                isCharacterAccessoryList(entry.accessories),
        )
    );
}

function isHeadCharacterList(value: unknown): value is HeadCharacter[] {
    return (
        Array.isArray(value) &&
        value.every(
            (character) =>
                typeof character === 'object' &&
                character !== null &&
                'id' in character &&
                typeof character.id === 'number' &&
                'name' in character &&
                typeof character.name === 'string' &&
                'imageUrl' in character &&
                typeof character.imageUrl === 'string',
        )
    );
}

function isLiveGameData(value: unknown): value is {
    characters: HeadCharacter[];
    leaderboard: LeaderboardEntry[];
    leaderboardPage: number;
    leaderboardPageCount: number;
    cheatEnabled: boolean;
    customAccessories: CustomAccessoryOption[];
    headImageUrl: string | null;
    selectedCharacterId: number | null;
    accessories: CharacterAccessory[];
} {
    return (
        typeof value === 'object' &&
        value !== null &&
        'characters' in value &&
        isHeadCharacterList(value.characters) &&
        'leaderboard' in value &&
        isLeaderboard(value.leaderboard) &&
        'leaderboardPage' in value &&
        typeof value.leaderboardPage === 'number' &&
        Number.isInteger(value.leaderboardPage) &&
        value.leaderboardPage >= 1 &&
        'leaderboardPageCount' in value &&
        typeof value.leaderboardPageCount === 'number' &&
        Number.isInteger(value.leaderboardPageCount) &&
        value.leaderboardPageCount >= value.leaderboardPage &&
        'cheatEnabled' in value &&
        typeof value.cheatEnabled === 'boolean' &&
        'customAccessories' in value &&
        isCustomAccessoryOptionList(value.customAccessories) &&
        'headImageUrl' in value &&
        (typeof value.headImageUrl === 'string' ||
            value.headImageUrl === null) &&
        'selectedCharacterId' in value &&
        (typeof value.selectedCharacterId === 'number' ||
            value.selectedCharacterId === null) &&
        'accessories' in value &&
        isCharacterAccessoryList(value.accessories)
    );
}

function isRewardCompletionResult(
    value: unknown,
): value is RewardCompletionResult {
    return (
        typeof value === 'object' &&
        value !== null &&
        'eligible' in value &&
        typeof value.eligible === 'boolean' &&
        'winnerPosition' in value &&
        (value.winnerPosition === null ||
            (typeof value.winnerPosition === 'number' &&
                Number.isInteger(value.winnerPosition) &&
                value.winnerPosition >= 1 &&
                value.winnerPosition <= 3)) &&
        value.eligible === (value.winnerPosition !== null)
    );
}

function isRescueChallenge(value: unknown): value is RescueChallenge {
    return (
        typeof value === 'object' &&
        value !== null &&
        'id' in value &&
        typeof value.id === 'number' &&
        'question' in value &&
        typeof value.question === 'string' &&
        'expiresAt' in value &&
        typeof value.expiresAt === 'number' &&
        'serverTime' in value &&
        typeof value.serverTime === 'number'
    );
}

async function cropHead(file: File): Promise<File> {
    let bitmap: ImageBitmap | null = null;
    if (typeof createImageBitmap === 'function') {
        try {
            bitmap = await createImageBitmap(file);
        } catch {
            bitmap = null;
        }
    }

    let fallbackImage: HTMLImageElement | null = null;
    if (!bitmap) {
        const objectUrl = URL.createObjectURL(file);
        fallbackImage = await new Promise<HTMLImageElement>(
            (resolve, reject) => {
                const image = new Image();
                image.onload = () => {
                    URL.revokeObjectURL(objectUrl);
                    resolve(image);
                };
                image.onerror = () => {
                    URL.revokeObjectURL(objectUrl);
                    reject(new Error('Foto gagal dibuka. Coba foto lain.'));
                };
                image.src = objectUrl;
            },
        );
    }

    const source = bitmap ?? fallbackImage;
    if (!source) {
        throw new Error('Foto gagal dibuka. Coba foto lain.');
    }
    const cropSize = Math.min(source.width, source.height);
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 384;
    const context = canvas.getContext('2d', { colorSpace: 'srgb' });

    if (!context) {
        bitmap?.close();
        throw new Error('Foto belum dapat diproses di perangkat ini.');
    }

    try {
        if (file.type !== 'image/png') {
            context.beginPath();
            context.arc(192, 192, 192, 0, Math.PI * 2);
            context.clip();
        }
        context.drawImage(
            source,
            (source.width - cropSize) / 2,
            (source.height - cropSize) / 2,
            cropSize,
            cropSize,
            0,
            0,
            384,
            384,
        );
    } finally {
        bitmap?.close();
    }

    const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
            (result) =>
                result
                    ? resolve(result)
                    : reject(new Error('Foto gagal dipotong. Coba foto lain.')),
            'image/png',
        );
    });

    return new File([blob], 'head-breaker.png', { type: 'image/png' });
}

type GameBall = {
    x: number;
    y: number;
    vx: number;
    vy: number;
    rotation: number;
    rotationDirection: number;
    isPlayerBall: boolean;
    image: HTMLImageElement | null;
    sizeEffect: 'grow' | 'shrink' | 'zoom' | null;
    sizeEffectUntil: number;
    speedBoostUntil?: number;
    speedSlowUntil?: number;
    lastCollisionAt: number;
    protectedHead: boolean;
};

type GameAudio = {
    context: AudioContext;
    effectsGain: GainNode;
    music: HTMLAudioElement;
    lastBounceAt: number;
    musicVolume: number;
};

function createGameAudio(): GameAudio {
    const context = new window.AudioContext();
    const effectsGain = context.createGain();
    effectsGain.gain.value = 0;
    effectsGain.connect(context.destination);

    return {
        context,
        effectsGain,
        music: Object.assign(document.createElement('audio'), {
            loop: true,
            preload: 'auto',
            src: '/audio/head-breaker.mp3',
        }),
        lastBounceAt: 0,
        musicVolume: 0.32,
    };
}

function playTone(
    audio: GameAudio,
    destination: AudioNode,
    frequency: number,
    duration: number,
    volume: number,
    type: OscillatorType,
) {
    if (audio.context.state !== 'running') return;

    const now = audio.context.currentTime;
    const oscillator = audio.context.createOscillator();
    const gain = audio.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(destination);
    oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
    };
    oscillator.start(now);
    oscillator.stop(now + duration + 0.01);
}

function startBackgroundMusic(audio: GameAudio) {
    audio.music.volume = audio.musicVolume;
    if (!audio.music.paused) return;
    void audio.music.play().catch((error: unknown) => {
        console.error('Musik Head Breaker gagal diputar:', error);
    });
}

function stopBackgroundMusic(audio: GameAudio) {
    audio.music.pause();
}

function playPaddleBounce(audio: GameAudio) {
    const now = audio.context.currentTime;
    if (now - audio.lastBounceAt < 0.06) return;
    audio.lastBounceAt = now;
    playTone(audio, audio.effectsGain, 145, 0.12, 0.42, 'triangle');
    playTone(audio, audio.effectsGain, 290, 0.07, 0.24, 'square');
}

function playWallBounce(audio: GameAudio) {
    const now = audio.context.currentTime;
    if (now - audio.lastBounceAt < 0.035) return;
    audio.lastBounceAt = now;
    playTone(audio, audio.effectsGain, 760, 0.055, 0.18, 'triangle');
}

function playBallBounce(audio: GameAudio) {
    const now = audio.context.currentTime;
    if (now - audio.lastBounceAt < 0.05) return;
    audio.lastBounceAt = now;
    playTone(audio, audio.effectsGain, 82, 0.16, 0.34, 'sine');
    playTone(audio, audio.effectsGain, 123, 0.1, 0.22, 'triangle');
}

function playBombExplosion(audio: GameAudio) {
    if (audio.context.state !== 'running') return;

    const now = audio.context.currentTime;
    const duration = 0.32;
    const sampleCount = Math.floor(audio.context.sampleRate * duration);
    const buffer = audio.context.createBuffer(
        1,
        sampleCount,
        audio.context.sampleRate,
    );
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < sampleCount; index++) {
        samples[index] = (Math.random() * 2 - 1) * (1 - index / sampleCount);
    }

    const noise = audio.context.createBufferSource();
    const filter = audio.context.createBiquadFilter();
    const noiseGain = audio.context.createGain();
    noise.buffer = buffer;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(120, now + duration);
    noiseGain.gain.setValueAtTime(0.5, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(audio.effectsGain);
    noise.onended = () => {
        noise.disconnect();
        filter.disconnect();
        noiseGain.disconnect();
    };
    noise.start(now);
    noise.stop(now + duration);

    playTone(audio, audio.effectsGain, 95, duration, 0.5, 'sine');
}

function ArkanoidCanvas({
    playing,
    paused,
    cheatEnabled,
    startLevel,
    initialScore,
    supportCharacterIds,
    headImageUrl,
    accessories,
    characters,
    selectedCharacterId,
    onGameOver,
    onHeadFell,
    onScoreChange,
    onPaddleBounce,
    onWallBounce,
    onBallBounce,
    onExplosion,
    onLevelChange,
    onLevelTransition,
    onLevelTimeChange,
    onLevelComplete,
    onLevel3SelectionRequest,
}: {
    playing: boolean;
    paused: boolean;
    cheatEnabled: boolean;
    startLevel: number;
    initialScore: number;
    supportCharacterIds: number[];
    headImageUrl: string | null;
    accessories: CharacterAccessory[];
    characters: HeadCharacter[];
    selectedCharacterId: number | null;
    onGameOver: (score: number) => void;
    onHeadFell: (score: number, resume: (score: number) => void) => void;
    onScoreChange: (score: number) => void;
    onPaddleBounce: () => void;
    onWallBounce: () => void;
    onBallBounce: () => void;
    onExplosion: () => void;
    onLevelChange: (level: number) => void;
    onLevelTransition: (level: number) => void;
    onLevelTimeChange: (seconds: number) => void;
    onLevelComplete: (score: number) => void;
    onLevel3SelectionRequest: () => void;
}) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const level3HelpActivationRef = useRef<(() => boolean) | null>(null);
    const [level3HelpUsesRemaining, setLevel3HelpUsesRemaining] =
        useState(LEVEL_3_HELP_USES);
    const [level3GameStarted, setLevel3GameStarted] = useState(false);
    const cheatEnabledRef = useRef(cheatEnabled);
    const pausedRef = useRef(paused);
    const onGameOverRef = useRef(onGameOver);
    const onHeadFellRef = useRef(onHeadFell);
    const onScoreChangeRef = useRef(onScoreChange);
    const onPaddleBounceRef = useRef(onPaddleBounce);
    const onWallBounceRef = useRef(onWallBounce);
    const onBallBounceRef = useRef(onBallBounce);
    const onExplosionRef = useRef(onExplosion);
    const onLevelChangeRef = useRef(onLevelChange);
    const onLevelTransitionRef = useRef(onLevelTransition);
    const onLevelTimeChangeRef = useRef(onLevelTimeChange);
    const onLevelCompleteRef = useRef(onLevelComplete);
    const onLevel3SelectionRequestRef = useRef(onLevel3SelectionRequest);
    const headImageRef = useRef<HTMLImageElement | null>(null);
    const accessoriesRef = useRef(accessories);
    const accessoryImagesRef = useRef(
        new Map<AccessoryType, HTMLImageElement>(),
    );
    const canvasBackgroundRef = useRef<HTMLImageElement | null>(null);
    const rupiahCoinImageRef = useRef<HTMLImageElement | null>(null);
    const rupiahNoteImageRef = useRef<HTMLImageElement | null>(null);
    const bonusHeadImagesRef = useRef<HTMLImageElement[]>([]);
    const supportHeadImagesRef = useRef<HTMLImageElement[]>([]);

    onGameOverRef.current = onGameOver;
    cheatEnabledRef.current = cheatEnabled;
    accessoriesRef.current = accessories;
    pausedRef.current = paused;
    onHeadFellRef.current = onHeadFell;
    onScoreChangeRef.current = onScoreChange;
    onPaddleBounceRef.current = onPaddleBounce;
    onWallBounceRef.current = onWallBounce;
    onBallBounceRef.current = onBallBounce;
    onExplosionRef.current = onExplosion;
    onLevelChangeRef.current = onLevelChange;
    onLevelTransitionRef.current = onLevelTransition;
    onLevelTimeChangeRef.current = onLevelTimeChange;
    onLevelCompleteRef.current = onLevelComplete;
    onLevel3SelectionRequestRef.current = onLevel3SelectionRequest;

    useEffect(() => {
        const image = new Image();
        image.src = '/images/head-breaker-background.png';
        canvasBackgroundRef.current = image;

        return () => {
            canvasBackgroundRef.current = null;
        };
    }, []);

    useEffect(() => {
        const coin = new Image();
        coin.src = '/images/head-breaker-rupiah-coin.png';
        rupiahCoinImageRef.current = coin;
        const note = new Image();
        note.src = '/images/head-breaker-rupiah-note.png';
        rupiahNoteImageRef.current = note;

        return () => {
            rupiahCoinImageRef.current = null;
            rupiahNoteImageRef.current = null;
        };
    }, []);

    useEffect(() => {
        if (!headImageUrl) {
            headImageRef.current = null;
            return;
        }
        const image = new Image();
        image.src = headImageUrl;
        headImageRef.current = image;

        return () => {
            headImageRef.current = null;
        };
    }, [headImageUrl]);

    useEffect(() => {
        const images = new Map<AccessoryType, HTMLImageElement>();
        accessoriesRef.current.forEach((accessory) => {
            const image = new Image();
            image.src = accessorySvgDataUrl(accessory);
            images.set(accessory.type, image);
        });
        accessoryImagesRef.current = images;

        return () => {
            if (accessoryImagesRef.current === images) {
                accessoryImagesRef.current.clear();
            }
        };
    }, [accessories]);

    useEffect(() => {
        const otherCharacters = characters.filter(
            (character) => character.id !== selectedCharacterId,
        );
        const bonusCharacters =
            otherCharacters.length > 0 ? otherCharacters : characters;
        bonusHeadImagesRef.current = bonusCharacters.map((character) => {
            const image = new Image();
            image.src = character.imageUrl;
            return image;
        });

        return () => {
            bonusHeadImagesRef.current = [];
        };
    }, [characters, selectedCharacterId]);

    useEffect(() => {
        supportHeadImagesRef.current = characters
            .filter((character) => supportCharacterIds.includes(character.id))
            .map((character) => {
                const image = new Image();
                image.src = character.imageUrl;
                return image;
            });
    }, [characters, supportCharacterIds]);

    useEffect(() => {
        if (!playing) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const context = canvas.getContext('2d', { colorSpace: 'srgb' });
        if (!context) return;
        const gameCanvas = canvas;
        const ctx = context;
        const bounds = gameCanvas.getBoundingClientRect();
        let gameWidth = bounds.width || GAME_WIDTH;
        let gameHeight = bounds.height || GAME_HEIGHT;
        let ballRadius = Math.max(20, Math.min(28, gameWidth * 0.031));
        let paddleWidth = getPaddleWidth(gameWidth, initialScore);
        let level3HelpUses = LEVEL_3_HELP_USES;
        let level3HelpPaddleUntil = 0;
        let paddleCheatTapCount = 0;
        let paddleFullWidthCheat = false;
        let paddleHeight = Math.max(12, Math.min(16, gameWidth * 0.018));
        let paddleY =
            gameHeight - paddleHeight - Math.max(48, gameHeight * 0.12);

        let ratio = Math.min(window.devicePixelRatio || 1, 2);
        gameCanvas.width = Math.round(gameWidth * ratio);
        gameCanvas.height = Math.round(gameHeight * ratio);
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

        const state: {
            balls: GameBall[];
            score: number;
            paddleX: number;
            paddleTargetX: number;
            waitingForLaunch: boolean;
        } = {
            balls: [
                {
                    x: gameWidth / 2,
                    y: paddleY - ballRadius,
                    vx: 0,
                    vy: 0,
                    rotation: 0,
                    rotationDirection: 1,
                    isPlayerBall: true,
                    image: null,
                    sizeEffect: null,
                    sizeEffectUntil: 0,
                    lastCollisionAt: 0,
                    protectedHead: true,
                },
            ],
            score: initialScore,
            paddleX: gameWidth / 2,
            paddleTargetX: gameWidth / 2,
            waitingForLaunch: true,
        };
        const bombRadius = 18;
        const bomb = {
            x: gameWidth / 2,
            y: Math.max(42, ballRadius + 18),
            active: false,
            hasSpawned: false,
        };
        const powerUpRadius = 20;
        const powerUp = {
            x: gameWidth / 2,
            y: Math.max(42, powerUpRadius + 18),
            active: false,
            hasSpawned: false,
            kind: null as 'grow' | 'shrink' | 'speed' | 'slow' | 'zoom' | null,
        };
        const rupiahRewardRadius = 24;
        const rupiahReward = {
            x: gameWidth / 2,
            y: Math.max(42, rupiahRewardRadius + 18),
            active: false,
            kind: null as 'coin' | 'note' | null,
            expiresAt: 0,
        };
        const scoreEffects: {
            text: string;
            x: number;
            y: number;
            expiresAt: number;
        }[] = [];
        type LevelBrick = {
            x: number;
            y: number;
            width: number;
            height: number;
            active: boolean;
            hitPoints: number;
            maxHitPoints: number;
            lastHitAt: number;
        };
        const levelHole = {
            x: gameWidth / 2,
            y: 48,
            radius: ballRadius,
            active: false,
        };
        let level = startLevel;
        let level3StartedAt: number | null = null;
        let level3ActiveElapsed = 0;
        let level3PocketPhase = false;
        let level3PocketMessageExpiresAt = 0;
        let level3PottedHeads = 0;
        let level3PocketPositions: { x: number; y: number }[] = [];
        let level3ZoomSpawnCount = 0;
        let level3PaddleBounceCount = 0;
        let nextLevel3ZoomSpawnAt = 0;
        let nextCoinSpawnAt = 6;
        let nextNoteSpawnAt = 12;
        let lastLevelTime = LEVEL_3_DURATION_SECONDS;
        let nextBombMove = 6;
        let nextPowerUpMove = 6;
        let elapsedGameTime = 0;
        let bricks: LevelBrick[] = [];

        if (startLevel === 3) {
            setLevel3HelpUsesRemaining(LEVEL_3_HELP_USES);
            setLevel3GameStarted(false);
        }

        const activateLevel3Help = () => {
            if (
                level !== 3 ||
                state.waitingForLaunch ||
                state.score < LEVEL_3_HELP_COST ||
                level3HelpUses <= 0
            ) {
                return false;
            }

            state.score -= LEVEL_3_HELP_COST;
            level3HelpUses -= 1;
            level3HelpPaddleUntil =
                Math.max(elapsedGameTime, level3HelpPaddleUntil) +
                LEVEL_3_HELP_DURATION_SECONDS;
            setLevel3HelpUsesRemaining(level3HelpUses);
            onScoreChangeRef.current(state.score);
            return true;
        };
        level3HelpActivationRef.current = activateLevel3Help;

        function positionOverBricks(
            x: number,
            y: number,
            radius: number,
        ): boolean {
            if (level !== 2) return false;
            return bricks.some(
                (brick) =>
                    brick.active &&
                    x + radius >= brick.x &&
                    x - radius <= brick.x + brick.width &&
                    y + radius >= brick.y &&
                    y - radius <= brick.y + brick.height,
            );
        }

        function findSafeItemPosition(
            radius: number,
            avoid: { x: number; y: number } | null = null,
        ): { x: number; y: number } {
            const minX = radius + 8;
            const maxX = Math.max(minX, gameWidth - radius - 8);
            const minY = radius + 8;
            const maxY = Math.max(minY, paddleY - radius - 8);

            for (let attempt = 0; attempt < 24; attempt++) {
                const candidate = {
                    x: minX + Math.random() * (maxX - minX),
                    y: minY + Math.random() * (maxY - minY),
                };
                if (positionOverBricks(candidate.x, candidate.y, radius))
                    continue;
                if (
                    avoid &&
                    Math.hypot(candidate.x - avoid.x, candidate.y - avoid.y) <
                        radius * 2
                ) {
                    continue;
                }
                return candidate;
            }

            return {
                x: minX,
                y: maxY,
            };
        }

        function placeBomb() {
            const position = findSafeItemPosition(
                bombRadius,
                powerUp.active ? powerUp : null,
            );
            bomb.x = position.x;
            bomb.y = position.y;
            bomb.active = true;
            bomb.hasSpawned = true;
            nextBombMove = elapsedGameTime + 6;
        }

        function moveBomb() {
            const position = findSafeItemPosition(
                bombRadius,
                powerUp.active ? powerUp : null,
            );
            bomb.x = position.x;
            bomb.y = position.y;
            nextBombMove = elapsedGameTime + 6;
        }

        function placePowerUp(kind?: 'zoom') {
            const position = findSafeItemPosition(
                powerUpRadius,
                bomb.active ? bomb : null,
            );
            powerUp.x = position.x;
            powerUp.y = position.y;
            powerUp.kind =
                kind ??
                (level === 3
                    ? Math.random() < LEVEL_3_SPEED_POWERUP_CHANCE
                        ? 'speed'
                        : 'slow'
                    : Math.random() < 0.5
                      ? 'grow'
                      : 'shrink');
            powerUp.active = true;
            powerUp.hasSpawned = true;
            nextPowerUpMove =
                elapsedGameTime +
                (level === 3
                    ? LEVEL_3_POWERUP_MIN_INTERVAL_SECONDS +
                      Math.random() * LEVEL_3_POWERUP_INTERVAL_VARIANCE_SECONDS
                    : 6);
        }

        function movePowerUp() {
            const position = findSafeItemPosition(
                powerUpRadius,
                bomb.active ? bomb : null,
            );
            powerUp.x = position.x;
            powerUp.y = position.y;
            nextPowerUpMove =
                elapsedGameTime +
                (level === 3
                    ? LEVEL_3_POWERUP_MIN_INTERVAL_SECONDS +
                      Math.random() * LEVEL_3_POWERUP_INTERVAL_VARIANCE_SECONDS
                    : 6);
        }

        function placeRupiahReward(kind: 'coin' | 'note') {
            const avoid = bomb.active ? bomb : powerUp.active ? powerUp : null;
            const position = findSafeItemPosition(rupiahRewardRadius, avoid);
            rupiahReward.x = position.x;
            rupiahReward.y = position.y;
            rupiahReward.kind = kind;
            rupiahReward.active = true;
            rupiahReward.expiresAt =
                elapsedGameTime + (kind === 'coin' ? 10 : 12);
        }

        function placeLevelHole() {
            const positions = getLevel12HolePositions();
            const position =
                positions[Math.floor(Math.random() * positions.length)];
            if (!position) return;
            levelHole.x = position.x;
            levelHole.y = position.y;
            levelHole.radius = ballRadius;
            levelHole.active = true;
        }

        function enterLevel2() {
            level = 2;
            levelHole.active = false;
            rupiahReward.active = false;
            rupiahReward.kind = null;
            nextCoinSpawnAt = elapsedGameTime + 6;
            nextNoteSpawnAt = elapsedGameTime + 12;
            const columns = gameWidth < 500 ? 7 : 10;
            const rows = 5;
            const gap = 6;
            const margin = 16;
            const brickWidth =
                (gameWidth - margin * 2 - gap * (columns - 1)) / columns;
            const brickHeight = 18;
            bricks = [];
            const stoneBrickCount = Math.max(
                1,
                Math.round(columns * rows * 0.2),
            );
            const stoneBrickIndices = new Set<number>();
            while (stoneBrickIndices.size < stoneBrickCount) {
                stoneBrickIndices.add(
                    Math.floor(Math.random() * columns * rows),
                );
            }
            for (let row = 0; row < rows; row++) {
                for (let column = 0; column < columns; column++) {
                    const brickIndex = row * columns + column;
                    const hitPoints = stoneBrickIndices.has(brickIndex)
                        ? 5
                        : 1 + Math.floor(Math.random() * 3);
                    bricks.push({
                        x: margin + column * (brickWidth + gap),
                        y: 42 + row * (brickHeight + gap),
                        width: brickWidth,
                        height: brickHeight,
                        active: true,
                        hitPoints,
                        maxHitPoints: hitPoints,
                        lastHitAt: -1,
                    });
                }
            }
            onLevelChangeRef.current(2);
        }

        function enterLevel3() {
            level = 3;
            levelHole.active = false;
            bomb.active = false;
            powerUp.active = false;
            powerUp.hasSpawned = false;
            powerUp.kind = null;
            rupiahReward.active = false;
            rupiahReward.kind = null;
            nextCoinSpawnAt = elapsedGameTime + 6;
            nextNoteSpawnAt = elapsedGameTime + 12;
            level3PocketPhase = false;
            level3PocketMessageExpiresAt = 0;
            level3ActiveElapsed = 0;
            level3PottedHeads = 0;
            level3PocketPositions = [];
            level3ZoomSpawnCount = 0;
            nextLevel3ZoomSpawnAt = 0;
            if (supportCharacterIds.length !== LEVEL_3_SUPPORT_HEAD_COUNT) {
                onLevel3SelectionRequestRef.current();
                return;
            }
            level3StartedAt = null;
            lastLevelTime = LEVEL_3_DURATION_SECONDS;
            onLevelTimeChangeRef.current(LEVEL_3_DURATION_SECONDS);
            onLevelChangeRef.current(3);

            const selectedImages = supportCharacterIds
                .map((characterId) => {
                    const character = characters.find(
                        (candidate) => candidate.id === characterId,
                    );
                    if (!character) return null;
                    const image = new Image();
                    image.src = character.imageUrl;
                    return image;
                })
                .filter((image): image is HTMLImageElement => image !== null);
            const supportSpeed = speedForLevel();
            state.balls = [
                {
                    x: gameWidth / 2,
                    y: paddleY - ballRadius,
                    vx: 0,
                    vy: 0,
                    rotation: 0,
                    rotationDirection: 1,
                    isPlayerBall: true,
                    image: headImageRef.current,
                    sizeEffect: null,
                    sizeEffectUntil: 0,
                    lastCollisionAt: 0,
                    protectedHead: true,
                },
                {
                    x: gameWidth * 0.2,
                    y: gameHeight * 0.68,
                    vx: -supportSpeed * 0.72,
                    vy: -supportSpeed * 0.69,
                    rotation: 0,
                    rotationDirection: -1,
                    isPlayerBall: false,
                    image: selectedImages[0] ?? headImageRef.current,
                    sizeEffect: null,
                    sizeEffectUntil: 0,
                    lastCollisionAt: 0,
                    protectedHead: true,
                },
                {
                    x: gameWidth * 0.8,
                    y: gameHeight * 0.68,
                    vx: supportSpeed * 0.38,
                    vy: -supportSpeed * 0.925,
                    rotation: 0,
                    rotationDirection: 1,
                    isPlayerBall: false,
                    image: selectedImages[1] ?? headImageRef.current,
                    sizeEffect: null,
                    sizeEffectUntil: 0,
                    lastCollisionAt: 0,
                    protectedHead: true,
                },
            ];
        }

        function speedForLevel(): number {
            return Math.max(150, gameWidth * 0.32);
        }

        function ballSpeedMultiplier(ball: GameBall): number {
            if (level !== 3) return 1;
            if ((ball.speedBoostUntil ?? 0) > elapsedGameTime) {
                return TOP_SPEED_MULTIPLIER;
            }
            if ((ball.speedSlowUntil ?? 0) > elapsedGameTime) {
                return LEVEL_3_SLOW_MULTIPLIER;
            }
            return 1;
        }

        function getBilliardPocketPositions() {
            const inset = ballRadius * 0.5;
            return [
                { x: inset, y: inset },
                { x: gameWidth / 2, y: inset },
                { x: gameWidth - inset, y: inset },
                { x: inset, y: gameHeight - inset },
                { x: gameWidth / 2, y: gameHeight - inset },
                { x: gameWidth - inset, y: gameHeight - inset },
            ];
        }

        function getLevel12HolePositions() {
            const inset = ballRadius * 0.5;
            return [
                { x: gameWidth / 2, y: inset },
                { x: inset, y: gameHeight / 2 },
                { x: gameWidth - inset, y: gameHeight / 2 },
            ];
        }

        function chooseRandomPositions(
            positions: { x: number; y: number }[],
            count: number,
        ) {
            const remaining = [...positions];
            const selected: { x: number; y: number }[] = [];

            while (selected.length < count && remaining.length > 0) {
                const index = Math.floor(Math.random() * remaining.length);
                const [position] = remaining.splice(index, 1);
                if (position) selected.push(position);
            }

            return selected;
        }

        function distanceToSegment(
            point: { x: number; y: number },
            start: { x: number; y: number },
            end: { x: number; y: number },
        ): number {
            const deltaX = end.x - start.x;
            const deltaY = end.y - start.y;
            const lengthSquared = deltaX ** 2 + deltaY ** 2;
            const projection =
                lengthSquared === 0
                    ? 0
                    : Math.max(
                          0,
                          Math.min(
                              1,
                              ((point.x - start.x) * deltaX +
                                  (point.y - start.y) * deltaY) /
                                  lengthSquared,
                          ),
                      );

            return Math.hypot(
                point.x - (start.x + projection * deltaX),
                point.y - (start.y + projection * deltaY),
            );
        }

        if (startLevel === 2) {
            enterLevel2();
        } else if (startLevel === 3) {
            enterLevel3();
        }

        function resizeGame() {
            const resized = gameCanvas.getBoundingClientRect();
            if (resized.width === 0 || resized.height === 0) return;
            const scaleX = resized.width / gameWidth;
            const scaleY = resized.height / gameHeight;
            gameWidth = resized.width;
            gameHeight = resized.height;
            state.balls.forEach((ball) => {
                ball.x *= scaleX;
                ball.y *= scaleY;
                ball.vx *= scaleX;
                ball.vy *= scaleY;
            });
            state.paddleX *= scaleX;
            state.paddleTargetX *= scaleX;
            level3PocketPositions.forEach((pocket) => {
                pocket.x *= scaleX;
                pocket.y *= scaleY;
            });
            ballRadius = Math.max(20, Math.min(28, gameWidth * 0.031));
            levelHole.radius = ballRadius;
            paddleWidth = paddleFullWidthCheat
                ? gameWidth
                : getPaddleWidth(gameWidth, state.score);
            paddleHeight = Math.max(12, Math.min(16, gameWidth * 0.018));
            paddleY =
                gameHeight - paddleHeight - Math.max(48, gameHeight * 0.12);
            if (bomb.active) {
                bomb.x = Math.max(
                    bombRadius + 8,
                    Math.min(gameWidth - bombRadius - 8, bomb.x * scaleX),
                );
                bomb.y = Math.max(
                    bombRadius + 8,
                    Math.min(paddleY - bombRadius - 8, bomb.y * scaleY),
                );
            }
            if (powerUp.active) {
                powerUp.x = Math.max(
                    powerUpRadius + 8,
                    Math.min(gameWidth - powerUpRadius - 8, powerUp.x * scaleX),
                );
                powerUp.y = Math.max(
                    powerUpRadius + 8,
                    Math.min(paddleY - powerUpRadius - 8, powerUp.y * scaleY),
                );
            }
            if (rupiahReward.active) {
                rupiahReward.x = Math.max(
                    rupiahRewardRadius + 8,
                    Math.min(
                        gameWidth - rupiahRewardRadius - 8,
                        rupiahReward.x * scaleX,
                    ),
                );
                rupiahReward.y = Math.max(
                    rupiahRewardRadius + 8,
                    Math.min(
                        paddleY - rupiahRewardRadius - 8,
                        rupiahReward.y * scaleY,
                    ),
                );
            }
            if (levelHole.active) {
                levelHole.x = Math.max(
                    levelHole.radius,
                    Math.min(
                        gameWidth - levelHole.radius,
                        levelHole.x * scaleX,
                    ),
                );
                levelHole.y = Math.max(
                    levelHole.radius,
                    Math.min(
                        gameHeight - levelHole.radius,
                        levelHole.y * scaleY,
                    ),
                );
            }
            bricks.forEach((brick) => {
                brick.x *= scaleX;
                brick.y *= scaleY;
                brick.width *= scaleX;
                brick.height *= scaleY;
            });
            ratio = Math.min(window.devicePixelRatio || 1, 2);
            gameCanvas.width = Math.round(gameWidth * ratio);
            gameCanvas.height = Math.round(gameHeight * ratio);
            ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        }

        const keys = new Set<string>();
        let animationFrame = 0;
        let previousTime: number | null = null;
        const resizeObserver = new ResizeObserver(resizeGame);

        function movePaddle(event: PointerEvent) {
            if (pausedRef.current) return;
            const bounds = gameCanvas.getBoundingClientRect();
            if (bounds.width === 0) return;
            const x =
                ((event.clientX - bounds.left) / bounds.width) * gameWidth;
            const targetX = Math.max(
                paddleWidth / 2,
                Math.min(gameWidth - paddleWidth / 2, x),
            );
            if (level === 3) {
                state.paddleTargetX = targetX;
            } else {
                state.paddleX = targetX;
                state.paddleTargetX = targetX;
            }
        }

        function launchAttachedBall(event: PointerEvent) {
            if (pausedRef.current || !state.waitingForLaunch) return;
            movePaddle(event);
            const ball = state.balls.find((item) => item.isPlayerBall);
            if (!ball) return;

            state.waitingForLaunch = false;
            if (level === 3) setLevel3GameStarted(true);
            ball.x = state.paddleX;
            ball.y = paddleY - getBallRadius(ball);
            ball.vx = gameWidth * 0.18;
            ball.vy = -gameWidth * 0.3;
            if (level === 3 && level3StartedAt === null) {
                level3StartedAt = elapsedGameTime;
                level3ActiveElapsed = 0;
                nextLevel3ZoomSpawnAt =
                    elapsedGameTime + LEVEL_3_ZOOM_FIRST_SPAWN_SECONDS;
                nextPowerUpMove =
                    elapsedGameTime + LEVEL_3_POWERUP_FIRST_SPAWN_SECONDS;
                lastLevelTime = LEVEL_3_DURATION_SECONDS;
                onLevelTimeChangeRef.current(LEVEL_3_DURATION_SECONDS);
            }
            previousTime = level === 3 ? performance.now() : null;
        }

        function handleCanvasPointerDown(event: PointerEvent) {
            if (!cheatEnabledRef.current) {
                paddleCheatTapCount = 0;
            } else if (!pausedRef.current) {
                paddleCheatTapCount += 1;
                if (paddleCheatTapCount >= PADDLE_CHEAT_TAP_COUNT) {
                    paddleCheatTapCount = 0;
                    paddleFullWidthCheat = !paddleFullWidthCheat;
                    paddleWidth = paddleFullWidthCheat
                        ? gameWidth
                        : getPaddleWidth(gameWidth, state.score);
                    state.paddleX = Math.max(
                        paddleWidth / 2,
                        Math.min(gameWidth - paddleWidth / 2, state.paddleX),
                    );
                    state.paddleTargetX = Math.max(
                        paddleWidth / 2,
                        Math.min(
                            gameWidth - paddleWidth / 2,
                            state.paddleTargetX,
                        ),
                    );
                }
            }

            launchAttachedBall(event);
        }

        function keyDown(event: KeyboardEvent) {
            if (pausedRef.current) return;
            if (
                ['ArrowLeft', 'ArrowRight', 'a', 'A', 'd', 'D'].includes(
                    event.key,
                )
            ) {
                event.preventDefault();
                keys.add(event.key.toLowerCase());
            }
        }

        function keyUp(event: KeyboardEvent) {
            keys.delete(event.key.toLowerCase());
        }

        function clearKeys() {
            keys.clear();
            previousTime = null;
        }

        function getBallRadius(ball: GameBall): number {
            if (ball.sizeEffectUntil > elapsedGameTime) {
                return (
                    ballRadius *
                    (ball.sizeEffect === 'zoom'
                        ? LEVEL_3_ZOOM_MULTIPLIER
                        : ball.sizeEffect === 'grow'
                          ? 1.55
                          : 0.65)
                );
            }
            if (ball.sizeEffect !== null) {
                ball.sizeEffect = null;
                ball.sizeEffectUntil = 0;
            }
            return ballRadius;
        }

        function resolveBallCollisions(commonSpeed: number) {
            for (let pass = 0; pass < 2; pass++) {
                for (
                    let firstIndex = 0;
                    firstIndex < state.balls.length;
                    firstIndex++
                ) {
                    const first = state.balls[firstIndex];
                    for (
                        let secondIndex = firstIndex + 1;
                        secondIndex < state.balls.length;
                        secondIndex++
                    ) {
                        const second = state.balls[secondIndex];
                        let deltaX = second.x - first.x;
                        let deltaY = second.y - first.y;
                        let distance = Math.hypot(deltaX, deltaY);
                        const minimumDistance =
                            getBallRadius(first) + getBallRadius(second);

                        if (distance >= minimumDistance) continue;

                        if (distance < 0.001) {
                            const angle =
                                ((firstIndex * 31 + secondIndex * 17) % 360) *
                                (Math.PI / 180);
                            deltaX = Math.cos(angle);
                            deltaY = Math.sin(angle);
                            distance = 1;
                        }

                        const normalX = deltaX / distance;
                        const normalY = deltaY / distance;
                        const overlap = minimumDistance - distance;

                        first.x -= normalX * overlap * 0.5;
                        first.y -= normalY * overlap * 0.5;
                        second.x += normalX * overlap * 0.5;
                        second.y += normalY * overlap * 0.5;

                        first.x = Math.max(
                            getBallRadius(first),
                            Math.min(gameWidth - getBallRadius(first), first.x),
                        );
                        second.x = Math.max(
                            getBallRadius(second),
                            Math.min(
                                gameWidth - getBallRadius(second),
                                second.x,
                            ),
                        );
                        first.y = Math.max(
                            getBallRadius(first),
                            Math.min(paddleY - getBallRadius(first), first.y),
                        );
                        second.y = Math.max(
                            getBallRadius(second),
                            Math.min(paddleY - getBallRadius(second), second.y),
                        );

                        const relativeX = second.vx - first.vx;
                        const relativeY = second.vy - first.vy;
                        const separatingSpeed =
                            relativeX * normalX + relativeY * normalY;

                        if (separatingSpeed < 0) {
                            const impulse = -separatingSpeed;
                            first.vx -= impulse * normalX;
                            first.vy -= impulse * normalY;
                            second.vx += impulse * normalX;
                            second.vy += impulse * normalY;
                            if (
                                elapsedGameTime - first.lastCollisionAt >
                                    0.05 &&
                                elapsedGameTime - second.lastCollisionAt > 0.05
                            ) {
                                first.lastCollisionAt = elapsedGameTime;
                                second.lastCollisionAt = elapsedGameTime;
                                onBallBounceRef.current();
                            }
                        }

                        for (const ball of [first, second]) {
                            const currentSpeed =
                                Math.hypot(ball.vx, ball.vy) || 1;
                            const targetSpeed =
                                commonSpeed * ballSpeedMultiplier(ball);
                            ball.vx = (ball.vx / currentSpeed) * targetSpeed;
                            ball.vy = (ball.vy / currentSpeed) * targetSpeed;
                        }
                    }
                }
            }
        }

        function draw() {
            const background = ctx.createLinearGradient(
                0,
                0,
                gameWidth,
                gameHeight,
            );
            background.addColorStop(0, '#194737');
            background.addColorStop(1, '#0e2c26');
            ctx.fillStyle = background;
            ctx.fillRect(0, 0, gameWidth, gameHeight);

            const canvasBackground = canvasBackgroundRef.current;
            if (
                canvasBackground?.complete &&
                canvasBackground.naturalWidth > 0
            ) {
                ctx.save();
                ctx.globalAlpha = 0.14;
                const scale =
                    Math.max(
                        gameWidth / canvasBackground.naturalWidth,
                        gameHeight / canvasBackground.naturalHeight,
                    ) * 0.9;
                const backgroundWidth = canvasBackground.naturalWidth * scale;
                const backgroundHeight = canvasBackground.naturalHeight * scale;
                ctx.drawImage(
                    canvasBackground,
                    (gameWidth - backgroundWidth) / 2,
                    (gameHeight - backgroundHeight) / 2,
                    backgroundWidth,
                    backgroundHeight,
                );
                ctx.restore();
            }

            ctx.strokeStyle = 'rgba(255,255,255,0.07)';
            ctx.lineWidth = 1;
            for (let x = 40; x < gameWidth; x += 60) {
                for (let y = 40; y < gameHeight; y += 60) {
                    ctx.beginPath();
                    ctx.arc(x, y, 1.5, 0, Math.PI * 2);
                    ctx.stroke();
                }
            }

            if (levelHole.active) {
                ctx.save();
                ctx.beginPath();
                ctx.arc(
                    levelHole.x,
                    levelHole.y,
                    levelHole.radius,
                    0,
                    Math.PI * 2,
                );
                ctx.fillStyle = '#071411';
                ctx.fill();
                ctx.strokeStyle = '#b6d1bd';
                ctx.lineWidth = 2;
                ctx.stroke();
                ctx.restore();
            }

            if (level === 3 && level3PocketPhase) {
                ctx.save();
                ctx.fillStyle = '#06100e';
                ctx.strokeStyle = '#b6d1bd';
                ctx.lineWidth = 2;
                level3PocketPositions.forEach((pocket) => {
                    ctx.beginPath();
                    ctx.arc(pocket.x, pocket.y, ballRadius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();
                });
                ctx.restore();
            }

            if (level === 2) {
                bricks.forEach((brick) => {
                    if (!brick.active) return;
                    ctx.save();
                    const isStoneBrick = brick.maxHitPoints === 5;
                    ctx.fillStyle = isStoneBrick
                        ? brick.hitPoints >= 4
                            ? '#606a6d'
                            : brick.hitPoints === 3
                              ? '#737d80'
                              : brick.hitPoints === 2
                                ? '#858e90'
                                : '#a0a7a7'
                        : brick.hitPoints === 3
                          ? '#5f432c'
                          : brick.hitPoints === 2
                            ? '#8e6a43'
                            : '#c3a46f';
                    ctx.beginPath();
                    ctx.roundRect(
                        brick.x,
                        brick.y,
                        brick.width,
                        brick.height,
                        5,
                    );
                    ctx.fill();
                    ctx.strokeStyle = isStoneBrick ? '#c7ceca' : '#c5a77a';
                    ctx.lineWidth = 2;
                    ctx.stroke();
                    ctx.restore();
                });
            }

            if (bomb.active) {
                ctx.save();
                ctx.font = '28px sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('💣', bomb.x, bomb.y);
                ctx.restore();
            }

            if (powerUp.active) {
                ctx.save();
                ctx.font = '24px sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(
                    powerUp.kind === 'grow' || powerUp.kind === 'zoom'
                        ? '🔍'
                        : powerUp.kind === 'shrink'
                          ? '🧪'
                          : powerUp.kind === 'slow'
                            ? '🐌'
                            : '⚡',
                    powerUp.x,
                    powerUp.y,
                );
                ctx.restore();
            }

            if (rupiahReward.active && rupiahReward.kind !== null) {
                const rewardImage =
                    rupiahReward.kind === 'coin'
                        ? rupiahCoinImageRef.current
                        : rupiahNoteImageRef.current;
                if (rewardImage?.complete && rewardImage.naturalWidth > 0) {
                    const size =
                        rupiahReward.kind === 'coin'
                            ? rupiahRewardRadius * 2
                            : rupiahRewardRadius * 2.4;
                    ctx.save();
                    ctx.drawImage(
                        rewardImage,
                        rupiahReward.x - size / 2,
                        rupiahReward.y - size / 2,
                        size,
                        size,
                    );
                    ctx.restore();
                }
            }

            for (let index = scoreEffects.length - 1; index >= 0; index--) {
                const effect = scoreEffects[index];
                if (elapsedGameTime >= effect.expiresAt) {
                    scoreEffects.splice(index, 1);
                    continue;
                }
                const remaining = effect.expiresAt - elapsedGameTime;
                ctx.save();
                ctx.globalAlpha = Math.min(1, remaining / 0.35);
                ctx.fillStyle = '#fff3a6';
                ctx.strokeStyle = '#5e3a12';
                ctx.lineWidth = 4;
                ctx.font = '800 28px sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.strokeText(effect.text, effect.x, effect.y);
                ctx.fillText(effect.text, effect.x, effect.y);
                ctx.restore();
                effect.y -= 0.45;
            }

            const paddle = ctx.createLinearGradient(
                state.paddleX - paddleWidth / 2,
                paddleY,
                state.paddleX + paddleWidth / 2,
                paddleY,
            );
            paddle.addColorStop(0, '#f4c96b');
            paddle.addColorStop(1, '#e79b45');
            ctx.fillStyle = paddle;
            ctx.beginPath();
            ctx.roundRect(
                state.paddleX - paddleWidth / 2,
                paddleY,
                paddleWidth,
                paddleHeight,
                9,
            );
            ctx.fill();

            state.balls.forEach((ball) => {
                ctx.save();
                ctx.translate(ball.x, ball.y);
                ctx.rotate(ball.rotation);
                const currentBallRadius = getBallRadius(ball);
                const headImage = ball.isPlayerBall
                    ? headImageRef.current
                    : ball.image;
                if (headImage?.complete && headImage.naturalWidth > 0) {
                    ctx.beginPath();
                    ctx.arc(0, 0, currentBallRadius, 0, Math.PI * 2);
                    ctx.clip();
                    ctx.drawImage(
                        headImage,
                        -currentBallRadius,
                        -currentBallRadius,
                        currentBallRadius * 2,
                        currentBallRadius * 2,
                    );
                    if (ball.isPlayerBall) {
                        accessoriesRef.current.forEach((accessory) => {
                            const image = accessoryImagesRef.current.get(
                                accessory.type,
                            );
                            if (!image?.complete || image.naturalWidth === 0) {
                                return;
                            }

                            const size = currentBallRadius * 0.56;
                            const x =
                                -currentBallRadius +
                                (currentBallRadius * 2 * accessory.x) / 100;
                            const y =
                                -currentBallRadius +
                                (currentBallRadius * 2 * accessory.y) / 100;
                            const scaledSize = size * (accessory.scale / 100);
                            ctx.save();
                            ctx.translate(x, y);
                            ctx.rotate((accessory.rotation * Math.PI) / 180);
                            ctx.drawImage(
                                image,
                                -scaledSize / 2,
                                -scaledSize / 2,
                                scaledSize,
                                scaledSize,
                            );
                            ctx.restore();
                        });
                    }
                } else {
                    ctx.fillStyle = '#473323';
                    ctx.font = '36px sans-serif';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText('🤣', 0, 1);
                }
                ctx.restore();
            });

            if (
                level3PocketPhase &&
                performance.now() < level3PocketMessageExpiresAt
            ) {
                ctx.save();
                ctx.font = '600 14px sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                const message = `Masukkan semua kepala ke lubang (${level3PottedHeads}/${LEVEL_3_TOTAL_HEAD_COUNT})`;
                const messageY = gameHeight / 2;
                ctx.fillStyle = '#fff';
                ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
                ctx.shadowBlur = 4;
                ctx.fillText(message, gameWidth / 2, messageY);
                ctx.restore();
            }

            if (state.waitingForLaunch) {
                ctx.save();
                ctx.font = '600 14px sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                const message = 'Klik papan untuk mulai bergerak';
                const messageWidth = ctx.measureText(message).width + 28;
                ctx.fillStyle = 'rgba(7, 20, 17, 0.82)';
                ctx.beginPath();
                ctx.roundRect(
                    (gameWidth - messageWidth) / 2,
                    20,
                    messageWidth,
                    34,
                    17,
                );
                ctx.fill();
                ctx.fillStyle = '#fff';
                ctx.fillText(message, gameWidth / 2, 37);
                ctx.restore();
            }
        }

        function frame(time: number) {
            if (!cheatEnabledRef.current) {
                paddleCheatTapCount = 0;
                if (paddleFullWidthCheat) {
                    paddleFullWidthCheat = false;
                    paddleWidth = getPaddleWidth(gameWidth, state.score);
                    state.paddleX = Math.max(
                        paddleWidth / 2,
                        Math.min(gameWidth - paddleWidth / 2, state.paddleX),
                    );
                    state.paddleTargetX = Math.max(
                        paddleWidth / 2,
                        Math.min(
                            gameWidth - paddleWidth / 2,
                            state.paddleTargetX,
                        ),
                    );
                    draw();
                }
            }
            if (pausedRef.current) {
                previousTime = null;
                keys.clear();
                animationFrame = window.requestAnimationFrame(frame);
                return;
            }
            const elapsed =
                previousTime === null
                    ? 0
                    : Math.min((time - previousTime) / 1000, 0.035);
            const frameElapsed =
                previousTime === null
                    ? 0
                    : Math.max(0, (time - previousTime) / 1000);
            previousTime = time;
            elapsedGameTime += elapsed;

            if (level === 3) {
                const normalPaddleWidth = paddleFullWidthCheat
                    ? gameWidth
                    : getPaddleWidth(gameWidth, state.score);
                paddleWidth =
                    elapsedGameTime < level3HelpPaddleUntil
                        ? Math.min(
                              gameWidth * LEVEL_3_HELP_MAX_PADDLE_WIDTH_RATIO,
                              normalPaddleWidth *
                                  LEVEL_3_HELP_PADDLE_MULTIPLIER,
                          )
                        : normalPaddleWidth;
            }

            if (
                rupiahReward.active &&
                elapsedGameTime >= rupiahReward.expiresAt
            ) {
                rupiahReward.active = false;
                rupiahReward.kind = null;
            }

            if (level === 1 && state.score >= 1000 && !levelHole.active) {
                placeLevelHole();
                onLevelChangeRef.current(1);
            }

            if (bomb.active && elapsedGameTime >= nextBombMove) {
                moveBomb();
            }

            if (powerUp.active && elapsedGameTime >= nextPowerUpMove) {
                movePowerUp();
            }

            if (level === 3 && level3StartedAt !== null && !level3PocketPhase) {
                level3ActiveElapsed += frameElapsed;
                const remaining = Math.max(
                    0,
                    Math.ceil(LEVEL_3_DURATION_SECONDS - level3ActiveElapsed),
                );
                if (remaining !== lastLevelTime) {
                    lastLevelTime = remaining;
                    onLevelTimeChangeRef.current(remaining);
                }
                if (remaining === 0) {
                    level3PocketPhase = true;
                    level3PocketMessageExpiresAt = time + 5000;
                    level3PocketPositions = chooseRandomPositions(
                        getBilliardPocketPositions(),
                        LEVEL_3_ACTIVE_POCKET_COUNT,
                    );
                    powerUp.active = false;
                    powerUp.kind = null;
                }
            }

            const level3ElapsedTime =
                level === 3 && level3StartedAt !== null
                    ? Math.max(0, elapsedGameTime - level3StartedAt)
                    : 0;
            const level3SpeedMultiplier =
                1 +
                Math.min(level3ElapsedTime / LEVEL_3_DURATION_SECONDS, 1) *
                    (LEVEL_3_MAX_SPEED_MULTIPLIER - 1);
            const paddleSpeed = 620 * (level === 3 ? level3SpeedMultiplier : 1);
            const movingLeft = keys.has('arrowleft') || keys.has('a');
            const movingRight = keys.has('arrowright') || keys.has('d');
            if (movingLeft !== movingRight) {
                const movement = (movingRight ? 1 : -1) * paddleSpeed * elapsed;
                if (level === 3) {
                    state.paddleTargetX += movement;
                } else {
                    state.paddleX += movement;
                }
            }
            if (level === 3) {
                const targetDistance = state.paddleTargetX - state.paddleX;
                state.paddleX +=
                    Math.sign(targetDistance) *
                    Math.min(Math.abs(targetDistance), paddleSpeed * elapsed);
            }
            state.paddleX = Math.max(
                paddleWidth / 2,
                Math.min(gameWidth - paddleWidth / 2, state.paddleX),
            );
            state.paddleTargetX = Math.max(
                paddleWidth / 2,
                Math.min(gameWidth - paddleWidth / 2, state.paddleTargetX),
            );

            const difficultyLevel = Math.floor(
                state.score / POINTS_PER_DIFFICULTY_LEVEL,
            );
            const baseSpeed = Math.max(
                150,
                gameWidth * 0.32 +
                    (level === 3 ? 0 : elapsedGameTime * gameWidth * 0.0133),
            );
            const speed = Math.min(
                gameWidth * 0.88,
                baseSpeed *
                    (level === 3
                        ? level3SpeedMultiplier
                        : 1 + difficultyLevel * SPEED_INCREASE_PER_LEVEL),
            );
            const survivingBalls: GameBall[] = [];
            const spawnedBalls: GameBall[] = [];
            let playerBallFell = false;
            let scoreChanged = false;

            for (const ball of state.balls) {
                const currentBallRadius = getBallRadius(ball);
                if (state.waitingForLaunch) {
                    if (ball.isPlayerBall) {
                        ball.x = state.paddleX;
                        ball.y = paddleY - currentBallRadius;
                    }
                    survivingBalls.push(ball);
                    continue;
                }
                const currentSpeed = Math.hypot(ball.vx, ball.vy) || 1;
                const targetSpeed = speed * ballSpeedMultiplier(ball);
                ball.vx = (ball.vx / currentSpeed) * targetSpeed;
                ball.vy = (ball.vy / currentSpeed) * targetSpeed;
                const previousX = ball.x;
                const previousY = ball.y;
                ball.x += ball.vx * elapsed;
                ball.y += ball.vy * elapsed;

                if (
                    level3PocketPhase &&
                    level3PocketPositions.some(
                        (pocket) =>
                            distanceToSegment(
                                pocket,
                                { x: previousX, y: previousY },
                                { x: ball.x, y: ball.y },
                            ) <=
                            currentBallRadius + ballRadius * 0.55,
                    )
                ) {
                    level3PottedHeads += 1;
                    if (level3PottedHeads >= LEVEL_3_TOTAL_HEAD_COUNT) {
                        onScoreChangeRef.current(state.score);
                        onLevelCompleteRef.current(state.score);
                        return;
                    }
                    continue;
                }

                if (
                    levelHole.active &&
                    ball.isPlayerBall &&
                    Math.hypot(ball.x - levelHole.x, ball.y - levelHole.y) <=
                        getBallRadius(ball) + levelHole.radius * 0.55
                ) {
                    if (level === 1) {
                        ball.x = levelHole.x;
                        ball.y = levelHole.y;
                        draw();
                        onLevelTransitionRef.current(2);
                        return;
                    } else if (level === 2) {
                        ball.x = levelHole.x;
                        ball.y = levelHole.y;
                        draw();
                        onLevelTransitionRef.current(3);
                        return;
                    }
                }

                if (level === 2) {
                    for (const brick of bricks) {
                        if (!brick.active) continue;
                        const closestX = Math.max(
                            brick.x,
                            Math.min(brick.x + brick.width, ball.x),
                        );
                        const closestY = Math.max(
                            brick.y,
                            Math.min(brick.y + brick.height, ball.y),
                        );
                        if (
                            Math.hypot(ball.x - closestX, ball.y - closestY) <=
                                getBallRadius(ball) &&
                            elapsedGameTime - brick.lastHitAt >= 0.12
                        ) {
                            brick.lastHitAt = elapsedGameTime;
                            brick.hitPoints -= 1;
                            if (brick.hitPoints <= 0) {
                                brick.active = false;
                            }

                            const cameFromTop =
                                previousY + getBallRadius(ball) <= brick.y;
                            const cameFromBottom =
                                previousY - getBallRadius(ball) >=
                                brick.y + brick.height;
                            const cameFromLeft =
                                previousX + getBallRadius(ball) <= brick.x;
                            const cameFromRight =
                                previousX - getBallRadius(ball) >=
                                brick.x + brick.width;

                            if (cameFromTop) {
                                ball.y = brick.y - getBallRadius(ball);
                                ball.vy = -Math.abs(ball.vy);
                            } else if (cameFromBottom) {
                                ball.y =
                                    brick.y +
                                    brick.height +
                                    getBallRadius(ball);
                                ball.vy = Math.abs(ball.vy);
                            } else if (cameFromLeft) {
                                ball.x = brick.x - getBallRadius(ball);
                                ball.vx = -Math.abs(ball.vx);
                            } else if (cameFromRight) {
                                ball.x =
                                    brick.x + brick.width + getBallRadius(ball);
                                ball.vx = Math.abs(ball.vx);
                            } else if (
                                ball.y < brick.y ||
                                ball.y > brick.y + brick.height
                            ) {
                                ball.y =
                                    ball.y < brick.y
                                        ? brick.y - getBallRadius(ball)
                                        : brick.y +
                                          brick.height +
                                          getBallRadius(ball);
                                ball.vy *= -1;
                            } else {
                                ball.x =
                                    ball.x < brick.x + brick.width / 2
                                        ? brick.x - getBallRadius(ball)
                                        : brick.x +
                                          brick.width +
                                          getBallRadius(ball);
                                ball.vx *= -1;
                            }
                        }
                    }
                    if (
                        bricks.every((brick) => !brick.active) &&
                        !levelHole.active
                    ) {
                        placeLevelHole();
                        onLevelChangeRef.current(2);
                    }
                }

                if (ball.x < currentBallRadius) {
                    ball.x = currentBallRadius;
                    ball.vx = Math.abs(ball.vx);
                    ball.rotationDirection *= -1;
                    onWallBounceRef.current();
                } else if (ball.x > gameWidth - currentBallRadius) {
                    ball.x = gameWidth - currentBallRadius;
                    ball.vx = -Math.abs(ball.vx);
                    ball.rotationDirection *= -1;
                    onWallBounceRef.current();
                }
                if (ball.y < currentBallRadius) {
                    ball.y = currentBallRadius;
                    ball.vy = Math.abs(ball.vy);
                    ball.rotationDirection *= -1;
                    onWallBounceRef.current();
                }

                if (
                    level !== 3 &&
                    bomb.active &&
                    Math.hypot(ball.x - bomb.x, ball.y - bomb.y) <=
                        currentBallRadius + bombRadius
                ) {
                    const totalBalls =
                        BALL_SPLIT_COUNTS[
                            Math.floor(Math.random() * BALL_SPLIT_COUNTS.length)
                        ];
                    const direction = Math.atan2(ball.vy, ball.vx);
                    const otherImages = bonusHeadImagesRef.current;
                    bomb.active = false;
                    onExplosionRef.current();

                    for (let index = 1; index < totalBalls; index++) {
                        const angle =
                            direction + (Math.PI * 2 * index) / totalBalls;
                        const image =
                            otherImages[
                                Math.floor(Math.random() * otherImages.length)
                            ] ?? headImageRef.current;
                        spawnedBalls.push({
                            x:
                                ball.x +
                                Math.cos(angle) * currentBallRadius * 0.6,
                            y:
                                ball.y +
                                Math.sin(angle) * currentBallRadius * 0.6,
                            vx: Math.cos(angle) * speed,
                            vy: Math.sin(angle) * speed,
                            rotation: Math.random() * Math.PI * 2,
                            rotationDirection: Math.random() < 0.5 ? -1 : 1,
                            isPlayerBall: false,
                            image,
                            sizeEffect: null,
                            sizeEffectUntil: 0,
                            lastCollisionAt: 0,
                            protectedHead: false,
                        });
                    }
                }

                if (
                    powerUp.active &&
                    powerUp.kind !== null &&
                    Math.hypot(ball.x - powerUp.x, ball.y - powerUp.y) <=
                        currentBallRadius + powerUpRadius
                ) {
                    if (powerUp.kind === 'speed') {
                        ball.speedBoostUntil =
                            elapsedGameTime + TOP_SPEED_DURATION_SECONDS;
                    } else if (powerUp.kind === 'slow') {
                        ball.speedSlowUntil =
                            elapsedGameTime + LEVEL_3_SLOW_DURATION_SECONDS;
                    } else {
                        ball.sizeEffect = powerUp.kind;
                        ball.sizeEffectUntil = elapsedGameTime + 10;
                    }
                    powerUp.active = false;
                }

                if (
                    rupiahReward.active &&
                    rupiahReward.kind !== null &&
                    Math.hypot(
                        ball.x - rupiahReward.x,
                        ball.y - rupiahReward.y,
                    ) <=
                        currentBallRadius + rupiahRewardRadius
                ) {
                    const points =
                        rupiahReward.kind === 'coin' ? COIN_SCORE : NOTE_SCORE;
                    state.score += points;
                    scoreEffects.push({
                        text: `+${points}`,
                        x: rupiahReward.x,
                        y: rupiahReward.y - 8,
                        expiresAt: elapsedGameTime + 1.2,
                    });
                    rupiahReward.active = false;
                    rupiahReward.kind = null;
                    paddleWidth = paddleFullWidthCheat
                        ? gameWidth
                        : getPaddleWidth(gameWidth, state.score);
                    scoreChanged = true;
                }

                const withinPaddle =
                    ball.x + currentBallRadius >=
                        state.paddleX - paddleWidth / 2 &&
                    ball.x - currentBallRadius <=
                        state.paddleX + paddleWidth / 2;
                if (
                    ball.vy > 0 &&
                    previousY + currentBallRadius <= paddleY &&
                    ball.y + currentBallRadius >= paddleY &&
                    withinPaddle
                ) {
                    ball.y = paddleY - currentBallRadius;
                    const impact = (ball.x - state.paddleX) / (paddleWidth / 2);
                    const clampedImpact = Math.max(-1, Math.min(1, impact));
                    let paddleAngle = clampedImpact * (Math.PI * 0.34);
                    if (level === 3) {
                        const bounceNudge =
                            level3PaddleBounceCount % 2 === 0 ? -0.12 : 0.12;
                        const maxPaddleAngle = Math.PI * 0.34;
                        paddleAngle = Math.max(
                            -maxPaddleAngle,
                            Math.min(maxPaddleAngle, paddleAngle + bounceNudge),
                        );
                        if (Math.abs(paddleAngle) < 0.12) {
                            paddleAngle = bounceNudge;
                        }
                        level3PaddleBounceCount += 1;
                    }
                    ball.vx = Math.sin(paddleAngle) * targetSpeed;
                    ball.vy = -Math.cos(paddleAngle) * targetSpeed;
                    ball.rotationDirection *= -1;
                    state.score += 10;
                    paddleWidth = paddleFullWidthCheat
                        ? gameWidth
                        : getPaddleWidth(gameWidth, state.score);
                    onPaddleBounceRef.current();
                    state.paddleX = Math.max(
                        paddleWidth / 2,
                        Math.min(gameWidth - paddleWidth / 2, state.paddleX),
                    );
                    scoreChanged = true;
                }

                const smoothSpinSpeed = 0.42;
                ball.rotation =
                    (ball.rotation +
                        ball.rotationDirection * smoothSpinSpeed * elapsed) %
                    (Math.PI * 2);

                if (ball.y - currentBallRadius > gameHeight) {
                    if (
                        ball.isPlayerBall ||
                        (level === 3 && ball.protectedHead)
                    ) {
                        playerBallFell = true;
                        break;
                    }
                    continue;
                }
                survivingBalls.push(ball);
            }

            if (playerBallFell) {
                if (scoreChanged) onScoreChangeRef.current(state.score);
                if (level === 2 || level === 3) {
                    onHeadFellRef.current(state.score, (rescueScore) => {
                        const radius = getBallRadius(state.balls[0]);
                        state.score = rescueScore;
                        paddleWidth = paddleFullWidthCheat
                            ? gameWidth
                            : getPaddleWidth(gameWidth, rescueScore);
                        state.paddleX = Math.max(
                            paddleWidth / 2,
                            Math.min(
                                gameWidth - paddleWidth / 2,
                                state.paddleX,
                            ),
                        );
                        state.balls = [
                            {
                                x: state.paddleX,
                                y: paddleY - radius,
                                vx: 0,
                                vy: 0,
                                rotation: 0,
                                rotationDirection: 1,
                                isPlayerBall: true,
                                image: null,
                                sizeEffect: null,
                                sizeEffectUntil: 0,
                                lastCollisionAt: 0,
                                protectedHead: true,
                            },
                        ];
                        state.waitingForLaunch = true;
                        previousTime = null;
                        draw();
                        animationFrame = window.requestAnimationFrame(frame);
                    });
                } else {
                    onGameOverRef.current(state.score);
                }
                return;
            }

            state.balls = [...survivingBalls, ...spawnedBalls];
            resolveBallCollisions(speed);
            if (
                level === 3 &&
                level3StartedAt !== null &&
                !level3PocketPhase &&
                !powerUp.active
            ) {
                if (
                    level3ZoomSpawnCount < LEVEL_3_ZOOM_SPAWN_LIMIT &&
                    elapsedGameTime >= nextLevel3ZoomSpawnAt
                ) {
                    placePowerUp('zoom');
                    level3ZoomSpawnCount += 1;
                    nextLevel3ZoomSpawnAt =
                        elapsedGameTime + LEVEL_3_ZOOM_SPAWN_INTERVAL_SECONDS;
                } else if (elapsedGameTime >= nextPowerUpMove) {
                    placePowerUp();
                }
            } else if (level !== 3 && !bomb.active) {
                const shouldSpawn = bomb.hasSpawned
                    ? state.balls.length <= 2
                    : state.score >= 50;
                if (shouldSpawn) placeBomb();
            }
            if (!rupiahReward.active) {
                if (level >= 2 && elapsedGameTime >= nextNoteSpawnAt) {
                    placeRupiahReward('note');
                    nextNoteSpawnAt =
                        elapsedGameTime +
                        NOTE_MIN_SPAWN_SECONDS +
                        Math.random() * NOTE_SPAWN_VARIANCE_SECONDS;
                    nextCoinSpawnAt = Math.max(
                        nextCoinSpawnAt,
                        elapsedGameTime + 8,
                    );
                } else if (elapsedGameTime >= nextCoinSpawnAt) {
                    placeRupiahReward('coin');
                    nextCoinSpawnAt =
                        elapsedGameTime +
                        COIN_MIN_SPAWN_SECONDS +
                        Math.random() * COIN_SPAWN_VARIANCE_SECONDS;
                }
            }
            if (level !== 3 && !powerUp.active) {
                const shouldSpawnPowerUp = powerUp.hasSpawned
                    ? state.balls.length <= 2
                    : state.score >= 100;
                if (shouldSpawnPowerUp) placePowerUp();
            }
            if (scoreChanged) onScoreChangeRef.current(state.score);
            draw();
            animationFrame = window.requestAnimationFrame(frame);
        }

        gameCanvas.addEventListener('pointerdown', handleCanvasPointerDown);
        gameCanvas.addEventListener('pointermove', movePaddle);
        window.addEventListener('keydown', keyDown);
        window.addEventListener('keyup', keyUp);
        window.addEventListener('blur', clearKeys);
        document.addEventListener('visibilitychange', clearKeys);
        resizeObserver.observe(gameCanvas);
        draw();
        animationFrame = window.requestAnimationFrame(frame);

        return () => {
            level3HelpActivationRef.current = null;
            gameCanvas.removeEventListener(
                'pointerdown',
                handleCanvasPointerDown,
            );
            gameCanvas.removeEventListener('pointermove', movePaddle);
            window.removeEventListener('keydown', keyDown);
            window.removeEventListener('keyup', keyUp);
            window.removeEventListener('blur', clearKeys);
            document.removeEventListener('visibilitychange', clearKeys);
            resizeObserver.disconnect();
            window.cancelAnimationFrame(animationFrame);
        };
    }, [playing, startLevel]);

    return (
        <div className="head-breaker-canvas-wrap">
            {startLevel === 3 && (
                <button
                    className="head-breaker-level3-help"
                    type="button"
                    aria-label={`Pakai bantuan papan. Sisa ${level3HelpUsesRemaining} kali, biaya 100 poin`}
                    title="Papan memanjang 7 detik, biaya 100 poin"
                    disabled={
                        !playing ||
                        paused ||
                        !level3GameStarted ||
                        initialScore < LEVEL_3_HELP_COST ||
                        level3HelpUsesRemaining === 0
                    }
                    onClick={() => level3HelpActivationRef.current?.()}
                >
                    <span aria-hidden="true">🛟</span>
                    <span>Bantuan</span>
                    <small>{level3HelpUsesRemaining}×</small>
                </button>
            )}
            <canvas
                ref={canvasRef}
                className="head-breaker-canvas"
                width={GAME_WIDTH}
                height={GAME_HEIGHT}
                aria-label="Arena Kapalo Batu. Gerakkan paddle dengan tombol panah atau geser di arena."
            />
        </div>
    );
}

function HeadCharacterCard({
    headImageUrl,
    previewUrl,
    pendingHead,
    processingPhoto,
    uploadingPhoto,
    message,
    inputId,
    onChange,
    onUpload,
}: {
    headImageUrl: string | null;
    previewUrl: string | null;
    pendingHead: File | null;
    processingPhoto: boolean;
    uploadingPhoto: boolean;
    message: string;
    inputId: string;
    onChange: (event: ChangeEvent<HTMLInputElement>) => void;
    onUpload: (name: string) => void;
}) {
    const [characterName, setCharacterName] = useState('');
    const [imageFailed, setImageFailed] = useState(false);
    const preview = previewUrl ?? headImageUrl;

    useEffect(() => setImageFailed(false), [preview]);

    return (
        <section className="head-breaker-card">
            <div className="head-breaker-card-heading">
                <div>
                    <span className="head-breaker-overline">KHUSUS ADMIN</span>
                    <h2>Tambah karakter</h2>
                </div>
                <Upload size={19} />
            </div>
            <div className="head-breaker-photo-preview">
                {preview && !imageFailed ? (
                    <img
                        src={preview}
                        alt="Pratinjau karakter game"
                        onError={() => setImageFailed(true)}
                    />
                ) : (
                    <span aria-hidden="true">🤣</span>
                )}
            </div>
            <p>
                Unggah karakter baru untuk ditambahkan ke pilihan semua pemain.
                PNG transparan mempertahankan bentuknya; JPG/WEBP dicrop bulat.
            </p>
            <label
                className="head-breaker-name-label"
                htmlFor={`${inputId}-name`}
            >
                Nama karakter
            </label>
            <input
                id={`${inputId}-name`}
                className="head-breaker-name-input"
                type="text"
                value={characterName}
                maxLength={60}
                required
                placeholder="Contoh: Si Kocak"
                onChange={(event) => setCharacterName(event.target.value)}
                disabled={processingPhoto || uploadingPhoto}
            />
            <label
                className="head-breaker-secondary"
                htmlFor={inputId}
                aria-disabled={processingPhoto || uploadingPhoto}
            >
                <Upload size={16} />
                {processingPhoto ? 'Memotong foto…' : 'Pilih foto'}
            </label>
            <input
                id={inputId}
                className="head-breaker-file-input"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={onChange}
                disabled={processingPhoto || uploadingPhoto}
            />
            {pendingHead && (
                <button
                    className="head-breaker-primary head-breaker-upload"
                    type="button"
                    onClick={() => onUpload(characterName.trim())}
                    disabled={uploadingPhoto || !characterName.trim()}
                >
                    {uploadingPhoto ? 'Menyimpan…' : 'Simpan karakter'}
                </button>
            )}
            {message && (
                <p className="head-breaker-message" role="status">
                    {message}
                </p>
            )}
            <small>Karakter bersama, PNG 384 × 384, maksimal 5 MB.</small>
        </section>
    );
}

function HeadBreakerAccessoryAdminCard() {
    const id = useId();
    const [name, setName] = useState('');
    const [image, setImage] = useState<File | null>(null);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);

    function submitAccessory() {
        if (!name.trim() || !image || saving) return;

        setSaving(true);
        setMessage('');
        router.post(
            '/admin/head-breaker/aksesori',
            { name: name.trim(), image },
            {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => {
                    setName('');
                    setImage(null);
                    if (inputRef.current) inputRef.current.value = '';
                    setMessage('Atribut baru berhasil ditambahkan.');
                },
                onError: (errors) =>
                    setMessage(
                        errors.name ??
                            errors.image ??
                            'Atribut gagal ditambahkan.',
                    ),
                onNetworkError: () => {
                    setMessage('Koneksi terputus. Atribut belum ditambahkan.');
                    return false;
                },
                onHttpException: () => {
                    setMessage(
                        'Server belum merespons. Atribut belum ditambahkan.',
                    );
                    return false;
                },
                onFinish: () => setSaving(false),
            },
        );
    }

    return (
        <section className="head-breaker-card">
            <div className="head-breaker-card-heading">
                <div>
                    <span className="head-breaker-overline">KHUSUS ADMIN</span>
                    <h2>Tambah atribut</h2>
                </div>
                <Upload size={19} />
            </div>
            <p>
                Tambahkan aksesori baru yang bisa dipakai semua peserta. Gunakan
                PNG transparan agar bentuknya menyatu dengan karakter.
            </p>
            <label
                className="head-breaker-name-label"
                htmlFor={`${id}-accessory-name`}
            >
                Nama atribut
            </label>
            <input
                id={`${id}-accessory-name`}
                className="head-breaker-name-input"
                type="text"
                value={name}
                maxLength={60}
                placeholder="Contoh: Topi lucu"
                disabled={saving}
                onChange={(event) => setName(event.target.value)}
            />
            <label
                className="head-breaker-name-label"
                htmlFor={`${id}-accessory-image`}
            >
                Gambar atribut (PNG)
            </label>
            <input
                ref={inputRef}
                id={`${id}-accessory-image`}
                className="head-breaker-accessory-file"
                type="file"
                accept="image/png"
                disabled={saving}
                onChange={(event) => setImage(event.target.files?.[0] ?? null)}
            />
            {image && (
                <small className="head-breaker-accessory-file-name">
                    {image.name}
                </small>
            )}
            <button
                className="head-breaker-primary head-breaker-accessory-save"
                type="button"
                disabled={saving || !name.trim() || !image}
                onClick={submitAccessory}
            >
                {saving ? 'Mengunggah…' : 'Simpan atribut'}
            </button>
            {message && (
                <p className="head-breaker-message" role="status">
                    {message}
                </p>
            )}
            <small className="head-breaker-accessory-file-help">
                PNG 32–512 px, maksimal 2 MB.
            </small>
        </section>
    );
}

function HeadCharacterAvatar({
    imageUrl,
    accessories,
    className,
    onImageError,
}: {
    imageUrl: string | null;
    accessories: CharacterAccessory[];
    className: string;
    onImageError?: () => void;
}) {
    return (
        <span className={`head-breaker-avatar ${className}`}>
            {imageUrl ? (
                <img src={imageUrl} alt="" onError={onImageError} />
            ) : (
                <span aria-hidden="true">🤣</span>
            )}
            {imageUrl &&
                accessories.map((accessory) => (
                    <img
                        key={accessory.type}
                        className="head-breaker-avatar-accessory"
                        src={accessorySvgDataUrl(accessory)}
                        alt=""
                        style={{
                            left: `${accessory.x}%`,
                            top: `${accessory.y}%`,
                            transform: `translate(-50%, -50%) rotate(${accessory.rotation}deg) scale(${accessory.scale / 100})`,
                        }}
                    />
                ))}
        </span>
    );
}

function CharacterAccessoryEditor({
    headImageUrl,
    selectedCharacterId,
    accessories,
    customAccessories,
    saving,
    message,
    onChange,
    onSave,
}: {
    headImageUrl: string | null;
    selectedCharacterId: number | null;
    accessories: CharacterAccessory[];
    customAccessories: CustomAccessoryOption[];
    saving: boolean;
    message: string;
    onChange: (accessories: CharacterAccessory[]) => void;
    onSave: () => void;
}) {
    const previewRef = useRef<HTMLDivElement>(null);
    const draggingAccessory = useRef<AccessoryType | null>(null);
    const activePointers = useRef(new Map<number, { x: number; y: number }>());
    const gestureStart = useRef<{
        distance: number;
        angle: number;
        scale: number;
        rotation: number;
    } | null>(null);
    const [selectedAccessory, setSelectedAccessory] =
        useState<AccessoryType | null>(null);
    const accessoryOptions: AccessoryOption[] = [
        ...CHARACTER_ACCESSORY_OPTIONS,
        ...customAccessories.map((option) => ({
            type: `custom-${option.id}` as const,
            label: option.name,
            imageUrl: option.imageUrl,
            color: '#ffffff',
            x: 50,
            y: 50,
            scale: 100,
            rotation: 0,
        })),
    ];
    const availableOptions = accessoryOptions.filter(
        (option) =>
            !accessories.some((accessory) => accessory.type === option.type),
    );

    function addAccessory(type: AccessoryType) {
        const option = accessoryOptions.find(
            (candidate) => candidate.type === type,
        );
        if (!option) return;

        setSelectedAccessory(type);
        onChange([
            ...accessories,
            {
                type: option.type,
                label: option.label,
                imageUrl: option.imageUrl,
                x: option.x,
                y: option.y,
                color: option.color,
                scale: option.scale,
                rotation: option.rotation,
            },
        ]);
    }

    function updateAccessory(
        type: AccessoryType,
        updates: Partial<CharacterAccessory>,
    ) {
        onChange(
            accessories.map((accessory) =>
                accessory.type === type
                    ? { ...accessory, ...updates }
                    : accessory,
            ),
        );
    }

    function moveAccessory(
        event: ReactPointerEvent<HTMLDivElement>,
        type: AccessoryType,
    ) {
        if (draggingAccessory.current !== type) return;
        const bounds = previewRef.current?.getBoundingClientRect();
        if (!bounds || bounds.width === 0 || bounds.height === 0) return;

        const x = Math.round(
            Math.max(
                13,
                Math.min(
                    87,
                    ((event.clientX - bounds.left) / bounds.width) * 100,
                ),
            ),
        );
        const y = Math.round(
            Math.max(
                13,
                Math.min(
                    87,
                    ((event.clientY - bounds.top) / bounds.height) * 100,
                ),
            ),
        );
        const accessory = accessories.find((item) => item.type === type);
        if (accessory?.x === x && accessory.y === y) return;
        updateAccessory(type, { x, y });
    }

    function quickUpdateAccessory(
        type: AccessoryType,
        updates: Partial<CharacterAccessory>,
    ) {
        setSelectedAccessory(type);
        updateAccessory(type, updates);
    }

    function handlePreviewPointerDown(
        event: ReactPointerEvent<HTMLDivElement>,
    ) {
        activePointers.current.set(event.pointerId, {
            x: event.clientX,
            y: event.clientY,
        });

        if (activePointers.current.size === 2) {
            const points = Array.from(activePointers.current.values());
            const dx = points[1].x - points[0].x;
            const dy = points[1].y - points[0].y;
            const accessory = accessories.find(
                (item) => item.type === draggingAccessory.current,
            );
            gestureStart.current = {
                distance: Math.max(1, Math.hypot(dx, dy)),
                angle: (Math.atan2(dy, dx) * 180) / Math.PI,
                scale: accessory?.scale ?? 100,
                rotation: accessory?.rotation ?? 0,
            };
        }
    }

    function handlePreviewPointerMove(
        event: ReactPointerEvent<HTMLDivElement>,
    ) {
        if (!activePointers.current.has(event.pointerId)) return;
        activePointers.current.set(event.pointerId, {
            x: event.clientX,
            y: event.clientY,
        });

        if (activePointers.current.size >= 2) {
            const type = draggingAccessory.current ?? selectedAccessory;
            if (!type) return;
            const points = Array.from(activePointers.current.values());
            if (points.length < 2) return;
            const dx = points[1].x - points[0].x;
            const dy = points[1].y - points[0].y;
            const distance = Math.max(1, Math.hypot(dx, dy));
            const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
            const start = gestureStart.current;
            if (!start) return;

            let rotation = start.rotation + angle - start.angle;
            if (rotation > 180) rotation -= 360;
            if (rotation < -180) rotation += 360;
            const scale =
                Math.round(
                    Math.max(
                        50,
                        Math.min(
                            200,
                            start.scale * (distance / start.distance),
                        ),
                    ) / 5,
                ) * 5;

            updateAccessory(type, {
                scale,
                rotation: Math.round(rotation),
            });
            return;
        }

        const type = draggingAccessory.current;
        if (type !== null) moveAccessory(event, type);
    }

    function handlePreviewPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
        activePointers.current.delete(event.pointerId);
        if (activePointers.current.size < 2) {
            gestureStart.current = null;
        }
        if (activePointers.current.size === 0) {
            draggingAccessory.current = null;
        }
    }

    return (
        <div className="head-breaker-accessory-editor">
            <div className="head-breaker-card-heading">
                <div>
                    <span className="head-breaker-overline">GAYA KARAKTER</span>
                    <h2>Tambah aksesori</h2>
                </div>
                <Smile size={19} />
            </div>
            {selectedCharacterId === null || !headImageUrl ? (
                <p className="head-breaker-empty">
                    Pilih karakter bola dulu untuk mulai menghias.
                </p>
            ) : (
                <>
                    <p className="head-breaker-accessory-hint">
                        Seret aksesori untuk memindahkan, atau gunakan dua jari
                        untuk memperbesar dan memutar. Kamu juga bisa memakai
                        tombol putar dan ukuran di bawah. Tekan Simpan aksesori
                        agar tetap tersimpan di karakter pilihanmu setelah
                        refresh.
                    </p>
                    <div
                        ref={previewRef}
                        className="head-breaker-accessory-preview"
                        aria-label="Pratinjau karakter; seret aksesori untuk mengubah posisi"
                        onPointerDown={handlePreviewPointerDown}
                        onPointerMove={handlePreviewPointerMove}
                        onPointerUp={handlePreviewPointerEnd}
                        onPointerCancel={handlePreviewPointerEnd}
                    >
                        <img
                            className="head-breaker-accessory-face"
                            src={headImageUrl}
                            alt=""
                        />
                        {accessories.map((accessory) => {
                            const option = accessoryOptions.find(
                                (candidate) =>
                                    candidate.type === accessory.type,
                            );

                            return (
                                <button
                                    key={accessory.type}
                                    type="button"
                                    className={`head-breaker-accessory-drag ${
                                        selectedAccessory === accessory.type
                                            ? 'is-selected'
                                            : ''
                                    }`}
                                    aria-label={`Geser ${option?.label ?? 'aksesori'}`}
                                    style={{
                                        left: `${accessory.x}%`,
                                        top: `${accessory.y}%`,
                                    }}
                                    onPointerDown={(event) => {
                                        event.preventDefault();
                                        setSelectedAccessory(accessory.type);
                                        draggingAccessory.current =
                                            accessory.type;
                                        activePointers.current.set(
                                            event.pointerId,
                                            {
                                                x: event.clientX,
                                                y: event.clientY,
                                            },
                                        );
                                        if (
                                            previewRef.current &&
                                            'setPointerCapture' in
                                                previewRef.current
                                        ) {
                                            previewRef.current.setPointerCapture(
                                                event.pointerId,
                                            );
                                        }
                                    }}
                                >
                                    <img
                                        src={accessorySvgDataUrl(accessory)}
                                        alt=""
                                        draggable={false}
                                        style={{
                                            transform: `rotate(${accessory.rotation}deg) scale(${accessory.scale / 100})`,
                                        }}
                                    />
                                </button>
                            );
                        })}
                    </div>
                    <div className="head-breaker-accessory-add">
                        {availableOptions.map((option) => (
                            <button
                                key={option.type}
                                type="button"
                                aria-label={`Tambah ${option.label}`}
                                onClick={() => addAccessory(option.type)}
                                disabled={
                                    saving ||
                                    accessories.length >=
                                        MAX_CHARACTER_ACCESSORIES
                                }
                            >
                                <img
                                    src={accessorySvgDataUrl(option)}
                                    alt=""
                                    draggable={false}
                                />
                            </button>
                        ))}
                    </div>
                    {accessories.length >= MAX_CHARACTER_ACCESSORIES && (
                        <small className="head-breaker-accessory-file-help">
                            Maksimal {MAX_CHARACTER_ACCESSORIES} aksesori per
                            karakter.
                        </small>
                    )}
                    {accessories.length > 0 && (
                        <div className="head-breaker-accessory-controls">
                            {accessories.map((accessory) => {
                                const option = accessoryOptions.find(
                                    (candidate) =>
                                        candidate.type === accessory.type,
                                );
                                if (!option) return null;

                                return (
                                    <div
                                        key={accessory.type}
                                        className="head-breaker-accessory-setting"
                                    >
                                        <div className="head-breaker-accessory-control">
                                            <span>{option.label}</span>
                                            {option.imageUrl === null && (
                                                <input
                                                    type="color"
                                                    aria-label={`Warna ${option.label}`}
                                                    value={accessory.color}
                                                    disabled={saving}
                                                    onChange={(event) =>
                                                        updateAccessory(
                                                            accessory.type,
                                                            {
                                                                color: event
                                                                    .target
                                                                    .value,
                                                            },
                                                        )
                                                    }
                                                />
                                            )}
                                            <button
                                                type="button"
                                                aria-label={`Hapus ${option.label}`}
                                                disabled={saving}
                                                onClick={() =>
                                                    onChange(
                                                        accessories.filter(
                                                            (item) =>
                                                                item.type !==
                                                                accessory.type,
                                                        ),
                                                    )
                                                }
                                            >
                                                Hapus
                                            </button>
                                        </div>
                                        <div className="head-breaker-accessory-quick-actions">
                                            <button
                                                type="button"
                                                aria-label={`Perkecil ${option.label}`}
                                                disabled={
                                                    saving ||
                                                    accessory.scale <= 50
                                                }
                                                onClick={() =>
                                                    quickUpdateAccessory(
                                                        accessory.type,
                                                        {
                                                            scale: Math.max(
                                                                50,
                                                                accessory.scale -
                                                                    10,
                                                            ),
                                                        },
                                                    )
                                                }
                                            >
                                                A- 10%
                                            </button>
                                            <button
                                                type="button"
                                                aria-label={`Besarkan ${option.label}`}
                                                disabled={
                                                    saving ||
                                                    accessory.scale >= 200
                                                }
                                                onClick={() =>
                                                    quickUpdateAccessory(
                                                        accessory.type,
                                                        {
                                                            scale: Math.min(
                                                                200,
                                                                accessory.scale +
                                                                    10,
                                                            ),
                                                        },
                                                    )
                                                }
                                            >
                                                A+ 10%
                                            </button>
                                            <button
                                                type="button"
                                                aria-label={`Putar kiri ${option.label}`}
                                                disabled={saving}
                                                onClick={() =>
                                                    quickUpdateAccessory(
                                                        accessory.type,
                                                        {
                                                            rotation:
                                                                accessory.rotation -
                                                                    15 <
                                                                -180
                                                                    ? 180
                                                                    : accessory.rotation -
                                                                      15,
                                                        },
                                                    )
                                                }
                                            >
                                                ↶ 15°
                                            </button>
                                            <button
                                                type="button"
                                                aria-label={`Putar kanan ${option.label}`}
                                                disabled={saving}
                                                onClick={() =>
                                                    quickUpdateAccessory(
                                                        accessory.type,
                                                        {
                                                            rotation:
                                                                accessory.rotation +
                                                                    15 >
                                                                180
                                                                    ? -180
                                                                    : accessory.rotation +
                                                                      15,
                                                        },
                                                    )
                                                }
                                            >
                                                ↷ 15°
                                            </button>
                                        </div>
                                        <label className="head-breaker-accessory-slider">
                                            <span>
                                                Ukuran{' '}
                                                <strong>
                                                    {accessory.scale}%
                                                </strong>
                                            </span>
                                            <input
                                                type="range"
                                                min={50}
                                                max={200}
                                                step={5}
                                                aria-label={`Ukuran ${option.label}`}
                                                value={accessory.scale}
                                                disabled={saving}
                                                onChange={(event) =>
                                                    updateAccessory(
                                                        accessory.type,
                                                        {
                                                            scale: Number(
                                                                event.target
                                                                    .value,
                                                            ),
                                                        },
                                                    )
                                                }
                                            />
                                        </label>
                                        <label className="head-breaker-accessory-slider">
                                            <span>
                                                Rotasi{' '}
                                                <strong>
                                                    {accessory.rotation}°
                                                </strong>
                                            </span>
                                            <input
                                                type="range"
                                                min={-180}
                                                max={180}
                                                step={5}
                                                aria-label={`Rotasi ${option.label}`}
                                                value={accessory.rotation}
                                                disabled={saving}
                                                onChange={(event) =>
                                                    updateAccessory(
                                                        accessory.type,
                                                        {
                                                            rotation: Number(
                                                                event.target
                                                                    .value,
                                                            ),
                                                        },
                                                    )
                                                }
                                            />
                                        </label>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                    <button
                        type="button"
                        className="head-breaker-primary head-breaker-accessory-save"
                        disabled={saving}
                        onClick={onSave}
                    >
                        {saving ? 'Menyimpan…' : 'Simpan aksesori'}
                    </button>
                </>
            )}
            {message && (
                <p className="head-breaker-message" role="status">
                    {message}
                </p>
            )}
        </div>
    );
}

function HeadCharacterSelector({
    characters,
    headImageUrl,
    accessories,
    customAccessories,
    savingAccessories,
    accessoryMessage,
    selectedCharacterId,
    selectingCharacterId,
    deletingCharacterId,
    canManageCharacter,
    message,
    onSelect,
    onDelete,
    onAccessoriesChange,
    onSaveAccessories,
}: {
    characters: HeadCharacter[];
    headImageUrl: string | null;
    accessories: CharacterAccessory[];
    customAccessories: CustomAccessoryOption[];
    savingAccessories: boolean;
    accessoryMessage: string;
    selectedCharacterId: number | null;
    selectingCharacterId: number | null;
    deletingCharacterId: number | null;
    canManageCharacter: boolean;
    message: string;
    onSelect: (characterId: number) => void;
    onDelete: (character: HeadCharacter) => void;
    onAccessoriesChange: (accessories: CharacterAccessory[]) => void;
    onSaveAccessories: () => void;
}) {
    return (
        <section className="head-breaker-card head-breaker-character-selector">
            <div className="head-breaker-card-heading">
                <div>
                    <span className="head-breaker-overline">KARAKTER BOLA</span>
                    <h2>Pilih karakter</h2>
                </div>
                <Smile size={19} />
            </div>
            {characters.length === 0 ? (
                <p className="head-breaker-empty">
                    Belum ada karakter. Tunggu admin mengunggah karakter.
                </p>
            ) : (
                <div className="head-breaker-character-list">
                    {characters.map((character) => {
                        const isSelected = character.id === selectedCharacterId;

                        return (
                            <div
                                key={character.id}
                                className="head-breaker-character-item"
                            >
                                <button
                                    className="head-breaker-character-choice"
                                    type="button"
                                    aria-pressed={isSelected}
                                    disabled={
                                        selectingCharacterId !== null ||
                                        deletingCharacterId !== null
                                    }
                                    onClick={() => onSelect(character.id)}
                                >
                                    <span>
                                        <HeadCharacterAvatar
                                            imageUrl={character.imageUrl}
                                            accessories={
                                                isSelected ? accessories : []
                                            }
                                            className="head-breaker-character-avatar"
                                        />
                                    </span>
                                    <strong>{character.name}</strong>
                                    <small>
                                        {isSelected
                                            ? 'Dipakai'
                                            : selectingCharacterId ===
                                                character.id
                                              ? 'Menyimpan…'
                                              : 'Pilih'}
                                    </small>
                                </button>
                                {canManageCharacter && (
                                    <button
                                        className="head-breaker-character-delete"
                                        type="button"
                                        aria-label={`Hapus karakter ${character.name}`}
                                        disabled={
                                            deletingCharacterId !== null ||
                                            selectingCharacterId !== null
                                        }
                                        onClick={() => onDelete(character)}
                                    >
                                        <Trash2 size={13} />
                                        {deletingCharacterId === character.id
                                            ? 'Menghapus…'
                                            : 'Hapus'}
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
            {message && (
                <p className="head-breaker-message" role="status">
                    {message}
                </p>
            )}
            <CharacterAccessoryEditor
                headImageUrl={headImageUrl}
                selectedCharacterId={selectedCharacterId}
                accessories={accessories}
                customAccessories={customAccessories}
                saving={savingAccessories}
                message={accessoryMessage}
                onChange={onAccessoriesChange}
                onSave={onSaveAccessories}
            />
        </section>
    );
}

function LeaderboardHead({
    imageUrl,
    accessories,
}: {
    imageUrl: string | null;
    accessories: CharacterAccessory[];
}) {
    const [imageFailed, setImageFailed] = useState(false);
    useEffect(() => setImageFailed(false), [imageUrl]);

    if (!imageUrl || imageFailed) {
        return <span aria-hidden="true">🤣</span>;
    }

    return (
        <HeadCharacterAvatar
            imageUrl={imageUrl}
            accessories={accessories}
            className="head-breaker-player-avatar"
            onImageError={() => setImageFailed(true)}
        />
    );
}

function LeaderboardCard({
    leaderboard,
    movements,
    error,
    page,
    pageCount,
    onPageChange,
}: {
    leaderboard: LeaderboardEntry[];
    movements: Map<string, number>;
    error: string;
    page: number;
    pageCount: number;
    onPageChange: (page: number) => void;
}) {
    return (
        <section className="head-breaker-card head-breaker-leaderboard">
            <div className="head-breaker-card-heading">
                <div>
                    <span className="head-breaker-overline">
                        {leaderboard.length > 0
                            ? `PERINGKAT ${leaderboard[0].rank}–${leaderboard[leaderboard.length - 1].rank}`
                            : 'LEADERBOARD'}
                    </span>
                    <h2>Leaderboard</h2>
                </div>
                <Trophy size={19} />
            </div>
            {leaderboard.length === 0 ? (
                <p className="head-breaker-empty">
                    Belum ada skor. Jadilah yang pertama!
                </p>
            ) : (
                <ol>
                    {leaderboard.map((entry) => {
                        const movement = movements.get(entry.playerKey) ?? 0;

                        return (
                            <li key={entry.rank}>
                                <span className="head-breaker-rank">
                                    <span>
                                        {entry.rank <= 3
                                            ? ['🥇', '🥈', '🥉'][entry.rank - 1]
                                            : entry.rank}
                                    </span>
                                    {movement !== 0 && (
                                        <span
                                            className={`head-breaker-rank-movement ${
                                                movement > 0
                                                    ? 'is-up'
                                                    : 'is-down'
                                            }`}
                                            role="img"
                                            aria-label={
                                                movement > 0
                                                    ? `Naik ${movement} peringkat`
                                                    : `Turun ${Math.abs(movement)} peringkat`
                                            }
                                        >
                                            {movement > 0 ? (
                                                <ArrowUp
                                                    size={9}
                                                    aria-hidden="true"
                                                />
                                            ) : (
                                                <ArrowDown
                                                    size={9}
                                                    aria-hidden="true"
                                                />
                                            )}
                                            <span>{Math.abs(movement)}</span>
                                        </span>
                                    )}
                                </span>
                                <span className="head-breaker-player-head">
                                    <LeaderboardHead
                                        imageUrl={entry.headImageUrl}
                                        accessories={entry.accessories}
                                    />
                                </span>
                                <span className="head-breaker-player-details">
                                    <span className="head-breaker-player-name">
                                        {entry.name}
                                    </span>
                                    <span className="head-breaker-player-badge">
                                        <span aria-hidden="true">
                                            {'★'.repeat(entry.badgeStars)}
                                        </span>
                                        <span>{entry.badgeName}</span>
                                    </span>
                                    {entry.highestLevel !== null && (
                                        <span className="head-breaker-player-level">
                                            {entry.highestLevel >= 3
                                                ? 'pernah mencoba level 3'
                                                : entry.highestLevel === 2
                                                  ? 'hanya sampai level 2'
                                                  : 'hanya di level 1 kemampuanku'}
                                        </span>
                                    )}
                                </span>
                                <strong>{entry.score}</strong>
                            </li>
                        );
                    })}
                </ol>
            )}
            {pageCount > 1 && (
                <nav
                    className="head-breaker-leaderboard-pagination"
                    aria-label="Halaman leaderboard"
                >
                    <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => onPageChange(page - 1)}
                    >
                        <ChevronLeft size={14} aria-hidden="true" />
                        Sebelumnya
                    </button>
                    <span>
                        Halaman {page} dari {pageCount}
                    </span>
                    <button
                        type="button"
                        disabled={page >= pageCount}
                        onClick={() => onPageChange(page + 1)}
                    >
                        Berikutnya
                        <ChevronRight size={14} aria-hidden="true" />
                    </button>
                </nav>
            )}
            {error && (
                <p className="head-breaker-message" role="status">
                    {error}
                </p>
            )}
        </section>
    );
}

function RewardClaimsCard({
    claims,
    error,
    fulfillingClaimId,
    onFulfill,
}: {
    claims: RewardClaim[];
    error: string;
    fulfillingClaimId: number | null;
    onFulfill: (claimId: number) => void;
}) {
    return (
        <section className="head-breaker-card head-breaker-reward-claims">
            <div className="head-breaker-card-heading">
                <div>
                    <span className="head-breaker-overline">HADIAH GAME</span>
                    <h2>Klaim hadiah</h2>
                </div>
                <Gift size={19} />
            </div>
            {claims.length === 0 ? (
                <p className="head-breaker-empty">Belum ada klaim hadiah.</p>
            ) : (
                <ul>
                    {claims.map((claim) => (
                        <li key={claim.id}>
                            <span>
                                <strong>{claim.playerName}</strong>
                                <small>{claim.reward}</small>
                            </span>
                            {claim.fulfilledAt ? (
                                <small className="is-fulfilled">
                                    Sudah diberikan
                                </small>
                            ) : (
                                <button
                                    type="button"
                                    disabled={fulfillingClaimId === claim.id}
                                    onClick={() => onFulfill(claim.id)}
                                >
                                    {fulfillingClaimId === claim.id
                                        ? 'Menyimpan...'
                                        : 'Tandai diberikan'}
                                </button>
                            )}
                        </li>
                    ))}
                </ul>
            )}
            {error && (
                <p className="head-breaker-message" role="status">
                    {error}
                </p>
            )}
        </section>
    );
}

function RewardOptionEditor({ option }: { option: RewardOption }) {
    const [name, setName] = useState(option.name);
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const previewObjectUrl = useRef<string | null>(null);

    useEffect(() => {
        setName(option.name);
    }, [option.name]);

    useEffect(
        () => () => {
            if (previewObjectUrl.current) {
                URL.revokeObjectURL(previewObjectUrl.current);
            }
        },
        [],
    );

    function chooseRewardImage(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0] ?? null;
        event.target.value = '';
        if (!file) return;
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
            setMessage('Pilih foto JPG, PNG, atau WEBP.');
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            setMessage('Ukuran foto hadiah maksimal 5 MB.');
            return;
        }
        if (previewObjectUrl.current) {
            URL.revokeObjectURL(previewObjectUrl.current);
        }
        const url = URL.createObjectURL(file);
        previewObjectUrl.current = url;
        setImageFile(file);
        setPreviewUrl(url);
        setMessage('');
    }

    function saveOption() {
        if (saving) return;
        setSaving(true);
        setMessage('');
        router.post(
            `/admin/head-breaker/hadiah/${option.slot}`,
            { name, image: imageFile },
            {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => {
                    if (previewObjectUrl.current) {
                        URL.revokeObjectURL(previewObjectUrl.current);
                        previewObjectUrl.current = null;
                    }
                    setImageFile(null);
                    setPreviewUrl(null);
                    setMessage('Hadiah berhasil diperbarui.');
                },
                onError: (errors) =>
                    setMessage(
                        errors.name ??
                            errors.image ??
                            'Hadiah gagal diperbarui.',
                    ),
                onNetworkError: () => {
                    setMessage('Koneksi terputus. Hadiah belum diperbarui.');
                    return false;
                },
                onHttpException: () => {
                    setMessage('Server belum merespons. Coba simpan lagi.');
                    return false;
                },
                onFinish: () => setSaving(false),
            },
        );
    }

    return (
        <div className="head-breaker-reward-option">
            <div className="head-breaker-reward-option-preview">
                {previewUrl || option.imageUrl ? (
                    <img
                        src={previewUrl ?? option.imageUrl ?? ''}
                        alt={`Foto hadiah ${name}`}
                    />
                ) : (
                    <span aria-hidden="true">🎁</span>
                )}
            </div>
            <label
                className="head-breaker-name-label"
                htmlFor={`head-breaker-reward-name-${option.slot}`}
            >
                Hadiah {option.slot}
            </label>
            <input
                id={`head-breaker-reward-name-${option.slot}`}
                className="head-breaker-name-input"
                value={name}
                maxLength={60}
                onChange={(event) => setName(event.target.value)}
            />
            <label
                className="head-breaker-secondary head-breaker-reward-image-label"
                htmlFor={`head-breaker-reward-image-${option.slot}`}
            >
                <Upload size={15} />
                {imageFile ? 'Ganti foto' : 'Pilih foto hadiah'}
            </label>
            <input
                id={`head-breaker-reward-image-${option.slot}`}
                className="head-breaker-file-input"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={chooseRewardImage}
            />
            <button
                className="head-breaker-primary head-breaker-reward-save"
                type="button"
                disabled={saving || name.trim() === ''}
                onClick={saveOption}
            >
                {saving ? 'Menyimpan...' : 'Simpan hadiah'}
            </button>
            {message && (
                <small
                    className="head-breaker-reward-editor-message"
                    role="status"
                >
                    {message}
                </small>
            )}
        </div>
    );
}

function RewardOptionsAdminCard({ options }: { options: RewardOption[] }) {
    return (
        <section className="head-breaker-card head-breaker-reward-settings">
            <div className="head-breaker-card-heading">
                <div>
                    <span className="head-breaker-overline">
                        HADIAH LEVEL 3
                    </span>
                    <h2>Atur pilihan hadiah</h2>
                </div>
                <Gift size={19} />
            </div>
            <p>Ubah nama dan foto yang tampil pada kartu hadiah.</p>
            <div className="head-breaker-reward-option-list">
                {options.map((option) => (
                    <RewardOptionEditor key={option.slot} option={option} />
                ))}
            </div>
        </section>
    );
}

function HeadBreakerCheatAdminCard({ enabled }: { enabled: boolean }) {
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');

    function toggleCheat() {
        if (saving) return;
        setSaving(true);
        setMessage('');
        router.patch(
            '/admin/head-breaker/cheat',
            { enabled: !enabled },
            {
                preserveScroll: true,
                onSuccess: () =>
                    setMessage(
                        enabled
                            ? 'Cheat berhasil dinonaktifkan.'
                            : 'Cheat berhasil diaktifkan.',
                    ),
                onError: () => setMessage('Pengaturan cheat gagal disimpan.'),
                onFinish: () => setSaving(false),
            },
        );
    }

    return (
        <section className="head-breaker-card head-breaker-cheat-settings">
            <div className="head-breaker-card-heading">
                <div>
                    <span className="head-breaker-overline">
                        PENGATURAN GAME
                    </span>
                    <h2>Fungsi cheat</h2>
                </div>
                <Gamepad2 size={19} />
            </div>
            <p>Saat aktif, tap kanvas 10 kali untuk mengubah panjang paddle.</p>
            <div className="head-breaker-cheat-control">
                <strong>{enabled ? 'Aktif' : 'Nonaktif'}</strong>
                <button
                    className={
                        enabled
                            ? 'head-breaker-secondary'
                            : 'head-breaker-primary'
                    }
                    type="button"
                    aria-pressed={enabled}
                    disabled={saving}
                    onClick={toggleCheat}
                >
                    {saving
                        ? 'Menyimpan…'
                        : enabled
                          ? 'Nonaktifkan'
                          : 'Aktifkan'}
                </button>
            </div>
            {message && (
                <p className="head-breaker-message" role="status">
                    {message}
                </p>
            )}
        </section>
    );
}

function RescueQuestionsAdminCard({
    questions,
}: {
    questions: RescueQuestion[];
}) {
    const [question, setQuestion] = useState('');
    const [answer, setAnswer] = useState('');
    const [saving, setSaving] = useState(false);
    const [updatingId, setUpdatingId] = useState<number | null>(null);
    const [message, setMessage] = useState('');

    function addQuestion() {
        if (saving || !question.trim() || !answer.trim()) return;
        setSaving(true);
        setMessage('');
        router.post(
            '/admin/head-breaker/pertanyaan-penyelamat',
            { question, answer },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setQuestion('');
                    setAnswer('');
                    setMessage('Pertanyaan berhasil ditambahkan.');
                },
                onError: (errors) =>
                    setMessage(
                        errors.question ??
                            errors.answer ??
                            'Pertanyaan gagal disimpan.',
                    ),
                onNetworkError: () => {
                    setMessage('Koneksi terputus. Pertanyaan belum disimpan.');
                    return false;
                },
                onHttpException: () => {
                    setMessage('Server belum merespons. Coba simpan lagi.');
                    return false;
                },
                onFinish: () => setSaving(false),
            },
        );
    }

    function toggleQuestion(item: RescueQuestion) {
        setUpdatingId(item.id);
        setMessage('');
        router.patch(
            `/admin/head-breaker/pertanyaan-penyelamat/${item.id}`,
            { is_active: !item.isActive },
            {
                preserveScroll: true,
                onSuccess: () => setMessage('Status pertanyaan diperbarui.'),
                onError: () =>
                    setMessage('Status pertanyaan gagal diperbarui.'),
                onNetworkError: () => {
                    setMessage('Koneksi terputus. Status belum diperbarui.');
                    return false;
                },
                onHttpException: () => {
                    setMessage('Server belum merespons. Coba lagi.');
                    return false;
                },
                onFinish: () => setUpdatingId(null),
            },
        );
    }

    return (
        <section className="head-breaker-card head-breaker-rescue-settings">
            <div className="head-breaker-card-heading">
                <div>
                    <span className="head-breaker-overline">KHUSUS ADMIN</span>
                    <h2>Pertanyaan penyelamat</h2>
                </div>
                <Gamepad2 size={19} />
            </div>
            <p>
                Peserta Level 2 dapat menjawab satu pertanyaan acak dalam 10
                detik saat kepala jatuh, maksimal 2 kali per permainan. Admin
                dapat menguji alur ini dengan memilih Level 2 langsung.
            </p>
            <label
                className="head-breaker-name-label"
                htmlFor="rescue-question"
            >
                Pertanyaan
            </label>
            <input
                id="rescue-question"
                className="head-breaker-name-input"
                value={question}
                maxLength={255}
                placeholder="Tulis pertanyaan"
                onChange={(event) => setQuestion(event.target.value)}
                disabled={saving}
            />
            <label className="head-breaker-name-label" htmlFor="rescue-answer">
                Jawaban benar
            </label>
            <input
                id="rescue-answer"
                className="head-breaker-name-input"
                value={answer}
                maxLength={200}
                placeholder="Tulis jawaban"
                onChange={(event) => setAnswer(event.target.value)}
                disabled={saving}
            />
            <button
                className="head-breaker-primary head-breaker-rescue-save"
                type="button"
                disabled={saving || !question.trim() || !answer.trim()}
                onClick={addQuestion}
            >
                {saving ? 'Menyimpan…' : 'Tambah pertanyaan'}
            </button>
            {questions.length === 0 ? (
                <p className="head-breaker-empty">
                    Belum ada pertanyaan penyelamat.
                </p>
            ) : (
                <ul className="head-breaker-rescue-question-list">
                    {questions.map((item) => (
                        <li key={item.id}>
                            <span>
                                <strong>{item.question}</strong>
                                <small>
                                    {item.isActive ? 'Aktif' : 'Nonaktif'}
                                </small>
                            </span>
                            <button
                                type="button"
                                disabled={updatingId !== null}
                                onClick={() => toggleQuestion(item)}
                            >
                                {updatingId === item.id
                                    ? 'Menyimpan…'
                                    : item.isActive
                                      ? 'Nonaktifkan'
                                      : 'Aktifkan'}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            {message && (
                <p className="head-breaker-message" role="status">
                    {message}
                </p>
            )}
        </section>
    );
}

export default function HeadBreaker({
    bestScore,
    canManageCharacter,
    cheatEnabled: initialCheatEnabled,
    characters: initialCharacters,
    headImageUrl,
    accessories: initialAccessories,
    customAccessories: initialCustomAccessories,
    leaderboard,
    selectedCharacterId: initialSelectedCharacterId,
    rewardOptions,
    rewardClaim,
    rewardClaims,
    rescueQuestions,
    leaderboardPage: initialLeaderboardPage,
    leaderboardPageCount: initialLeaderboardPageCount,
}: Props) {
    const { auth } = usePage().props;
    const [playing, setPlaying] = useState(false);
    const [gamePaused, setGamePaused] = useState(false);
    const [selectedLevel, setSelectedLevel] = useState(1);
    const [supportCharacterIds, setSupportCharacterIds] = useState<number[]>(
        [],
    );
    const [level3SelectionOpen, setLevel3SelectionOpen] = useState(false);
    const [soundEnabled, setSoundEnabled] = useState(true);
    const [musicVolume, setMusicVolume] = useState(32);
    const [soundMessage, setSoundMessage] = useState('');
    const [level, setLevel] = useState(1);
    const [levelTime, setLevelTime] = useState<number | null>(null);
    const [levelTransitionPending, setLevelTransitionPending] = useState(false);
    const [level3RetryPending, setLevel3RetryPending] = useState(false);
    const [level3FallChoice, setLevel3FallChoice] = useState<number | null>(
        null,
    );
    const [levelComplete, setLevelComplete] = useState(false);
    const [rewardDialogOpen, setRewardDialogOpen] = useState(false);
    const [rewardPreviewMode, setRewardPreviewMode] = useState(false);
    const [rewardRevealSlot, setRewardRevealSlot] = useState<number | null>(
        null,
    );
    const [rewardWinnerPosition, setRewardWinnerPosition] = useState<
        number | null
    >(null);
    const [rewardEligibilityChecked, setRewardEligibilityChecked] =
        useState(false);
    const [checkingRewardEligibility, setCheckingRewardEligibility] =
        useState(false);
    const [rewardEligibilityError, setRewardEligibilityError] = useState('');
    const [claimingReward, setClaimingReward] = useState(false);
    const [rewardClaimError, setRewardClaimError] = useState('');
    const [fulfillingClaimId, setFulfillingClaimId] = useState<number | null>(
        null,
    );
    const [rewardFulfillmentError, setRewardFulfillmentError] = useState('');
    const [finished, setFinished] = useState(false);
    const [score, setScore] = useState(0);
    const [savingScore, setSavingScore] = useState(false);
    const [cheatEnabled, setCheatEnabled] = useState(initialCheatEnabled);
    const [scoreMessage, setScoreMessage] = useState('');
    const [scoreSaved, setScoreSaved] = useState(false);
    const [rescueChallenge, setRescueChallenge] =
        useState<RescueChallenge | null>(null);
    const [rescueStage, setRescueStage] = useState<
        'confirm' | 'question' | null
    >(null);
    const [rescueLoading, setRescueLoading] = useState(false);
    const [rescueAnswer, setRescueAnswer] = useState('');
    const [rescueSeconds, setRescueSeconds] = useState(10);
    const [rescueChancesUsed, setRescueChancesUsed] = useState(0);
    const [rescueError, setRescueError] = useState('');
    const [answeringRescue, setAnsweringRescue] = useState(false);
    const rescueScoreRef = useRef(0);
    const rescueChancesUsedRef = useRef(0);
    const level3AttemptsUsedRef = useRef(0);
    const levelTrackingRef = useRef(0);
    const resumeGameRef = useRef<((score: number) => void) | null>(null);
    const rescueExpiredRef = useRef(false);
    const [pendingHead, setPendingHead] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [processingPhoto, setProcessingPhoto] = useState(false);
    const [uploadingPhoto, setUploadingPhoto] = useState(false);
    const [photoMessage, setPhotoMessage] = useState('');
    const [leaderboardError, setLeaderboardError] = useState('');
    const [levelTrackingError, setLevelTrackingError] = useState('');
    const [characterImageUrl, setCharacterImageUrl] = useState(headImageUrl);
    const [characterAccessories, setCharacterAccessories] =
        useState(initialAccessories);
    const [savingAccessories, setSavingAccessories] = useState(false);
    const [accessoryMessage, setAccessoryMessage] = useState('');
    const [characters, setCharacters] = useState(initialCharacters);
    const [customAccessories, setCustomAccessories] = useState(
        initialCustomAccessories,
    );
    const [selectedCharacterId, setSelectedCharacterId] = useState(
        initialSelectedCharacterId,
    );
    const [selectingCharacterId, setSelectingCharacterId] = useState<
        number | null
    >(null);
    const [deletingCharacterId, setDeletingCharacterId] = useState<
        number | null
    >(null);
    const [characterSelectionMessage, setCharacterSelectionMessage] =
        useState('');
    const [mobilePanel, setMobilePanel] = useState<
        'character' | 'leaderboard' | null
    >(null);
    const previewObjectUrl = useRef<string | null>(null);
    const gameAudioRef = useRef<GameAudio | null>(null);
    const soundEnabledRef = useRef(soundEnabled);
    const userName = auth.user?.name ?? 'Peserta';

    useEffect(() => {
        document.body.dataset.headBreakerPlaying =
            playing && !gamePaused ? '1' : '0';
        return () => {
            delete document.body.dataset.headBreakerPlaying;
        };
    }, [gamePaused, playing]);

    useEffect(() => setCharacterImageUrl(headImageUrl), [headImageUrl]);
    useEffect(
        () => setCheatEnabled(initialCheatEnabled),
        [initialCheatEnabled],
    );
    useEffect(() => setCharacters(initialCharacters), [initialCharacters]);
    useEffect(
        () => setCustomAccessories(initialCustomAccessories),
        [initialCustomAccessories],
    );
    useEffect(
        () => setSelectedCharacterId(initialSelectedCharacterId),
        [initialSelectedCharacterId],
    );

    useEffect(
        () => () => {
            if (previewObjectUrl.current) {
                URL.revokeObjectURL(previewObjectUrl.current);
            }
        },
        [],
    );

    useEffect(
        () => () => {
            const audio = gameAudioRef.current;
            if (!audio) return;
            stopBackgroundMusic(audio);
            void audio.context.close().catch((error: unknown) => {
                console.error('Game audio gagal dihentikan:', error);
            });
        },
        [],
    );

    function reportAudioError(error: unknown) {
        console.error('Audio Kapalo Batu gagal diputar:', error);
        setSoundMessage(
            'Audio game tidak dapat diputar di perangkat ini. Game tetap bisa dimainkan.',
        );
    }

    function enableGameAudio(audio: GameAudio) {
        void audio.context
            .resume()
            .then(() => {
                if (!soundEnabledRef.current) return;
                audio.effectsGain.gain.setTargetAtTime(
                    0.5,
                    audio.context.currentTime,
                    0.03,
                );
                startBackgroundMusic(audio);
            })
            .catch(reportAudioError);
    }

    function startGameAudio() {
        if (!soundEnabledRef.current) return;
        setSoundMessage('');
        try {
            const audio = gameAudioRef.current ?? createGameAudio();
            gameAudioRef.current = audio;
            enableGameAudio(audio);
        } catch (error) {
            reportAudioError(error);
        }
    }

    function changeMusicVolume(value: number) {
        setMusicVolume(value);
        const audio = gameAudioRef.current;
        if (!audio) return;
        audio.musicVolume = value / 100;
        audio.music.volume = soundEnabledRef.current ? audio.musicVolume : 0;
    }

    function toggleGameSound() {
        const enabled = !soundEnabledRef.current;
        soundEnabledRef.current = enabled;
        setSoundEnabled(enabled);
        setSoundMessage('');
        const audio = gameAudioRef.current;
        if (!audio) return;
        if (!enabled) {
            stopBackgroundMusic(audio);
            audio.effectsGain.gain.setTargetAtTime(
                0.0001,
                audio.context.currentTime,
                0.03,
            );
            return;
        }
        if (playing && !gamePaused) enableGameAudio(audio);
    }

    function toggleGamePause() {
        if (!playing || rescueStage !== null || levelTransitionPending) return;
        const shouldPause = !gamePaused;
        setGamePaused(shouldPause);
        const audio = gameAudioRef.current;
        if (shouldPause) {
            if (audio) stopBackgroundMusic(audio);
        } else {
            startGameAudio();
        }
    }

    function handlePaddleBounce() {
        const audio = gameAudioRef.current;
        if (soundEnabledRef.current && audio) playPaddleBounce(audio);
    }

    function handleWallBounce() {
        const audio = gameAudioRef.current;
        if (soundEnabledRef.current && audio) playWallBounce(audio);
    }

    function handleBallBounce() {
        const audio = gameAudioRef.current;
        if (soundEnabledRef.current && audio) playBallBounce(audio);
    }

    async function recordLevelReached(nextLevel: number) {
        if (levelTrackingRef.current >= nextLevel) return;

        const previousLevel = levelTrackingRef.current;
        levelTrackingRef.current = nextLevel;
        try {
            const csrfToken = document.querySelector<HTMLMetaElement>(
                'meta[name="csrf-token"]',
            )?.content;
            if (!csrfToken) {
                throw new Error('Token keamanan tidak ditemukan.');
            }

            const response = await fetch('/head-breaker/level/dicapai', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': csrfToken,
                },
                body: JSON.stringify({ level: nextLevel }),
            });
            if (!response.ok) {
                throw new Error(`Permintaan gagal (${response.status}).`);
            }

            setLevelTrackingError('');
        } catch (error) {
            console.error('Gagal menyimpan level tertinggi:', error);
            if (levelTrackingRef.current === nextLevel) {
                levelTrackingRef.current = previousLevel;
            }
            setLevelTrackingError(
                'Riwayat level tertinggi belum tersimpan. Coba lagi saat bermain.',
            );
        }
    }

    function handleLevelChange(nextLevel: number) {
        setLevel(nextLevel);
        if (nextLevel === 1) {
            setLevelTime(null);
        } else if (nextLevel === 2) {
            setLevelTime(null);
        } else if (nextLevel === 3) {
            setLevelTime(LEVEL_3_DURATION_SECONDS);
        }
        if (auth.user?.role === 'peserta' && nextLevel >= 1 && nextLevel <= 3) {
            void recordLevelReached(nextLevel);
        }
    }

    function handleLevelTransition(nextLevel: number) {
        if (gameAudioRef.current) {
            stopBackgroundMusic(gameAudioRef.current);
        }
        setLevel3FallChoice(null);
        if (nextLevel === 3) {
            level3AttemptsUsedRef.current = Math.min(
                level3AttemptsUsedRef.current + 1,
                LEVEL_3_ATTEMPTS_PER_GAME,
            );
        }
        setLevel(nextLevel);
        setLevelTime(nextLevel === 3 ? LEVEL_3_DURATION_SECONDS : null);
        setLevelTransitionPending(true);
        setLevel3RetryPending(false);
        setGamePaused(false);
        setPlaying(false);
    }

    function continueToNextLevel() {
        if (
            level === 3 &&
            supportCharacterIds.length !== LEVEL_3_SUPPORT_HEAD_COUNT
        ) {
            setLevel3SelectionOpen(true);
            return;
        }
        startGameAudio();
        setLevelTransitionPending(false);
        setLevel3RetryPending(false);
        setGamePaused(false);
        setPlaying(true);
    }

    function handleLevel3SelectionRequest() {
        setSupportCharacterIds([]);
        setLevel3SelectionOpen(true);
        setGamePaused(false);
        setPlaying(false);
    }

    function toggleSupportCharacter(characterId: number) {
        setSupportCharacterIds((current) => {
            if (current.includes(characterId)) {
                return current.filter((id) => id !== characterId);
            }
            if (current.length >= LEVEL_3_SUPPORT_HEAD_COUNT) return current;
            return [...current, characterId];
        });
    }

    function confirmLevel3Selection() {
        if (supportCharacterIds.length !== LEVEL_3_SUPPORT_HEAD_COUNT) return;
        startGameAudio();
        setLevel3SelectionOpen(false);
        setSelectedLevel(3);
        setLevel(3);
        setLevelTransitionPending(false);
        setLevelTime(LEVEL_3_DURATION_SECONDS);
        setFinished(false);
        setLevelComplete(false);
        setPlaying(false);
        setGamePaused(false);
        window.setTimeout(() => {
            window.requestAnimationFrame(() => {
                window.requestAnimationFrame(() => {
                    setPlaying(true);
                });
            });
        }, 180);
    }

    async function registerGameCompletion() {
        setCheckingRewardEligibility(true);
        setRewardEligibilityError('');
        try {
            const token = document.querySelector<HTMLMetaElement>(
                'meta[name="csrf-token"]',
            )?.content;
            if (!token) {
                throw new Error(
                    'Token keamanan tidak tersedia. Muat ulang halaman.',
                );
            }

            const response = await fetch('/head-breaker/selesai', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': token,
                },
            });
            if (!response.ok) {
                throw new Error(
                    'Hasil permainan belum dapat diperiksa. Coba lagi.',
                );
            }

            const result: unknown = await response.json();
            if (!isRewardCompletionResult(result)) {
                throw new Error('Data pemenang tidak valid.');
            }

            setRewardWinnerPosition(result.winnerPosition);
            setRewardEligibilityChecked(true);
        } catch (error) {
            console.error('Pemeriksaan pemenang Head Breaker gagal:', error);
            setRewardEligibilityError(
                error instanceof Error
                    ? error.message
                    : 'Hasil permainan belum dapat diperiksa. Coba lagi.',
            );
        } finally {
            setCheckingRewardEligibility(false);
        }
    }

    function handleLevelComplete(finalScore: number) {
        if (gameAudioRef.current) {
            stopBackgroundMusic(gameAudioRef.current);
        }
        setLevelComplete(true);
        setLevelTransitionPending(false);
        setLevelTime(0);
        setGamePaused(false);
        setPlaying(false);
        setFinished(true);
        setRewardRevealSlot(null);
        setRewardClaimError('');
        setRewardWinnerPosition(null);
        setRewardEligibilityChecked(false);
        setRewardEligibilityError('');
        setRewardPreviewMode(canManageCharacter);
        setRewardDialogOpen(true);
        if (!canManageCharacter) {
            void registerGameCompletion();
        }
        setScore(finalScore);
        saveScore(finalScore);
    }

    function claimReward(slot: number) {
        if (claimingReward || rewardClaim) return;
        setClaimingReward(true);
        setRewardClaimError('');
        router.post(
            '/head-breaker/hadiah',
            { reward_slot: slot },
            {
                preserveScroll: true,
                onSuccess: () => setRewardRevealSlot(slot),
                onError: (errors) =>
                    setRewardClaimError(
                        errors.reward_slot ??
                            'Hadiah gagal dipilih. Coba lagi.',
                    ),
                onNetworkError: () => {
                    setRewardClaimError(
                        'Koneksi terputus. Hadiah belum berhasil dipilih.',
                    );
                    return false;
                },
                onHttpException: () => {
                    setRewardClaimError(
                        'Server belum merespons. Coba pilih hadiah lagi.',
                    );
                    return false;
                },
                onFinish: () => setClaimingReward(false),
            },
        );
    }

    function fulfillReward(claimId: number) {
        setFulfillingClaimId(claimId);
        setRewardFulfillmentError('');
        router.patch(
            `/admin/head-breaker/hadiah/${claimId}/berikan`,
            {},
            {
                preserveScroll: true,
                onError: () =>
                    setRewardFulfillmentError(
                        'Status hadiah gagal diperbarui. Coba lagi.',
                    ),
                onNetworkError: () => {
                    setRewardFulfillmentError(
                        'Koneksi terputus. Status hadiah belum diperbarui.',
                    );
                    return false;
                },
                onHttpException: () => {
                    setRewardFulfillmentError(
                        'Server belum merespons. Coba tandai lagi.',
                    );
                    return false;
                },
                onFinish: () => setFulfillingClaimId(null),
            },
        );
    }

    function handleExplosion() {
        const audio = gameAudioRef.current;
        if (soundEnabledRef.current && audio) playBombExplosion(audio);
    }

    function clearPhotoPreview() {
        if (previewObjectUrl.current) {
            URL.revokeObjectURL(previewObjectUrl.current);
            previewObjectUrl.current = null;
        }
        setPreviewUrl(null);
        setPendingHead(null);
    }

    async function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        setPhotoMessage('');
        if (file.size > 5 * 1024 * 1024) {
            setPhotoMessage('Ukuran foto maksimal 5 MB.');
            return;
        }
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
            setPhotoMessage('Pilih foto JPG, PNG, atau WEBP.');
            return;
        }

        setProcessingPhoto(true);
        try {
            const cropped = await cropHead(file);
            clearPhotoPreview();
            const url = URL.createObjectURL(cropped);
            previewObjectUrl.current = url;
            setPreviewUrl(url);
            setPendingHead(cropped);
        } catch (error) {
            setPhotoMessage(
                error instanceof Error
                    ? error.message
                    : 'Foto belum dapat diproses. Coba foto lain.',
            );
        } finally {
            setProcessingPhoto(false);
        }
    }

    function uploadHead(name: string) {
        if (!pendingHead || uploadingPhoto) return;
        setPhotoMessage('');
        setUploadingPhoto(true);
        router.post(
            '/head-breaker/foto',
            { name, head_image: pendingHead },
            {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => {
                    clearPhotoPreview();
                    setPhotoMessage('Karakter baru berhasil ditambahkan.');
                },
                onError: (errors) => {
                    setPhotoMessage(
                        errors.name ??
                            errors.head_image ??
                            'Foto kepala gagal disimpan.',
                    );
                },
                onNetworkError: () => {
                    setPhotoMessage(
                        'Koneksi terputus. Foto belum berhasil disimpan.',
                    );
                    return false;
                },
                onHttpException: () => {
                    setPhotoMessage(
                        'Server belum dapat menyimpan foto. Coba lagi.',
                    );
                    return false;
                },
                onFinish: () => setUploadingPhoto(false),
            },
        );
    }

    function deleteCharacter(character: HeadCharacter) {
        if (
            !window.confirm(
                `Hapus karakter "${character.name}"? Peserta yang memakainya akan kembali ke karakter default.`,
            )
        ) {
            return;
        }

        setDeletingCharacterId(character.id);
        setCharacterSelectionMessage('');
        router.delete(`/head-breaker/karakter/${character.id}`, {
            preserveScroll: true,
            onSuccess: () =>
                setCharacterSelectionMessage(
                    `Karakter "${character.name}" berhasil dihapus.`,
                ),
            onError: () =>
                setCharacterSelectionMessage(
                    'Karakter gagal dihapus. Coba lagi.',
                ),
            onNetworkError: () => {
                setCharacterSelectionMessage(
                    'Koneksi terputus. Karakter belum dihapus.',
                );
                return false;
            },
            onHttpException: () => {
                setCharacterSelectionMessage(
                    'Server belum merespons. Karakter belum dihapus.',
                );
                return false;
            },
            onFinish: () => setDeletingCharacterId(null),
        });
    }

    function selectCharacter(characterId: number) {
        if (
            selectingCharacterId !== null ||
            deletingCharacterId !== null ||
            characterId === selectedCharacterId
        ) {
            return;
        }
        setSelectingCharacterId(characterId);
        setCharacterSelectionMessage('');
        router.post(
            '/head-breaker/karakter/pilih',
            { character_id: characterId },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setSelectedCharacterId(characterId);
                    const character = characters.find(
                        (item) => item.id === characterId,
                    );
                    if (character) setCharacterImageUrl(character.imageUrl);
                    setCharacterSelectionMessage(
                        'Karakter bola berhasil diganti.',
                    );
                },
                onError: (errors) => {
                    setCharacterSelectionMessage(
                        errors.character_id ?? 'Karakter bola gagal diganti.',
                    );
                },
                onNetworkError: () => {
                    setCharacterSelectionMessage(
                        'Koneksi terputus. Karakter belum berhasil diganti.',
                    );
                    return false;
                },
                onHttpException: () => {
                    setCharacterSelectionMessage(
                        'Server belum merespons. Coba pilih lagi.',
                    );
                    return false;
                },
                onFinish: () => setSelectingCharacterId(null),
            },
        );
    }

    function saveCharacterAccessories() {
        if (savingAccessories || selectedCharacterId === null) return;

        setSavingAccessories(true);
        setAccessoryMessage('');
        router.post(
            '/head-breaker/karakter/aksesori',
            {
                accessories: characterAccessories.map(
                    ({ type, x, y, color, scale, rotation }) => ({
                        type,
                        x,
                        y,
                        color,
                        scale,
                        rotation,
                    }),
                ),
            },
            {
                preserveScroll: true,
                onSuccess: () =>
                    setAccessoryMessage('Aksesori karakter berhasil disimpan.'),
                onError: (errors) =>
                    setAccessoryMessage(
                        Object.values(errors)[0] ??
                            'Aksesori gagal disimpan. Periksa kembali pilihanmu.',
                    ),
                onNetworkError: () => {
                    setAccessoryMessage(
                        'Koneksi terputus. Aksesori belum tersimpan.',
                    );
                    return false;
                },
                onHttpException: () => {
                    setAccessoryMessage(
                        'Server belum merespons. Aksesori belum tersimpan.',
                    );
                    return false;
                },
                onFinish: () => setSavingAccessories(false),
            },
        );
    }

    const saveScore = useCallback((finalScore: number) => {
        setScoreMessage('');
        setScoreSaved(false);
        setSavingScore(true);
        router.post(
            '/head-breaker/skor',
            { score: finalScore },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setScoreSaved(true);
                    setScoreMessage('Skor berhasil disimpan.');
                },
                onError: () => {
                    setScoreSaved(false);
                    setScoreMessage('Skor gagal disimpan. Coba simpan ulang.');
                },
                onNetworkError: () => {
                    setScoreSaved(false);
                    setScoreMessage(
                        'Koneksi terputus. Skor belum berhasil disimpan.',
                    );
                    return false;
                },
                onHttpException: () => {
                    setScoreSaved(false);
                    setScoreMessage(
                        'Server belum merespons. Coba simpan ulang.',
                    );
                    return false;
                },
                onFinish: () => setSavingScore(false),
            },
        );
    }, []);

    const gameOver = useCallback(
        (finalScore: number) => {
            if (gameAudioRef.current) {
                stopBackgroundMusic(gameAudioRef.current);
            }
            setLevelComplete(false);
            setLevelTransitionPending(false);
            setLevel3RetryPending(false);
            setLevel3FallChoice(null);
            setGamePaused(false);
            setLevel(1);
            setLevelTime(null);
            setScore(finalScore);
            setFinished(true);
            setPlaying(false);
            saveScore(finalScore);
        },
        [saveScore],
    );

    async function handleHeadFell(
        finalScore: number,
        resume: (score: number) => void,
    ) {
        setGamePaused(false);
        if (level === 3) {
            if (gameAudioRef.current) {
                stopBackgroundMusic(gameAudioRef.current);
            }
            setLevelComplete(false);
            setLevelTransitionPending(false);
            setLevel3RetryPending(false);
            setLevel3FallChoice(finalScore);
            setScore(finalScore);
            setScoreMessage('');
            setScoreSaved(false);
            setFinished(false);
            setPlaying(false);
            return;
        }
        if (level !== 2) {
            gameOver(finalScore);
            return;
        }
        if (rescueChancesUsedRef.current >= RESCUE_CHANCES_PER_GAME) {
            setRescueError(
                'Kesempatan menjawab di Level 2 sudah habis. Game berakhir.',
            );
            gameOver(finalScore);
            return;
        }

        rescueScoreRef.current = finalScore;
        resumeGameRef.current = resume;
        rescueExpiredRef.current = false;
        setRescueError('');
        setRescueAnswer('');
        setRescueChallenge(null);
        setRescueStage('confirm');
        if (gameAudioRef.current) {
            stopBackgroundMusic(gameAudioRef.current);
        }
    }

    function stopLevel3Fall() {
        if (level3FallChoice === null) return;
        gameOver(level3FallChoice);
    }

    function continueLevel3Fall() {
        if (level3FallChoice === null) return;

        const finalScore = level3FallChoice;
        setLevel3FallChoice(null);
        if (level3AttemptsUsedRef.current < LEVEL_3_ATTEMPTS_PER_GAME) {
            setLevel(2);
            setLevelTime(null);
            setLevelTransitionPending(true);
            setLevel3RetryPending(true);
            setLevelComplete(false);
            setScore(LEVEL_3_RETRY_SCORE);
            setScoreMessage('');
            setScoreSaved(false);
            setFinished(false);
            setPlaying(false);
            return;
        }

        gameOver(finalScore);
    }

    async function continueRescue() {
        if (rescueStage !== 'confirm' || rescueLoading) return;
        setRescueStage('question');
        setRescueLoading(true);
        try {
            const token = document.querySelector<HTMLMetaElement>(
                'meta[name="csrf-token"]',
            )?.content;
            if (!token) {
                throw new Error(
                    'Token keamanan tidak tersedia. Muat ulang halaman.',
                );
            }

            const requestStartedAt = performance.now();
            const response = await fetch(
                '/head-breaker/pertanyaan-penyelamat',
                {
                    method: 'POST',
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                        'X-CSRF-TOKEN': token,
                    },
                    body: JSON.stringify({ level: 2 }),
                },
            );
            const payload: unknown = await response.json();
            if (!response.ok) {
                const message =
                    typeof payload === 'object' &&
                    payload !== null &&
                    'message' in payload &&
                    typeof payload.message === 'string'
                        ? payload.message
                        : 'Pertanyaan penyelamat gagal dimuat.';
                throw new Error(message);
            }
            if (!isRescueChallenge(payload)) {
                throw new Error('Data pertanyaan penyelamat tidak valid.');
            }

            const localDeadline =
                requestStartedAt +
                Math.max(0, payload.expiresAt - payload.serverTime);
            setRescueChallenge({ ...payload, expiresAt: localDeadline });
            setRescueSeconds(
                Math.max(
                    0,
                    Math.ceil((localDeadline - performance.now()) / 1000),
                ),
            );
        } catch (error) {
            console.error('Pertanyaan penyelamat gagal dimuat:', error);
            setRescueError(
                error instanceof Error
                    ? `${error.message} Game berakhir.`
                    : 'Pertanyaan gagal dimuat. Game berakhir.',
            );
            setRescueStage(null);
            resumeGameRef.current = null;
            gameOver(rescueScoreRef.current);
        } finally {
            setRescueLoading(false);
        }
    }

    function stopRescue() {
        if (rescueStage !== 'confirm') return;
        setRescueStage(null);
        resumeGameRef.current = null;
        gameOver(rescueScoreRef.current);
    }

    async function answerRescueQuestion() {
        if (!rescueChallenge || answeringRescue || !rescueAnswer.trim()) {
            return;
        }
        setAnsweringRescue(true);

        try {
            const token = document.querySelector<HTMLMetaElement>(
                'meta[name="csrf-token"]',
            )?.content;
            if (!token) {
                throw new Error(
                    'Token keamanan tidak tersedia. Muat ulang halaman.',
                );
            }

            const response = await fetch(
                '/head-breaker/pertanyaan-penyelamat/jawab',
                {
                    method: 'POST',
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                        'X-CSRF-TOKEN': token,
                    },
                    body: JSON.stringify({
                        attempt_id: rescueChallenge.id,
                        answer: rescueAnswer,
                    }),
                },
            );
            if (!response.ok) {
                throw new Error('Jawaban belum dapat diperiksa.');
            }
            const result: unknown = await response.json();
            if (
                typeof result !== 'object' ||
                result === null ||
                !('correct' in result) ||
                typeof result.correct !== 'boolean' ||
                !('expired' in result) ||
                typeof result.expired !== 'boolean'
            ) {
                throw new Error('Hasil jawaban tidak valid.');
            }

            if (!result.correct) {
                setRescueError(
                    result.expired
                        ? 'Waktu menjawab habis. Game berakhir.'
                        : 'Jawaban salah. Game berakhir.',
                );
                setRescueStage(null);
                setRescueChallenge(null);
                resumeGameRef.current = null;
                gameOver(rescueScoreRef.current);
                return;
            }

            if (
                !('scorePenalty' in result) ||
                typeof result.scorePenalty !== 'number' ||
                resumeGameRef.current === null
            ) {
                throw new Error('Kesempatan melanjutkan game tidak tersedia.');
            }

            const continuedScore = Math.max(
                0,
                rescueScoreRef.current - result.scorePenalty,
            );
            rescueChancesUsedRef.current += 1;
            setRescueChancesUsed(rescueChancesUsedRef.current);
            const resume = resumeGameRef.current;
            resumeGameRef.current = null;
            setRescueStage(null);
            setRescueChallenge(null);
            setRescueAnswer('');
            setRescueError('');
            setScore(continuedScore);
            setScoreMessage('');
            setScoreSaved(false);
            startGameAudio();
            resume(continuedScore);
        } catch (error) {
            console.error('Jawaban pertanyaan penyelamat gagal:', error);
            setRescueError(
                error instanceof Error
                    ? `${error.message} Game berakhir.`
                    : 'Jawaban gagal diperiksa. Game berakhir.',
            );
            setRescueStage(null);
            setRescueChallenge(null);
            resumeGameRef.current = null;
            gameOver(rescueScoreRef.current);
        } finally {
            setAnsweringRescue(false);
        }
    }

    useEffect(() => {
        if (!rescueChallenge || answeringRescue) return;

        const updateCountdown = () => {
            const remaining = Math.max(
                0,
                Math.ceil(
                    (rescueChallenge.expiresAt - performance.now()) / 1000,
                ),
            );
            setRescueSeconds(remaining);
            if (remaining === 0 && !rescueExpiredRef.current) {
                rescueExpiredRef.current = true;
                setRescueError('Waktu menjawab habis. Game berakhir.');
                setRescueStage(null);
                setRescueChallenge(null);
                resumeGameRef.current = null;
                gameOver(rescueScoreRef.current);
            }
        };

        updateCountdown();
        const timer = window.setInterval(updateCountdown, 100);
        return () => window.clearInterval(timer);
    }, [answeringRescue, gameOver, rescueChallenge]);

    const [leaderboardState, setLeaderboardState] = useState(leaderboard);
    const [leaderboardPage, setLeaderboardPage] = useState(
        initialLeaderboardPage,
    );
    const [leaderboardPageCount, setLeaderboardPageCount] = useState(
        initialLeaderboardPageCount,
    );
    const [rankMovements, setRankMovements] = useState<Map<string, number>>(
        () => new Map(),
    );
    const rankPositionsRef = useRef(
        new Map(leaderboard.map((entry) => [entry.playerKey, entry.rank])),
    );
    const rankMovementsRef = useRef(new Map<string, number>());
    useEffect(() => {
        setLeaderboardState(leaderboard);
        rankPositionsRef.current = new Map(
            leaderboard.map((entry) => [entry.playerKey, entry.rank]),
        );
        rankMovementsRef.current = new Map();
        setRankMovements(new Map());
        setLeaderboardPage(initialLeaderboardPage);
        setLeaderboardPageCount(initialLeaderboardPageCount);
    }, [initialLeaderboardPage, initialLeaderboardPageCount, leaderboard]);
    useEffect(() => {
        let controller: AbortController | null = null;
        async function refreshLeaderboard() {
            controller?.abort();
            const request = new AbortController();
            controller = request;
            try {
                const response = await fetch(
                    `/head-breaker/leaderboard?page=${leaderboardPage}`,
                    {
                        headers: { Accept: 'application/json' },
                        cache: 'no-store',
                        signal: request.signal,
                    },
                );
                if (!response.ok) {
                    throw new Error('Leaderboard belum dapat diperbarui.');
                }
                const data: unknown = await response.json();
                if (!isLiveGameData(data)) {
                    throw new Error('Data game belum valid.');
                }
                if (!request.signal.aborted) {
                    const nextRanks = new Map<string, number>();
                    const nextMovements = new Map<string, number>();
                    for (const entry of data.leaderboard) {
                        const previousRank = rankPositionsRef.current.get(
                            entry.playerKey,
                        );
                        const previousMovement = rankMovementsRef.current.get(
                            entry.playerKey,
                        );
                        if (previousRank !== undefined) {
                            if (previousRank !== entry.rank) {
                                nextMovements.set(
                                    entry.playerKey,
                                    previousRank - entry.rank,
                                );
                            } else if (previousMovement !== undefined) {
                                nextMovements.set(
                                    entry.playerKey,
                                    previousMovement,
                                );
                            }
                        }
                        nextRanks.set(entry.playerKey, entry.rank);
                    }
                    rankPositionsRef.current = nextRanks;
                    rankMovementsRef.current = nextMovements;
                    setRankMovements(nextMovements);
                    setLeaderboardState(data.leaderboard);
                    setLeaderboardPage(data.leaderboardPage);
                    setLeaderboardPageCount(data.leaderboardPageCount);
                    setCharacters(data.characters);
                    setCustomAccessories(data.customAccessories);
                    setCheatEnabled(data.cheatEnabled);
                    setCharacterImageUrl(data.headImageUrl);
                    setSelectedCharacterId(data.selectedCharacterId);
                    setLeaderboardError('');
                }
            } catch (error) {
                if (!request.signal.aborted) {
                    console.error('Pembaruan leaderboard gagal:', error);
                    setLeaderboardError(
                        'Leaderboard gagal diperbarui. Periksa koneksi internet.',
                    );
                }
            }
        }
        void refreshLeaderboard();
        const timer = window.setInterval(
            () => void refreshLeaderboard(),
            15_000,
        );
        return () => {
            controller?.abort();
            window.clearInterval(timer);
        };
    }, [leaderboardPage]);

    function startGame() {
        startGameAudio();
        const startLevel = canManageCharacter ? selectedLevel : 1;
        setLevelComplete(false);
        setLevel(startLevel);
        setLevelTransitionPending(false);
        setLevel3RetryPending(false);
        setLevel3FallChoice(null);
        setGamePaused(false);
        setLevelTime(startLevel === 3 ? LEVEL_3_DURATION_SECONDS : null);
        setScore(0);
        setScoreMessage('');
        setScoreSaved(false);
        rescueChancesUsedRef.current = 0;
        setRescueChancesUsed(0);
        level3AttemptsUsedRef.current = startLevel === 3 ? 1 : 0;
        setRescueError('');
        setFinished(false);
        if (
            startLevel === 3 &&
            supportCharacterIds.length !== LEVEL_3_SUPPORT_HEAD_COUNT
        ) {
            setLevel3SelectionOpen(true);
            return;
        }
        if (auth.user?.role === 'peserta') {
            void recordLevelReached(startLevel);
        }
        setPlaying(true);
    }

    const guideLevel =
        levelTransitionPending || !canManageCharacter ? level : selectedLevel;

    return (
        <div className="trip-dashboard head-breaker-page">
            <Head title="Kapalo Batu" />
            <aside className="trip-sidebar">
                <Link href="/dashboard" aria-label="Beranda trip">
                    <TripLogo />
                </Link>
                <p className="trip-sidebar-label">MENU UTAMA</p>
                <TripNavigation hasTrip current="game" />
                <div className="trip-sidebar-bottom">
                    <div className="trip-sidebar-note">
                        <Gamepad2 size={20} />
                        <span>
                            Main santai,
                            <br />
                            <strong>kejar skor tertinggi.</strong>
                        </span>
                    </div>
                    <Link
                        href={logout()}
                        as="button"
                        className="trip-logout"
                        onClick={() => router.flushAll()}
                    >
                        <LogOut size={18} /> Keluar
                    </Link>
                </div>
            </aside>

            <main className="trip-main">
                <div className="head-breaker-mobile-bar">
                    <Link
                        href="/dashboard"
                        className="head-breaker-mobile-back"
                        aria-label="Kembali ke beranda"
                    >
                        <ArrowLeft size={21} />
                    </Link>
                    <strong>Kapalo Batu</strong>
                    <div>
                        <button
                            type="button"
                            aria-label={
                                canManageCharacter
                                    ? 'Atur karakter game'
                                    : 'Pilih karakter bola'
                            }
                            onClick={() => setMobilePanel('character')}
                        >
                            {canManageCharacter ? (
                                <Upload size={19} />
                            ) : (
                                <Smile size={19} />
                            )}
                        </button>
                        <button
                            type="button"
                            aria-label="Buka leaderboard"
                            onClick={() => setMobilePanel('leaderboard')}
                        >
                            <Trophy size={19} />
                        </button>
                    </div>
                </div>
                <header className="trip-topbar">
                    <div className="trip-mobile-logo">
                        <TripLogo />
                    </div>
                    <div className="trip-topbar-greeting">
                        <span>SELAMAT DATANG DI {tripBrand}</span>
                        <strong>
                            Halo, {userName.trim().split(/\s+/)[0]}{' '}
                            <span aria-hidden="true">✦</span>
                        </strong>
                    </div>
                    <Link
                        href={profile()}
                        className="trip-profile"
                        aria-label="Buka pengaturan profil"
                    >
                        <span className="trip-profile-avatar">
                            {userName.charAt(0).toUpperCase()}
                        </span>
                        <span className="trip-profile-details">
                            <strong>{userName}</strong>
                            <small>
                                {auth.user?.role === 'admin'
                                    ? 'Admin'
                                    : 'Peserta'}
                            </small>
                        </span>
                        <ArrowUpRight size={16} />
                    </Link>
                </header>

                <div className="trip-content head-breaker-content">
                    <section className="head-breaker-intro">
                        <span className="head-breaker-kicker">
                            <Gamepad2 size={16} /> GAME MINI CHILLWITHJOKES
                        </span>
                        <h1>Kapalo Batu</h1>
                        <p>
                            Jadikan kepala temanmu bola pantul! Gerakkan paddle,
                            jangan sampai kepalanya jatuh, dan bertahan selama
                            mungkin.
                        </p>
                    </section>

                    <div className="head-breaker-layout">
                        <section className="head-breaker-play">
                            <div className="head-breaker-scorebar">
                                <div>
                                    <span>SKOR SEKARANG</span>
                                    <strong>{score}</strong>
                                </div>
                                <div className="head-breaker-level">
                                    <span>LEVEL</span>
                                    <strong>{level}</strong>
                                    {levelTime !== null && (
                                        <small>
                                            0{Math.floor(levelTime / 60)}:
                                            {String(levelTime % 60).padStart(
                                                2,
                                                '0',
                                            )}
                                        </small>
                                    )}
                                </div>
                                {canManageCharacter &&
                                    !playing &&
                                    !levelTransitionPending && (
                                        <label className="head-breaker-level-picker">
                                            <span>Pilih level</span>
                                            <select
                                                value={selectedLevel}
                                                onChange={(event) =>
                                                    setSelectedLevel(
                                                        Number(
                                                            event.target.value,
                                                        ),
                                                    )
                                                }
                                                disabled={playing}
                                            >
                                                <option value={1}>
                                                    Level 1
                                                </option>
                                                <option value={2}>
                                                    Level 2
                                                </option>
                                                <option value={3}>
                                                    Level 3
                                                </option>
                                            </select>
                                        </label>
                                    )}
                                <div className="head-breaker-best-score">
                                    <Trophy size={18} />
                                    <span>
                                        Rekor terbaik
                                        <strong>{bestScore}</strong>
                                    </span>
                                </div>
                                <label
                                    className="head-breaker-music-volume"
                                    title="Atur volume backsound"
                                >
                                    <span>Musik</span>
                                    <input
                                        type="range"
                                        min="0"
                                        max="100"
                                        value={musicVolume}
                                        onChange={(event) =>
                                            changeMusicVolume(
                                                Number(event.target.value),
                                            )
                                        }
                                        aria-label="Volume backsound"
                                    />
                                </label>
                                <button
                                    className="head-breaker-sound-toggle"
                                    type="button"
                                    onClick={toggleGameSound}
                                    aria-label={
                                        soundEnabled
                                            ? 'Matikan suara game'
                                            : 'Nyalakan suara game'
                                    }
                                    aria-pressed={soundEnabled}
                                    title={
                                        soundEnabled
                                            ? 'Matikan suara game'
                                            : 'Nyalakan suara game'
                                    }
                                >
                                    {soundEnabled ? (
                                        <Volume2 size={18} />
                                    ) : (
                                        <VolumeX size={18} />
                                    )}
                                </button>
                            </div>

                            <div className="head-breaker-arena">
                                <ArkanoidCanvas
                                    playing={playing}
                                    paused={gamePaused}
                                    cheatEnabled={cheatEnabled}
                                    startLevel={
                                        playing || levelTransitionPending
                                            ? level
                                            : canManageCharacter
                                              ? selectedLevel
                                              : level
                                    }
                                    initialScore={score}
                                    supportCharacterIds={supportCharacterIds}
                                    headImageUrl={characterImageUrl}
                                    accessories={characterAccessories}
                                    characters={characters}
                                    selectedCharacterId={selectedCharacterId}
                                    onGameOver={gameOver}
                                    onHeadFell={(finalScore, resume) =>
                                        void handleHeadFell(finalScore, resume)
                                    }
                                    onScoreChange={setScore}
                                    onPaddleBounce={handlePaddleBounce}
                                    onWallBounce={handleWallBounce}
                                    onBallBounce={handleBallBounce}
                                    onExplosion={handleExplosion}
                                    onLevelChange={handleLevelChange}
                                    onLevelTransition={handleLevelTransition}
                                    onLevelTimeChange={setLevelTime}
                                    onLevelComplete={handleLevelComplete}
                                    onLevel3SelectionRequest={
                                        handleLevel3SelectionRequest
                                    }
                                />
                                {playing &&
                                    rescueStage === null &&
                                    !levelTransitionPending &&
                                    !levelComplete &&
                                    !finished && (
                                        <button
                                            className="head-breaker-pause-toggle"
                                            type="button"
                                            onClick={toggleGamePause}
                                            aria-label={
                                                gamePaused
                                                    ? 'Lanjutkan permainan'
                                                    : 'Jeda permainan'
                                            }
                                            aria-pressed={gamePaused}
                                            title={
                                                gamePaused
                                                    ? 'Lanjutkan permainan'
                                                    : 'Jeda permainan'
                                            }
                                        >
                                            {gamePaused ? (
                                                <Play
                                                    size={20}
                                                    fill="currentColor"
                                                    aria-hidden="true"
                                                />
                                            ) : (
                                                <span
                                                    className="head-breaker-pause-whale"
                                                    aria-hidden="true"
                                                >
                                                    🐋
                                                </span>
                                            )}
                                        </button>
                                    )}
                                {playing && gamePaused && (
                                    <div className="head-breaker-pause-overlay">
                                        <div className="head-breaker-pause-message">
                                            <img
                                                src="/images/head-breaker-angry-sticker.png"
                                                alt=""
                                            />
                                            <span>Kok di-PAUS sih, cuy!!!</span>
                                        </div>
                                    </div>
                                )}
                                {!playing && (
                                    <div className="head-breaker-overlay">
                                        <div className="head-breaker-overlay-card">
                                            {level3FallChoice !== null ? (
                                                <>
                                                    <span className="head-breaker-overlay-icon">
                                                        😵
                                                    </span>
                                                    <h2>
                                                        Kepala jatuh di Level 3!
                                                    </h2>
                                                    <p>
                                                        Skor kamu saat ini{' '}
                                                        <strong>
                                                            {level3FallChoice}
                                                        </strong>
                                                        . Ingin berhenti atau
                                                        lanjut?
                                                    </p>
                                                    <div className="head-breaker-rescue-actions">
                                                        <button
                                                            className="head-breaker-primary"
                                                            type="button"
                                                            onClick={
                                                                continueLevel3Fall
                                                            }
                                                        >
                                                            {level3AttemptsUsedRef.current <
                                                            LEVEL_3_ATTEMPTS_PER_GAME
                                                                ? 'Lanjut kesempatan'
                                                                : 'Selesai'}
                                                        </button>
                                                        <button
                                                            className="head-breaker-secondary"
                                                            type="button"
                                                            onClick={
                                                                stopLevel3Fall
                                                            }
                                                        >
                                                            Berhenti dengan poin
                                                            ini
                                                        </button>
                                                    </div>
                                                </>
                                            ) : (
                                                <>
                                                    <span className="head-breaker-overlay-icon">
                                                        {finished ? '😵' : '🤣'}
                                                    </span>
                                                    <h2>
                                                        {levelTransitionPending
                                                            ? level3RetryPending
                                                                ? 'Kesempatan terakhir!'
                                                                : `Level ${level} siap!`
                                                            : levelComplete
                                                              ? 'Level 3 selesai!'
                                                              : finished
                                                                ? 'Kepalanya jatuh!'
                                                                : 'Siap main?'}
                                                    </h2>
                                                    <p>
                                                        {levelTransitionPending
                                                            ? level3RetryPending
                                                                ? `Pemain gagal di Level 3. Ulangi dari Level 2 dengan skor ${LEVEL_3_RETRY_SCORE}; ini percobaan Level 3 terakhir.`
                                                                : `Kepala berhasil masuk ke lubang. Baca petunjuk Level ${level}, lalu mulai saat siap.`
                                                            : levelComplete
                                                              ? `Semua 3 kepala berhasil masuk lubang. Skor kamu ${score}!`
                                                              : finished
                                                                ? `Skor kamu ${score}. Coba bertahan lebih lama!`
                                                                : 'Tahan kepala tetap di udara dan kumpulkan skor.'}
                                                    </p>
                                                    {!finished && (
                                                        <div className="head-breaker-prestart-guide">
                                                            <strong>
                                                                Petunjuk Level{' '}
                                                                {guideLevel}
                                                            </strong>
                                                            {guideLevel ===
                                                            1 ? (
                                                                <ul>
                                                                    <li>
                                                                        Kumpulkan
                                                                        1.000
                                                                        poin,
                                                                        lalu
                                                                        masukkan
                                                                        bola
                                                                        kepala
                                                                        asli ke
                                                                        lubang.
                                                                    </li>
                                                                    <li>
                                                                        <b>
                                                                            💣
                                                                            Bom:
                                                                        </b>{' '}
                                                                        Kalau
                                                                        kena,
                                                                        kepala
                                                                        teman-temanmu
                                                                        bakal
                                                                        muncul.
                                                                    </li>
                                                                    <li>
                                                                        <b>
                                                                            🔍
                                                                            Kaca
                                                                            pembesar:
                                                                        </b>{' '}
                                                                        Kepala
                                                                        membesar
                                                                        10
                                                                        detik.
                                                                    </li>
                                                                    <li>
                                                                        <b>
                                                                            🧪
                                                                            Serum:
                                                                        </b>{' '}
                                                                        Kepala
                                                                        mengecil
                                                                        10
                                                                        detik.
                                                                    </li>
                                                                </ul>
                                                            ) : guideLevel ===
                                                              2 ? (
                                                                <ul>
                                                                    <li>
                                                                        Habiskan
                                                                        semua
                                                                        kayu,
                                                                        lalu
                                                                        masukkan
                                                                        bola
                                                                        kepala
                                                                        asli ke
                                                                        lubang.
                                                                    </li>
                                                                    <li>
                                                                        Jika
                                                                        kepala
                                                                        jatuh,
                                                                        jawab
                                                                        pertanyaan
                                                                        penyelamat
                                                                        dalam 10
                                                                        detik
                                                                        untuk
                                                                        lanjut
                                                                        dengan
                                                                        penalti
                                                                        50 poin.
                                                                        Maksimal
                                                                        2
                                                                        kesempatan
                                                                        per
                                                                        permainan.
                                                                    </li>
                                                                </ul>
                                                            ) : (
                                                                <ul>
                                                                    <li>
                                                                        Pilih 2
                                                                        temanmu
                                                                        dan
                                                                        pertahankan
                                                                        ketiga
                                                                        kepala
                                                                        selama 3
                                                                        menit.
                                                                        Setelah
                                                                        itu,
                                                                        masukkan
                                                                        semua
                                                                        kepala
                                                                        ke
                                                                        lubang
                                                                        di sudut
                                                                        atau
                                                                        tengah
                                                                        arena.
                                                                    </li>
                                                                    <li>
                                                                        Ambil
                                                                        item ⚡
                                                                        untuk
                                                                        membuat
                                                                        kepala
                                                                        yang
                                                                        menyentuhnya
                                                                        bergerak
                                                                        2×
                                                                        selama 5
                                                                        detik.
                                                                    </li>
                                                                </ul>
                                                            )}
                                                        </div>
                                                    )}
                                                    <button
                                                        className="head-breaker-primary"
                                                        type="button"
                                                        onClick={
                                                            levelTransitionPending
                                                                ? continueToNextLevel
                                                                : startGame
                                                        }
                                                        disabled={
                                                            savingScore ||
                                                            (finished &&
                                                                !scoreSaved &&
                                                                scoreMessage !==
                                                                    '')
                                                        }
                                                    >
                                                        <RotateCcw size={17} />
                                                        {finished
                                                            ? 'Main lagi'
                                                            : levelTransitionPending
                                                              ? level3RetryPending
                                                                  ? 'Ulangi dari Level 2'
                                                                  : `Mulai Level ${level}`
                                                              : 'Mulai main'}
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                )}
                                {rescueStage !== null && (
                                    <div className="head-breaker-overlay">
                                        <div className="head-breaker-overlay-card head-breaker-rescue-overlay-card">
                                            {rescueStage === 'confirm' ? (
                                                <>
                                                    <span className="head-breaker-overlay-icon">
                                                        😵
                                                    </span>
                                                    <h2>Kepalanya jatuh!</h2>
                                                    <p>
                                                        Mau lanjut? Jawab
                                                        pertanyaan dengan benar
                                                        dalam 10 detik. Skor
                                                        dikurangi 50 poin.
                                                    </p>
                                                    <p className="head-breaker-rescue-remaining">
                                                        Kesempatan tersisa:{' '}
                                                        <strong>
                                                            {Math.max(
                                                                0,
                                                                RESCUE_CHANCES_PER_GAME -
                                                                    rescueChancesUsed,
                                                            )}
                                                        </strong>
                                                    </p>
                                                    <div className="head-breaker-rescue-actions">
                                                        <button
                                                            className="head-breaker-primary"
                                                            type="button"
                                                            onClick={() =>
                                                                void continueRescue()
                                                            }
                                                        >
                                                            Lanjut
                                                        </button>
                                                        <button
                                                            className="head-breaker-secondary"
                                                            type="button"
                                                            onClick={stopRescue}
                                                        >
                                                            Berhenti
                                                        </button>
                                                    </div>
                                                </>
                                            ) : rescueLoading ? (
                                                <>
                                                    <span className="head-breaker-overlay-icon">
                                                        ❓
                                                    </span>
                                                    <p
                                                        className="head-breaker-rescue-countdown"
                                                        role="status"
                                                    >
                                                        Menyiapkan pertanyaan…
                                                    </p>
                                                </>
                                            ) : rescueChallenge ? (
                                                <>
                                                    <span className="head-breaker-overlay-icon">
                                                        ❓
                                                    </span>
                                                    <p className="head-breaker-rescue-question">
                                                        {
                                                            rescueChallenge.question
                                                        }
                                                    </p>
                                                    <p
                                                        className="head-breaker-rescue-countdown"
                                                        aria-live="polite"
                                                    >
                                                        Sisa waktu:{' '}
                                                        <strong>
                                                            {rescueSeconds}
                                                        </strong>{' '}
                                                        detik
                                                    </p>
                                                    <form
                                                        className="head-breaker-rescue-form"
                                                        onSubmit={(event) => {
                                                            event.preventDefault();
                                                            void answerRescueQuestion();
                                                        }}
                                                    >
                                                        <label
                                                            className="head-breaker-name-label"
                                                            htmlFor="rescue-player-answer"
                                                        >
                                                            Jawaban
                                                        </label>
                                                        <input
                                                            id="rescue-player-answer"
                                                            className="head-breaker-name-input"
                                                            autoFocus
                                                            autoComplete="off"
                                                            value={rescueAnswer}
                                                            onChange={(event) =>
                                                                setRescueAnswer(
                                                                    event.target
                                                                        .value,
                                                                )
                                                            }
                                                            disabled={
                                                                answeringRescue
                                                            }
                                                        />
                                                        <button
                                                            className="head-breaker-primary head-breaker-rescue-save"
                                                            type="submit"
                                                            disabled={
                                                                answeringRescue ||
                                                                !rescueAnswer.trim()
                                                            }
                                                        >
                                                            {answeringRescue
                                                                ? 'Memeriksa…'
                                                                : 'Jawab dan lanjut'}
                                                        </button>
                                                    </form>
                                                </>
                                            ) : null}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {soundMessage && (
                                <p
                                    className="head-breaker-message"
                                    role="status"
                                >
                                    {soundMessage}
                                </p>
                            )}
                            {rescueError && finished && (
                                <p
                                    className="head-breaker-message"
                                    role="alert"
                                >
                                    {rescueError}
                                </p>
                            )}
                            {scoreMessage && (
                                <p
                                    className="head-breaker-message"
                                    role="status"
                                >
                                    {scoreMessage}
                                </p>
                            )}
                            {levelTrackingError && (
                                <p
                                    className="head-breaker-message"
                                    role="alert"
                                >
                                    {levelTrackingError}
                                </p>
                            )}
                            {finished &&
                                scoreMessage &&
                                !scoreSaved &&
                                !savingScore && (
                                    <button
                                        className="head-breaker-retry"
                                        type="button"
                                        onClick={() => saveScore(score)}
                                    >
                                        Coba simpan skor lagi
                                    </button>
                                )}
                        </section>

                        <aside className="head-breaker-side">
                            <HeadCharacterSelector
                                characters={characters}
                                headImageUrl={characterImageUrl}
                                accessories={characterAccessories}
                                customAccessories={customAccessories}
                                savingAccessories={savingAccessories}
                                accessoryMessage={accessoryMessage}
                                selectedCharacterId={selectedCharacterId}
                                selectingCharacterId={selectingCharacterId}
                                deletingCharacterId={deletingCharacterId}
                                canManageCharacter={canManageCharacter}
                                message={characterSelectionMessage}
                                onSelect={selectCharacter}
                                onDelete={deleteCharacter}
                                onAccessoriesChange={setCharacterAccessories}
                                onSaveAccessories={saveCharacterAccessories}
                            />
                            {canManageCharacter && (
                                <HeadCharacterCard
                                    headImageUrl={characterImageUrl}
                                    previewUrl={previewUrl}
                                    pendingHead={pendingHead}
                                    processingPhoto={processingPhoto}
                                    uploadingPhoto={uploadingPhoto}
                                    message={photoMessage}
                                    inputId="head-breaker-photo"
                                    onChange={(event) =>
                                        void choosePhoto(event)
                                    }
                                    onUpload={uploadHead}
                                />
                            )}
                            {canManageCharacter && (
                                <HeadBreakerAccessoryAdminCard />
                            )}
                            {canManageCharacter && (
                                <RewardClaimsCard
                                    claims={rewardClaims}
                                    error={rewardFulfillmentError}
                                    fulfillingClaimId={fulfillingClaimId}
                                    onFulfill={fulfillReward}
                                />
                            )}
                            {canManageCharacter && (
                                <RewardOptionsAdminCard
                                    options={rewardOptions}
                                />
                            )}
                            {canManageCharacter && (
                                <HeadBreakerCheatAdminCard
                                    enabled={cheatEnabled}
                                />
                            )}
                            {canManageCharacter && (
                                <RescueQuestionsAdminCard
                                    questions={rescueQuestions}
                                />
                            )}
                            <LeaderboardCard
                                leaderboard={leaderboardState}
                                movements={rankMovements}
                                error={leaderboardError}
                                page={leaderboardPage}
                                pageCount={leaderboardPageCount}
                                onPageChange={setLeaderboardPage}
                            />
                        </aside>
                    </div>
                </div>
                <footer className="trip-footer">
                    DIBUAT UNTUK KEBERSAMAAN BY JOKE"D"BLUR
                    <span>✦</span> {tripBrand} 2027
                </footer>
            </main>
            <TripNavigation mobile hasTrip current="game" />
            <Dialog
                open={rewardDialogOpen}
                onOpenChange={(open) => {
                    if (open || rewardClaim || rewardPreviewMode) {
                        setRewardDialogOpen(open);
                    }
                }}
            >
                <DialogContent className="head-breaker-reward-dialog">
                    <DialogTitle>
                        {rewardPreviewMode
                            ? 'Pratinjau Hadiah'
                            : rewardClaim
                              ? 'Hadiahmu'
                              : rewardWinnerPosition !== null
                                ? 'Kamu masuk 3 pemenang pertama!'
                                : 'Level 3 selesai!'}
                    </DialogTitle>
                    <DialogDescription>
                        {rewardPreviewMode
                            ? 'Mode pratinjau admin. Pilih satu kartu untuk melihat isinya; pilihan ini tidak mengklaim hadiah.'
                            : rewardClaim
                              ? 'Pilihan hadiahmu sudah tercatat. Admin akan memberikan hadiah ini.'
                              : checkingRewardEligibility
                                ? 'Mengecek urutan penyelesaian game...'
                                : rewardEligibilityError
                                  ? 'Hasil permainan belum dapat diperiksa.'
                                  : rewardWinnerPosition !== null
                                    ? `Kamu pemenang ke-${rewardWinnerPosition}. Pilih satu kartu tertutup untuk membuka hadiah.`
                                    : rewardEligibilityChecked
                                      ? 'Hadiah hanya untuk tiga peserta pertama yang menyelesaikan semua level.'
                                      : 'Mengecek kelayakan hadiah...'}
                    </DialogDescription>
                    {(rewardPreviewMode ||
                        rewardClaim ||
                        rewardWinnerPosition !== null) && (
                        <div className="head-breaker-reward-grid">
                            {rewardOptions.map((option, index) => {
                                const revealedSlot =
                                    rewardRevealSlot ??
                                    rewardClaim?.slot ??
                                    null;
                                const revealed = revealedSlot === option.slot;
                                const hasChosen =
                                    revealedSlot !== null ||
                                    rewardClaim !== null;

                                return (
                                    <button
                                        key={option.slot}
                                        type="button"
                                        className={`head-breaker-reward-card ${
                                            revealed
                                                ? 'is-revealed'
                                                : 'is-hidden'
                                        }`}
                                        aria-label={
                                            revealed
                                                ? `Hadiah terpilih: ${option.name}`
                                                : `Pilih kartu hadiah ${index + 1}`
                                        }
                                        disabled={
                                            hasChosen ||
                                            claimingReward ||
                                            savingScore
                                        }
                                        onClick={() => {
                                            if (rewardPreviewMode) {
                                                setRewardRevealSlot(
                                                    option.slot,
                                                );
                                            } else {
                                                claimReward(option.slot);
                                            }
                                        }}
                                    >
                                        {revealed && option.imageUrl ? (
                                            <img src={option.imageUrl} alt="" />
                                        ) : (
                                            <span>
                                                {revealed ? '🎉' : '🎁'}
                                            </span>
                                        )}
                                        <strong>
                                            {revealed
                                                ? option.name
                                                : 'Kartu tertutup'}
                                        </strong>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                    {checkingRewardEligibility && !rewardClaim && (
                        <p className="head-breaker-reward-status" role="status">
                            Menentukan tiga pemenang pertama...
                        </p>
                    )}
                    {rewardEligibilityChecked &&
                        rewardWinnerPosition === null &&
                        !rewardClaim && (
                            <p
                                className="head-breaker-reward-status"
                                role="status"
                            >
                                Kamu berhasil menyelesaikan semua level, tetapi
                                kuota tiga pemenang sudah terpenuhi.
                            </p>
                        )}
                    {rewardEligibilityError && !rewardClaim && (
                        <div>
                            <p className="head-breaker-message" role="alert">
                                {rewardEligibilityError}
                            </p>
                            <button
                                className="head-breaker-secondary"
                                type="button"
                                disabled={checkingRewardEligibility}
                                onClick={() => void registerGameCompletion()}
                            >
                                Coba periksa lagi
                            </button>
                        </div>
                    )}
                    {savingScore && !rewardClaim && (
                        <p className="head-breaker-reward-status" role="status">
                            Menyimpan hasil permainan...
                        </p>
                    )}
                    {claimingReward && (
                        <p className="head-breaker-reward-status" role="status">
                            Mencatat pilihan hadiah...
                        </p>
                    )}
                    {rewardClaimError && (
                        <p className="head-breaker-message" role="alert">
                            {rewardClaimError}
                        </p>
                    )}
                    {rewardClaim && (
                        <p className="head-breaker-reward-status" role="status">
                            Hadiahmu: <strong>{rewardClaim.reward}</strong>.{' '}
                            {rewardClaim.fulfilledAt
                                ? 'Admin sudah menandai hadiah ini diberikan.'
                                : 'Menunggu diberikan oleh admin.'}
                        </p>
                    )}
                </DialogContent>
            </Dialog>
            <Dialog
                open={level3SelectionOpen}
                onOpenChange={(open) => {
                    if (!open) setLevel3SelectionOpen(false);
                }}
            >
                <DialogContent className="head-breaker-mobile-dialog">
                    <DialogTitle>Pilih 2 kepala pendamping</DialogTitle>
                    <DialogDescription>
                        Pilih tepat 2 karakter selain kepala asli. Ketiga kepala
                        harus bertahan selama 3 menit, lalu masukkan semuanya ke
                        lubang billiard di sudut dan tengah arena.
                    </DialogDescription>
                    <div className="head-breaker-support-list">
                        {characters
                            .filter(
                                (character) =>
                                    character.id !== selectedCharacterId,
                            )
                            .map((character) => {
                                const isSelected = supportCharacterIds.includes(
                                    character.id,
                                );
                                return (
                                    <button
                                        key={character.id}
                                        type="button"
                                        className={`head-breaker-support-choice ${
                                            isSelected ? 'is-selected' : ''
                                        }`}
                                        aria-pressed={isSelected}
                                        onClick={() =>
                                            toggleSupportCharacter(character.id)
                                        }
                                    >
                                        {character.imageUrl ? (
                                            <img
                                                src={character.imageUrl}
                                                alt=""
                                            />
                                        ) : (
                                            <span aria-hidden="true">🤣</span>
                                        )}
                                        <strong>{character.name}</strong>
                                    </button>
                                );
                            })}
                    </div>
                    <p className="head-breaker-support-status">
                        {supportCharacterIds.length}/
                        {LEVEL_3_SUPPORT_HEAD_COUNT} kepala dipilih
                    </p>
                    <button
                        type="button"
                        className="head-breaker-primary"
                        disabled={
                            supportCharacterIds.length !==
                            LEVEL_3_SUPPORT_HEAD_COUNT
                        }
                        onClick={confirmLevel3Selection}
                    >
                        Mulai Level 3
                    </button>
                </DialogContent>
            </Dialog>
            <Dialog
                open={mobilePanel === 'leaderboard'}
                onOpenChange={(open) =>
                    setMobilePanel(open ? 'leaderboard' : null)
                }
            >
                <DialogContent className="head-breaker-mobile-dialog">
                    <DialogTitle>Leaderboard Kapalo Batu</DialogTitle>
                    <DialogDescription>
                        Peringkat skor tertinggi peserta.
                    </DialogDescription>
                    <LeaderboardCard
                        leaderboard={leaderboardState}
                        movements={rankMovements}
                        error={leaderboardError}
                        page={leaderboardPage}
                        pageCount={leaderboardPageCount}
                        onPageChange={setLeaderboardPage}
                    />
                </DialogContent>
            </Dialog>
            <Dialog
                open={mobilePanel === 'character'}
                onOpenChange={(open) =>
                    setMobilePanel(open ? 'character' : null)
                }
            >
                <DialogContent className="head-breaker-mobile-dialog">
                    <DialogTitle>
                        {canManageCharacter
                            ? 'Karakter Kapalo Batu'
                            : 'Pilih karakter bola'}
                    </DialogTitle>
                    <DialogDescription>
                        {canManageCharacter
                            ? 'Pilih karakter untuk bolamu atau unggah karakter baru untuk peserta.'
                            : 'Pilih karakter yang akan menjadi bola permainanmu.'}
                    </DialogDescription>
                    <HeadCharacterSelector
                        characters={characters}
                        headImageUrl={characterImageUrl}
                        accessories={characterAccessories}
                        customAccessories={customAccessories}
                        savingAccessories={savingAccessories}
                        accessoryMessage={accessoryMessage}
                        selectedCharacterId={selectedCharacterId}
                        selectingCharacterId={selectingCharacterId}
                        deletingCharacterId={deletingCharacterId}
                        canManageCharacter={canManageCharacter}
                        message={characterSelectionMessage}
                        onSelect={selectCharacter}
                        onDelete={deleteCharacter}
                        onAccessoriesChange={setCharacterAccessories}
                        onSaveAccessories={saveCharacterAccessories}
                    />
                    {canManageCharacter && (
                        <HeadCharacterCard
                            headImageUrl={characterImageUrl}
                            previewUrl={previewUrl}
                            pendingHead={pendingHead}
                            processingPhoto={processingPhoto}
                            uploadingPhoto={uploadingPhoto}
                            message={photoMessage}
                            inputId="head-breaker-photo-mobile"
                            onChange={(event) => void choosePhoto(event)}
                            onUpload={uploadHead}
                        />
                    )}
                    {canManageCharacter && <HeadBreakerAccessoryAdminCard />}
                    {canManageCharacter && (
                        <RewardClaimsCard
                            claims={rewardClaims}
                            error={rewardFulfillmentError}
                            fulfillingClaimId={fulfillingClaimId}
                            onFulfill={fulfillReward}
                        />
                    )}
                    {canManageCharacter && (
                        <RewardOptionsAdminCard options={rewardOptions} />
                    )}
                    {canManageCharacter && (
                        <HeadBreakerCheatAdminCard enabled={cheatEnabled} />
                    )}
                    {canManageCharacter && (
                        <RescueQuestionsAdminCard questions={rescueQuestions} />
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
