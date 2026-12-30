// /favicon-16.png: the tab icon, cropped, 16 × 16 px.
//
// Rendered at build time from src/assets/brand/avatar.png. Conventions and the crop: src/lib/site-icons.ts.
import type { APIRoute } from 'astro';
import { pngResponse, tabIcon } from '../lib/site-icons';

export const GET: APIRoute = async () => pngResponse(await tabIcon(16));
