import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

type Position = {
  x: number;
  y: number;
};

type Enemy = Position & {
  dx: number;
  dy: number;
};

type CollectBurst = Position & {
  id: number;
};

type GameSceneProps = {
  player: Position;
  coin: Position;
  enemies: Enemy[];
  gameOver: boolean;
  collectBurst: CollectBurst | null;
};

const GAME_WIDTH = 700;
const GAME_HEIGHT = 420;
const PLAYER_SIZE = 42;
const COIN_SIZE = 34;
const ENEMY_SIZE = 38;
const PLAYER_SPEED = 245;
const ENEMY_SPEED_MULTIPLIER = 1.03;

const INITIAL_ENEMIES: Enemy[] = [
  { x: 80, y: 80, dx: 135, dy: 95 },
  { x: 500, y: 250, dx: -145, dy: 105 },
  { x: 300, y: 120, dx: 115, dy: -150 },
];

function randomPosition(size: number): Position {
  return {
    x: Math.floor(Math.random() * (GAME_WIDTH - size)),
    y: Math.floor(Math.random() * (GAME_HEIGHT - size)),
  };
}

function randomSafeCoinPosition(player: Position, enemies: Enemy[]) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const candidate = randomPosition(COIN_SIZE);

    if (
      !isColliding(candidate, COIN_SIZE, player, PLAYER_SIZE + 24) &&
      !enemies.some((enemy) => isColliding(candidate, COIN_SIZE, enemy, ENEMY_SIZE + 22))
    ) {
      return candidate;
    }
  }

  return randomPosition(COIN_SIZE);
}

function isColliding(a: Position, aSize: number, b: Position, bSize: number) {
  return (
    a.x < b.x + bSize &&
    a.x + aSize > b.x &&
    a.y < b.y + bSize &&
    a.y + aSize > b.y
  );
}

function mapToWorld(position: Position, size: number) {
  return {
    x: position.x + size / 2 - GAME_WIDTH / 2,
    z: position.y + size / 2 - GAME_HEIGHT / 2,
  };
}

function createCoinFaceTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;

  const context = canvas.getContext('2d');
  if (!context) return null;

  const gradient = context.createRadialGradient(86, 58, 20, 126, 128, 126);
  gradient.addColorStop(0, '#fff7b3');
  gradient.addColorStop(0.5, '#f7c948');
  gradient.addColorStop(1, '#b76e00');

  context.fillStyle = gradient;
  context.beginPath();
  context.arc(128, 128, 118, 0, Math.PI * 2);
  context.fill();

  context.strokeStyle = '#7c4300';
  context.lineWidth = 12;
  context.beginPath();
  context.arc(128, 128, 103, 0, Math.PI * 2);
  context.stroke();

  context.fillStyle = '#5b3200';
  context.font = 'bold 124px Arial, Helvetica, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('$', 128, 137);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function createHumanoidRunner() {
  const runner = new THREE.Group();

  const skin = new THREE.MeshStandardMaterial({ color: 0xf2c7a2, roughness: 0.65 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0x1f8a70, roughness: 0.5 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x313c57, roughness: 0.58 });
  const shoe = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.8 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x2b1c16, roughness: 0.9 });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(10, 26, 8, 18), shirt);
  torso.position.y = 39;
  torso.castShadow = true;
  runner.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(12, 24, 18), skin);
  head.position.y = 68;
  head.castShadow = true;
  runner.add(head);

  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(12.4, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.48), hair);
  hairCap.position.y = 72;
  hairCap.castShadow = true;
  runner.add(hairCap);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(2.2, 10, 8), skin);
  nose.position.set(0, 67, 11.2);
  nose.castShadow = true;
  runner.add(nose);

  const armGeometry = new THREE.CapsuleGeometry(3.4, 21, 6, 10);
  const leftArm = new THREE.Mesh(armGeometry, skin);
  leftArm.position.set(-13, 40, 1);
  leftArm.castShadow = true;
  runner.add(leftArm);

  const rightArm = new THREE.Mesh(armGeometry, skin);
  rightArm.position.set(13, 40, 1);
  rightArm.castShadow = true;
  runner.add(rightArm);

  const legGeometry = new THREE.CapsuleGeometry(4.5, 24, 6, 12);
  const leftLeg = new THREE.Mesh(legGeometry, pants);
  leftLeg.position.set(-6, 18, 0);
  leftLeg.castShadow = true;
  runner.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeometry, pants);
  rightLeg.position.set(6, 18, 0);
  rightLeg.castShadow = true;
  runner.add(rightLeg);

  const leftShoe = new THREE.Mesh(new THREE.BoxGeometry(8, 4, 13), shoe);
  leftShoe.position.set(-6, 3, 5);
  leftShoe.castShadow = true;
  runner.add(leftShoe);

  const rightShoe = new THREE.Mesh(new THREE.BoxGeometry(8, 4, 13), shoe);
  rightShoe.position.set(6, 3, 5);
  rightShoe.castShadow = true;
  runner.add(rightShoe);

  return {
    group: runner,
    parts: {
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      leftShoe,
      rightShoe,
    },
  };
}

