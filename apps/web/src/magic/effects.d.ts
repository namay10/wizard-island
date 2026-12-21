import type { Camera, Group } from "three";
export function createEffect(
  cam: Camera,
  data: {
    id: number;
    args: number[];
    result: number[];
    bloom: number;
    neighbours: number[];
  },
): { root: Group; update(t: number): void; dispose(): void };
