import { expect, test } from "bun:test";
import { fit, IMAGES, imageCode, imageSrc, imageTable, sizeIn, tooDark } from "./images";
import { beside } from "./json-lines";

test("an image keeps its proportions, inside the bubble and never enlarged", () => {
  expect(fit([1200, 1600])).toEqual([135, 180]);
  expect(fit([1920, 1080])).toEqual([240, 135]);
  expect(fit([3000, 450])).toEqual([240, 36]);
  expect(fit([100, 30])).toEqual([100, 30]);
  expect(fit([5000, 2])).toEqual([240, 1]);
});

test("a size is read beside the image_id, at any depth of the answer", () => {
  const rows = [
    { id: 1, logo: { id: 2, image_id: "a", width: 300, height: 90 } },
    { image_id: "b", width: 5 },
  ];
  expect(sizeIn(beside(rows, "$.0.logo.image_id"))).toEqual([300, 90]);
  expect(sizeIn(beside({ data: rows, total: 2 }, "$.data.0.logo.image_id"))).toEqual([300, 90]);
  expect(sizeIn(beside(rows, "$.1.image_id"))).toBeUndefined();
  expect(sizeIn(beside(null, "$.0.image_id"))).toBeUndefined();
});

test("the code shown writes the address of the image shown", async () => {
  const { imageUrl } = await import("../../packages/igdb-kit/src/images.ts");
  for (const e of [...Object.keys(IMAGES), undefined]) {
    const of = imageTable(e);
    const run = new Function("imageUrl", `return ${imageCode('"abc"', of)}`);
    expect(run(imageUrl)).toBe(imageSrc("abc", of));
  }
});

const px = (...rgba: [number, number, number, number, times: number][]) =>
  rgba.flatMap(([r, g, b, a, n]) => Array.from({ length: n }, () => [r, g, b, a]).flat());

test("only a dark logo with transparent parts gets a light plate", () => {
  const none: [number, number, number, number, number] = [0, 0, 0, 0, 50];
  expect(tooDark(px(none, [10, 10, 10, 255, 50]))).toBe(true);
  // A colored mark beside a black name: the name would be lost.
  expect(tooDark(px(none, [220, 40, 40, 255, 70], [0, 0, 0, 255, 30]))).toBe(true);
  expect(tooDark(px(none, [250, 250, 250, 255, 50]))).toBe(false);
  expect(tooDark(px(none, [0, 0, 0, 255, 25], [250, 250, 250, 255, 25]))).toBe(false);
  expect(tooDark(px([10, 10, 10, 255, 100]))).toBe(false);
  expect(tooDark([])).toBe(false);
});
