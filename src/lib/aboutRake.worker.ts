import { renderStoneRake, type SoloStone, type Stone } from "./sand";

export type RakePatch = {
  kind: SoloStone;
  width: number;
  height: number;
  stone: Stone;
  pitch: number;
  radius: number;
  night: boolean;
};

self.onmessage = ({ data, ports }: MessageEvent<RakePatch>) => {
  const { kind, width, height, stone, pitch, radius, night } = data;
  const image = new ImageData(width, height);
  renderStoneRake(image, kind, stone, pitch, radius, night);
  ports[0].postMessage(image, [image.data.buffer]);
};
