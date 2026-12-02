import Phaser from 'phaser';
import type { LocationKind } from '../sim/map';
import { BUILDINGS } from '../sim/economy/buildings';
import type { BuildingId } from '../sim/economy/types';
import type { Npc, NpcId, World } from '../sim/types';
import { shortName } from './labels';

/** Lotes fixos das construções no mapa (em tiles). */
const BUILDING_LOTS: Record<BuildingId, { x: number; y: number; w: number; h: number }> = {
  celeiro: { x: 2, y: 11, w: 8, h: 2 },
  moinho: { x: 40, y: 11, w: 8, h: 2 },
  deposito: { x: 50, y: 22, w: 12, h: 2 },
};

export const TILE = 16;

const GRASS = 0x6f8f45;
const KIND_COLORS: Record<LocationKind, number> = {
  castelo: 0x7d7f86,
  praca: 0xb3a68a,
  mercado: 0xb8873f,
  fazenda: 0xc8b45a,
  floresta: 0x2f5a2a,
  quartel: 0x6b5a4a,
  prisao: 0x4a4a52,
  igreja: 0xd6d0c0,
  taverna: 0x8a5a3a,
  casa: 0x9c7b4f,
};
const GILT = 0xc9a227;
const LAPIS = 0x3d64c4;
const SKIN = 0xe9d5b0;
const BG_NPC = 0x5a4632;

export interface WorldSceneDeps {
  world: World;
  onTick(realDtMs: number): void;
  onSelectNpc(id: NpcId): void;
  /** NPCs com a vez agora (ganham um anel dourado pulsando). */
  getActiveTurns(): NpcId[];
}

interface NpcSprite { dot: Phaser.GameObjects.Arc; label: Phaser.GameObjects.Text | null; halo: Phaser.GameObjects.Arc | null; isMind: boolean }

export class WorldScene extends Phaser.Scene {
  private sprites = new Map<NpcId, NpcSprite>();
  private bubbles = new Map<NpcId, Phaser.GameObjects.Text>();
  private selected: NpcId | null = null;
  private buildingSprites = new Map<BuildingId, { rect: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text }>();
  private dragging = false;

  constructor(private deps: WorldSceneDeps) {
    super('world');
  }

  selectNpc(id: NpcId | null): void {
    this.selected = id;
  }

  create(): void {
    const { world } = this.deps;
    const w = world.map.width * TILE;
    const h = world.map.height * TILE;
    this.add.rectangle(0, 0, w, h, GRASS).setOrigin(0);

    for (const loc of Object.values(world.map.locations)) {
      const r = loc.rect;
      this.add
        .rectangle(r.x * TILE, r.y * TILE, r.w * TILE, r.h * TILE, KIND_COLORS[loc.kind])
        .setOrigin(0)
        .setStrokeStyle(1, 0x000000, 0.35);
      if (loc.kind !== 'casa') {
        this.add
          .text(r.x * TILE + 4, r.y * TILE + 3, loc.name, { fontFamily: '"IM Fell English", Georgia, serif', fontSize: '13px', color: '#1d140c' })
          .setAlpha(0.8);
      }
    }

    for (const npc of Object.values(world.npcs)) this.sprites.set(npc.id, this.makeSprite(npc));

    const cam = this.cameras.main;
    cam.setBounds(-w * 0.5, -h * 0.5, w * 2, h * 2);
    cam.setZoom(Math.min(this.scale.width / w, this.scale.height / h) * 0.95);
    cam.centerOn(w / 2, h / 2);

    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown) return;
      this.dragging = true;
      cam.scrollX -= (p.x - p.prevPosition.x) / cam.zoom;
      cam.scrollY -= (p.y - p.prevPosition.y) / cam.zoom;
    });
    this.input.on('pointerup', () => (this.dragging = false));
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      cam.setZoom(Phaser.Math.Clamp(cam.zoom * (dy > 0 ? 0.9 : 1.1), 0.5, 3));
    });
  }

  update(_time: number, delta: number): void {
    this.deps.onTick(Math.min(delta, 250));
    this.sync();
  }

