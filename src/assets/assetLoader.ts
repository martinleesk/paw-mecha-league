import { ENEMIES, TOWERS, TOWER_ORDER, type EnemyType, type TowerType } from '../data/gameData';

export interface GameAssets {
  mapForest: HTMLImageElement;
  coverArt: HTMLImageElement;
  windupKey: HTMLImageElement;
  towers: Record<TowerType, [HTMLImageElement, HTMLImageElement, HTMLImageElement]>;
  enemies: Record<EnemyType, HTMLImageElement>;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

export async function loadAllAssets(): Promise<GameAssets> {
  const [mapForest, coverArt, windupKey] = await Promise.all([
    loadImage('./assets/maps/chapter1-forest.webp'),
    loadImage('./assets/maps/game-cover.webp'),
    loadImage('./assets/enemies/key.png'),
  ]);

  const towers = {} as Record<TowerType, [HTMLImageElement, HTMLImageElement, HTMLImageElement]>;
  await Promise.all(
    TOWER_ORDER.map(async (t) => {
      const paths = TOWERS[t].spritePaths;
      const [lv1, lv2, lv3] = await Promise.all([
        loadImage(paths[0]),
        loadImage(paths[1]),
        loadImage(paths[2]),
      ]);
      towers[t] = [lv1, lv2, lv3];
    }),
  );

  const enemies = {} as Record<EnemyType, HTMLImageElement>;
  const enemyTypes: EnemyType[] = ['basic', 'fast', 'heavy', 'tall', 'boss'];
  await Promise.all(
    enemyTypes.map(async (e) => {
      enemies[e] = await loadImage(ENEMIES[e].spritePath);
    }),
  );

  return { mapForest, coverArt, windupKey, towers, enemies };
}
