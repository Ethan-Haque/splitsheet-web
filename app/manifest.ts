import type { MetadataRoute } from 'next'

/** Makes Splitsheet installable: home-screen icon, standalone window. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Splitsheet',
    short_name: 'Splitsheet',
    description: 'Split trip expenses with friends, even with no signal.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#fafafa',
    theme_color: '#15803d',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
