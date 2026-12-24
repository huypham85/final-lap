// lets Node import the image and model files that esbuild packs into the page
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`export async function load(u,c,n){return /\\.(webp|bin)$/.test(u)?{format:'module',shortCircuit:true,source:'export default ""'}:n(u,c)}`));
