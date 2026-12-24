// lets Node import the image files that esbuild turns into data URLs
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`export async function load(u,c,n){return u.endsWith('.webp')?{format:'module',shortCircuit:true,source:'export default ""'}:n(u,c)}`));
