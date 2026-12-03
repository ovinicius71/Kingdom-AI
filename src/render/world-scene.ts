import Phaser from 'phaser';
import { buildMapGrid, INDOOR_KINDS, isHiddenIndoors, visualSignature, type BuildingMode } from '../art/layout';
import { PAL } from '../art/palette';
import { rasterGrid, rasterSprite, type Bitmap } from '../art/raster';
import { textLabel } from '../art/text';
import type { Npc, NpcId, World } from '../sim/types';
import { shortName } from './labels';

/** Um tile do mundo = 16 pixels de tela = um tile de arte 8×8 em escala 2. */
export const TILE = 16;
const ART_SCALE = 2;
const TURN_FRAME_MS = 300;
/** Com a câmera bem perto, todos os nomes aparecem; de longe, só de quem age, fala ou está selecionado. */
const ALL_NAMES_ZOOM = 3;

export interface WorldSceneDeps {
  world: World;
  onTick(realDtMs: number): void;
  onSelectNpc(id: NpcId): void;
  /** NPCs com a vez agora (o aldeão "anda": alterna dois quadros). */
  getActiveTurns(): NpcId[];
  /** Modo dos prédios: telhados (quem está dentro some) ou corte. */
  getMode(): BuildingMode;
}

interface NpcSprite { img: Phaser.GameObjects.Image; label: Phaser.GameObjects.Image | null; isMind: boolean; isChild: boolean }

export class WorldScene extends Phaser.Scene {
  private sprites = new Map<NpcId, NpcSprite>();
  private kingImg!: Phaser.GameObjects.Image;
  private bubbles = new Map<NpcId, Phaser.GameObjects.Text>();
  private selected: NpcId | null = null;
  private frame!: Phaser.GameObjects.Rectangle;
  private signature = '';
  private grid: string[][] | undefined;
  private dragging = false;

  constructor(private deps: WorldSceneDeps) {
    super('world');
  }

  selectNpc(id: NpcId | null): void {
    this.selected = id;
  }

