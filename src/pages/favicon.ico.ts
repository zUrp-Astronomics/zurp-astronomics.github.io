// /favicon.ico: the tab icon (cropped) at 16 and 32 px, at the root where browsers and tools
// request it on their own.
//
// Rendered at build time from src/assets/brand/avatar.png. Conventions and the crop: src/lib/site-icons.ts.
import type { APIRoute } from 'astro';
import { icoFromPngs, tabIcon } from '../lib/site-icons';

export const GET: APIRoute = async () => {
  const images = await Promise.all([16, 32].map(async (size) => ({ size, png: await tabIcon(size) })));
  return new Response(icoFromPngs(images), { headers: { 'Content-Type': 'image/x-icon' } });
};
