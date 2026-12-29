// Every finish's texture for tests/browser/finishes.spec.mjs: how well its edges meet when it repeats.
import { FINISH_LIST } from "../frontend/model/finishes";
import { finishLook } from "../frontend/render/finishes";
import { seam, type Seam } from "../frontend/render/seam";

(window as unknown as { seams: () => Record<string, { x: Seam; y: Seam }> }).seams = () =>
  Object.fromEntries(
    FINISH_LIST.flatMap(({ id }) => {
      const canvas = finishLook(id).map?.image as HTMLCanvasElement | undefined;
      if (!canvas) return [];
      const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
      return [[id, { x: seam(data, canvas.width, "x"), y: seam(data, canvas.width, "y") }]];
    }),
  );
