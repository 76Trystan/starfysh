// The link was renamed (so a fallback selector is used) and the heading
// read matches nothing.
import { newSilentSite, scriptedProvider, selectorAnswer, sitePage } from './heal-site.mjs';

export const pageFactory = () => sitePage(newSilentSite);
export const provider = scriptedProvider(selectorAnswer);
