import React, { useLayoutEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { Group } from "three";
import { active, NONE } from "../../../packages/sdk/src/index.ts";
import { neighbours, type Arcana } from "../../../packages/sdk/src/v2.ts";
import { createEffect } from "./magic/effects.js";

type Cast = { id: number; args: number[]; result: number[]; bloom: number };
const hidden = [NONE, NONE, NONE];
// Rival effects receive only published arguments. Never use a caster receipt
// when drawing an owl or claim for another seat.
export function SpellEffects({
  v,
  intact,
  seat,
}: {
  v: Arcana;
  intact: number;
  seat: number;
}) {
  const camera = useThree((s) => s.camera);
  const parent = useRef<Group>(null);
  const current = useRef<{
    at: number;
    effect: ReturnType<typeof createEffect>;
  } | null>(null);
  const seen = useRef(new Set<string>());
  const queue = useRef<Cast[]>([]);
  useLayoutEffect(() => {
    const enqueue = (key: string, cast: Cast, priority = false) => {
      if (seen.current.has(key)) return;
      seen.current.add(key);
      if (priority) {
        queue.current.length = 0;
        if (current.current) current.current.at = -Infinity;
      }
      queue.current.push(cast);
    };
    if (v.step === 7) {
      enqueue(
        "extra",
        { id: 7, args: hidden, result: hidden, bloom: NONE },
        true,
      );
      return;
    }
    if (v.bloom < 20)
      enqueue("bloom", { id: 5, args: hidden, result: hidden, bloom: v.bloom });
    v.signals.forEach(([id, ...args], i) => {
      if (i !== seat && (id === 3 || id === 6))
        enqueue("signal" + i, { id, args, result: hidden, bloom: NONE });
    });
    if (v.spell < 8)
      enqueue(
        v.spell + ":" + v.args.join(),
        { id: v.spell, args: v.args, result: v.result, bloom: NONE },
        true,
      );
  }, [v, seat]);
  useLayoutEffect(
    () => () => {
      current.current?.effect.dispose();
      current.current = null;
    },
    [],
  );
  useFrame(() => {
    const now = performance.now(),
      node = parent.current!;
    const prior = current.current;
    if (prior && now - prior.at >= 3420) {
      node.remove(prior.effect.root);
      prior.effect.dispose();
      current.current = null;
    }
    if (!current.current && queue.current.length) {
      const cast = queue.current.shift()!;
      const effect = createEffect(camera, {
        ...cast,
        neighbours: neighbours(cast.args[0]).filter((t) => active(intact, t)),
      });
      node.add(effect.root);
      current.current = { effect, at: now };
    }
    const run = current.current;
    if (run) run.effect.update((now - run.at) / 1000);
  });
  return <group ref={parent} />;
}
