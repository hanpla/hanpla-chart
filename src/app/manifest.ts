import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Hanpla Chart",
    short_name: "Hanpla",
    description:
      "국내·미국 주식, 암호화폐, 김치 프리미엄 및 매크로 지표를 한 화면에서 모니터링하는 실시간 금융 터미널",
    start_url: "/",
    display: "standalone",
    background_color: "#09090b",
    theme_color: "#09090b",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