function createCoin() {
  const coin = new THREE.Group();
  const faceTexture = createCoinFaceTexture();

  const coinMaterial = new THREE.MeshStandardMaterial({
    color: 0xffd65a,
    emissive: 0x5a3600,
    emissiveIntensity: 0.12,
    metalness: 0.9,
    roughness: 0.22,
  });

  const rimMaterial = new THREE.MeshStandardMaterial({
    color: 0xffef90,
    metalness: 0.85,
    roughness: 0.18,
  });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(15, 15, 6, 64), coinMaterial);
  body.rotation.x = Math.PI / 2;
  body.castShadow = true;
  coin.add(body);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(15, 1.5, 12, 72), rimMaterial);
  rim.castShadow = true;
  coin.add(rim);

  const faceMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: faceTexture ?? undefined,
    transparent: true,
  });

  const front = new THREE.Mesh(new THREE.CircleGeometry(12.6, 64), faceMaterial);
  front.position.z = 3.12;
  coin.add(front);

  const back = new THREE.Mesh(new THREE.CircleGeometry(12.6, 64), faceMaterial.clone());
  back.position.z = -3.12;
  back.rotation.y = Math.PI;
  coin.add(back);

  return coin;
}

function createEnemyDrone() {
  const drone = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({
    color: 0xc02f2f,
    emissive: 0x3b0808,
    emissiveIntensity: 0.22,
    roughness: 0.4,
    metalness: 0.25,
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.6, metalness: 0.4 });

  const core = new THREE.Mesh(new THREE.SphereGeometry(15, 24, 18), shell);
  core.position.y = 17;
  core.castShadow = true;
  drone.add(core);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(18, 2.2, 10, 42), dark);
  ring.position.y = 17;
  ring.rotation.x = Math.PI / 2;
  ring.castShadow = true;
  drone.add(ring);

  const spikeGeometry = new THREE.ConeGeometry(3.8, 11, 10);
  for (let index = 0; index < 8; index += 1) {
    const angle = (index / 8) * Math.PI * 2;
    const spike = new THREE.Mesh(spikeGeometry, shell);
    spike.position.set(Math.cos(angle) * 19, 17, Math.sin(angle) * 19);
    spike.rotation.z = -Math.PI / 2;
    spike.rotation.y = -angle;
    spike.castShadow = true;
    drone.add(spike);
  }

  return drone;
}

function createBoundaryWall(width: number, depth: number, x: number, z: number) {
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(width, 22, depth),
    new THREE.MeshStandardMaterial({ color: 0x2f3f46, roughness: 0.55, metalness: 0.08 })
  );
  wall.position.set(x, 11, z);
  wall.castShadow = true;
  wall.receiveShadow = true;
  return wall;
}

function disposeObject(object: THREE.Object3D) {
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;

    child.geometry.dispose();

    const materials = Array.isArray(child.material) ? child.material : [child.material];
    materials.forEach((material) => {
      Object.values(material).forEach((value) => {
        if (value instanceof THREE.Texture) value.dispose();
      });
      material.dispose();
    });
  });
}

