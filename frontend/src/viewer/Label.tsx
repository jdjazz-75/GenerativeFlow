import { textTexture } from "./textTexture";

interface LabelProps {
  text: string;
  color: string;
  position: [number, number, number];
  height: number;
  /** Keep the same size on screen at any distance. `height` is then a share of the view height. */
  fixedSize?: boolean;
}

/** Text that always faces the viewer. */
export function Label({ text, color, position, height, fixedSize = false }: LabelProps) {
  const { texture, ratio } = textTexture(text, color);
  return (
    <sprite position={position} scale={[height * ratio, height, 1]}>
      <spriteMaterial map={texture} transparent depthTest={false} sizeAttenuation={!fixedSize} toneMapped={false} />
    </sprite>
  );
}
