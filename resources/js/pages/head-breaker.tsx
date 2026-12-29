import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    ArrowUpRight,
    Gamepad2,
    LogOut,
    MoveHorizontal,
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
    type ChangeEvent,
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
    name: string;
    score: number;
    headImageUrl: string | null;
};

type HeadCharacter = {
    id: number;
    name: string;
    imageUrl: string;
};

type Props = {
    bestScore: number;
    canManageCharacter: boolean;
    characters: HeadCharacter[];
    headImageUrl: string | null;
    leaderboard: LeaderboardEntry[];
    selectedCharacterId: number | null;
};

const GAME_WIDTH = 900;
const GAME_HEIGHT = 500;
const POINTS_PER_DIFFICULTY_LEVEL = 50;
const SPEED_INCREASE_PER_LEVEL = 0.1;
const PADDLE_SHRINK_PER_LEVEL = 0.08;
const MIN_PADDLE_WIDTH_RATIO = 0.4;
const BALL_SPLIT_COUNTS = [3, 5, 10] as const;

function getPaddleWidth(gameWidth: number, score: number): number {
    const baseWidth = Math.min(
        gameWidth * 0.52,
        Math.max(110, gameWidth * 0.165),
    );
    const difficultyLevel = Math.floor(
        score / POINTS_PER_DIFFICULTY_LEVEL,
    );

    return Math.max(
        baseWidth * MIN_PADDLE_WIDTH_RATIO,
        baseWidth * (1 - difficultyLevel * PADDLE_SHRINK_PER_LEVEL),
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
                'name' in entry &&
                typeof entry.name === 'string' &&
                'score' in entry &&
                typeof entry.score === 'number' &&
                'headImageUrl' in entry &&
                (typeof entry.headImageUrl === 'string' ||
                    entry.headImageUrl === null),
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

function isLiveGameData(
    value: unknown,
): value is {
    characters: HeadCharacter[];
    leaderboard: LeaderboardEntry[];
    headImageUrl: string | null;
    selectedCharacterId: number | null;
} {
    return (
        typeof value === 'object' &&
        value !== null &&
        'characters' in value &&
        isHeadCharacterList(value.characters) &&
        'leaderboard' in value &&
        isLeaderboard(value.leaderboard) &&
        'headImageUrl' in value &&
        (typeof value.headImageUrl === 'string' || value.headImageUrl === null) &&
        'selectedCharacterId' in value &&
        (typeof value.selectedCharacterId === 'number' ||
            value.selectedCharacterId === null)
    );
}

async function cropHead(file: File): Promise<File> {
    const source = await createImageBitmap(file);
    const cropSize = Math.min(source.width, source.height);
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 384;
    const context = canvas.getContext('2d');

    if (!context) {
        source.close();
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
        source.close();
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
};

type GameAudio = {
    context: AudioContext;
    musicGain: GainNode;
    effectsGain: GainNode;
    musicInterval: number | null;
    musicStep: number;
    lastBounceAt: number;
};

function createGameAudio(): GameAudio {
    const context = new window.AudioContext();
    const musicGain = context.createGain();
    const effectsGain = context.createGain();
    musicGain.gain.value = 0;
    effectsGain.gain.value = 0;
    musicGain.connect(context.destination);
    effectsGain.connect(context.destination);

    return {
        context,
        musicGain,
        effectsGain,
        musicInterval: null,
        musicStep: 0,
        lastBounceAt: 0,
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
    if (audio.musicInterval !== null) return;

    const melody = [
        392, 493.88, 587.33, 493.88, 440, 523.25, 659.25, 523.25,
    ];
    const bass = [98, 110, 130.81, 146.83];
    audio.musicGain.gain.setTargetAtTime(
        0.4,
        audio.context.currentTime,
        0.15,
    );

    const playStep = () => {
        const step = audio.musicStep;
        playTone(
            audio,
            audio.musicGain,
            melody[step] ?? melody[0],
            0.3,
            0.24,
            'triangle',
        );
        if (step % 2 === 0) {
            playTone(
                audio,
                audio.musicGain,
                bass[Math.floor(step / 2) % bass.length] ?? bass[0],
                0.48,
                0.28,
                'sine',
            );
        }
        audio.musicStep = (step + 1) % melody.length;
    };

    playStep();
    audio.musicInterval = window.setInterval(playStep, 380);
}

function stopBackgroundMusic(audio: GameAudio) {
    if (audio.musicInterval !== null) {
        window.clearInterval(audio.musicInterval);
        audio.musicInterval = null;
    }
    audio.musicGain.gain.setTargetAtTime(
        0.0001,
        audio.context.currentTime,
        0.05,
    );
}

function playPaddleBounce(audio: GameAudio) {
    const now = audio.context.currentTime;
    if (now - audio.lastBounceAt < 0.06) return;
    audio.lastBounceAt = now;
    playTone(
        audio,
        audio.effectsGain,
        390 + Math.random() * 180,
        0.09,
        0.38,
        'sine',
    );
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
        samples[index] =
            (Math.random() * 2 - 1) * (1 - index / sampleCount);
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
    headImageUrl,
    characters,
    selectedCharacterId,
    onGameOver,
    onScoreChange,
    onPaddleBounce,
    onExplosion,
}: {
    playing: boolean;
    headImageUrl: string | null;
    characters: HeadCharacter[];
    selectedCharacterId: number | null;
    onGameOver: (score: number) => void;
    onScoreChange: (score: number) => void;
    onPaddleBounce: () => void;
    onExplosion: () => void;
}) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const onGameOverRef = useRef(onGameOver);
    const onScoreChangeRef = useRef(onScoreChange);
    const onPaddleBounceRef = useRef(onPaddleBounce);
    const onExplosionRef = useRef(onExplosion);
    const headImageRef = useRef<HTMLImageElement | null>(null);
    const bonusHeadImagesRef = useRef<HTMLImageElement[]>([]);

    onGameOverRef.current = onGameOver;
    onScoreChangeRef.current = onScoreChange;
    onPaddleBounceRef.current = onPaddleBounce;
    onExplosionRef.current = onExplosion;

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
        if (!playing) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const context = canvas.getContext('2d');
        if (!context) return;
        const gameCanvas = canvas;
        const ctx = context;
        const bounds = gameCanvas.getBoundingClientRect();
        let gameWidth = bounds.width || GAME_WIDTH;
        let gameHeight = bounds.height || GAME_HEIGHT;
        let ballRadius = Math.max(20, Math.min(28, gameWidth * 0.031));
        let paddleWidth = getPaddleWidth(gameWidth, 0);
        let paddleHeight = Math.max(12, Math.min(16, gameWidth * 0.018));
        let paddleY =
            gameHeight - paddleHeight - Math.max(16, gameHeight * 0.035);

        let ratio = Math.min(window.devicePixelRatio || 1, 2);
        gameCanvas.width = Math.round(gameWidth * ratio);
        gameCanvas.height = Math.round(gameHeight * ratio);
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

        const state: {
            balls: GameBall[];
            score: number;
            paddleX: number;
        } = {
            balls: [
                {
                    x: gameWidth / 2,
                    y: gameHeight * 0.36,
                    vx: gameWidth * 0.21,
                    vy: gameWidth * 0.23,
                    rotation: 0,
                    rotationDirection: 1,
                    isPlayerBall: true,
                    image: null,
                },
            ],
            score: 0,
            paddleX: gameWidth / 2,
        };
        const bombRadius = 18;
        const bomb = {
            x: gameWidth / 2,
            y: Math.max(42, ballRadius + 18),
            active: false,
            hasSpawned: false,
        };

        function placeBomb() {
            const minX = bombRadius + 8;
            const maxX = Math.max(minX, gameWidth - bombRadius - 8);
            const minY = bombRadius + 8;
            const maxY = Math.max(minY, paddleY - bombRadius - 8);
            bomb.x = minX + Math.random() * (maxX - minX);
            bomb.y = minY + Math.random() * (maxY - minY);
            bomb.active = true;
            bomb.hasSpawned = true;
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
            ballRadius = Math.max(20, Math.min(28, gameWidth * 0.031));
            paddleWidth = getPaddleWidth(gameWidth, state.score);
            paddleHeight = Math.max(12, Math.min(16, gameWidth * 0.018));
            paddleY =
                gameHeight - paddleHeight - Math.max(16, gameHeight * 0.035);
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
            ratio = Math.min(window.devicePixelRatio || 1, 2);
            gameCanvas.width = Math.round(gameWidth * ratio);
            gameCanvas.height = Math.round(gameHeight * ratio);
            ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        }

        const keys = new Set<string>();
        let animationFrame = 0;
        let previousTime: number | null = null;
        let elapsedGameTime = 0;
        const resizeObserver = new ResizeObserver(resizeGame);

        function movePaddle(event: PointerEvent) {
            const bounds = gameCanvas.getBoundingClientRect();
            if (bounds.width === 0) return;
            const x =
                ((event.clientX - bounds.left) / bounds.width) * gameWidth;
            state.paddleX = Math.max(
                paddleWidth / 2,
                Math.min(gameWidth - paddleWidth / 2, x),
            );
        }

        function keyDown(event: KeyboardEvent) {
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

            ctx.strokeStyle = 'rgba(255,255,255,0.07)';
            ctx.lineWidth = 1;
            for (let x = 40; x < gameWidth; x += 60) {
                for (let y = 40; y < gameHeight; y += 60) {
                    ctx.beginPath();
                    ctx.arc(x, y, 1.5, 0, Math.PI * 2);
                    ctx.stroke();
                }
            }

            if (bomb.active) {
                ctx.save();
                ctx.font = '28px sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('💣', bomb.x, bomb.y);
                ctx.restore();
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
                const headImage = ball.isPlayerBall
                    ? headImageRef.current
                    : ball.image;
                if (headImage?.complete && headImage.naturalWidth > 0) {
                    ctx.drawImage(
                        headImage,
                        -ballRadius,
                        -ballRadius,
                        ballRadius * 2,
                        ballRadius * 2,
                    );
                } else {
                    ctx.fillStyle = '#473323';
                    ctx.font = '36px sans-serif';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText('🤣', 0, 1);
                }
                ctx.restore();
            });
        }

        function frame(time: number) {
            const elapsed =
                previousTime === null
                    ? 0
                    : Math.min((time - previousTime) / 1000, 0.035);
            previousTime = time;
            elapsedGameTime += elapsed;

            const movingLeft = keys.has('arrowleft') || keys.has('a');
            const movingRight = keys.has('arrowright') || keys.has('d');
            if (movingLeft !== movingRight) {
                state.paddleX += (movingRight ? 1 : -1) * 620 * elapsed;
            }
            state.paddleX = Math.max(
                paddleWidth / 2,
                Math.min(gameWidth - paddleWidth / 2, state.paddleX),
            );

            const difficultyLevel = Math.floor(
                state.score / POINTS_PER_DIFFICULTY_LEVEL,
            );
            const baseSpeed = Math.max(
                150,
                gameWidth * 0.32 + elapsedGameTime * gameWidth * 0.0133,
            );
            const speed = Math.min(
                gameWidth * 0.88,
                baseSpeed * (1 + difficultyLevel * SPEED_INCREASE_PER_LEVEL),
            );
            const survivingBalls: GameBall[] = [];
            const spawnedBalls: GameBall[] = [];
            let playerBallFell = false;
            let scoreChanged = false;

            for (const ball of state.balls) {
                const currentSpeed = Math.hypot(ball.vx, ball.vy) || 1;
                ball.vx = (ball.vx / currentSpeed) * speed;
                ball.vy = (ball.vy / currentSpeed) * speed;
                const previousY = ball.y;
                ball.x += ball.vx * elapsed;
                ball.y += ball.vy * elapsed;

                if (ball.x < ballRadius) {
                    ball.x = ballRadius;
                    ball.vx = Math.abs(ball.vx);
                    ball.rotationDirection *= -1;
                } else if (ball.x > gameWidth - ballRadius) {
                    ball.x = gameWidth - ballRadius;
                    ball.vx = -Math.abs(ball.vx);
                    ball.rotationDirection *= -1;
                }
                if (ball.y < ballRadius) {
                    ball.y = ballRadius;
                    ball.vy = Math.abs(ball.vy);
                    ball.rotationDirection *= -1;
                }

                if (
                    bomb.active &&
                    Math.hypot(ball.x - bomb.x, ball.y - bomb.y) <=
                        ballRadius + bombRadius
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
                            x: ball.x + Math.cos(angle) * ballRadius * 0.6,
                            y: ball.y + Math.sin(angle) * ballRadius * 0.6,
                            vx: Math.cos(angle) * speed,
                            vy: Math.sin(angle) * speed,
                            rotation: Math.random() * Math.PI * 2,
                            rotationDirection:
                                Math.random() < 0.5 ? -1 : 1,
                            isPlayerBall: false,
                            image,
                        });
                    }
                }

                const withinPaddle =
                    ball.x + ballRadius >=
                        state.paddleX - paddleWidth / 2 &&
                    ball.x - ballRadius <=
                        state.paddleX + paddleWidth / 2;
                if (
                    ball.vy > 0 &&
                    previousY + ballRadius <= paddleY &&
                    ball.y + ballRadius >= paddleY &&
                    withinPaddle
                ) {
                    ball.y = paddleY - ballRadius;
                    const impact =
                        (ball.x - state.paddleX) / (paddleWidth / 2);
                    const angle = Math.max(-1, Math.min(1, impact)) * 1.05;
                    ball.vx = Math.sin(angle) * speed;
                    ball.vy = -Math.cos(angle) * speed;
                    ball.rotationDirection *= -1;
                    state.score += 10;
                    paddleWidth = getPaddleWidth(gameWidth, state.score);
                    onPaddleBounceRef.current();
                    state.paddleX = Math.max(
                        paddleWidth / 2,
                        Math.min(gameWidth - paddleWidth / 2, state.paddleX),
                    );
                    scoreChanged = true;
                }

                ball.rotation =
                    (ball.rotation +
                        (ball.rotationDirection * speed * elapsed) /
                            (ballRadius * 1.8)) %
                    (Math.PI * 2);

                if (ball.y - ballRadius > gameHeight) {
                    if (ball.isPlayerBall) {
                        playerBallFell = true;
                        break;
                    }
                    continue;
                }
                survivingBalls.push(ball);
            }

            if (playerBallFell) {
                if (scoreChanged) onScoreChangeRef.current(state.score);
                onGameOverRef.current(state.score);
                return;
            }

            state.balls = [...survivingBalls, ...spawnedBalls];
            if (!bomb.active) {
                const shouldSpawn = bomb.hasSpawned
                    ? state.balls.length <= 2
                    : state.score >= 50;
                if (shouldSpawn) placeBomb();
            }
            if (scoreChanged) onScoreChangeRef.current(state.score);
            draw();
            animationFrame = window.requestAnimationFrame(frame);
        }

        gameCanvas.addEventListener('pointermove', movePaddle);
        window.addEventListener('keydown', keyDown);
        window.addEventListener('keyup', keyUp);
        window.addEventListener('blur', clearKeys);
        document.addEventListener('visibilitychange', clearKeys);
        resizeObserver.observe(gameCanvas);
        draw();
        animationFrame = window.requestAnimationFrame(frame);

        return () => {
            gameCanvas.removeEventListener('pointermove', movePaddle);
            window.removeEventListener('keydown', keyDown);
            window.removeEventListener('keyup', keyUp);
            window.removeEventListener('blur', clearKeys);
            document.removeEventListener('visibilitychange', clearKeys);
            resizeObserver.disconnect();
            window.cancelAnimationFrame(animationFrame);
        };
    }, [playing]);

    return (
        <canvas
            ref={canvasRef}
            className="head-breaker-canvas"
            width={GAME_WIDTH}
            height={GAME_HEIGHT}
            aria-label="Arena Head Breaker. Gerakkan paddle dengan tombol panah atau geser di arena."
        />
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
                    <span className="head-breaker-overline">
                        KHUSUS ADMIN
                    </span>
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
                Unggah karakter baru untuk ditambahkan ke pilihan semua
                pemain. PNG transparan mempertahankan bentuknya; JPG/WEBP
                dicrop bulat.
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

function HeadCharacterSelector({
    characters,
    selectedCharacterId,
    selectingCharacterId,
    deletingCharacterId,
    canManageCharacter,
    message,
    onSelect,
    onDelete,
}: {
    characters: HeadCharacter[];
    selectedCharacterId: number | null;
    selectingCharacterId: number | null;
    deletingCharacterId: number | null;
    canManageCharacter: boolean;
    message: string;
    onSelect: (characterId: number) => void;
    onDelete: (character: HeadCharacter) => void;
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
                        const isSelected =
                            character.id === selectedCharacterId;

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
                                        <img
                                            src={character.imageUrl}
                                            alt=""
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
        </section>
    );
}

function LeaderboardHead({ imageUrl }: { imageUrl: string | null }) {
    const [imageFailed, setImageFailed] = useState(false);
    useEffect(() => setImageFailed(false), [imageUrl]);

    if (!imageUrl || imageFailed) {
        return <span aria-hidden="true">🤣</span>;
    }

    return <img src={imageUrl} alt="" onError={() => setImageFailed(true)} />;
}

function LeaderboardCard({
    leaderboard,
    error,
}: {
    leaderboard: LeaderboardEntry[];
    error: string;
}) {
    return (
        <section className="head-breaker-card head-breaker-leaderboard">
            <div className="head-breaker-card-heading">
                <div>
                    <span className="head-breaker-overline">TOP 10</span>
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
                    {leaderboard.map((entry) => (
                        <li key={entry.rank}>
                            <span className="head-breaker-rank">
                                {entry.rank <= 3
                                    ? ['🥇', '🥈', '🥉'][entry.rank - 1]
                                    : entry.rank}
                            </span>
                            <span className="head-breaker-player-head">
                                <LeaderboardHead
                                    imageUrl={entry.headImageUrl}
                                />
                            </span>
                            <span className="head-breaker-player-name">
                                {entry.name}
                            </span>
                            <strong>{entry.score}</strong>
                        </li>
                    ))}
                </ol>
            )}
            {error && (
                <p className="head-breaker-message" role="status">
                    {error}
                </p>
            )}
        </section>
    );
}

