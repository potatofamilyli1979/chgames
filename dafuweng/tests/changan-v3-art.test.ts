import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CHARACTER_IDS } from "../src/characters";
import { TILES } from "../src/core/board";
import { MAJOR_ZONES } from "../src/core/map";
import {
  CHANGAN_BASE_MAP,
  CHANGAN_CORNER_IDS,
  CHANGAN_MAJOR_LANDMARK_IDS,
  CHANGAN_PROP_IDS,
  cornerFrameIndex,
  majorLandmarkFrameIndex,
  propFrameIndex,
} from "../src/ui/artAssets";
import { CHANGAN_ZONE_PROPS } from "../src/ui/scenery";

function webpSize(path: string): { width: number; height: number; bytes: number } {
  const buffer = readFileSync(resolve(process.cwd(), path));
  expect(buffer.subarray(0, 4).toString("ascii")).toBe("RIFF");
  expect(buffer.subarray(8, 12).toString("ascii")).toBe("WEBP");
  expect(buffer.subarray(12, 16).toString("ascii")).toBe("VP8X");
  return {
    width: buffer.readUIntLE(24, 3) + 1,
    height: buffer.readUIntLE(27, 3) + 1,
    bytes: buffer.length,
  };
}

describe("长安 v3 运行时美术资源", () => {
  it("底图、通用建筑、八景、四角与高件表尺寸正确", () => {
    const map = webpSize("public/maps/changan-base.webp");
    expect(map.width).toBe(6000);
    expect(map.height).toBe(4000);
    expect(map.bytes).toBeGreaterThan(100000);
    expect(CHANGAN_BASE_MAP).toMatchObject({
      x: -1250,
      y: -650,
      width: 3000,
      height: 2000,
    });

    expect(webpSize("public/buildings/changan.webp")).toMatchObject({
      width: 192 * 20,
      height: 224,
    });
    expect(webpSize("public/art/changan/major-landmarks.webp")).toMatchObject({
      width: 192 * 32,
      height: 224,
    });
    expect(webpSize("public/art/changan/corners.webp")).toMatchObject({
      width: 192 * 4,
      height: 224,
    });
    expect(webpSize("public/art/changan/props.webp")).toMatchObject({
      width: 192 * 10,
      height: 224,
    });
  });

  it("八景、四角 id 与地图数据一致，帧号按固定顺序计算", () => {
    const majorIds = TILES.filter((tile) => tile.major)
      .map((tile) => tile.landmarkId)
      .filter((id): id is string => Boolean(id))
      .sort();
    expect(majorIds).toHaveLength(8);
    expect([...CHANGAN_MAJOR_LANDMARK_IDS].sort()).toEqual(majorIds);

    expect(TILES.filter((tile) => tile.kind !== "property").map((tile) => tile.kind).sort()).toEqual(
      [...CHANGAN_CORNER_IDS].sort(),
    );

    expect(majorLandmarkFrameIndex("dayanta", 1)).toBe(0);
    expect(majorLandmarkFrameIndex("dayanta", 4)).toBe(3);
    expect(majorLandmarkFrameIndex("qinglongsi", 4)).toBe(31);
    expect(majorLandmarkFrameIndex("not-a-landmark", 1)).toBeNull();
    expect(majorLandmarkFrameIndex("dayanta", 0)).toBeNull();
    expect(majorLandmarkFrameIndex("dayanta", 5)).toBeNull();

    expect(cornerFrameIndex("start")).toBe(0);
    expect(cornerFrameIndex("tax")).toBe(1);
    expect(cornerFrameIndex("jail")).toBe(2);
    expect(cornerFrameIndex("event")).toBe(3);
    expect(cornerFrameIndex("property")).toBeNull();

    expect(propFrameIndex("tree-pine")).toBe(0);
    expect(propFrameIndex("incense-burner")).toBe(CHANGAN_PROP_IDS.length - 1);
    expect(propFrameIndex("unknown-prop")).toBeNull();
  });

  it("8 处景区都有高件，10 种高件全部用到且位置在景区内", () => {
    const zoneTiles = Object.keys(MAJOR_ZONES).map(Number).sort((a, b) => a - b);
    expect(Object.keys(CHANGAN_ZONE_PROPS).map(Number).sort((a, b) => a - b)).toEqual(zoneTiles);
    const used = new Set<string>();
    for (const tile of zoneTiles) {
      const props = CHANGAN_ZONE_PROPS[tile];
      expect(props.length).toBeGreaterThanOrEqual(3);
      for (const placement of props) {
        expect(CHANGAN_PROP_IDS).toContain(placement.prop);
        expect(placement.dx).toBeGreaterThanOrEqual(0);
        expect(placement.dx).toBeLessThanOrEqual(2);
        expect(placement.dy).toBeGreaterThanOrEqual(0);
        expect(placement.dy).toBeLessThanOrEqual(2);
        expect(placement.scale).toBeGreaterThan(0.5);
        expect(placement.scale).toBeLessThanOrEqual(1);
        used.add(placement.prop);
      }
    }
    expect([...used].sort()).toEqual([...CHANGAN_PROP_IDS].sort());
  });

  it("六人行走精灵已替换为 Q 版且旧素材备份完整", () => {
    for (const id of CHARACTER_IDS) {
      const current = readFileSync(resolve(process.cwd(), `public/sprites/${id}-down.webp`));
      const backup = readFileSync(
        resolve(process.cwd(), `art-source/runtime-backup/2026-12-31/public/sprites/${id}-down.webp`),
      );
      expect(current.equals(backup)).toBe(false);
      expect(statSync(resolve(process.cwd(), `public/sprites/${id}-down.webp`)).size).toBeGreaterThan(
        3000,
      );
      expect(webpSize(`public/sprites/${id}-down.webp`)).toMatchObject({ width: 640, height: 192 });
    }
  });

  it("加载与渲染代码已接入底图、八景、四角和高件", () => {
    const isoBoard = readFileSync(resolve(process.cwd(), "src/ui/IsoBoard.tsx"), "utf8");
    const isoRenderer = readFileSync(resolve(process.cwd(), "src/ui/isoRenderer.ts"), "utf8");
    for (const token of [
      "CHANGAN_BASE_MAP",
      "CHANGAN_MAJOR_LANDMARKS_PATH",
      "CHANGAN_CORNERS_PATH",
      "CHANGAN_PROPS_PATH",
    ]) {
      expect(isoBoard).toContain(token);
    }
    for (const token of [
      "CHANGAN_BASE_MAP",
      "drawRoadNodes",
      "drawBuildingFrame",
      "majorLandmarkFrameIndex",
      "drawCorner",
      "cornerFrameIndex",
      "drawProp",
      "propFrameIndex",
      "CHANGAN_ZONE_PROPS",
    ]) {
      expect(isoRenderer).toContain(token);
    }
  });
});
