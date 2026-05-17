import { useCallback, useEffect, useRef, useState } from "react";
import "./App.css";

const CANVAS_W = 480;
const CANVAS_H = 640;
const BALL_EMOJI = "⚽";

const LEVELS = [
  { target: 8, gravity: 0.38, bounceSpeed: 12, spinFactor: 9, ballRadius: 22 },
  { target: 12, gravity: 0.42, bounceSpeed: 12.5, spinFactor: 10, ballRadius: 22 },
  { target: 15, gravity: 0.46, bounceSpeed: 13, spinFactor: 10, ballRadius: 21 },
  { target: 18, gravity: 0.5, bounceSpeed: 13.5, spinFactor: 11, ballRadius: 21 },
  { target: 22, gravity: 0.55, bounceSpeed: 14, spinFactor: 11, ballRadius: 20 },
  { target: 26, gravity: 0.6, bounceSpeed: 14.5, spinFactor: 12, ballRadius: 20 },
  { target: 30, gravity: 0.66, bounceSpeed: 15, spinFactor: 12, ballRadius: 19 },
  { target: 35, gravity: 0.72, bounceSpeed: 15.5, spinFactor: 13, ballRadius: 19 },
];

const PADDLE = {
  width: 100,
  height: 14,
  y: CANVAS_H - 40,
  speed: 10,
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
    flashAlpha: 0,
    flashColor: [107, 203, 119],
    levelCompleteTimer: 0,
  };
}

export default function App() {
  const canvasRef = useRef(null);
  const engineRef = useRef(createInitialEngine());
  const rafRef = useRef(0);

  const [level, setLevel] = useState(1);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [target, setTarget] = useState(8);
  const [progress, setProgress] = useState(0);
  const [overlay, setOverlay] = useState(INITIAL_OVERLAY);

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
      vx: dir * 5,
      vy: -cfg.bounceSpeed * 0.7,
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

  const completeLevel = useCallback(() => {
    const e = engineRef.current;
    e.state = "levelComplete";
    e.levelCompleteTimer = 1800;
    e.score += 50 + e.levelIndex * 20;
    syncHUD();
  }, [syncHUD]);

  const advanceLevel = useCallback(() => {
    const e = engineRef.current;
    e.levelIndex++;
    if (e.levelIndex >= LEVELS.length) {
      e.state = "victory";
      showOverlay(
        "恭喜通關！",
        `你完成了所有關卡！<br />最終得分：<strong>${e.score}</strong>`,
        "再玩一次"
      );
      return;
    }
    startLevel();
    e.state = "playing";
  }, [showOverlay, startLevel]);

  const loseLife = useCallback(() => {
    const e = engineRef.current;
    e.lives--;
    e.flashAlpha = 0.35;
    e.flashColor = [255, 107, 107];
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

  const onBounce = useCallback(() => {
    const e = engineRef.current;
    e.score += 10 + e.levelIndex * 2;
    e.bouncesThisLevel++;
    e.flashAlpha = 0.2;
    e.flashColor = [107, 203, 119];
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
      if (e.state !== "playing" && e.state !== "levelComplete") return;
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
        b.vx = Math.abs(b.vx);
      } else if (b.x + b.r > CANVAS_W) {
        b.x = CANVAS_W - b.r;
        b.vx = -Math.abs(b.vx);
      }

      if (b.y - b.r < 0) {
        b.y = b.r;
        b.vy = Math.abs(b.vy);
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
        b.vx = Math.max(-14, Math.min(14, b.vx));
        onBounce();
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
      if (e.flashAlpha > 0) {
        const [r, g, b] = e.flashColor;
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${e.flashAlpha})`;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
        e.flashAlpha -= 0.04;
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

    const drawLevelBanner = (e) => {
      if (e.state !== "levelComplete") return;
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffd93d";
      ctx.font = "900 36px 'Noto Sans TC', sans-serif";
      ctx.fillText(`第 ${e.levelIndex + 1} 關完成！`, CANVAS_W / 2, CANVAS_H / 2 - 10);
      ctx.fillStyle = "#a7a9be";
      ctx.font = "400 16px 'Noto Sans TC', sans-serif";
      ctx.fillText("準備下一關…", CANVAS_W / 2, CANVAS_H / 2 + 28);
      ctx.restore();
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
      } else if (e.state === "levelComplete") {
        e.levelCompleteTimer -= dt * 1000;
        if (e.levelCompleteTimer <= 0) advanceLevel();
      }

      drawBackground(e);
      if (e.ball) drawBall(e.ball);
      drawPaddle(e);
      drawLevelBanner(e);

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
  }, [onBounce, loseLife, advanceLevel]);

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