  /** Cria (ou reaproveita) uma textura de canvas a partir de um bitmap. */
  private putTexture(key: string, b: Bitmap, background?: string): void {
    if (!b.width || !b.height) return; // ex.: nome sem nenhuma letra desenhável
    const w = b.width + (background ? 2 : 0);
    const h = b.height + (background ? 2 : 0);
    let tex = this.textures.exists(key) ? (this.textures.get(key) as Phaser.Textures.CanvasTexture) : null;
    if (!tex || tex.width !== w || tex.height !== h) {
      if (tex) this.textures.remove(key);
      tex = this.textures.createCanvas(key, w, h)!;
    }
    const ctx = tex.getContext();
    ctx.clearRect(0, 0, w, h);
    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, w, h);
    }
    const tmp = document.createElement('canvas');
    tmp.width = b.width;
    tmp.height = b.height;
    tmp.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(b.data), b.width, b.height), 0, 0);
    ctx.drawImage(tmp, background ? 1 : 0, background ? 1 : 0);
    tex.refresh();
  }

  create(): void {
    const { world } = this.deps;
    const w = world.map.width * TILE;
    const h = world.map.height * TILE;

    // pessoas são figuras sem caixa (o fundo aparece em volta): ciano com mente, cinza sem
    this.putTexture('npc-villager', rasterSprite('villager'));
    this.putTexture('npc-villager2', rasterSprite('villager2'));
    this.putTexture('npc-peasant', rasterSprite('peasant'));
    this.putTexture('king', rasterSprite('king'));
    this.putTexture('npc-child', rasterSprite('child'));
    this.putTexture('npc-child-peasant', rasterSprite('child_peasant'));
    this.redrawBackground();
    this.add.image(0, 0, 'map-bg').setOrigin(0).setScale(ART_SCALE).setDepth(0);
    // moldura de corda dourada/marrom em volta do mapa (estilo Noite)
    const gold = Phaser.Display.Color.HexStringToColor(PAL.y).color;
    const brown = Phaser.Display.Color.HexStringToColor(PAL.N).color;
    this.add.rectangle(-10, -10, w + 20, h + 20).setOrigin(0).setStrokeStyle(4, gold).setDepth(0);
    this.add.rectangle(-5, -5, w + 10, h + 10).setOrigin(0).setStrokeStyle(2, brown).setDepth(0);
    for (const [fx, fy] of [[-10, -10], [w + 10, -10], [-10, h + 10], [w + 10, h + 10]]) this.add.rectangle(fx - 5, fy - 5, 10, 10, gold).setOrigin(0).setDepth(0);

    // nomes dos locais grandes, na fonte bitmap
    for (const l of Object.values(world.map.locations)) {
      if (l.kind === 'casa') continue;
      const key = `lbl-loc-${l.id}`;
      this.putTexture(key, textLabel(l.name, PAL.w), PAL['.']);
      this.add.image(l.rect.x * TILE + 2, l.rect.y * TILE - 6, key).setOrigin(0).setScale(ART_SCALE).setDepth(2).setAlpha(INDOOR_KINDS.includes(l.kind) ? 1 : 0.85);
    }

    this.frame = this.add.rectangle(0, 0, TILE + 4, TILE + 4).setOrigin(0).setStrokeStyle(2, Phaser.Display.Color.HexStringToColor(PAL.y).color).setDepth(4).setVisible(false);
    for (const npc of Object.values(world.npcs)) this.sprites.set(npc.id, this.makeSprite(npc));
    this.kingImg = this.add.image(0, 0, 'king').setOrigin(0).setScale(ART_SCALE).setDepth(3);

    const cam = this.cameras.main;
    cam.setBounds(-w * 0.5, -h * 0.5, w * 2, h * 2);
    cam.setZoom(Math.min(this.scale.width / w, this.scale.height / h) * 0.95);
    cam.centerOn(w / 2, h / 2);
    cam.setRoundPixels(true);

    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown) return;
      this.dragging = true;
      cam.scrollX -= (p.x - p.prevPosition.x) / cam.zoom;
      cam.scrollY -= (p.y - p.prevPosition.y) / cam.zoom;
    });
    this.input.on('pointerup', () => (this.dragging = false));
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      cam.setZoom(Phaser.Math.Clamp(cam.zoom * (dy > 0 ? 0.9 : 1.1), 0.5, 4));
    });
  }

  /** Refaz o fundo só quando a assinatura visual muda (modo, lavoura, obras). */
  private redrawBackground(): void {
    const mode = this.deps.getMode();
    const sig = visualSignature(this.deps.world, mode);
    if (sig === this.signature) return;
    this.signature = sig;
    this.grid = buildMapGrid(this.deps.world, mode);
    this.putTexture('map-bg', rasterGrid(this.grid));
  }

  update(_time: number, delta: number): void {
    this.deps.onTick(Math.min(delta, 250));
    this.redrawBackground();
    this.sync();
  }

  /** Com mente: aldeão em fundo branco (interativo) + nome; de fundo: silhueta sem caixa. */
  private makeSprite(npc: Npc): NpcSprite {
    const isMind = !!npc.mind;
    const isChild = npc.role === 'criança';
    const tex = isChild ? (isMind ? 'npc-child' : 'npc-child-peasant') : isMind ? 'npc-villager' : 'npc-peasant';
    const img = this.add.image(0, 0, tex).setOrigin(0).setScale(ART_SCALE).setDepth(isMind ? 2 : 1);
    img.setInteractive({ useHandCursor: true });
    img.on('pointerdown', (p: Phaser.Input.Pointer) => {
      p.event.stopPropagation();
      this.deps.onSelectNpc(npc.id);
    });
    let label: Phaser.GameObjects.Image | null = null;
    if (isMind) {
      const key = `lbl-npc-${npc.id}`;
      this.putTexture(key, textLabel(shortName(npc.name), PAL.w), PAL['.']);
      label = this.add.image(0, 0, key).setOrigin(0.5, 0).setScale(ART_SCALE).setDepth(3);
    }
    return { img, label, isMind, isChild };
  }

  private sync(): void {
    const { world } = this.deps;
    const mode = this.deps.getMode();
    const now = world.clock.simMs;
    const active = new Set(this.deps.getActiveTurns());
    const step = Math.floor(this.time.now / TURN_FRAME_MS) % 2;
    this.frame.setVisible(false);
    const speaking = new Map<NpcId, string>();
    for (const b of world.bubbles) if ((b.fromSimMs ?? 0) <= now && now < b.untilSimMs) speaking.set(b.npcId, b.text);
    const allNames = this.cameras.main.zoom >= ALL_NAMES_ZOOM;

    // quem nasceu durante o jogo ganha sprite
    for (const npc of Object.values(world.npcs)) if (!this.sprites.has(npc.id)) this.sprites.set(npc.id, this.makeSprite(npc));
    for (const [id, existing] of this.sprites) {
      const npc = world.npcs[id];
      let s = existing;
      if (!!npc.mind !== s.isMind || (npc.role === 'criança') !== s.isChild) {
        // ganhou mente (ex.: nomeado para um cargo): vira aldeão com nome
        s.img.destroy();
        s.label?.destroy();
        s = this.makeSprite(npc);
        this.sprites.set(id, s);
      }
      const visible = npc.alive && !isHiddenIndoors(world, npc, mode, this.grid);
      const x = Math.floor(npc.pos.x) * TILE;
      const y = Math.floor(npc.pos.y) * TILE;
      s.img.setPosition(x, y).setVisible(visible);
      if (s.isMind && !s.isChild) s.img.setTexture(active.has(id) && step === 1 ? 'npc-villager2' : 'npc-villager');
      const named = allNames || active.has(id) || id === this.selected || speaking.has(id);
      s.label?.setPosition(x + TILE / 2, y + TILE + 1).setVisible(visible && named);
      if (id === this.selected && visible) this.frame.setPosition(x - 2, y - 2).setVisible(true);
    }

    const k = world.king;
    this.kingImg.setPosition(Math.floor(k.pos.x) * TILE, Math.floor(k.pos.y) * TILE).setVisible(k.alive && !k.deposedBy);

    for (const [id, t] of this.bubbles) {
      if (!speaking.has(id)) {
        t.destroy();
        this.bubbles.delete(id);
      }
    }
    for (const [id, text] of speaking) {
      const npc = world.npcs[id];
      let t = this.bubbles.get(id);
      if (!t) {
        t = this.add
          .text(0, 0, '', {
            fontFamily: '"Alegreya Sans", system-ui, sans-serif',
            fontSize: '12px',
            color: PAL.w,
            backgroundColor: PAL['.'],
            padding: { x: 5, y: 3 },
            wordWrap: { width: 180 },
          })
          .setOrigin(0.5, 1)
          .setDepth(10);
        this.bubbles.set(id, t);
      }
      if (t.text !== text) t.setText(text);
      t.setPosition(Math.floor(npc.pos.x) * TILE + TILE / 2, Math.floor(npc.pos.y) * TILE - 2).setVisible(npc.alive && !isHiddenIndoors(world, npc, mode, this.grid));
    }
  }

  get isDragging(): boolean {
    return this.dragging;
  }
}
