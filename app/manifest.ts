import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Splitly · Group expenses',
    short_name: 'Splitly',
    start_url: '/',
    display: 'standalone',
    background_color: '#f8f9fc',
    theme_color: '#6643eb',
    icons: [192, 512].map((size) => ({
      src: '/splitly-' + size + '.png',
      sizes: size + 'x' + size,
      type: 'image/png',
    })),
  };
}