/** Bolinha do NPC: com mente = pele com borda dourada, nome e anel de "vez"; de fundo = ponto escuro. */
  private makeSprite(npc: Npc): NpcSprite {
    const isMind = !!npc.mind;
    const halo = isMind ? this.add.circle(0, 0, 14, 0xffd54a, 0.4).setStrokeStyle(3, 0xfff1b8, 1).setVisible(false) : null;
    const dot = this.add.circle(0, 0, isMind ? 5 : 4, isMind ? SKIN : BG_NPC);
    dot.setStrokeStyle(isMind ? 2 : 1, isMind ? GILT : 0xf3e9d2, isMind ? 1 : 0.7);
    dot.setInteractive({ useHandCursor: true });
    dot.on('pointerdown', (p: Phaser.Input.Pointer) => {
      p.event.stopPropagation();
      this.deps.onSelectNpc(npc.id);
    });
    const label = isMind
      ? this.add
          .text(0, 0, shortName(npc.name), { fontFamily: '"Alegreya Sans", system-ui, sans-serif', fontSize: '11px', color: '#fff8e6', stroke: '#1d140c', strokeThickness: 3 })
          .setOrigin(0.5, 0)
      : null;
    return { dot, label, halo, isMind };
  }

  private syncBuildings(): void {
    for (const b of Object.values(this.deps.world.economy.buildings)) {
      if (!b) continue;
      let s = this.buildingSprites.get(b.id);
      if (!s) {
        const lot = BUILDING_LOTS[b.id];
        const rect = this.add.rectangle(lot.x * TILE, lot.y * TILE, lot.w * TILE, lot.h * TILE, 0x8d6e4c).setOrigin(0).setStrokeStyle(1, 0x1d140c, 0.6);
        const label = this.add.text(lot.x * TILE + 4, lot.y * TILE + 4, '', {
          fontFamily: '"Alegreya Sans", system-ui, sans-serif',
          fontSize: '12px',
          color: '#fff8e6',
          stroke: '#1d140c',
          strokeThickness: 3,
        });
        s = { rect, label };
        this.buildingSprites.set(b.id, s);
      }
      const nome = BUILDINGS[b.id].nome;
      const text = b.done ? nome : `${nome} (obra ${Math.floor((b.progressHours / b.requiredHours) * 100)}%)`;
      if (s.label.text !== text) s.label.setText(text);
      s.rect.setFillStyle(b.done ? 0xa0784a : 0x8d6e4c, b.done ? 1 : 0.6);
    }
  }

  private sync(): void {
    this.syncBuildings();
    const { world } = this.deps;
    const now = world.clock.simMs;
    const active = new Set(this.deps.getActiveTurns());
    const pulse = 1 + 0.3 * Math.sin(this.time.now / 200);
    for (const [id, existing] of this.sprites) {
      const npc = world.npcs[id];
      let s = existing;
      if (!!npc.mind !== s.isMind) {
        // ganhou mente (ex.: nomeado para um cargo): troca a bolinha pela de NPC com mente
        s.dot.destroy();
        s.label?.destroy();
        s.halo?.destroy();
        s = this.makeSprite(npc);
        this.sprites.set(id, s);
      }
      const x = npc.pos.x * TILE;
      const y = npc.pos.y * TILE;
      s.dot.setPosition(x, y).setVisible(npc.alive);
      if (npc.mind) s.dot.setStrokeStyle(2, id === this.selected ? LAPIS : GILT);
      s.label?.setPosition(x, y + 7).setVisible(npc.alive);
      s.halo?.setPosition(x, y).setVisible(npc.alive && active.has(id)).setScale(pulse);
    }

    const speaking = new Map<NpcId, string>();
    for (const b of world.bubbles) if ((b.fromSimMs ?? 0) <= now && now < b.untilSimMs) speaking.set(b.npcId, b.text);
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
            color: '#1d140c',
            backgroundColor: '#f3e9d2',
            padding: { x: 6, y: 3 },
            wordWrap: { width: 180 },
          })
          .setOrigin(0.5, 1)
          .setDepth(10);
        this.bubbles.set(id, t);
      }
      if (t.text !== text) t.setText(text);
      t.setPosition(npc.pos.x * TILE, npc.pos.y * TILE - 8);
    }
  }

  get isDragging(): boolean {
    return this.dragging;
  }
}
