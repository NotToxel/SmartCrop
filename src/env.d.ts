declare module "virtual:vision" {
  const parts: string[];
  export default parts;
}

declare const __VERSION__: string;

declare module "pica" {
  export default function pica(): {
    resize(
      source: HTMLCanvasElement,
      target: HTMLCanvasElement,
      options: { filter: string; alpha: boolean },
    ): Promise<HTMLCanvasElement>;
  };
}
