/**
 * The example screens in public/images/build-showcase come in two sizes each (made with cwebp from the originals):
 * websites 480 and 960 px wide (16:9), phone apps 340 and 680 px wide (9:16). The browser picks the one it needs.
 */
const DIR = '/images/build-showcase';

export function shotImg(name: string, sizes: string) {
  return { src: `${DIR}/${name}-960.webp`, srcSet: `${DIR}/${name}-480.webp 480w, ${DIR}/${name}-960.webp 960w`, sizes, width: 960, height: 540 };
}

export function phoneImg(name: string, sizes: string) {
  return { src: `${DIR}/${name}-680.webp`, srcSet: `${DIR}/${name}-340.webp 340w, ${DIR}/${name}-680.webp 680w`, sizes, width: 680, height: 1209 };
}
