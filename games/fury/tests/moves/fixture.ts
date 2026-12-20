import type { TestContext } from 'node:test';
import {
  FakePlatform,
  FakeRenderHost,
} from '../../../../packages/testkit/src/index';
import { Litter } from '../../src/view/arena/litter';
import { soundHall } from '../opening/sound-room';
import { theatre } from '../support/theatre';
import { shaderCanvas } from '../support/shader-canvas';

/** Run the real room on a test page with silent audio, observable uploads and a held clock. */
export async function practiceFixture(
  t: TestContext,
  deviceClass: 'mobile' | 'desktop' = 'mobile',
  motion: 'full' | 'reduced' = 'full',
) {
  shaderCanvas(t);
  theatre(t, 768, 768);
  const { audio, context, engine, requests } = await soundHall(t);
  const platform = new FakePlatform({ deviceClass, caps: { motion } });
  const stage = new Litter().view;
  const render = Object.assign(new FakeRenderHost(), {
    stage,
    trackPicture() {},
  });
  const host = { render, platform, audio: engine };
  t.after(() => {
    render.dispose();
    stage.destroy({ children: true });
    platform.dispose();
  });
  return { host, audio, engine, context, requests, render, platform, stage };
}