function GameScene({ player, coin, enemies, gameOver, collectBurst }: GameSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const latestState = useRef({ player, coin, enemies, gameOver, collectBurst });

  useEffect(() => {
    latestState.current = { player, coin, enemies, gameOver, collectBurst };
  }, [player, coin, enemies, gameOver, collectBurst]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x101417, 560, 1150);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);

    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 2000);
    camera.position.set(0, 560, 530);
    camera.lookAt(0, 0, 0);

    const ambient = new THREE.HemisphereLight(0xf8f4dc, 0x1b2520, 1.35);
    scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xffffff, 2.4);
    sun.position.set(-220, 460, 290);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -460;
    sun.shadow.camera.right = 460;
    sun.shadow.camera.top = 360;
    sun.shadow.camera.bottom = -360;
    scene.add(sun);

    const coinLight = new THREE.PointLight(0xffcf55, 1.15, 150);
    scene.add(coinLight);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(GAME_WIDTH, GAME_HEIGHT),
      new THREE.MeshStandardMaterial({
        color: 0x24352f,
        roughness: 0.72,
        metalness: 0.02,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(GAME_WIDTH, 20, 0x87a86b, 0x324a3c);
    grid.position.y = 0.45;
    grid.scale.z = GAME_HEIGHT / GAME_WIDTH;
    scene.add(grid);

    scene.add(createBoundaryWall(GAME_WIDTH + 24, 18, 0, -GAME_HEIGHT / 2 - 9));
    scene.add(createBoundaryWall(GAME_WIDTH + 24, 18, 0, GAME_HEIGHT / 2 + 9));
    scene.add(createBoundaryWall(18, GAME_HEIGHT + 24, -GAME_WIDTH / 2 - 9, 0));
    scene.add(createBoundaryWall(18, GAME_HEIGHT + 24, GAME_WIDTH / 2 + 9, 0));

    const runner = createHumanoidRunner();
    scene.add(runner.group);

    const coinGroup = createCoin();
    scene.add(coinGroup);

    const enemyGroups: THREE.Group[] = [];
    enemies.forEach(() => {
      const enemy = createEnemyDrone();
      enemyGroups.push(enemy);
      scene.add(enemy);
    });

    const particleGeometry = new THREE.SphereGeometry(2.4, 8, 6);
    const particles: {
      mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
      velocity: THREE.Vector3;
      life: number;
    }[] = [];

    let lastBurstId = 0;
    let animationFrame = 0;
    let runnerHeading = 0;
    let previousWorld = mapToWorld(player, PLAYER_SIZE);
    let previousTime = performance.now();

    function resize() {
      const width = mount.clientWidth;
      const height = mount.clientHeight;

      renderer.setSize(width, height, false);

      const aspect = width / Math.max(1, height);
      const viewHeight = 590;
      const viewWidth = viewHeight * aspect;
      camera.left = -viewWidth / 2;
      camera.right = viewWidth / 2;
      camera.top = viewHeight / 2;
      camera.bottom = -viewHeight / 2;
      camera.updateProjectionMatrix();
    }

    function spawnCollectBurst(position: Position) {
      const world = mapToWorld(position, COIN_SIZE);

      for (let index = 0; index < 20; index += 1) {
        const angle = (index / 20) * Math.PI * 2;
        const speed = 88 + Math.random() * 64;
        const material = new THREE.MeshStandardMaterial({
          color: 0xffdc5d,
          emissive: 0x7a4a00,
          emissiveIntensity: 0.5,
          roughness: 0.25,
          metalness: 0.75,
          transparent: true,
          opacity: 1,
        });
        const particle = new THREE.Mesh(particleGeometry, material);
        particle.position.set(world.x, 35, world.z);
        particle.castShadow = true;
        scene.add(particle);
        particles.push({
          mesh: particle,
          velocity: new THREE.Vector3(Math.cos(angle) * speed, 90 + Math.random() * 80, Math.sin(angle) * speed),
          life: 0.7,
        });
      }
    }

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(mount);
    resize();

    function animate(now: number) {
      const delta = Math.min(0.04, (now - previousTime) / 1000);
      previousTime = now;

      const elapsed = now / 1000;
      const state = latestState.current;
      const playerWorld = mapToWorld(state.player, PLAYER_SIZE);
      const coinWorld = mapToWorld(state.coin, COIN_SIZE);

      const movementX = playerWorld.x - previousWorld.x;
      const movementZ = playerWorld.z - previousWorld.z;
      const moving = Math.hypot(movementX, movementZ) > 0.02 && !state.gameOver;

      if (moving) {
        const targetHeading = Math.atan2(movementX, movementZ);
        const headingDelta = Math.atan2(Math.sin(targetHeading - runnerHeading), Math.cos(targetHeading - runnerHeading));
        runnerHeading += headingDelta * 0.25;
      }

      runner.group.position.set(playerWorld.x, 0, playerWorld.z);
      runner.group.rotation.y = runnerHeading;
      runner.group.position.y = moving ? Math.abs(Math.sin(elapsed * 11)) * 3 : Math.sin(elapsed * 2) * 0.8;

      const runSwing = moving ? Math.sin(elapsed * 12) * 0.62 : Math.sin(elapsed * 2) * 0.07;
      runner.parts.leftArm.rotation.x = runSwing;
      runner.parts.rightArm.rotation.x = -runSwing;
      runner.parts.leftLeg.rotation.x = -runSwing;
      runner.parts.rightLeg.rotation.x = runSwing;
      runner.parts.leftShoe.rotation.x = -runSwing * 0.3;
      runner.parts.rightShoe.rotation.x = runSwing * 0.3;

      coinGroup.position.set(coinWorld.x, 34 + Math.sin(elapsed * 4) * 4, coinWorld.z);
      coinGroup.rotation.y = elapsed * 3.2;
      coinLight.position.set(coinWorld.x, 64, coinWorld.z);

      while (enemyGroups.length < state.enemies.length) {
        const enemy = createEnemyDrone();
        enemyGroups.push(enemy);
        scene.add(enemy);
      }

      while (enemyGroups.length > state.enemies.length) {
        const enemy = enemyGroups.pop();
        if (enemy) {
          scene.remove(enemy);
          disposeObject(enemy);
        }
      }

      state.enemies.forEach((enemy, index) => {
        const world = mapToWorld(enemy, ENEMY_SIZE);
        const enemyGroup = enemyGroups[index];
        enemyGroup.position.set(world.x, 0, world.z);
        enemyGroup.rotation.y += delta * 2.4;
        enemyGroup.rotation.z = Math.sin(elapsed * 2.8 + index) * 0.08;
      });

      if (state.collectBurst && state.collectBurst.id !== lastBurstId) {
        lastBurstId = state.collectBurst.id;
        spawnCollectBurst(state.collectBurst);
      }

      for (let index = particles.length - 1; index >= 0; index -= 1) {
        const particle = particles[index];
        particle.life -= delta;
        particle.velocity.y -= 170 * delta;
        particle.mesh.position.addScaledVector(particle.velocity, delta);
        particle.mesh.scale.setScalar(Math.max(0.1, particle.life / 0.7));
        particle.mesh.material.opacity = Math.max(0, particle.life / 0.7);

        if (particle.life <= 0) {
          scene.remove(particle.mesh);
          particle.mesh.material.dispose();
          particles.splice(index, 1);
        }
      }

      previousWorld = playerWorld;
      renderer.render(scene, camera);
      animationFrame = window.requestAnimationFrame(animate);
    }

    animationFrame = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
      mount.removeChild(renderer.domElement);
      particleGeometry.dispose();
      disposeObject(scene);
      renderer.dispose();
    };
  }, []);

  return <div ref={mountRef} className="sceneMount" aria-label="3D coin runner arena" />;
}

