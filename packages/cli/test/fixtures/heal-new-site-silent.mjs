// The link was renamed (so a fallback selector is used) and the heading
// read matches nothing.
import { extractAnswer, newSilentSite, scriptedProvider, sitePage } from './heal-site.mjs';

export const pageFactory = () => sitePage(newSilentSite);
export const provider = scriptedProvider(extractAnswer);