export default function HeadBreaker({
    bestScore,
    canManageCharacter,
    characters: initialCharacters,
    headImageUrl,
    leaderboard,
    selectedCharacterId: initialSelectedCharacterId,
}: Props) {
    const { auth } = usePage().props;
    const [playing, setPlaying] = useState(false);
    const [soundEnabled, setSoundEnabled] = useState(true);
    const [soundMessage, setSoundMessage] = useState('');
    const [finished, setFinished] = useState(false);
    const [score, setScore] = useState(0);
    const [savingScore, setSavingScore] = useState(false);
    const [scoreMessage, setScoreMessage] = useState('');
    const [scoreSaved, setScoreSaved] = useState(false);
    const [pendingHead, setPendingHead] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [processingPhoto, setProcessingPhoto] = useState(false);
    const [uploadingPhoto, setUploadingPhoto] = useState(false);
    const [photoMessage, setPhotoMessage] = useState('');
    const [leaderboardError, setLeaderboardError] = useState('');
    const [characterImageUrl, setCharacterImageUrl] = useState(headImageUrl);
    const [characters, setCharacters] = useState(initialCharacters);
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

    useEffect(() => setCharacterImageUrl(headImageUrl), [headImageUrl]);
    useEffect(() => setCharacters(initialCharacters), [initialCharacters]);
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
        console.error('Audio Head Breaker gagal diputar:', error);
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
        if (playing) enableGameAudio(audio);
    }

    function handlePaddleBounce() {
        const audio = gameAudioRef.current;
        if (soundEnabledRef.current && audio) playPaddleBounce(audio);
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
                        errors.character_id ??
                            'Karakter bola gagal diganti.',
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
            setScore(finalScore);
            setFinished(true);
            setPlaying(false);
            saveScore(finalScore);
        },
        [saveScore],
    );

    const [leaderboardState, setLeaderboardState] = useState(leaderboard);
    useEffect(() => setLeaderboardState(leaderboard), [leaderboard]);
    useEffect(() => {
        let controller: AbortController | null = null;
        async function refreshLeaderboard() {
            controller?.abort();
            const request = new AbortController();
            controller = request;
            try {
                const response = await fetch('/head-breaker/leaderboard', {
                    headers: { Accept: 'application/json' },
                    cache: 'no-store',
                    signal: request.signal,
                });
                if (!response.ok) {
                    throw new Error('Leaderboard belum dapat diperbarui.');
                }
                const data: unknown = await response.json();
                if (!isLiveGameData(data)) {
                    throw new Error('Data game belum valid.');
                }
                if (!request.signal.aborted) {
                    setLeaderboardState(data.leaderboard);
                    setCharacters(data.characters);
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
        const timer = window.setInterval(
            () => void refreshLeaderboard(),
            15_000,
        );
        return () => {
            controller?.abort();
            window.clearInterval(timer);
        };
    }, []);

    function startGame() {
        startGameAudio();
        setScore(0);
        setScoreMessage('');
        setScoreSaved(false);
        setFinished(false);
        setPlaying(true);
    }

    return (
        <div className="trip-dashboard head-breaker-page">
            <Head title="Head Breaker" />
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
                    <strong>Head Breaker</strong>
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
                        <h1>Head Breaker</h1>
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
                                <div className="head-breaker-best-score">
                                    <Trophy size={18} />
                                    <span>
                                        Rekor terbaik
                                        <strong>{bestScore}</strong>
                                    </span>
                                </div>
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
                                    headImageUrl={characterImageUrl}
                                    characters={characters}
                                    selectedCharacterId={selectedCharacterId}
                                    onGameOver={gameOver}
                                    onScoreChange={setScore}
                                    onPaddleBounce={handlePaddleBounce}
                                    onExplosion={handleExplosion}
                                />
                                {!playing && (
                                    <div className="head-breaker-overlay">
                                        <div className="head-breaker-overlay-card">
                                            <span className="head-breaker-overlay-icon">
                                                {finished ? '😵' : '🤣'}
                                            </span>
                                            <h2>
                                                {finished
                                                    ? 'Kepalanya jatuh!'
                                                    : 'Siap main?'}
                                            </h2>
                                            <p>
                                                {finished
                                                    ? `Skor kamu ${score}. Coba bertahan lebih lama!`
                                                    : 'Tahan kepala tetap di udara dan kumpulkan skor.'}
                                            </p>
                                            <button
                                                className="head-breaker-primary"
                                                type="button"
                                                onClick={startGame}
                                                disabled={
                                                    savingScore ||
                                                    (finished &&
                                                        !scoreSaved &&
                                                        scoreMessage !== '')
                                                }
                                            >
                                                <RotateCcw size={17} />
                                                {finished
                                                    ? 'Main lagi'
                                                    : 'Mulai main'}
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="head-breaker-controls">
                                <MoveHorizontal size={18} />
                                <span>
                                    Geser paddle dengan mouse/touch atau tombol
                                    panah kiri dan kanan.
                                </span>
                            </div>
                            <p className="head-breaker-challenge">
                                Jika bola lu kena bom, lu harus pertahankan bola
                                lu yang asli yaa !!
                            </p>
                            {soundMessage && (
                                <p
                                    className="head-breaker-message"
                                    role="status"
                                >
                                    {soundMessage}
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
                                selectedCharacterId={selectedCharacterId}
                                selectingCharacterId={selectingCharacterId}
                                deletingCharacterId={deletingCharacterId}
                                canManageCharacter={canManageCharacter}
                                message={characterSelectionMessage}
                                onSelect={selectCharacter}
                                onDelete={deleteCharacter}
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
                            <LeaderboardCard
                                leaderboard={leaderboardState}
                                error={leaderboardError}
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
                open={mobilePanel === 'leaderboard'}
                onOpenChange={(open) =>
                    setMobilePanel(open ? 'leaderboard' : null)
                }
            >
                <DialogContent
                    className="head-breaker-mobile-dialog"
                >
                    <DialogTitle>Leaderboard Head Breaker</DialogTitle>
                    <DialogDescription>
                        Peringkat sepuluh skor tertinggi peserta.
                    </DialogDescription>
                    <LeaderboardCard
                        leaderboard={leaderboardState}
                        error={leaderboardError}
                    />
                </DialogContent>
            </Dialog>
            <Dialog
                open={mobilePanel === 'character'}
                onOpenChange={(open) =>
                    setMobilePanel(open ? 'character' : null)
                }
            >
                <DialogContent
                    className="head-breaker-mobile-dialog"
                >
                    <DialogTitle>
                        {canManageCharacter
                            ? 'Karakter Head Breaker'
                            : 'Pilih karakter bola'}
                    </DialogTitle>
                    <DialogDescription>
                        {canManageCharacter
                            ? 'Pilih karakter untuk bolamu atau unggah karakter baru untuk peserta.'
                            : 'Pilih karakter yang akan menjadi bola permainanmu.'}
                    </DialogDescription>
                    <HeadCharacterSelector
                        characters={characters}
                        selectedCharacterId={selectedCharacterId}
                        selectingCharacterId={selectingCharacterId}
                        deletingCharacterId={deletingCharacterId}
                        canManageCharacter={canManageCharacter}
                        message={characterSelectionMessage}
                        onSelect={selectCharacter}
                        onDelete={deleteCharacter}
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
                </DialogContent>
            </Dialog>
        </div>
    );
}
