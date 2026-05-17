import { useCallback, useEffect, useRef, useState } from "react";
import "./App.css";

const CANVAS_W = 960;
const CANVAS_H = 600;
const BALL_EMOJI = "⚽";

const WALL_BOUNCE = 1.08;
const MIN_WALL_SPEED = 6;

const LEVELS = [
  { target: 8, gravity: 0.28, bounceSpeed: 14, spinFactor: 11, ballRadius: 22 },
  { target: 12, gravity: 0.32, bounceSpeed: 14.5, spinFactor: 12, ballRadius: 22 },
  { target: 15, gravity: 0.36, bounceSpeed: 15, spinFactor: 12, ballRadius: 21 },
  { target: 18, gravity: 0.4, bounceSpeed: 15.5, spinFactor: 13, ballRadius: 21 },
  { target: 22, gravity: 0.44, bounceSpeed: 16, spinFactor: 13, ballRadius: 20 },
  { target: 26, gravity: 0.48, bounceSpeed: 16.5, spinFactor: 14, ballRadius: 20 },
  { target: 30, gravity: 0.52, bounceSpeed: 17, spinFactor: 14, ballRadius: 19 },
  { target: 35, gravity: 0.56, bounceSpeed: 17.5, spinFactor: 15, ballRadius: 19 },
];

const PADDLE = {
  width: 140,
  height: 16,
  y: CANVAS_H - 48,
  speed: 14,
};

const INITIAL_OVERLAY = {
  visible: true,
  title: "彈球不落地",
  desc: "移動底部平台把球彈回去<br />球掉下去就輸一條命，越後面越快！",
  btnText: "開始遊戲",
};

function getLevelConfig(levelIndex) {
  const idx = Math.min(levelIndex, LEVELS.length - 1);
  const base = LEVELS[idx];
  const extra = Math.max(0, levelIndex - LEVELS.length + 1);
  return {
    target: base.target + extra * 5,
    gravity: base.gravity + extra * 0.04,
    bounceSpeed: base.bounceSpeed + extra * 0.5,
    spinFactor: base.spinFactor + extra * 0.5,
    ballRadius: Math.max(16, base.ballRadius - extra * 0.5),
  };
}

function createInitialEngine() {
  return {
    state: "menu",
    levelIndex: 0,
    score: 0,
    lives: 3,
    bouncesThisLevel: 0,
    ball: null,
    paddleX: CANVAS_W / 2 - PADDLE.width / 2,
    keys: { left: false, right: false },
    lastTime: 0,
  };
}