export default function App() {
  const startingPlayer = useRef<Position>({
    x: GAME_WIDTH / 2 - PLAYER_SIZE / 2,
    y: GAME_HEIGHT / 2 - PLAYER_SIZE / 2,
  });

  const [player, setPlayer] = useState<Position>(startingPlayer.current);
  const [coin, setCoin] = useState<Position>(randomPosition(COIN_SIZE));
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [gameOver, setGameOver] = useState(false);
  const [enemies, setEnemies] = useState<Enemy[]>(INITIAL_ENEMIES);
  const [collectBurst, setCollectBurst] = useState<CollectBurst | null>(null);

  const keysDown = useRef(new Set<string>());
  const hitCooldown = useRef(false);
  const audioContext = useRef<AudioContext | null>(null);
  const gameOverRef = useRef(gameOver);

  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  const ensureAudioContext = useCallback(() => {
    const AudioContextConstructor =
      window.AudioContext ??
      (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (!AudioContextConstructor) return null;

    if (!audioContext.current) {
      audioContext.current = new AudioContextConstructor();
    }

    if (audioContext.current.state === 'suspended') {
      void audioContext.current.resume();
    }

    return audioContext.current;
  }, []);

  const playCoinSound = useCallback(() => {
    const context = ensureAudioContext();
    if (!context) return;

    const master = context.createGain();
    master.gain.setValueAtTime(0.0001, context.currentTime);
    master.gain.exponentialRampToValueAtTime(0.28, context.currentTime + 0.015);
    master.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.42);
    master.connect(context.destination);

    [880, 1174.66, 1760].forEach((frequency, index) => {
      const start = context.currentTime + index * 0.055;
      const oscillator = context.createOscillator();
      const gain = context.createGain();

      oscillator.type = index === 0 ? 'triangle' : 'sine';
      oscillator.frequency.setValueAtTime(frequency, start);
      oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.07, start + 0.16);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.45 / (index + 1), start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);

      oscillator.connect(gain);
      gain.connect(master);
      oscillator.start(start);
      oscillator.stop(start + 0.3);
    });

    window.setTimeout(() => master.disconnect(), 500);
  }, [ensureAudioContext]);

  const restartGame = useCallback(() => {
    setPlayer(startingPlayer.current);
    setCoin(randomPosition(COIN_SIZE));
    setScore(0);
    setLives(3);
    setGameOver(false);
    setEnemies(INITIAL_ENEMIES);
    setCollectBurst(null);
    hitCooldown.current = false;
    keysDown.current.clear();
    ensureAudioContext();
  }, [ensureAudioContext]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const key = event.key.toLowerCase();
      if (!['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(key)) return;

      event.preventDefault();
      keysDown.current.add(key);
      ensureAudioContext();
    }

    function handleKeyUp(event: KeyboardEvent) {
      keysDown.current.delete(event.key.toLowerCase());
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [ensureAudioContext]);

  useEffect(() => {
    let animationFrame = 0;
    let previousTime = performance.now();

    function tick(now: number) {
      const delta = Math.min(0.04, (now - previousTime) / 1000);
      previousTime = now;

      if (!gameOverRef.current) {
        const keys = keysDown.current;
        let moveX = 0;
        let moveY = 0;

        if (keys.has('arrowleft') || keys.has('a')) moveX -= 1;
        if (keys.has('arrowright') || keys.has('d')) moveX += 1;
        if (keys.has('arrowup') || keys.has('w')) moveY -= 1;
        if (keys.has('arrowdown') || keys.has('s')) moveY += 1;

        if (moveX !== 0 || moveY !== 0) {
          const magnitude = Math.hypot(moveX, moveY);
          const step = PLAYER_SPEED * delta;

          setPlayer((previous) => ({
            x: Math.max(0, Math.min(GAME_WIDTH - PLAYER_SIZE, previous.x + (moveX / magnitude) * step)),
            y: Math.max(0, Math.min(GAME_HEIGHT - PLAYER_SIZE, previous.y + (moveY / magnitude) * step)),
          }));
        }

        setEnemies((previousEnemies) =>
          previousEnemies.map((enemy) => {
            let newX = enemy.x + enemy.dx * delta * ENEMY_SPEED_MULTIPLIER;
            let newY = enemy.y + enemy.dy * delta * ENEMY_SPEED_MULTIPLIER;
            let newDx = enemy.dx;
            let newDy = enemy.dy;

            if (newX <= 0 || newX >= GAME_WIDTH - ENEMY_SIZE) {
              newDx *= -1;
              newX = Math.max(0, Math.min(GAME_WIDTH - ENEMY_SIZE, newX));
            }

            if (newY <= 0 || newY >= GAME_HEIGHT - ENEMY_SIZE) {
              newDy *= -1;
              newY = Math.max(0, Math.min(GAME_HEIGHT - ENEMY_SIZE, newY));
            }

            return {
              x: newX,
              y: newY,
              dx: newDx,
              dy: newDy,
            };
          })
        );
      }

      animationFrame = window.requestAnimationFrame(tick);
    }

    animationFrame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(animationFrame);
  }, []);

  useEffect(() => {
    if (gameOver) return;

    if (isColliding(player, PLAYER_SIZE, coin, COIN_SIZE)) {
      const collectedCoin = coin;
      setScore((previous) => previous + 1);
      setCollectBurst({ ...collectedCoin, id: performance.now() });
      setCoin(randomSafeCoinPosition(player, enemies));
      playCoinSound();
    }

    const touchedEnemy = enemies.some((enemy) => isColliding(player, PLAYER_SIZE, enemy, ENEMY_SIZE));

    if (touchedEnemy && !hitCooldown.current) {
      hitCooldown.current = true;
      keysDown.current.clear();
      setLives((previousLives) => {
        const newLives = previousLives - 1;
        if (newLives <= 0) setGameOver(true);
        return newLives;
      });
      setPlayer(startingPlayer.current);
      window.setTimeout(() => {
        hitCooldown.current = false;
      }, 950);
    }
  }, [coin, enemies, gameOver, playCoinSound, player]);

  return (
    <main className="page">
      <section className="gameShell" aria-label="Coin Runner 3D">
        <header className="topBar">
          <div>
            <p className="eyebrow">Coin Runner</p>
            <h1>3D Chase</h1>
          </div>

          <div className="hud" aria-label="Game stats">
            <span>Score {score}</span>
            <span>Lives {Math.max(0, lives)}</span>
            <span>WASD / Arrows</span>
          </div>
        </header>

        <div className="game" style={{ aspectRatio: `${GAME_WIDTH} / ${GAME_HEIGHT}` }}>
          <GameScene player={player} coin={coin} enemies={enemies} gameOver={gameOver} collectBurst={collectBurst} />

          {gameOver && (
            <div className="gameOver">
              <h2>Game Over</h2>
              <p>Final score {score}</p>
              <button onClick={restartGame}>Restart</button>
            </div>
          )}
        </div>

        {!gameOver && (
          <button className="restartButton" onClick={restartGame}>
            Restart
          </button>
        )}
      </section>
    </main>
  );
}