export default function App() {
  const canvasRef = useRef(null);
  const engineRef = useRef(createInitialEngine());
  const rafRef = useRef(0);
  const toastTimerRef = useRef(0);

  const [level, setLevel] = useState(1);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [target, setTarget] = useState(8);
  const [progress, setProgress] = useState(0);
  const [overlay, setOverlay] = useState(INITIAL_OVERLAY);
  const [levelToast, setLevelToast] = useState(null);

  const syncHUD = useCallback(() => {
    const e = engineRef.current;
    const cfg = getLevelConfig(e.levelIndex);
    setLevel(e.levelIndex + 1);
    setScore(e.score);
    setLives(e.lives);
    setTarget(cfg.target);
    setProgress(Math.min(100, (e.bouncesThisLevel / cfg.target) * 100));
  }, []);

  const showOverlay = useCallback((title, desc, btnText) => {
    setOverlay({ visible: true, title, desc, btnText });
  }, []);

  const hideOverlay = useCallback(() => {
    setOverlay((o) => ({ ...o, visible: false }));
  }, []);

  const initBall = useCallback(() => {
    const e = engineRef.current;
    const cfg = getLevelConfig(e.levelIndex);
    const dir = Math.random() > 0.5 ? 1 : -1;
    e.ball = {
      x: CANVAS_W / 2,
      y: CANVAS_H * 0.35,
      vx: dir * 8,
      vy: -cfg.bounceSpeed * 0.85,
      r: cfg.ballRadius,
    };
  }, []);

  const startLevel = useCallback(() => {
    const e = engineRef.current;
    e.bouncesThisLevel = 0;
    initBall();
    syncHUD();
  }, [initBall, syncHUD]);

  const resetGame = useCallback(() => {
    engineRef.current = createInitialEngine();
    syncHUD();
  }, [syncHUD]);

  const showLevelToast = useCallback((text) => {
    setLevelToast(text);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setLevelToast(null), 2200);
  }, []);

  const completeLevel = useCallback(() => {
    const e = engineRef.current;
    e.score += 50 + e.levelIndex * 20;
    e.levelIndex++;
    e.bouncesThisLevel = 0;

    if (e.levelIndex >= LEVELS.length) {
      e.state = "victory";
      e.ball = null;
      showOverlay(
        "恭喜通關！",
        `你完成了所有關卡！<br />最終得分：<strong>${e.score}</strong>`,
        "再玩一次"
      );
      syncHUD();
      return;
    }

    showLevelToast(`第 ${e.levelIndex + 1} 關！`);
    syncHUD();
  }, [showOverlay, syncHUD, showLevelToast]);

  const loseLife = useCallback(() => {
    const e = engineRef.current;
    e.lives--;
    syncHUD();

    if (e.lives <= 0) {
      e.state = "gameover";
      e.ball = null;
      showOverlay(
        "遊戲結束",
        `最終得分：<strong>${e.score}</strong><br />到達第 ${e.levelIndex + 1} 關`,
        "再玩一次"
      );
    } else if (e.state === "playing") {
      initBall();
    }
  }, [showOverlay, syncHUD, initBall]);

  const onPaddleBounce = useCallback(() => {
    const e = engineRef.current;
    e.score += 10 + e.levelIndex * 2;
    e.bouncesThisLevel++;
    syncHUD();

    const cfg = getLevelConfig(e.levelIndex);
    if (e.bouncesThisLevel >= cfg.target) {
      completeLevel();
    }
  }, [syncHUD, completeLevel]);

  const handleStart = useCallback(() => {
    hideOverlay();
    resetGame();
    const e = engineRef.current;
    e.state = "playing";
    e.lastTime = performance.now();
    startLevel();
  }, [hideOverlay, resetGame, startLevel]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");

    const setPaddleFromClientX = (clientX) => {
      const e = engineRef.current;
      if (e.state !== "playing") return;
      const rect = canvas.getBoundingClientRect();
      const scaleX = CANVAS_W / rect.width;
      const x = (clientX - rect.left) * scaleX;
      e.paddleX = x - PADDLE.width / 2;
      e.paddleX = Math.max(0, Math.min(CANVAS_W - PADDLE.width, e.paddleX));
    };

    const onMouseMove = (ev) => setPaddleFromClientX(ev.clientX);
    const onTouchMove = (ev) => {
      ev.preventDefault();
      if (ev.touches[0]) setPaddleFromClientX(ev.touches[0].clientX);
    };
    const onKeyDown = (ev) => {
      const e = engineRef.current;
      if (ev.key === "ArrowLeft" || ev.key === "a") e.keys.left = true;
      if (ev.key === "ArrowRight" || ev.key === "d") e.keys.right = true;
    };
    const onKeyUp = (ev) => {
      const e = engineRef.current;
      if (ev.key === "ArrowLeft" || ev.key === "a") e.keys.left = false;
      if (ev.key === "ArrowRight" || ev.key === "d") e.keys.right = false;
    };

    canvas.addEventListener("mousemove", onMouseMove);
    canvas.addEventListener("touchmove", onTouchMove, { passive: false });
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);

    const updatePhysics = (e, dt) => {
      const b = e.ball;
      if (!b || e.state !== "playing") return;

      const cfg = getLevelConfig(e.levelIndex);
      const scale = dt * 60;

      b.vy += cfg.gravity * scale;
      b.x += b.vx * scale;
      b.y += b.vy * scale;

      if (b.x - b.r < 0) {
        b.x = b.r;
        b.vx = Math.max(Math.abs(b.vx) * WALL_BOUNCE, MIN_WALL_SPEED);
      } else if (b.x + b.r > CANVAS_W) {
        b.x = CANVAS_W - b.r;
        b.vx = -Math.max(Math.abs(b.vx) * WALL_BOUNCE, MIN_WALL_SPEED);
      }

      if (b.y - b.r < 0) {
        b.y = b.r;
        b.vy = Math.max(Math.abs(b.vy) * WALL_BOUNCE, cfg.bounceSpeed * 0.5);
      }

      const paddleTop = PADDLE.y;
      const paddleBottom = PADDLE.y + PADDLE.height;
      const prevBottom = b.y + b.r - b.vy * scale;

      if (
        b.vy > 0 &&
        b.y + b.r >= paddleTop &&
        prevBottom <= paddleBottom &&
        b.x >= e.paddleX - b.r &&
        b.x <= e.paddleX + PADDLE.width + b.r
      ) {
        b.y = paddleTop - b.r;
        const hitPos = (b.x - (e.paddleX + PADDLE.width / 2)) / (PADDLE.width / 2);
        b.vy = -cfg.bounceSpeed;
        b.vx += hitPos * cfg.spinFactor;
        b.vx = Math.max(-20, Math.min(20, b.vx));
        onPaddleBounce();
      }

      if (b.y - b.r > CANVAS_H) {
        loseLife();
      }
    };

    const drawBackground = (e) => {
      ctx.fillStyle = "#1a1928";
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.strokeStyle = "rgba(255,255,255,0.03)";
      ctx.lineWidth = 1;
      for (let y = 0; y < CANVAS_H; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(CANVAS_W, y);
        ctx.stroke();
      }
    };

    const drawPaddle = (e) => {
      const x = e.paddleX;
      const y = PADDLE.y;
      const grd = ctx.createLinearGradient(x, y, x + PADDLE.width, y);
      grd.addColorStop(0, "#7f5af0");
      grd.addColorStop(1, "#6246ea");
      ctx.fillStyle = grd;
      ctx.shadowColor = "rgba(127, 90, 240, 0.6)";
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.roundRect(x, y, PADDLE.width, PADDLE.height, 7);
      ctx.fill();
      ctx.shadowBlur = 0;
    };

    const drawBall = (b) => {
      ctx.font = `${b.r * 2}px serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(BALL_EMOJI, b.x, b.y);
    };

    const loop = (now) => {
      const e = engineRef.current;
      const dt = Math.min((now - e.lastTime) / 1000, 0.05);
      e.lastTime = now;

      if (e.state === "playing") {
        if (e.keys.left) e.paddleX -= PADDLE.speed;
        if (e.keys.right) e.paddleX += PADDLE.speed;
        e.paddleX = Math.max(0, Math.min(CANVAS_W - PADDLE.width, e.paddleX));
        updatePhysics(e, dt);
      }

      drawBackground(e);
      if (e.ball) drawBall(e.ball);
      drawPaddle(e);

      rafRef.current = requestAnimationFrame(loop);
    };

    engineRef.current.lastTime = performance.now();
    rafRef.current = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafRef.current);
      canvas.removeEventListener("mousemove", onMouseMove);
      canvas.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup", onKeyUp);
    };
  }, [onPaddleBounce, loseLife]);

  useEffect(() => () => clearTimeout(toastTimerRef.current), []);

  const livesDisplay = "❤️".repeat(lives) + "🖤".repeat(3 - lives);

  return (
    <div className="app">
      <div className="bg-glow bg-glow--1" />
      <div className="bg-glow bg-glow--2" />

      <div className="game-wrapper">
        <header className="hud">
          <div className="hud-item">
            <span className="hud-label">關卡</span>
            <span className="hud-value">{level}</span>
          </div>
          <div className="hud-item hud-item--center">
            <span className="hud-label">得分</span>
            <span className="hud-value">{score}</span>
          </div>
          <div className="hud-item">
            <span className="hud-label">生命</span>
            <span className="hud-value lives">{livesDisplay}</span>
          </div>
        </header>

        <div className="progress-bar">
          <div className="progress-fill" style={{ width: `${progress}%` }} />
        </div>
        <p className="progress-hint">
          本關目標：彈 <span>{target}</span> 次
        </p>

        {levelToast && <p className="level-toast">{levelToast}</p>}

        <canvas
          ref={canvasRef}
          className="game-canvas"
          width={CANVAS_W}
          height={CANVAS_H}
          aria-label="彈球遊戲畫布"
        />

        {overlay.visible && (
          <div className="overlay">
            <div className="overlay-card">
              <h1>{overlay.title}</h1>
              <p dangerouslySetInnerHTML={{ __html: overlay.desc }} />
              <button type="button" className="btn" onClick={handleStart}>
                {overlay.btnText}
              </button>
            </div>
          </div>
        )}
      </div>

      <p className="hint">← → 方向鍵 · 滑鼠 · 觸控</p>
    </div>
  );
}
